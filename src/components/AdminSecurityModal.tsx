import { useEffect, useState } from 'react';
import { Copy, Check, Loader2, ShieldCheck, ShieldOff, X } from 'lucide-react';
import { apiRequest, ApiError, getSessionTokens, setSessionTokens } from '../lib/api';
import { useToast } from './ui/Toast';
import type { AdminFactor, SessionTokens } from '../types/admin';

interface AdminSecurityModalProps {
  open: boolean;
  adminEmail: string;
  onClose: () => void;
  onUpdated: () => void;
}

export function AdminSecurityModal({
  open,
  adminEmail,
  onClose,
  onUpdated,
}: AdminSecurityModalProps) {
  const { pushToast } = useToast();
  const [loading, setLoading] = useState(false);
  const [factors, setFactors] = useState<AdminFactor[]>([]);
  const [aal, setAal] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Enrollment state
  const [enrollData, setEnrollData] = useState<{
    factorId: string;
    qrCode: string | null;
    secret: string;
  } | null>(null);
  const [verifyCode, setVerifyCode] = useState('');
  const [copiedSecret, setCopiedSecret] = useState(false);

  // Unenroll state
  const [unenrollTarget, setUnenrollTarget] = useState<AdminFactor | null>(null);
  const [unenrollReason, setUnenrollReason] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const loadFactors = async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await apiRequest<{
        user: { aal: string | null; factors?: AdminFactor[] };
      }>('/api/auth/me');
      setAal(data.user.aal);
      setFactors(data.user.factors || []);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'خطا در دریافت وضعیت امنیتی');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (open) {
      setEnrollData(null);
      setVerifyCode('');
      setUnenrollTarget(null);
      setUnenrollReason('');
      loadFactors();
    }
  }, [open]);

  if (!open) return null;

  const startEnroll = async () => {
    const tokens = getSessionTokens();
    if (!tokens) return;
    setSubmitting(true);
    setError(null);
    try {
      const data = await apiRequest<{
        factorId: string;
        qrCode: string | null;
        secret: string;
      }>('/api/auth/mfa/enroll', {
        method: 'POST',
        body: JSON.stringify({
          refreshToken: tokens.refreshToken,
          friendlyName: 'HesabYar Admin Authenticator',
        }),
      });
      setEnrollData(data);
      setVerifyCode('');
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'شروع فعال‌سازی MFA ناموفق بود.');
    } finally {
      setSubmitting(false);
    }
  };

  const confirmEnroll = async () => {
    const tokens = getSessionTokens();
    if (!tokens || !enrollData) return;
    setSubmitting(true);
    setError(null);
    try {
      const res = await apiRequest<{ ok: boolean; session: SessionTokens | null }>(
        '/api/auth/mfa/confirm-enroll',
        {
          method: 'POST',
          body: JSON.stringify({
            factorId: enrollData.factorId,
            code: verifyCode.trim(),
            refreshToken: tokens.refreshToken,
          }),
        }
      );
      if (res.session) setSessionTokens(res.session);
      pushToast({
        tone: 'success',
        title: 'ورود دومرحله‌ای فعال شد',
        description: 'از این پس هنگام ورود به پنل، کد ۶ رقمی TOTP درخواست می‌شود.',
      });
      setEnrollData(null);
      setVerifyCode('');
      await loadFactors();
      onUpdated();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'کد واردشده نادرست است.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleUnenroll = async () => {
    const tokens = getSessionTokens();
    if (!tokens || !unenrollTarget) return;
    setSubmitting(true);
    setError(null);
    try {
      await apiRequest('/api/auth/mfa/unenroll', {
        method: 'POST',
        body: JSON.stringify({
          factorId: unenrollTarget.id,
          refreshToken: tokens.refreshToken,
          reason: unenrollReason.trim(),
        }),
      });
      pushToast({
        tone: 'info',
        title: 'ورود دومرحله‌ای غیرفعال شد',
        description: 'تغییر با موفقیت ثبت گردید.',
      });
      setUnenrollTarget(null);
      setUnenrollReason('');
      await loadFactors();
      onUpdated();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'غیرفعال‌سازی MFA ناموفق بود.');
    } finally {
      setSubmitting(false);
    }
  };

  const verifiedFactors = factors.filter((f) => f.status === 'verified');

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/55 p-0 backdrop-blur-[2px] sm:items-center sm:p-4"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget && !submitting) onClose();
      }}
    >
      <div className="safe-pb max-h-[92dvh] w-full max-w-lg overflow-y-auto rounded-t-2xl border border-slate-200 bg-white shadow-2xl sm:rounded-2xl dark:border-slate-800 dark:bg-slate-900">
        <div className="flex items-start justify-between gap-4 border-b border-slate-200 px-4 py-4 sm:px-6 dark:border-slate-800">
          <div className="min-w-0">
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              امنیت حساب ادمین و ورود دومرحله‌ای (TOTP)
            </h2>
            <p className="mt-1 truncate font-mono text-xs text-slate-500 dark:text-slate-400 ltr-inline text-right">
              {adminEmail}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
            aria-label="بستن"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-4 px-4 py-5 sm:px-6">
          {error && (
            <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-300">
              {error}
            </div>
          )}

          {loading ? (
            <div className="flex items-center justify-center gap-2 py-8 text-sm text-slate-500">
              <Loader2 className="h-4 w-4 animate-spin" />
              <span>در حال دریافت وضعیت امنیتی...</span>
            </div>
          ) : enrollData ? (
            <div className="space-y-4">
              <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                بارکد زیر را در برنامه Authenticator (مانند Google Authenticator یا Authy) اسکن کنید و سپس کد ۶ رقمی تولیدشده را وارد نمایید.
              </p>

              {enrollData.qrCode && (
                <div className="flex justify-center rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-700">
                  <img
                    src={enrollData.qrCode}
                    alt="بارکد تنظیم ورود دومرحله‌ای"
                    referrerPolicy="no-referrer"
                    className="h-44 w-44"
                  />
                </div>
              )}

              <div>
                <span className="mb-1 block text-[11px] text-slate-500 dark:text-slate-400">
                  کلید دستی (در صورت عدم امکان اسکن):
                </span>
                <div className="flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 dark:border-slate-700 dark:bg-slate-950">
                  <code className="flex-1 break-all font-mono text-xs text-slate-800 dark:text-slate-200 ltr-inline text-left">
                    {enrollData.secret}
                  </code>
                  <button
                    type="button"
                    onClick={async () => {
                      await navigator.clipboard.writeText(enrollData.secret);
                      setCopiedSecret(true);
                      setTimeout(() => setCopiedSecret(false), 1800);
                    }}
                    className="shrink-0 rounded-md p-1.5 text-slate-500 hover:bg-slate-200 hover:text-slate-800 dark:hover:bg-slate-800 dark:hover:text-slate-100"
                    aria-label="کپی کلید"
                  >
                    {copiedSecret ? <Check className="h-4 w-4 text-emerald-600" /> : <Copy className="h-4 w-4" />}
                  </button>
                </div>
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-slate-300">
                  کد ۶ رقمی تأیید
                </label>
                <input
                  type="text"
                  inputMode="numeric"
                  dir="ltr"
                  maxLength={6}
                  value={verifyCode}
                  onChange={(e) => setVerifyCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                  placeholder="000000"
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-center font-mono tracking-[0.4em] text-slate-900 outline-none focus:border-teal-600 focus:ring-2 focus:ring-teal-600/20 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => setEnrollData(null)}
                  className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                >
                  انصراف
                </button>
                <button
                  type="button"
                  disabled={submitting || verifyCode.length !== 6}
                  onClick={confirmEnroll}
                  className="inline-flex items-center gap-2 rounded-lg bg-teal-700 px-4 py-2 text-xs font-medium text-white hover:bg-teal-800 disabled:opacity-50 dark:bg-teal-600"
                >
                  {submitting && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                  <span>تأیید و فعال‌سازی</span>
                </button>
              </div>
            </div>
          ) : unenrollTarget ? (
            <div className="space-y-4">
              <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                آیا مطمئن هستید می‌خواهید عامل{' '}
                <strong className="font-semibold text-slate-900 dark:text-slate-100">
                  {unenrollTarget.friendlyName}
                </strong>{' '}
                را غیرفعال کنید؟ این اقدام در گزارش ادمین ثبت می‌شود.
              </p>
              <textarea
                rows={3}
                value={unenrollReason}
                onChange={(e) => setUnenrollReason(e.target.value)}
                placeholder="دلیل غیرفعال‌سازی (مثال: انتقال به گوشی جدید)..."
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-slate-900 outline-none focus:border-teal-600 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              />
              <div className="flex items-center justify-end gap-2">
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => setUnenrollTarget(null)}
                  className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                >
                  انصراف
                </button>
                <button
                  type="button"
                  disabled={submitting || unenrollReason.trim().length < 3}
                  onClick={handleUnenroll}
                  className="inline-flex items-center gap-2 rounded-lg bg-rose-600 px-4 py-2 text-xs font-medium text-white hover:bg-rose-700 disabled:opacity-50"
                >
                  {submitting && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                  <span>غیرفعال‌سازی</span>
                </button>
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              <div className="flex items-center justify-between border-b border-slate-200 pb-3 text-xs dark:border-slate-800">
                <span className="text-slate-600 dark:text-slate-400">سطح اطمینان نشست فعلی</span>
                <span className="font-mono font-medium text-slate-900 dark:text-slate-100">
                  {aal === 'aal2' ? 'AAL2 · تأیید دومرحله‌ای' : 'AAL1 · رمز عبور'}
                </span>
              </div>

              {verifiedFactors.length > 0 ? (
                <div className="divide-y divide-slate-200 rounded-xl border border-slate-200 dark:divide-slate-800 dark:border-slate-800">
                  {verifiedFactors.map((f) => (
                    <div key={f.id} className="flex items-center justify-between gap-3 px-4 py-3">
                      <div className="flex items-center gap-2.5">
                        <ShieldCheck className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                        <div>
                          <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
                            {f.friendlyName}
                          </p>
                          <p className="text-[11px] text-emerald-700 dark:text-emerald-400">فعال</p>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => setUnenrollTarget(f)}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-rose-200 px-3 py-1.5 text-xs font-medium text-rose-700 hover:bg-rose-50 dark:border-rose-900/60 dark:text-rose-300 dark:hover:bg-rose-950/40"
                      >
                        <ShieldOff className="h-3.5 w-3.5" />
                        <span>حذف</span>
                      </button>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 text-xs leading-relaxed text-slate-600 dark:border-slate-800 dark:bg-slate-950/50 dark:text-slate-400">
                  ورود دومرحله‌ای (TOTP) برای حساب شما فعال نیست. برای امنیت بیشتر پنل مدیریت، توصیه می‌شود برنامه Authenticator را متصل کنید.
                </div>
              )}

              <div className="flex justify-end pt-2">
                <button
                  type="button"
                  disabled={submitting}
                  onClick={startEnroll}
                  className="inline-flex items-center gap-2 rounded-lg bg-teal-700 px-4 py-2 text-xs font-semibold text-white hover:bg-teal-800 disabled:opacity-50 dark:bg-teal-600 dark:hover:bg-teal-500"
                >
                  {submitting ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <ShieldCheck className="h-3.5 w-3.5" />
                  )}
                  <span>افزودن دستگاه Authenticator جدید</span>
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
