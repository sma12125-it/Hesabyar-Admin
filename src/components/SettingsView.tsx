import { useCallback, useEffect, useMemo, useState, type FormEvent, type ReactNode } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Copy,
  Database,
  Loader2,
  Mail,
  RefreshCw,
  Save,
  Send,
  Server,
  Shield,
} from 'lucide-react';
import { ApiError, apiGetSwr, apiRequest, peekAdminCache } from '../lib/api';
import { formatFaDateTime } from '../lib/format';
import { BackendUrlSettings } from './BackendUrlSettings';
import type {
  AdminSettingsResponse,
  AdminSettingsSaveResponse,
  ApplyDbResponse,
  DbProbeResponse,
} from '../types/admin';
import { useToast } from './ui/Toast';

interface SettingsViewProps {
  adminEmail: string;
  onSettingsSaved?: () => void;
  onApiBaseUrlChanged?: () => void;
}

const inputClass =
  'w-full min-w-0 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-slate-900 outline-none transition-colors focus:border-teal-600 focus:bg-white focus:ring-2 focus:ring-teal-600/20 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100';

const labelClass = 'mb-1.5 block text-[11px] font-medium text-slate-600 dark:text-slate-300';

function escapeHtml(input: string): string {
  return input
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function Field({
  label,
  hint,
  children,
}: {
  label: string;
  hint?: string;
  children: ReactNode;
}) {
  return (
    <label className="block">
      <span className={labelClass}>{label}</span>
      {children}
      {hint ? <span className="mt-1 block text-[11px] text-slate-500 dark:text-slate-400">{hint}</span> : null}
    </label>
  );
}

function Card({
  icon: Icon,
  title,
  description,
  tone = 'teal',
  children,
}: {
  icon: typeof Shield;
  title: string;
  description: string;
  tone?: 'teal' | 'indigo' | 'violet' | 'amber';
  children: ReactNode;
}) {
  const iconTone =
    tone === 'indigo'
      ? 'bg-indigo-500/15 text-indigo-700 dark:text-indigo-300'
      : tone === 'violet'
        ? 'bg-violet-500/15 text-violet-700 dark:text-violet-300'
        : tone === 'amber'
          ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
          : 'bg-teal-500/15 text-teal-800 dark:text-teal-300';
  const bar =
    tone === 'indigo'
      ? 'from-indigo-500 to-violet-500'
      : tone === 'violet'
        ? 'from-violet-500 to-fuchsia-500'
        : tone === 'amber'
          ? 'from-amber-500 to-orange-500'
          : 'from-teal-500 to-cyan-500';
  return (
    <section className="min-w-0 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
      <div className={`h-1 bg-gradient-to-l ${bar}`} />
      <div className="p-3.5 sm:p-4">
        <div className="mb-3 flex items-start gap-3">
          <div className={`mt-0.5 rounded-lg p-2 ${iconTone}`}>
            <Icon className="h-4 w-4" />
          </div>
          <div className="min-w-0">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">{title}</h2>
            <p className="mt-1 hidden text-xs leading-relaxed text-slate-500 sm:block dark:text-slate-400">{description}</p>
          </div>
        </div>
        {children}
      </div>
    </section>
  );
}

export function SettingsView({ adminEmail, onSettingsSaved, onApiBaseUrlChanged }: SettingsViewProps) {
  const { pushToast } = useToast();
  const cachedSettings = peekAdminCache<AdminSettingsResponse>('/api/admin/settings');
  const [loading, setLoading] = useState(() => !cachedSettings);
  const [error, setError] = useState<string | null>(null);
  const [settings, setSettings] = useState<AdminSettingsResponse | null>(cachedSettings);

  const [appUrl, setAppUrl] = useState('');
  const [corsAllowedOrigins, setCorsAllowedOrigins] = useState('');
  const [adminAllowedEmails, setAdminAllowedEmails] = useState('');
  const [savingAccess, setSavingAccess] = useState(false);

  const [smtpHost, setSmtpHost] = useState('');
  const [smtpPort, setSmtpPort] = useState('587');
  const [smtpUser, setSmtpUser] = useState('');
  const [smtpPass, setSmtpPass] = useState('');
  const [supportFromEmail, setSupportFromEmail] = useState('');
  const [testEmailTo, setTestEmailTo] = useState('');
  const [savingSmtp, setSavingSmtp] = useState(false);
  const [testingSmtp, setTestingSmtp] = useState(false);

  const [emailSubject, setEmailSubject] = useState('');
  const [emailHeaderTitle, setEmailHeaderTitle] = useState('');
  const [emailHeaderSubtitle, setEmailHeaderSubtitle] = useState('');
  const [emailBodyText, setEmailBodyText] = useState('');
  const [emailButtonText, setEmailButtonText] = useState('');
  const [emailFooterText, setEmailFooterText] = useState('');
  const [savingTemplate, setSavingTemplate] = useState(false);

  const [newSupabaseUrl, setNewSupabaseUrl] = useState('');
  const [newAnonKey, setNewAnonKey] = useState('');
  const [newServiceRoleKey, setNewServiceRoleKey] = useState('');
  const [testingDb, setTestingDb] = useState(false);
  const [applyingDb, setApplyingDb] = useState(false);
  const [dbProbe, setDbProbe] = useState<DbProbeResponse | null>(null);
  const [copiedEnv, setCopiedEnv] = useState(false);

  const applyLoadedSettings = (data: AdminSettingsResponse) => {
    setSettings(data);
    setAppUrl(data.appUrl || '');
    setCorsAllowedOrigins(data.corsAllowedOrigins || '');
    setAdminAllowedEmails(data.adminAllowedEmails || '');
    setSmtpHost(data.smtpHost || '');
    setSmtpPort(String(data.smtpPort || 587));
    setSmtpUser(data.smtpUser || '');
    setSmtpPass('');
    setSupportFromEmail(data.supportFromEmail || '');
    setEmailSubject(data.emailSubject || '');
    setEmailHeaderTitle(data.emailHeaderTitle || '');
    setEmailHeaderSubtitle(data.emailHeaderSubtitle || '');
    setEmailBodyText(data.emailBodyText || '');
    setEmailButtonText(data.emailButtonText || '');
    setEmailFooterText(data.emailFooterText || '');
    setTestEmailTo((current) => current || adminEmail);
  };

  const load = useCallback(async (fresh = false) => {
    setError(null);
    try {
      const res = await apiGetSwr<AdminSettingsResponse>('/api/admin/settings', {
        fresh,
        onCache: (cached) => {
          applyLoadedSettings(cached);
          setLoading(false);
        },
      });
      applyLoadedSettings(res);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'خطا در دریافت تنظیمات');
    } finally {
      setLoading(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [adminEmail]);

  useEffect(() => {
    if (cachedSettings) applyLoadedSettings(cachedSettings);
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [load]);

  const savePatch = async (patch: Record<string, unknown>, successTitle: string) => {
    const res = await apiRequest<AdminSettingsSaveResponse>('/api/admin/settings', {
      method: 'PUT',
      body: JSON.stringify(patch),
    });
    applyLoadedSettings(res.settings);
    onSettingsSaved?.();
    pushToast({
      tone: res.audit?.saved === false ? 'warning' : 'success',
      title: successTitle,
      description: res.audit?.saved === false ? res.audit.error : res.message,
    });
  };

  const handleSaveAccess = async (e: FormEvent) => {
    e.preventDefault();
    const emails = adminAllowedEmails
      .split(',')
      .map((item) => item.trim().toLowerCase())
      .filter(Boolean);
    if (!emails.includes(adminEmail.toLowerCase())) {
      pushToast({
        tone: 'error',
        title: 'ایمیل خودتان باید در فهرست مدیران بماند',
        description: 'حذف ایمیل حساب فعلی باعث قطع دسترسی شما به پنل می‌شود.',
      });
      return;
    }
    setSavingAccess(true);
    try {
      await savePatch(
        {
          appUrl: appUrl.trim(),
          corsAllowedOrigins: corsAllowedOrigins.trim(),
          adminAllowedEmails: adminAllowedEmails.trim(),
        },
        'آدرس‌ها و دسترسی ادمین ذخیره شد'
      );
    } catch (err) {
      pushToast({
        tone: 'error',
        title: 'ذخیره تنظیمات ناموفق بود',
        description: err instanceof ApiError ? err.message : 'خطای ناشناخته',
      });
    } finally {
      setSavingAccess(false);
    }
  };

  const handleSaveSmtp = async (e: FormEvent) => {
    e.preventDefault();
    setSavingSmtp(true);
    try {
      await savePatch(
        {
          smtpHost: smtpHost.trim(),
          smtpPort: Number.parseInt(smtpPort, 10) || 587,
          smtpUser: smtpUser.trim(),
          smtpPass,
          supportFromEmail: supportFromEmail.trim(),
        },
        'تنظیمات SMTP ذخیره شد'
      );
    } catch (err) {
      pushToast({
        tone: 'error',
        title: 'ذخیره SMTP ناموفق بود',
        description: err instanceof ApiError ? err.message : 'خطای ناشناخته',
      });
    } finally {
      setSavingSmtp(false);
    }
  };

  const handleTestSmtp = async () => {
    setTestingSmtp(true);
    try {
      const res = await apiRequest<{ ok: boolean; message: string }>('/api/admin/settings/test-smtp', {
        method: 'POST',
        body: JSON.stringify({ to: testEmailTo.trim() || adminEmail }),
      });
      pushToast({ tone: 'success', title: 'ایمیل آزمایشی ارسال شد', description: res.message });
    } catch (err) {
      pushToast({
        tone: 'error',
        title: 'ارسال ایمیل تست ناموفق بود',
        description: err instanceof ApiError ? err.message : 'خطای ناشناخته',
      });
    } finally {
      setTestingSmtp(false);
    }
  };

  const handleSaveTemplate = async (e: FormEvent) => {
    e.preventDefault();
    setSavingTemplate(true);
    try {
      await savePatch(
        {
          emailSubject: emailSubject.trim(),
          emailHeaderTitle: emailHeaderTitle.trim(),
          emailHeaderSubtitle: emailHeaderSubtitle.trim(),
          emailBodyText: emailBodyText.trim(),
          emailButtonText: emailButtonText.trim(),
          emailFooterText: emailFooterText.trim(),
        },
        'قالب ایمیل بازیابی رمز ذخیره شد'
      );
    } catch (err) {
      pushToast({
        tone: 'error',
        title: 'ذخیره قالب ایمیل ناموفق بود',
        description: err instanceof ApiError ? err.message : 'خطای ناشناخته',
      });
    } finally {
      setSavingTemplate(false);
    }
  };

  const dbPayload = () => ({
    supabaseUrl: newSupabaseUrl.trim(),
    supabaseAnonKey: newAnonKey.trim(),
    supabaseServiceRoleKey: newServiceRoleKey.trim(),
  });

  const handleTestDb = async () => {
    setTestingDb(true);
    setDbProbe(null);
    try {
      const res = await apiRequest<DbProbeResponse>('/api/admin/settings/test-db', {
        method: 'POST',
        body: JSON.stringify(dbPayload()),
      });
      setDbProbe(res);
      pushToast({
        tone: res.ok ? 'success' : 'warning',
        title: res.ok ? 'اتصال دیتابیس تأیید شد' : 'نتیجه آزمایش اتصال',
        description: res.summary,
      });
    } catch (err) {
      pushToast({
        tone: 'error',
        title: 'آزمایش اتصال ناموفق بود',
        description: err instanceof ApiError ? err.message : 'خطای ناشناخته',
      });
    } finally {
      setTestingDb(false);
    }
  };

  const handleApplyDb = async () => {
    const confirmed = window.confirm(
      'اتصال جدید فقط روی همین فرایند سرور اعمال می‌شود و با راه‌اندازی مجدد سرویس Render از بین می‌رود. ادامه می‌دهید؟'
    );
    if (!confirmed) return;
    setApplyingDb(true);
    try {
      const res = await apiRequest<ApplyDbResponse>('/api/admin/settings/apply-db', {
        method: 'POST',
        body: JSON.stringify(dbPayload()),
      });
      applyLoadedSettings(res.settings);
      setDbProbe(res.probe);
      onSettingsSaved?.();
      pushToast({ tone: 'success', title: 'اتصال لحظه‌ای اعمال شد', description: res.message });
    } catch (err) {
      pushToast({
        tone: 'error',
        title: 'اعمال اتصال دیتابیس ناموفق بود',
        description: err instanceof ApiError ? err.message : 'خطای ناشناخته',
      });
    } finally {
      setApplyingDb(false);
    }
  };

  const envBlock = useMemo(() => {
    const supabaseUrl = newSupabaseUrl.trim() || settings?.supabaseUrl || 'https://YOUR_PROJECT.supabase.co';
    const anon = newAnonKey.trim() || 'YOUR_SUPABASE_ANON_KEY';
    const service = newServiceRoleKey.trim() || 'YOUR_SUPABASE_SERVICE_ROLE_KEY';
    const pass = smtpPass.trim() || 'YOUR_SMTP_PASS';
    return [
      'NODE_ENV=production',
      'PORT=3000',
      `APP_URL=${appUrl.trim() || 'https://app.example.com'}`,
      `SUPABASE_URL=${supabaseUrl}`,
      `SUPABASE_ANON_KEY=${anon}`,
      `SUPABASE_SERVICE_ROLE_KEY=${service}`,
      `ADMIN_ALLOWED_EMAILS=${adminAllowedEmails.trim() || adminEmail}`,
      `SMTP_HOST=${smtpHost.trim() || 'smtp.example.com'}`,
      `SMTP_PORT=${smtpPort.trim() || '587'}`,
      `SMTP_USER=${smtpUser.trim() || 'smtp-user'}`,
      `SMTP_PASS=${pass}`,
      `SUPPORT_FROM_EMAIL=${supportFromEmail.trim() || 'support@example.com'}`,
      `CORS_ALLOWED_ORIGINS=${corsAllowedOrigins.trim()}`,
    ].join('\n');
  }, [
    adminAllowedEmails,
    adminEmail,
    appUrl,
    corsAllowedOrigins,
    newAnonKey,
    newServiceRoleKey,
    newSupabaseUrl,
    settings?.supabaseUrl,
    smtpHost,
    smtpPass,
    smtpPort,
    smtpUser,
    supportFromEmail,
  ]);

  const handleCopyEnv = async () => {
    try {
      await navigator.clipboard.writeText(envBlock);
      setCopiedEnv(true);
      window.setTimeout(() => setCopiedEnv(false), 2000);
      pushToast({
        tone: 'success',
        title: 'خروجی .env کپی شد',
        description: 'می‌توانید آن را در Environment Variables سرویس Render جای‌گذاری کنید.',
      });
    } catch {
      pushToast({ tone: 'error', title: 'کپی در کلیپ‌بورد ناموفق بود' });
    }
  };

  if (loading && !settings) {
    return (
      <div className="space-y-4">
        <BackendUrlSettings onApplied={onApiBaseUrlChanged} />
        <div className="h-24 animate-pulse rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900" />
        <div className="h-64 animate-pulse rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900" />
      </div>
    );
  }

  if (error || !settings) {
    return (
      <div className="space-y-4">
        <BackendUrlSettings onApplied={onApiBaseUrlChanged} />
        <div className="rounded-xl border border-rose-200 bg-rose-50/70 p-6 text-center dark:border-rose-900/60 dark:bg-rose-950/30">
          <p className="text-sm text-rose-800 dark:text-rose-200">{error || 'دریافت تنظیمات ناموفق بود.'}</p>
          <button
            type="button"
            onClick={() => void load(true)}
            className="mt-4 inline-flex items-center gap-2 rounded-lg bg-rose-600 px-4 py-2 text-xs font-medium text-white hover:bg-rose-700"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            <span>تلاش مجدد</span>
          </button>
        </div>
      </div>
    );
  }

  const previewBody = escapeHtml(emailBodyText).replace(/\r\n|\r|\n/g, '<br />');
  const previewFooter = escapeHtml(emailFooterText).replace(/\r\n|\r|\n/g, '<br />');

  return (
    <div className="min-w-0 space-y-3">
      <div className="flex min-w-0 items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <span className="h-5 w-1.5 shrink-0 rounded-full bg-gradient-to-b from-sky-500 to-indigo-500" />
            <h1 className="truncate text-base font-bold text-slate-900 sm:text-lg dark:text-slate-100">تنظیمات پنل</h1>
          </div>
          <p className="mt-1 hidden text-xs text-slate-500 sm:block dark:text-slate-400">
            آدرس‌ها، SMTP، قالب ایمیل فارسی و اتصال Supabase
            {settings.updatedAt ? (
              <>
                {' '}
                · آخرین ذخیره:{' '}
                <span className="tabular-nums">{formatFaDateTime(settings.updatedAt)}</span>
              </>
            ) : null}
          </p>
        </div>
        <button
          type="button"
          onClick={() => void load(true)}
          className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200"
        >
          <RefreshCw className="h-3.5 w-3.5" />
          <span className="hidden sm:inline">بروزرسانی</span>
        </button>
      </div>

      {settings.settingsTableMissing ? (
        <div className="rounded-xl border border-amber-200 bg-amber-50/80 p-4 text-xs leading-relaxed text-amber-900 dark:border-amber-900/50 dark:bg-amber-950/30 dark:text-amber-200">
          جدول <span className="ltr-inline font-mono">public.admin_settings</span> هنوز ساخته نشده است. تا اجرای مهاجرت
          SQL، سرور از متغیرهای محیطی استفاده می‌کند و ذخیره تنظیمات ممکن نیست. فایل{' '}
          <span className="ltr-inline font-mono">supabase/migrations/20270101000000_create_admin_settings.sql</span> را در
          SQL Editor اجرا کنید.
        </div>
      ) : null}

      {settings.smtpPassDecryptFailed ? (
        <div className="rounded-xl border border-amber-200 bg-amber-50/80 p-4 text-xs leading-relaxed text-amber-900 dark:border-amber-900/50 dark:bg-amber-950/30 dark:text-amber-200">
          رمز SMTP ذخیره‌شده قابل رمزگشایی نیست. معمولاً پس از تعویض <span className="ltr-inline font-mono">SUPABASE_SERVICE_ROLE_KEY</span> رخ
          می‌دهد. رمز را دوباره وارد و ذخیره کنید.
        </div>
      ) : null}

      <BackendUrlSettings onApplied={onApiBaseUrlChanged} />

      {settings.runtimeDbOverrideActive ? (
        <div className="rounded-xl border border-teal-200 bg-teal-50/80 p-4 text-xs leading-relaxed text-teal-900 dark:border-teal-900/50 dark:bg-teal-950/30 dark:text-teal-200">
          اتصال لحظه‌ای Supabase روی همین فرایند سرور فعال است. با راه‌اندازی مجدد سرویس Render، سرور به متغیرهای محیطی
          برمی‌گردد مگر اینکه خروجی <span className="ltr-inline font-mono">.env</span> را در Render ذخیره کنید.
        </div>
      ) : null}

      <Card
        icon={Shield}
        tone="indigo"
        title="آدرس‌ها و دسترسی ادمین"
        description="APP_URL برای لینک بازیابی رمز استفاده می‌شود. مبدأهای CORS در هر درخواست از مقدار مؤثر فعلی خوانده می‌شوند. ایمیل حساب فعلی را نمی‌توان از فهرست مدیران حذف کرد."
      >
        <form onSubmit={(e) => void handleSaveAccess(e)} className="space-y-4">
          <Field label="APP_URL" hint="نشانی عمومی برنامه کاربری، مثلاً https://app.example.com">
            <input className={`${inputClass} ltr-inline text-left`} value={appUrl} onChange={(e) => setAppUrl(e.target.value)} />
          </Field>
          <Field label="CORS_ALLOWED_ORIGINS" hint="چند مبدأ را با ویرگول جدا کنید. استفاده از * مجاز نیست.">
            <input
              className={`${inputClass} ltr-inline text-left`}
              value={corsAllowedOrigins}
              onChange={(e) => setCorsAllowedOrigins(e.target.value)}
            />
          </Field>
          <Field
            label="ADMIN_ALLOWED_EMAILS"
            hint={`ایمیل فعلی شما (${adminEmail}) باید در این فهرست باقی بماند.`}
          >
            <input
              className={`${inputClass} ltr-inline text-left`}
              value={adminAllowedEmails}
              onChange={(e) => setAdminAllowedEmails(e.target.value)}
            />
          </Field>
          <button
            type="submit"
            disabled={savingAccess}
            className="inline-flex items-center gap-2 rounded-lg bg-teal-700 px-4 py-2 text-xs font-medium text-white hover:bg-teal-800 disabled:opacity-60"
          >
            {savingAccess ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
            <span>ذخیره آدرس‌ها و دسترسی</span>
          </button>
        </form>
      </Card>

      <Card
        icon={Mail}
        tone="amber"
        title="تنظیمات ایمیل (SMTP) و ارسال ایمیل تست"
        description="رمز SMTP هرگز به مرورگر برنمی‌گردد. اگر فیلد رمز را خالی بگذارید، رمز ذخیره‌شده قبلی حفظ می‌شود."
      >
        <form onSubmit={(e) => void handleSaveSmtp(e)} className="space-y-4">
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <Field label="SMTP_HOST">
              <input className={`${inputClass} ltr-inline text-left`} value={smtpHost} onChange={(e) => setSmtpHost(e.target.value)} />
            </Field>
            <Field label="SMTP_PORT">
              <input
                className={`${inputClass} ltr-inline text-left`}
                inputMode="numeric"
                value={smtpPort}
                onChange={(e) => setSmtpPort(e.target.value)}
              />
            </Field>
            <Field label="SMTP_USER">
              <input className={`${inputClass} ltr-inline text-left`} value={smtpUser} onChange={(e) => setSmtpUser(e.target.value)} />
            </Field>
            <Field
              label="SMTP_PASS"
              hint={settings.smtpPassConfigured ? 'رمز در حال حاضر تنظیم شده است. برای حفظ آن، این فیلد را خالی بگذارید.' : 'هنوز رمزی ذخیره نشده است.'}
            >
              <input
                type="password"
                autoComplete="new-password"
                className={`${inputClass} ltr-inline text-left`}
                value={smtpPass}
                placeholder={settings.smtpPassConfigured ? '••••••••' : ''}
                onChange={(e) => setSmtpPass(e.target.value)}
              />
            </Field>
          </div>
          <Field label="SUPPORT_FROM_EMAIL">
            <input
              className={`${inputClass} ltr-inline text-left`}
              value={supportFromEmail}
              onChange={(e) => setSupportFromEmail(e.target.value)}
            />
          </Field>
          <Field label="ایمیل مقصد تست" hint="اگر خالی باشد، ایمیل حساب ادمین فعلی استفاده می‌شود.">
            <input
              className={`${inputClass} ltr-inline text-left`}
              value={testEmailTo}
              onChange={(e) => setTestEmailTo(e.target.value)}
            />
          </Field>
          <div className="flex flex-wrap gap-2">
            <button
              type="submit"
              disabled={savingSmtp}
              className="inline-flex items-center gap-2 rounded-lg bg-teal-700 px-4 py-2 text-xs font-medium text-white hover:bg-teal-800 disabled:opacity-60"
            >
              {savingSmtp ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
              <span>ذخیره تنظیمات SMTP</span>
            </button>
            <button
              type="button"
              onClick={() => void handleTestSmtp()}
              disabled={testingSmtp}
              className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-60 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200"
            >
              {testingSmtp ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Send className="h-3.5 w-3.5" />}
              <span>ارسال ایمیل تست</span>
            </button>
          </div>
        </form>
      </Card>

      <Card
        icon={Mail}
        tone="violet"
        title="متن و قالب ایمیل بازیابی رمز عبور"
        description="همه فیلدها قبل از ارسال HTML-escape می‌شوند. پیش‌نمایش زیر همان ساختار راست‌به‌چپ ایمیل واقعی را نشان می‌دهد."
      >
        <form onSubmit={(e) => void handleSaveTemplate(e)} className="grid grid-cols-1 gap-5 xl:grid-cols-2">
          <div className="space-y-4">
            <Field label="موضوع ایمیل">
              <input className={inputClass} value={emailSubject} onChange={(e) => setEmailSubject(e.target.value)} />
            </Field>
            <Field label="عنوان سربرگ">
              <input className={inputClass} value={emailHeaderTitle} onChange={(e) => setEmailHeaderTitle(e.target.value)} />
            </Field>
            <Field label="زیرعنوان سربرگ">
              <input className={inputClass} value={emailHeaderSubtitle} onChange={(e) => setEmailHeaderSubtitle(e.target.value)} />
            </Field>
            <Field label="متن اصلی">
              <textarea
                rows={5}
                className={inputClass}
                value={emailBodyText}
                onChange={(e) => setEmailBodyText(e.target.value)}
              />
            </Field>
            <Field label="متن دکمه">
              <input className={inputClass} value={emailButtonText} onChange={(e) => setEmailButtonText(e.target.value)} />
            </Field>
            <Field label="متن پاورقی">
              <textarea
                rows={3}
                className={inputClass}
                value={emailFooterText}
                onChange={(e) => setEmailFooterText(e.target.value)}
              />
            </Field>
            <button
              type="submit"
              disabled={savingTemplate}
              className="inline-flex items-center gap-2 rounded-lg bg-teal-700 px-4 py-2 text-xs font-medium text-white hover:bg-teal-800 disabled:opacity-60"
            >
              {savingTemplate ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
              <span>ذخیره قالب ایمیل</span>
            </button>
          </div>

          <div>
            <p className="mb-2 text-[11px] font-medium text-slate-600 dark:text-slate-300">پیش‌نمایش زنده ایمیل</p>
            <div className="overflow-hidden rounded-xl border border-slate-200 bg-slate-50 dark:border-slate-700 dark:bg-slate-950">
              <div className="bg-teal-700 px-5 py-4 text-white">
                <p className="text-sm font-bold">{emailHeaderTitle || '—'}</p>
                <p className="mt-1 text-xs opacity-90">{emailHeaderSubtitle || '—'}</p>
              </div>
              <div className="space-y-3 p-5 text-right text-xs leading-7 text-slate-800 dark:text-slate-100">
                <p>سلام کاربر گرامی،</p>
                <p dangerouslySetInnerHTML={{ __html: previewBody || '—' }} />
                <div className="py-2 text-center">
                  <span className="inline-block rounded-lg bg-teal-700 px-4 py-2 text-xs font-semibold text-white">
                    {emailButtonText || '—'}
                  </span>
                </div>
                <p className="text-[11px] text-slate-500">اگر دکمه بالا کار نکرد، لینک زیر را در مرورگر خود کپی کنید:</p>
                <p className="ltr-inline break-all text-left text-[11px] text-teal-700">https://example.com/reset</p>
                <p
                  className="border-t border-slate-200 pt-3 text-[11px] text-slate-500 dark:border-slate-700"
                  dangerouslySetInnerHTML={{ __html: previewFooter || '—' }}
                />
              </div>
            </div>
            <p className="mt-2 text-[11px] text-slate-500">موضوع: {emailSubject || '—'}</p>
          </div>
        </form>
      </Card>

      <Card
        icon={Database}
        tone="teal"
        title="اتصال دیتابیس Supabase و خروجی آماده .env برای Render"
        description="کلیدهای فعلی هرگز نمایش داده نمی‌شوند. می‌توانید اتصال جدید را آزمایش کنید، به‌صورت لحظه‌ای روی سرور اعمال کنید، یا خروجی .env را برای Render کپی کنید."
      >
        <div className="mb-4 grid grid-cols-1 gap-3 md:grid-cols-3">
          <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-950">
            <p className="text-[11px] text-slate-500">SUPABASE_URL فعال</p>
            <p className="ltr-inline mt-1 break-all text-left font-mono text-xs text-slate-800 dark:text-slate-100">
              {settings.supabaseUrl || 'تنظیم نشده'}
            </p>
          </div>
          <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-950">
            <p className="text-[11px] text-slate-500">SUPABASE_ANON_KEY</p>
            <p className="mt-1 flex items-center gap-1.5 text-xs font-medium">
              {settings.supabaseAnonKeyConfigured ? (
                <>
                  <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                  <span className="text-emerald-700 dark:text-emerald-400">تنظیم شده</span>
                </>
              ) : (
                <>
                  <AlertTriangle className="h-3.5 w-3.5 text-amber-600" />
                  <span className="text-amber-700 dark:text-amber-400">تنظیم نشده</span>
                </>
              )}
            </p>
          </div>
          <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-950">
            <p className="text-[11px] text-slate-500">SUPABASE_SERVICE_ROLE_KEY</p>
            <p className="mt-1 flex items-center gap-1.5 text-xs font-medium">
              {settings.supabaseServiceRoleKeyConfigured ? (
                <>
                  <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                  <span className="text-emerald-700 dark:text-emerald-400">تنظیم شده</span>
                </>
              ) : (
                <>
                  <AlertTriangle className="h-3.5 w-3.5 text-amber-600" />
                  <span className="text-amber-700 dark:text-amber-400">تنظیم نشده</span>
                </>
              )}
            </p>
          </div>
        </div>

        <div className="space-y-4">
          <Field label="SUPABASE_URL جدید" hint="باید با https:// شروع شود.">
            <input
              className={`${inputClass} ltr-inline text-left`}
              value={newSupabaseUrl}
              onChange={(e) => setNewSupabaseUrl(e.target.value)}
              placeholder="https://xxxx.supabase.co"
            />
          </Field>
          <Field label="SUPABASE_ANON_KEY جدید">
            <input
              type="password"
              autoComplete="off"
              className={`${inputClass} ltr-inline text-left`}
              value={newAnonKey}
              onChange={(e) => setNewAnonKey(e.target.value)}
            />
          </Field>
          <Field label="SUPABASE_SERVICE_ROLE_KEY جدید">
            <input
              type="password"
              autoComplete="off"
              className={`${inputClass} ltr-inline text-left`}
              value={newServiceRoleKey}
              onChange={(e) => setNewServiceRoleKey(e.target.value)}
            />
          </Field>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => void handleTestDb()}
              disabled={testingDb}
              className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-60 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200"
            >
              {testingDb ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Server className="h-3.5 w-3.5" />}
              <span>تست اتصال دیتابیس جدید</span>
            </button>
            <button
              type="button"
              onClick={() => void handleApplyDb()}
              disabled={applyingDb}
              className="inline-flex items-center gap-2 rounded-lg bg-teal-700 px-4 py-2 text-xs font-medium text-white hover:bg-teal-800 disabled:opacity-60"
            >
              {applyingDb ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Database className="h-3.5 w-3.5" />}
              <span>اعمال لحظه‌ای روی سرور</span>
            </button>
            <button
              type="button"
              onClick={() => void handleCopyEnv()}
              className="inline-flex items-center gap-2 rounded-lg border border-teal-200 bg-teal-50 px-4 py-2 text-xs font-medium text-teal-800 hover:bg-teal-100 dark:border-teal-900 dark:bg-teal-950/40 dark:text-teal-200"
            >
              <Copy className="h-3.5 w-3.5" />
              <span>{copiedEnv ? 'کپی شد' : 'کپی خروجی .env برای Render'}</span>
            </button>
          </div>
        </div>

        {dbProbe ? (
          <div
            className={`mt-4 rounded-lg border p-4 text-xs leading-relaxed ${
              dbProbe.ok
                ? 'border-emerald-200 bg-emerald-50/70 text-emerald-900 dark:border-emerald-900/50 dark:bg-emerald-950/30 dark:text-emerald-200'
                : 'border-amber-200 bg-amber-50/80 text-amber-900 dark:border-amber-900/50 dark:bg-amber-950/30 dark:text-amber-200'
            }`}
          >
            <p className="font-semibold">{dbProbe.summary}</p>
            <ul className="mt-2 list-disc space-y-1 pr-4">
              {dbProbe.details.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
          </div>
        ) : null}

        <div className="mt-4 rounded-lg border border-slate-200 bg-slate-50 p-4 dark:border-slate-800 dark:bg-slate-950">
          <p className="text-xs font-medium text-slate-700 dark:text-slate-200">پیش‌نمایش خروجی .env</p>
          <pre className="ltr-inline mt-2 max-w-full overflow-x-auto whitespace-pre-wrap break-all text-left font-mono text-[11px] leading-6 text-slate-700 dark:text-slate-300">
            {envBlock}
          </pre>
        </div>

        <div className="mt-4 rounded-lg border border-amber-200 bg-amber-50/80 p-4 text-xs leading-relaxed text-amber-900 dark:border-amber-900/50 dark:bg-amber-950/30 dark:text-amber-200">
          دیسک سرویس Render موقتی است. «اعمال لحظه‌ای» فقط تا وقتی همین فرایند سرور زنده است باقی می‌ماند. اگر سرویس
          ری‌استارت شود، سرور دوباره از Environment Variables خود Render می‌خواند. برای ماندگار شدن اتصال جدید، خروجی
          <span className="ltr-inline font-mono"> .env </span>
          را کپی کنید و در داشبورد Render در بخش Environment Variables ذخیره کنید. کلیدهایی که مرورگر در اختیار ندارد با مقدار جایگزین امن پر
          می‌شوند و باید قبل از ذخیره با مقدار واقعی عوض شوند.
        </div>
      </Card>
    </div>
  );
}
