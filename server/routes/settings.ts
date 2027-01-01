import { Router } from 'express';
import { z } from 'zod';
import {
  getAllowedAdminEmails,
  normalizeHttpUrl,
  parseAdminEmails,
  parseCorsOrigins,
} from '../config.ts';
import { writeAuditLog } from '../audit.ts';
import { sendSmtpTestEmail } from '../mailer.ts';
import {
  applySupabaseRuntimeOverride,
  isSupabaseRuntimeOverrideActive,
} from '../runtimeOverride.ts';
import { resetAdminClientCache } from '../supabase.ts';
import {
  ensureSettingsLoaded,
  getPublicAdminSettings,
  invalidateSettingsCache,
  saveAdminSettings,
} from '../settingsStore.ts';
import {
  normalizeSupabaseHttpsUrl,
  probeSupabaseConnection,
  verifyAdminTokenAgainstCandidate,
} from '../settingsDbProbe.ts';

const router = Router();

const optionalTrimmed = (max: number) => z.string().trim().max(max).optional();

const settingsUpdateSchema = z
  .object({
    appUrl: optionalTrimmed(300),
    corsAllowedOrigins: optionalTrimmed(2000),
    adminAllowedEmails: optionalTrimmed(2000),
    smtpHost: optionalTrimmed(255),
    smtpPort: z.coerce.number().int().min(1).max(65535).optional(),
    smtpUser: optionalTrimmed(255),
    smtpPass: z.string().max(500).optional(),
    supportFromEmail: optionalTrimmed(255),
    emailSubject: optionalTrimmed(200),
    emailHeaderTitle: optionalTrimmed(120),
    emailHeaderSubtitle: optionalTrimmed(200),
    emailBodyText: optionalTrimmed(2000),
    emailButtonText: optionalTrimmed(80),
    emailFooterText: optionalTrimmed(500),
    emailTemplates: z.array(z.record(z.string(), z.unknown())).max(40).optional(),
  })
  .refine((data) => Object.values(data).some((value) => value !== undefined), {
    message: 'هیچ فیلدی برای ذخیره ارسال نشده است.',
  });

const testSmtpSchema = z.object({
  to: z.string().trim().email('ایمیل مقصد نامعتبر است.').optional().or(z.literal('')),
});

const dbCandidateSchema = z.object({
  supabaseUrl: z.string().trim().min(8, 'آدرس Supabase الزامی است.').max(300),
  supabaseAnonKey: z.string().trim().min(20, 'کلید عمومی Supabase نامعتبر است.').max(2000),
  supabaseServiceRoleKey: z.string().trim().min(20, 'کلید Service Role نامعتبر است.').max(4000),
});

function isValidEmail(value: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
}

router.get('/', async (_req, res) => {
  try {
    const settings = await getPublicAdminSettings();
    res.json(settings);
  } catch (err) {
    res.status(500).json({
      error: err instanceof Error ? err.message : 'خطا در دریافت تنظیمات',
    });
  }
});

router.put('/', async (req, res) => {
  const parsed = settingsUpdateSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'ورودی تنظیمات نامعتبر است.' });
    return;
  }

  const patch = parsed.data;
  const currentAdminEmail = req.admin!.email.toLowerCase();

  if (patch.appUrl !== undefined && patch.appUrl.length > 0 && !normalizeHttpUrl(patch.appUrl)) {
    res.status(400).json({ error: 'آدرس APP_URL باید یک نشانی معتبر http یا https باشد.' });
    return;
  }

  if (patch.corsAllowedOrigins !== undefined && patch.corsAllowedOrigins.length > 0) {
    const origins = parseCorsOrigins(patch.corsAllowedOrigins);
    const invalid = origins.filter((origin) => !normalizeHttpUrl(origin) || origin === '*');
    if (invalid.length > 0) {
      res.status(400).json({
        error: 'هر مبدأ CORS باید یک نشانی معتبر http یا https باشد و استفاده از * مجاز نیست.',
      });
      return;
    }
  }

  if (patch.adminAllowedEmails !== undefined) {
    const emails = parseAdminEmails(patch.adminAllowedEmails);
    if (emails.length === 0) {
      res.status(400).json({ error: 'حداقل یک ایمیل مدیر مجاز باید وارد شود.' });
      return;
    }
    const invalid = emails.filter((email) => !isValidEmail(email));
    if (invalid.length > 0) {
      res.status(400).json({ error: 'یکی از ایمیل‌های فهرست مدیران نامعتبر است.' });
      return;
    }
    if (!emails.includes(currentAdminEmail)) {
      res.status(400).json({
        error:
          'نمی‌توانید ایمیل حساب فعلی خود را از فهرست مدیران حذف کنید؛ در غیر این صورت دسترسی خودتان به پنل قطع می‌شود.',
      });
      return;
    }
  }

  if (patch.supportFromEmail !== undefined && patch.supportFromEmail.length > 0 && !isValidEmail(patch.supportFromEmail)) {
    res.status(400).json({ error: 'ایمیل فرستنده پشتیبانی نامعتبر است.' });
    return;
  }

  try {
    await ensureSettingsLoaded();
    const result = await saveAdminSettings({
      patch,
      updatedBy: currentAdminEmail,
    });

    const audit = await writeAuditLog({
      adminEmail: currentAdminEmail,
      action: 'update_admin_settings',
      details: {
        changedFields: result.changedFields.filter((field) => field !== 'smtpPass'),
        smtpPassUpdated: result.changedFields.includes('smtpPass'),
        adminEmailsCount:
          patch.adminAllowedEmails !== undefined
            ? parseAdminEmails(patch.adminAllowedEmails).length
            : getAllowedAdminEmails().length,
      },
    });

    const settings = await getPublicAdminSettings();
    res.json({
      ok: true,
      message: 'تنظیمات با موفقیت ذخیره شد.',
      settings,
      audit,
    });
  } catch (err) {
    const code = err && typeof err === 'object' && 'code' in err ? String((err as { code?: string }).code) : '';
    if (code === 'SETTINGS_TABLE_MISSING') {
      res.status(503).json({
        code: 'SETTINGS_TABLE_MISSING',
        error:
          'جدول public.admin_settings هنوز ایجاد نشده است. لطفاً فایل supabase/migrations/20270101000000_create_admin_settings.sql را در SQL Editor پروژه Supabase اجرا کنید.',
      });
      return;
    }
    res.status(500).json({
      error: err instanceof Error ? err.message : 'خطا در ذخیره تنظیمات',
    });
  }
});

router.post('/test-smtp', async (req, res) => {
  const parsed = testSmtpSchema.safeParse(req.body || {});
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'ورودی ارسال ایمیل تست نامعتبر است.' });
    return;
  }

  const target = (parsed.data.to || '').trim() || req.admin!.email;
  try {
    await ensureSettingsLoaded();
    const result = await sendSmtpTestEmail({ to: target });
    const audit = await writeAuditLog({
      adminEmail: req.admin!.email,
      action: 'test_smtp',
      details: {
        targetEmail: target,
        sent: result.sent,
        error: result.sent ? null : result.error || 'ارسال ناموفق',
      },
    });

    if (!result.sent) {
      res.status(502).json({
        ok: false,
        error: result.error || 'ارسال ایمیل آزمایشی ناموفق بود.',
        audit,
      });
      return;
    }

    res.json({
      ok: true,
      message: `ایمیل آزمایشی با موفقیت به ${target} ارسال شد.`,
      audit,
    });
  } catch (err) {
    res.status(500).json({
      error: err instanceof Error ? err.message : 'خطا در ارسال ایمیل آزمایشی',
    });
  }
});

router.post('/test-db', async (req, res) => {
  const parsed = dbCandidateSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'اطلاعات اتصال دیتابیس نامعتبر است.' });
    return;
  }

  if (!normalizeSupabaseHttpsUrl(parsed.data.supabaseUrl)) {
    res.status(400).json({
      error: 'آدرس Supabase باید با https:// شروع شود و یک نشانی معتبر باشد.',
    });
    return;
  }

  try {
    const probe = await probeSupabaseConnection(parsed.data);
    res.json({
      ok: probe.ok,
      summary: probe.summary,
      urlValid: probe.urlValid,
      authReachable: probe.authReachable,
      anonKeyAccepted: probe.anonKeyAccepted,
      tables: probe.tables,
      details: probe.details,
    });
  } catch (err) {
    res.status(500).json({
      error: err instanceof Error ? err.message : 'خطا در آزمایش اتصال دیتابیس',
    });
  }
});

router.post('/apply-db', async (req, res) => {
  const parsed = dbCandidateSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'اطلاعات اتصال دیتابیس نامعتبر است.' });
    return;
  }

  const url = normalizeSupabaseHttpsUrl(parsed.data.supabaseUrl);
  if (!url) {
    res.status(400).json({
      error: 'آدرس Supabase باید با https:// شروع شود و یک نشانی معتبر باشد.',
    });
    return;
  }

  try {
    const probe = await probeSupabaseConnection({
      ...parsed.data,
      supabaseUrl: url,
    });
    if (!probe.authReachable || !probe.anonKeyAccepted) {
      res.status(400).json({
        error: probe.summary,
        probe,
      });
      return;
    }

    const sessionCheck = await verifyAdminTokenAgainstCandidate({
      supabaseUrl: url,
      supabaseServiceRoleKey: parsed.data.supabaseServiceRoleKey,
      accessToken: req.admin!.accessToken,
      adminEmail: req.admin!.email,
    });
    if (!sessionCheck.ok) {
      res.status(400).json({
        error: sessionCheck.error,
        probe,
      });
      return;
    }

    applySupabaseRuntimeOverride({
      url,
      anonKey: parsed.data.supabaseAnonKey.trim(),
      serviceRoleKey: parsed.data.supabaseServiceRoleKey.trim(),
    });
    resetAdminClientCache();
    invalidateSettingsCache();
    await ensureSettingsLoaded(true);

    const audit = await writeAuditLog({
      adminEmail: req.admin!.email,
      action: 'apply_supabase_override',
      details: {
        supabaseHost: new URL(url).host,
        runtimeOverrideActive: isSupabaseRuntimeOverrideActive(),
        tables: probe.tables.map((table) => ({
          name: table.name,
          exists: table.exists,
          accessible: table.accessible,
        })),
      },
    });

    const settings = await getPublicAdminSettings();
    res.json({
      ok: true,
      message:
        'اتصال Supabase به‌صورت لحظه‌ای روی همین فرایند سرور اعمال شد. با راه‌اندازی مجدد سرویس Render، سرور دوباره به متغیرهای محیطی Render برمی‌گردد مگر اینکه خروجی .env را آنجا ذخیره کنید.',
      settings,
      probe,
      audit,
    });
  } catch (err) {
    res.status(500).json({
      error: err instanceof Error ? err.message : 'خطا در اعمال اتصال دیتابیس',
    });
  }
});

export default router;
