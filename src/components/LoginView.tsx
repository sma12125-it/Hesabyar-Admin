import { useState, type FormEvent } from 'react';
import {
  Eye,
  EyeOff,
  Loader2,
  Lock,
  Moon,
  RefreshCw,
  ShieldCheck,
  Sun,
  AlertTriangle,
} from 'lucide-react';
import { BrandMark } from './BrandMark';
import { BackendUrlSettings } from './BackendUrlSettings';
import { apiRequest, ApiError } from '../lib/api';
import type {
  AdminFactor,
  AdminUserSession,
  AuthConfigStatus,
  SessionTokens,
} from '../types/admin';

interface LoginViewProps {
  configStatus: AuthConfigStatus | null;
  checkingStatus?: boolean;
  staticHostError?: string | null;
  connectionError?: string | null;
  onRetryStatus?: () => void;
  onApiBaseUrlChanged?: () => void;
  expiredMessage?: string | null;
  isDark: boolean;
  onToggleTheme: () => void;
  onSuccess: (session: SessionTokens, user: AdminUserSession) => void;
}

export function LoginView({
  configStatus,
  checkingStatus = false,
  staticHostError,
  connectionError,
  onRetryStatus,
  onApiBaseUrlChanged,
  expiredMessage,
  isDark,
  onToggleTheme,
  onSuccess,
}: LoginViewProps) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [optionalTotp, setOptionalTotp] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(expiredMessage || null);
  const [serverUrlOpen, setServerUrlOpen] = useState(false);

  // MFA challenge step
  const [mfaPending, setMfaPending] = useState<{
    accessToken: string;
    refreshToken: string;
    factors: AdminFactor[];
  } | null>(null);
  const [mfaCode, setMfaCode] = useState('');

  const handleLogin = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const res = await apiRequest<{
        mfaRequired: boolean;
        session?: SessionTokens;
        user?: AdminUserSession;
        pendingSession?: { accessToken: string; refreshToken: string };
        factors?: AdminFactor[];
      }>('/api/auth/login', {
        method: 'POST',
        auth: false,
        body: JSON.stringify({
          email: email.trim(),
          password,
          totpCode: optionalTotp.trim() || undefined,
        }),
      });

      if (res.mfaRequired && res.pendingSession && res.factors?.length) {
        setMfaPending({
          accessToken: res.pendingSession.accessToken,
          refreshToken: res.pendingSession.refreshToken,
          factors: res.factors,
        });
        setMfaCode('');
        return;
      }

      if (res.session && res.user) {
        onSuccess(res.session, res.user);
      } else {
        setError('پاسخ سرور احراز هویت ناقص بود.');
      }
    } catch (err) {
      setError(
        err instanceof ApiError ? err.message : 'ورود با خطا مواجه شد. لطفاً دوباره تلاش کنید.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleVerifyMfa = async (e: FormEvent) => {
    e.preventDefault();
    if (!mfaPending?.factors[0]) return;
    setError(null);
    setSubmitting(true);
    try {
      const res = await apiRequest<{
        session: SessionTokens;
        user: AdminUserSession;
      }>('/api/auth/mfa/verify', {
        method: 'POST',
        auth: false,
        body: JSON.stringify({
          accessToken: mfaPending.accessToken,
          refreshToken: mfaPending.refreshToken,
          factorId: mfaPending.factors[0].id,
          code: mfaCode.trim(),
        }),
      });
      onSuccess(res.session, res.user);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'تأیید کد ۶ رقمی ناموفق بود.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="flex min-h-dvh max-w-full flex-col overflow-x-clip bg-transparent">
      <div className="hy-brand-bar h-1 w-full" />
      <header className="safe-pt flex items-center justify-between gap-3 px-4 py-4 sm:px-6">
        <div className="flex min-w-0 items-center gap-2.5">
          <BrandMark className="h-8 w-8 shrink-0" />
          <span className="truncate text-sm font-semibold text-slate-900 dark:text-slate-100">
            پنل مدیریت حساب‌یار
          </span>
        </div>
        <button
          type="button"
          onClick={onToggleTheme}
          className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-slate-100"
          aria-label={isDark ? 'تغییر به حالت روشن' : 'تغییر به حالت تاریک'}
        >
          {isDark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
        </button>
      </header>

      <main className="safe-pb flex flex-1 items-center justify-center px-4 py-8 sm:py-10">
        <div className="w-full min-w-0 max-w-md overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-lg shadow-indigo-500/5 dark:border-slate-800 dark:bg-slate-900">
          <div className="hy-brand-bar h-1.5 w-full" />
          <div className="p-5 sm:p-7">
          <div className="mb-6">
            <h1 className="text-xl font-bold text-slate-900 dark:text-slate-100">
              {mfaPending ? 'تأیید ورود دومرحله‌ای' : 'ورود به پنل مدیریت'}
            </h1>
            <p className="mt-1.5 text-sm leading-relaxed text-slate-600 dark:text-slate-400">
              {mfaPending
                ? 'کد ۶ رقمی نمایش‌داده‌شده در برنامه Authenticator خود را وارد کنید.'
                : 'برای مدیریت کاربران و عملیات پشتیبانی، با حساب مجاز Supabase وارد شوید.'}
            </p>
          </div>

          {checkingStatus && !configStatus && !staticHostError && !connectionError && (
            <div className="mb-5 flex items-center gap-2.5 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs text-slate-600 dark:border-slate-800 dark:bg-slate-950/60 dark:text-slate-300">
              <Loader2 className="h-4 w-4 shrink-0 animate-spin text-teal-700 dark:text-teal-400" />
              <span>در حال بررسی وضعیت اتصال به سرور...</span>
            </div>
          )}

          {connectionError && (
            <div className="mb-5 rounded-xl border border-rose-200 bg-rose-50/80 p-4 text-xs leading-relaxed text-rose-800 dark:border-rose-900/60 dark:bg-rose-950/30 dark:text-rose-200">
              <div className="flex items-center gap-2 font-semibold">
                <AlertTriangle className="h-4 w-4 shrink-0" />
                <span>خطا در برقراری ارتباط با سرور</span>
              </div>
              <p className="mt-1.5">{connectionError}</p>
              {onRetryStatus && (
                <button
                  type="button"
                  disabled={checkingStatus}
                  onClick={onRetryStatus}
                  className="mt-3 inline-flex items-center gap-1.5 rounded-lg border border-rose-300 bg-white px-3 py-1.5 text-xs font-medium text-rose-700 transition-colors hover:bg-rose-100 disabled:opacity-50 dark:border-rose-800 dark:bg-slate-900 dark:text-rose-300 dark:hover:bg-rose-950/50"
                >
                  <RefreshCw className={`h-3.5 w-3.5 ${checkingStatus ? 'animate-spin' : ''}`} />
                  <span>بررسی مجدد اتصال</span>
                </button>
              )}
              <div className="mt-3 rounded-lg border border-rose-200 bg-white/80 p-3 dark:border-rose-900/50 dark:bg-slate-950/40">
                <p className="mb-2 text-[11px] font-medium text-rose-800 dark:text-rose-200">
                  اگر آدرس سرور Render تغییر کرده، لینک را اینجا وارد کنید تا بدون قفل شدن وارد شوید.
                </p>
                <BackendUrlSettings
                  variant="compact"
                  saveLabel="تست و ذخیره"
                  onApplied={() => {
                    setError(null);
                    onApiBaseUrlChanged?.();
                  }}
                />
              </div>
            </div>
          )}

          {staticHostError && (
            <div className="mb-5 rounded-xl border border-amber-200 bg-amber-50/80 p-4 text-xs leading-relaxed text-amber-900 dark:border-amber-900/60 dark:bg-amber-950/30 dark:text-amber-200">
              <div className="flex items-center gap-2 font-semibold">
                <AlertTriangle className="h-4 w-4 shrink-0" />
                <span>اتصال به سرور بک‌اند تنظیم نشده است</span>
              </div>
              <p className="mt-1.5 text-amber-800 dark:text-amber-300/90">{staticHostError}</p>
              <p className="mt-2 text-[11px] text-amber-800/90 dark:text-amber-300/80">
                برای حفظ امنیت، کلید <span className="ltr-inline font-mono">SUPABASE_SERVICE_ROLE_KEY</span> و رمز SMTP هرگز نباید در GitHub Pages قرار بگیرند. آدرس عمومی سرور Express را همین‌جا وارد کنید؛ نیازی به ساخت دوباره GitHub Pages نیست.
              </p>
              {onRetryStatus && (
                <button
                  type="button"
                  disabled={checkingStatus}
                  onClick={onRetryStatus}
                  className="mt-3 inline-flex items-center gap-1.5 rounded-lg border border-amber-300 bg-white px-3 py-1.5 text-xs font-medium text-amber-800 transition-colors hover:bg-amber-100 disabled:opacity-50 dark:border-amber-800 dark:bg-slate-900 dark:text-amber-200"
                >
                  <RefreshCw className={`h-3.5 w-3.5 ${checkingStatus ? 'animate-spin' : ''}`} />
                  <span>بررسی مجدد</span>
                </button>
              )}
              <div className="mt-3 rounded-lg border border-amber-200 bg-white/80 p-3 dark:border-amber-900/50 dark:bg-slate-950/40">
                <BackendUrlSettings
                  variant="compact"
                  saveLabel="تست و ذخیره"
                  onApplied={() => {
                    setError(null);
                    onApiBaseUrlChanged?.();
                  }}
                />
              </div>
            </div>
          )}

          {configStatus && !configStatus.configured && (
            <div className="mb-5 rounded-xl border border-amber-200 bg-amber-50/80 p-4 text-xs leading-relaxed text-amber-900 dark:border-amber-900/60 dark:bg-amber-950/30 dark:text-amber-200">
              <div className="flex items-center gap-2 font-semibold">
                <AlertTriangle className="h-4 w-4 shrink-0" />
                <span>اتصال سرور به Supabase هنوز پیکربندی نشده است</span>
              </div>
              <p className="mt-1.5 text-amber-800 dark:text-amber-300/90">
                متغیرهای محیطی زیر باید فقط در تنظیمات سرور (یا فایل <span className="ltr-inline font-mono">.env</span>) تعریف شوند:
              </p>
              <ul className="mt-2 space-y-1 font-mono text-[11px] ltr-inline text-left text-amber-900 dark:text-amber-200">
                {configStatus.missingVars.map((name) => (
                  <li key={name}>• {name}</li>
                ))}
              </ul>
              {onRetryStatus && (
                <button
                  type="button"
                  disabled={checkingStatus}
                  onClick={onRetryStatus}
                  className="mt-3 inline-flex items-center gap-1.5 rounded-lg border border-amber-300 bg-white px-3 py-1.5 text-xs font-medium text-amber-800 transition-colors hover:bg-amber-100 disabled:opacity-50 dark:border-amber-800 dark:bg-slate-900 dark:text-amber-200"
                >
                  <RefreshCw className={`h-3.5 w-3.5 ${checkingStatus ? 'animate-spin' : ''}`} />
                  <span>بررسی مجدد اتصال</span>
                </button>
              )}
            </div>
          )}

          {error && (
            <div
              role="alert"
              className="mb-5 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs leading-relaxed text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-300"
            >
              {error}
            </div>
          )}

          {!mfaPending ? (
            <form onSubmit={handleLogin} className="space-y-4">
              <div>
                <label
                  htmlFor="admin-email"
                  className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-slate-300"
                >
                  ایمیل مدیر
                </label>
                <input
                  id="admin-email"
                  type="email"
                  dir="ltr"
                  required
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="name@example.com"
                  className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-left font-mono text-slate-900 outline-none transition-colors focus:border-teal-600 focus:ring-2 focus:ring-teal-600/20 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                />
              </div>

              <div>
                <label
                  htmlFor="admin-password"
                  className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-slate-300"
                >
                  رمز عبور
                </label>
                <div className="relative">
                  <input
                    id="admin-password"
                    type={showPassword ? 'text' : 'password'}
                    dir="ltr"
                    required
                    autoComplete="current-password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                    className="w-full rounded-lg border border-slate-300 bg-white py-2.5 pl-10 pr-3.5 text-left font-mono text-slate-900 outline-none transition-colors focus:border-teal-600 focus:ring-2 focus:ring-teal-600/20 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    className="absolute inset-y-0 left-0 flex items-center px-3 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                    aria-label={showPassword ? 'مخفی کردن رمز عبور' : 'نمایش رمز عبور'}
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>

              <div>
                <label
                  htmlFor="admin-totp-opt"
                  className="mb-1.5 flex items-center justify-between text-xs font-medium text-slate-700 dark:text-slate-300"
                >
                  <span>کد ۶ رقمی Authenticator (در صورت فعال بودن)</span>
                  <span className="text-[11px] font-normal text-slate-400">اختیاری</span>
                </label>
                <input
                  id="admin-totp-opt"
                  type="text"
                  inputMode="numeric"
                  dir="ltr"
                  maxLength={6}
                  pattern="\d{6}"
                  autoComplete="one-time-code"
                  value={optionalTotp}
                  onChange={(e) => setOptionalTotp(e.target.value.replace(/\D/g, '').slice(0, 6))}
                  placeholder="000000"
                  className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-center font-mono text-base tracking-[0.35em] text-slate-900 outline-none transition-colors focus:border-teal-600 focus:ring-2 focus:ring-teal-600/20 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                />
              </div>

              <button
                type="submit"
                disabled={
                  submitting ||
                  checkingStatus ||
                  Boolean(staticHostError) ||
                  Boolean(connectionError) ||
                  (configStatus !== null && !configStatus.configured)
                }
                className="mt-2 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-l from-teal-600 to-indigo-600 px-4 py-2.5 text-sm font-semibold text-white transition-opacity hover:opacity-95 disabled:cursor-not-allowed disabled:opacity-45"
              >
                {submitting ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Lock className="h-4 w-4" />
                )}
                <span>ورود به پنل</span>
              </button>
            </form>
          ) : (
            <form onSubmit={handleVerifyMfa} className="space-y-4">
              <div>
                <label
                  htmlFor="mfa-verify-code"
                  className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-slate-300"
                >
                  کد تأیید ۶ رقمی ({mfaPending.factors[0]?.friendlyName || 'Authenticator'})
                </label>
                <input
                  id="mfa-verify-code"
                  type="text"
                  inputMode="numeric"
                  dir="ltr"
                  autoFocus
                  required
                  maxLength={6}
                  autoComplete="one-time-code"
                  value={mfaCode}
                  onChange={(e) => setMfaCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                  placeholder="000000"
                  className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-3 text-center font-mono text-xl tracking-[0.4em] text-slate-900 outline-none transition-colors focus:border-teal-600 focus:ring-2 focus:ring-teal-600/20 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                />
              </div>

              <div className="flex items-center gap-2.5">
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => {
                    setMfaPending(null);
                    setError(null);
                  }}
                  className="rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700 whitespace-nowrap"
                >
                  بازگشت
                </button>
                <button
                  type="submit"
                  disabled={submitting || mfaCode.length !== 6}
                  className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl bg-gradient-to-l from-teal-600 to-indigo-600 px-4 py-2.5 text-sm font-semibold text-white transition-opacity hover:opacity-95 disabled:cursor-not-allowed disabled:opacity-45 whitespace-nowrap"
                >
                  {submitting ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <ShieldCheck className="h-4 w-4" />
                  )}
                  <span>تأیید و ورود</span>
                </button>
              </div>
            </form>
          )}

          {!connectionError && !staticHostError ? (
            <div className="mt-5 border-t border-slate-200 pt-4 dark:border-slate-800">
              <button
                type="button"
                onClick={() => setServerUrlOpen((open) => !open)}
                className="text-[11px] font-medium text-slate-500 underline-offset-2 hover:text-slate-700 hover:underline dark:text-slate-400 dark:hover:text-slate-200"
              >
                {serverUrlOpen ? 'بستن تنظیم آدرس سرور' : 'تنظیم آدرس سرور'}
              </button>
              {serverUrlOpen ? (
                <div className="mt-3 rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-950/60">
                  <BackendUrlSettings
                    variant="compact"
                    saveLabel="تست و ذخیره"
                    onApplied={() => {
                      setError(null);
                      onApiBaseUrlChanged?.();
                    }}
                  />
                </div>
              ) : null}
            </div>
          ) : null}

          <p className="mt-6 border-t border-slate-200 pt-4 text-center text-[11px] leading-relaxed text-slate-500 dark:border-slate-800 dark:text-slate-400">
            تمامی درخواست‌ها در سمت سرور اعتبارسنجی می‌شوند و نشست‌ها فقط در حافظه موقت مرورگر نگهداری می‌گردند.
          </p>
          </div>
        </div>
      </main>
    </div>
  );
}
