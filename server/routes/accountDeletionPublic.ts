import { Router, type Request, type Response } from 'express';
import rateLimit from 'express-rate-limit';
import { writeAuditLog } from '../audit.ts';
import { invalidateAdminReadCache } from '../cache.ts';
import {
  ACCOUNT_DELETION_TABLE_MISSING_MESSAGE,
  consumeAccountDeletionToken,
  lookupAccountDeletionToken,
} from '../accountDeletion.ts';
import {
  renderAccountDeletionConfirmPage,
  renderAccountDeletionErrorPage,
  renderAccountDeletionSuccessPage,
} from '../accountDeletionPages.ts';
import { getAdminClient } from '../supabase.ts';
import { ensureSettingsLoaded } from '../settingsStore.ts';

const router = Router();

const publicDeletionLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 30,
  standardHeaders: true,
  legacyHeaders: false,
  handler: (_req, res) => {
    sendHtml(
      res,
      429,
      renderAccountDeletionErrorPage('تعداد درخواست‌ها بیش از حد مجاز است. لطفاً چند دقیقه دیگر دوباره تلاش کنید.')
    );
  },
});

function sendHtml(res: Response, status: number, html: string): void {
  res.status(status);
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');
  res.setHeader('Pragma', 'no-cache');
  res.send(html);
}

function readToken(req: Request): string {
  const queryToken = typeof req.query.token === 'string' ? req.query.token : '';
  const body = req.body && typeof req.body === 'object' ? (req.body as Record<string, unknown>) : {};
  const bodyToken = typeof body.token === 'string' ? body.token : '';
  return (bodyToken || queryToken).trim();
}

function isConfirmed(req: Request): boolean {
  const body = req.body && typeof req.body === 'object' ? (req.body as Record<string, unknown>) : {};
  const confirm = body.confirm;
  return confirm === true || confirm === 'yes' || confirm === 'true' || confirm === '1' || confirm === 'on';
}

function errorMessageForReason(reason: 'invalid' | 'expired' | 'used' | 'table_missing'): string {
  if (reason === 'table_missing') return ACCOUNT_DELETION_TABLE_MISSING_MESSAGE;
  if (reason === 'expired') return 'این لینک حذف حساب منقضی شده است. لطفاً از پشتیبانی بخواهید لینک جدیدی ارسال کند.';
  if (reason === 'used') return 'این لینک حذف حساب قبلاً استفاده شده است.';
  return 'لینک حذف حساب نامعتبر است.';
}

router.get('/account-delete', publicDeletionLimiter, async (req, res) => {
  try {
    await ensureSettingsLoaded();
  } catch {
    // Continue with environment fallbacks.
  }

  const token = readToken(req);
  if (!token) {
    sendHtml(res, 400, renderAccountDeletionErrorPage('توکن حذف حساب در لینک وجود ندارد.'));
    return;
  }

  try {
    const lookup = await lookupAccountDeletionToken(token);
    if (!lookup.ok) {
      sendHtml(res, lookup.reason === 'table_missing' ? 503 : 400, renderAccountDeletionErrorPage(errorMessageForReason(lookup.reason)));
      return;
    }
    sendHtml(res, 200, renderAccountDeletionConfirmPage({ token, email: lookup.record.email }));
  } catch (err) {
    const message =
      err instanceof Error && err.message === 'SUPABASE_NOT_CONFIGURED'
        ? 'پیکربندی Supabase روی سرور انجام نشده است.'
        : 'بررسی لینک حذف حساب با خطا مواجه شد. لطفاً بعداً دوباره تلاش کنید.';
    sendHtml(res, err instanceof Error && err.message === 'SUPABASE_NOT_CONFIGURED' ? 503 : 500, renderAccountDeletionErrorPage(message));
  }
});

router.post('/account-delete/confirm', publicDeletionLimiter, async (req, res) => {
  try {
    await ensureSettingsLoaded();
  } catch {
    // Continue with environment fallbacks.
  }

  const token = readToken(req);
  if (!token) {
    sendHtml(res, 400, renderAccountDeletionErrorPage('توکن حذف حساب ارسال نشده است.'));
    return;
  }
  if (!isConfirmed(req)) {
    sendHtml(res, 400, renderAccountDeletionErrorPage('برای حذف حساب باید تأیید صریح را علامت بزنید.'));
    return;
  }

  try {
    const consumed = await consumeAccountDeletionToken(token);
    if (!consumed.ok) {
      sendHtml(
        res,
        consumed.reason === 'table_missing' ? 503 : 400,
        renderAccountDeletionErrorPage(errorMessageForReason(consumed.reason))
      );
      return;
    }

    const admin = getAdminClient();
    const { error: delErr } = await admin.auth.admin.deleteUser(consumed.record.userId);
    if (delErr) {
      sendHtml(
        res,
        500,
        renderAccountDeletionErrorPage('حذف حساب کاربری ناموفق بود. لطفاً با پشتیبانی تماس بگیرید.')
      );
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
    sendHtml(res, 200, renderAccountDeletionSuccessPage());
  } catch (err) {
    const message =
      err instanceof Error && err.message === 'SUPABASE_NOT_CONFIGURED'
        ? 'پیکربندی Supabase روی سرور انجام نشده است.'
        : 'حذف حساب کاربری با خطا مواجه شد. لطفاً بعداً دوباره تلاش کنید.';
    sendHtml(res, err instanceof Error && err.message === 'SUPABASE_NOT_CONFIGURED' ? 503 : 500, renderAccountDeletionErrorPage(message));
  }
});

export default router;
