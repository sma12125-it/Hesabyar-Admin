import { Router, type Request, type Response } from 'express';
import rateLimit from 'express-rate-limit';
import { z } from 'zod';
import { writeAuditLog } from '../audit.ts';
import { invalidateAdminReadCache } from '../cache.ts';
import {
  ACCOUNT_DELETION_TABLE_MISSING_MESSAGE,
  SELF_SERVICE_DELETION_TTL_SEC,
  consumeAccountDeletionToken,
  createAccountDeletionToken,
  lookupAccountDeletionToken,
  maskEmailAddress,
} from '../accountDeletion.ts';
import {
  getConfigStatus,
  getSmtpConfig,
  resolveSelfServiceDeletionConfirmUrl,
} from '../config.ts';
import { sendTemplatedEmail } from '../mailer.ts';
import { extractBearerToken } from '../middleware.ts';
import { ensureSettingsLoaded } from '../settingsStore.ts';
import { createEphemeralAnonClient, getAdminClient } from '../supabase.ts';

const router = Router();

const deleteAccountLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 20,
  standardHeaders: true,
  legacyHeaders: false,
  handler: (_req, res) => {
    res.status(429).json({
      success: false,
      error: 'تعداد درخواست‌های حذف حساب بیش از حد مجاز است. لطفاً چند دقیقه دیگر دوباره تلاش کنید.',
    });
  },
});

router.use(deleteAccountLimiter);

const requestSchema = z.object({
  appOrigin: z.string().trim().max(300).optional(),
  appUrl: z.string().trim().max(500).optional(),
});

function readToken(body: unknown): string {
  if (!body || typeof body !== 'object') return '';
  const token = (body as { token?: unknown }).token;
  return typeof token === 'string' ? token.trim() : '';
}

function jsonError(res: Response, status: number, error: string): void {
  res.status(status).json({ success: false, error });
}

function reasonError(reason: 'invalid' | 'expired' | 'used' | 'table_missing'): { status: number; error: string } {
  if (reason === 'table_missing') {
    return { status: 503, error: ACCOUNT_DELETION_TABLE_MISSING_MESSAGE };
  }
  if (reason === 'expired') {
    return { status: 400, error: 'لینک تأیید حذف حساب منقضی شده است.' };
  }
  if (reason === 'used') {
    return { status: 400, error: 'این لینک حذف حساب قبلاً استفاده شده است.' };
  }
  return { status: 400, error: 'لینک تأیید حذف حساب نامعتبر یا منقضی است.' };
}

async function verifyUserAccessToken(req: Request): Promise<
  | { ok: true; userId: string; email: string }
  | { ok: false; status: number; error: string }
> {
  const token = extractBearerToken(req);
  if (!token) {
    return { ok: false, status: 401, error: 'برای درخواست حذف حساب باید وارد حساب کاربری شوید.' };
  }

  const status = getConfigStatus();
  if (!status.supabaseConfigured) {
    return { ok: false, status: 503, error: 'پیکربندی Supabase روی سرور انجام نشده است.' };
  }

  try {
    const userClient = createEphemeralAnonClient(token);
    const { data, error } = await userClient.auth.getUser(token);
    if (error || !data?.user) {
      return { ok: false, status: 401, error: 'نشست کاربری نامعتبر یا منقضی است. لطفاً دوباره وارد شوید.' };
    }
    if (!data.user.email) {
      return { ok: false, status: 400, error: 'برای حذف حساب باید ایمیل معتبری روی حساب ثبت شده باشد.' };
    }
    return { ok: true, userId: data.user.id, email: data.user.email };
  } catch (err) {
    if (err instanceof Error && err.message === 'SUPABASE_NOT_CONFIGURED') {
      return { ok: false, status: 503, error: 'پیکربندی Supabase روی سرور انجام نشده است.' };
    }
    return { ok: false, status: 500, error: 'اعتبارسنجی نشست کاربری ناموفق بود.' };
  }
}

router.post('/request', async (req, res) => {
  try {
    await ensureSettingsLoaded();
  } catch {
    // Keep serving with environment fallbacks.
  }

  const parsed = requestSchema.safeParse(req.body || {});
  if (!parsed.success) {
    jsonError(res, 400, parsed.error.issues[0]?.message || 'ورودی درخواست حذف حساب نامعتبر است.');
    return;
  }

  const auth = await verifyUserAccessToken(req);
  if (!auth.ok) {
    jsonError(res, auth.status, auth.error);
    return;
  }

  if (!getConfigStatus().smtpConfigured) {
    jsonError(res, 503, 'برای ارسال ایمیل حذف حساب باید تنظیمات SMTP روی سرور کامل باشد.');
    return;
  }

  try {
    const admin = getAdminClient();
    const { data: profile } = await admin
      .from('profiles')
      .select('display_name')
      .eq('user_id', auth.userId)
      .maybeSingle();

    const { rawToken } = await createAccountDeletionToken({
      userId: auth.userId,
      email: auth.email,
      createdBy: auth.email,
      ttlMs: SELF_SERVICE_DELETION_TTL_SEC * 1000,
    });

    const actionLink = resolveSelfServiceDeletionConfirmUrl({
      appOrigin: parsed.data.appOrigin,
      appUrl: parsed.data.appUrl,
      rawToken,
    });
    if (!actionLink) {
      jsonError(
        res,
        503,
        'آدرس تأیید حذف حساب مشخص نیست. APP_URL یا CORS_ALLOWED_ORIGINS یا ADMIN_PUBLIC_URL را تنظیم کنید.'
      );
      return;
    }

    const mailRes = await sendTemplatedEmail({
      to: auth.email,
      templateKey: 'account_deletion',
      displayName: profile?.display_name || null,
      actionLink,
      expiryHours: SELF_SERVICE_DELETION_TTL_SEC / 3600,
    });
    if (!mailRes.sent) {
      jsonError(res, 502, mailRes.error || 'ارسال ایمیل تأیید حذف حساب انجام نشد.');
      return;
    }

    await writeAuditLog({
      adminEmail: auth.email,
      action: 'user_requested_account_deletion',
      targetUserId: auth.userId,
      details: {
        email: auth.email,
        expiresInSec: SELF_SERVICE_DELETION_TTL_SEC,
        method: 'self_service_request',
      },
    });

    res.json({
      success: true,
      maskedEmail: maskEmailAddress(auth.email),
      expiresInSec: SELF_SERVICE_DELETION_TTL_SEC,
      senderEmail: getSmtpConfig().from,
    });
  } catch (err) {
    const code = err && typeof err === 'object' && 'code' in err ? String((err as { code?: string }).code) : '';
    if (code === 'ACCOUNT_DELETION_TABLE_MISSING') {
      jsonError(res, 503, err instanceof Error ? err.message : ACCOUNT_DELETION_TABLE_MISSING_MESSAGE);
      return;
    }
    jsonError(res, 500, err instanceof Error ? err.message : 'ارسال ایمیل تأیید حذف حساب انجام نشد.');
  }
});

router.post('/inspect', async (req, res) => {
  try {
    await ensureSettingsLoaded();
  } catch {
    // Keep serving with environment fallbacks.
  }

  const token = readToken(req.body);
  if (!token) {
    jsonError(res, 400, 'توکن حذف حساب ارسال نشده است.');
    return;
  }

  try {
    const lookup = await lookupAccountDeletionToken(token);
    if (!lookup.ok) {
      const mapped = reasonError(lookup.reason);
      jsonError(res, mapped.status === 503 ? 503 : 400, mapped.error);
      return;
    }
    res.json({
      success: true,
      email: lookup.record.email,
      expiresAt: new Date(lookup.record.expiresAt).getTime(),
    });
  } catch (err) {
    if (err instanceof Error && err.message === 'SUPABASE_NOT_CONFIGURED') {
      jsonError(res, 503, 'پیکربندی Supabase روی سرور انجام نشده است.');
      return;
    }
    jsonError(res, 500, 'بررسی لینک حذف حساب با خطا مواجه شد.');
  }
});

router.post('/confirm', async (req, res) => {
  try {
    await ensureSettingsLoaded();
  } catch {
    // Keep serving with environment fallbacks.
  }

  const token = readToken(req.body);
  if (!token) {
    jsonError(res, 400, 'توکن حذف حساب ارسال نشده است.');
    return;
  }

  try {
    const consumed = await consumeAccountDeletionToken(token);
    if (!consumed.ok) {
      const mapped = reasonError(consumed.reason);
      jsonError(res, mapped.status === 503 ? 503 : 400, mapped.error);
      return;
    }

    const admin = getAdminClient();
    const { error: delErr } = await admin.auth.admin.deleteUser(consumed.record.userId);
    if (delErr) {
      jsonError(res, 500, 'حذف دائمی حساب کاربری انجام نشد.');
      return;
    }

    await writeAuditLog({
      adminEmail: consumed.record.email,
      action: 'account_deleted_by_user_link',
      targetUserId: consumed.record.userId,
      details: {
        deletedEmail: consumed.record.email,
        method: 'self_service_link',
      },
    });
    invalidateAdminReadCache();

    res.json({
      success: true,
      userId: consumed.record.userId,
      email: consumed.record.email,
    });
  } catch (err) {
    if (err instanceof Error && err.message === 'SUPABASE_NOT_CONFIGURED') {
      jsonError(res, 503, 'پیکربندی Supabase روی سرور انجام نشده است.');
      return;
    }
    jsonError(res, 500, 'حذف دائمی حساب کاربری انجام نشد.');
  }
});

export default router;
