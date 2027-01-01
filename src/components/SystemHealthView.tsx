import { useCallback, useEffect, useState } from 'react';
import { CheckCircle2, RefreshCw, XCircle, AlertTriangle } from 'lucide-react';
import { apiRequest, ApiError } from '../lib/api';
import { formatFaDateTime, formatFaNumber } from '../lib/format';
import type { SystemHealthResponse } from '../types/admin';

export function SystemHealthView() {
  const [data, setData] = useState<SystemHealthResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await apiRequest<SystemHealthResponse>('/api/admin/system-health');
      setData(res);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'خطا در بررسی وضعیت سیستم');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  if (loading) {
    return (
      <div className="space-y-4">
        <div className="h-32 animate-pulse rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900" />
        <div className="h-64 animate-pulse rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900" />
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="rounded-xl border border-rose-200 bg-rose-50/70 p-6 text-center dark:border-rose-900/60 dark:bg-rose-950/30">
        <p className="text-sm text-rose-800 dark:text-rose-200">
          {error || 'بررسی وضعیت سیستم ناموفق بود.'}
        </p>
        <button
          type="button"
          onClick={load}
          className="mt-4 inline-flex items-center gap-2 rounded-lg bg-rose-600 px-4 py-2 text-xs font-medium text-white hover:bg-rose-700"
        >
          <RefreshCw className="h-3.5 w-3.5" />
          <span>بررسی مجدد</span>
        </button>
      </div>
    );
  }

  return (
    <div className="min-w-0 space-y-4 sm:space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-lg font-bold text-slate-900 sm:text-xl dark:text-slate-100">
            وضعیت سیستم و اتصالات
          </h1>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            نمای فقط‌خواندنی از سلامت اتصال سرور به Supabase Auth، جداول دیتابیس و SMTP (بدون نمایش هیچ کلید یا رمزی) · آخرین بررسی:{' '}
            <span className="tabular-nums">{formatFaDateTime(data.checkedAt)}</span>
          </p>
        </div>
        <button
          type="button"
          onClick={load}
          className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200"
        >
          <RefreshCw className="h-3.5 w-3.5" />
          <span>بررسی مجدد</span>
        </button>
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 sm:gap-4 lg:grid-cols-3">
        <div className="min-w-0 rounded-xl border border-slate-200 bg-white p-4 sm:p-5 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Supabase Auth
            </span>
            {data.auth.connected ? (
              <CheckCircle2 className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
            ) : (
              <XCircle className="h-4 w-4 text-rose-600 dark:text-rose-400" />
            )}
          </div>
          <p
            className={`mt-2 text-base font-bold ${
              data.auth.connected
                ? 'text-emerald-700 dark:text-emerald-400'
                : 'text-rose-600 dark:text-rose-400'
            }`}
          >
            {data.auth.connected ? 'متصل' : 'قطع / خطا'}
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            {data.auth.connected
              ? `تعداد مدیران مجاز: ${formatFaNumber(data.environment.allowedEmailsCount)} ایمیل`
              : data.auth.error || 'عدم دسترسی'}
          </p>
        </div>

        <div className="min-w-0 rounded-xl border border-slate-200 bg-white p-4 sm:p-5 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
              کلیدهای سمت سرور Supabase
            </span>
            {data.environment.supabaseConfigured ? (
              <CheckCircle2 className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
            ) : (
              <XCircle className="h-4 w-4 text-rose-600 dark:text-rose-400" />
            )}
          </div>
          <p
            className={`mt-2 text-base font-bold ${
              data.environment.supabaseConfigured
                ? 'text-emerald-700 dark:text-emerald-400'
                : 'text-rose-600 dark:text-rose-400'
            }`}
          >
            {data.environment.supabaseConfigured ? 'تنظیم شده' : 'ناقص'}
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            {data.environment.supabaseConfigured
              ? 'فقط در محیط امن سرور نگهداری می‌شوند'
              : `متغیرهای ناموجود: ${data.environment.missingSupabaseVars.join('، ')}`}
          </p>
        </div>

        <div className="min-w-0 rounded-xl border border-slate-200 bg-white p-4 sm:col-span-2 sm:p-5 lg:col-span-1 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
              سرویس ایمیل پشتیبانی (SMTP)
            </span>
            {data.environment.smtpConfigured ? (
              <CheckCircle2 className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
            ) : (
              <AlertTriangle className="h-4 w-4 text-amber-600 dark:text-amber-400" />
            )}
          </div>
          <p
            className={`mt-2 text-base font-bold ${
              data.environment.smtpConfigured
                ? 'text-emerald-700 dark:text-emerald-400'
                : 'text-amber-700 dark:text-amber-400'
            }`}
          >
            {data.environment.smtpConfigured ? 'متصل / تنظیم‌شده' : 'تنظیم‌نشده (اختیاری)'}
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            {data.environment.smtpConfigured
              ? 'ارسال ایمیل فارسی برندشده فعال است'
              : 'در صورت نبود SMTP، لینک بازیابی از طریق Supabase Auth ارسال می‌شود'}
          </p>
        </div>
      </div>

      <section className="overflow-hidden rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
        <div className="border-b border-slate-200 px-5 py-4 dark:border-slate-800">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            وضعیت جداول دیتابیس Supabase
          </h2>
        </div>
        <div className="max-w-full overflow-x-auto">
          <table className="w-full min-w-[600px] border-collapse text-right text-xs">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/80 font-semibold text-slate-600 dark:border-slate-800 dark:bg-slate-950/50 dark:text-slate-300">
                <th className="px-5 py-3">نام جدول</th>
                <th className="px-5 py-3">وضعیت</th>
                <th className="px-5 py-3">تعداد رکورد</th>
                <th className="px-5 py-3">توضیحات</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
              {data.tables.length === 0 ? (
                <tr>
                  <td colSpan={4} className="px-5 py-10 text-center text-slate-500">
                    برای بررسی جداول ابتدا باید اتصال Supabase برقرار شود.
                  </td>
                </tr>
              ) : (
                data.tables.map((t) => (
                  <tr key={t.name}>
                    <td className="px-5 py-3 font-mono text-slate-900 dark:text-slate-100 ltr-inline text-right">
                      public.{t.name}
                    </td>
                    <td className="px-5 py-3">
                      {t.accessible ? (
                        <span className="inline-flex items-center gap-1.5 font-medium text-emerald-700 dark:text-emerald-400">
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          <span>متصل</span>
                        </span>
                      ) : !t.exists ? (
                        <span className="inline-flex items-center gap-1.5 font-medium text-amber-700 dark:text-amber-400">
                          <AlertTriangle className="h-3.5 w-3.5" />
                          <span>ایجاد نشده</span>
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1.5 font-medium text-rose-600 dark:text-rose-400">
                          <XCircle className="h-3.5 w-3.5" />
                          <span>خطا</span>
                        </span>
                      )}
                    </td>
                    <td className="px-5 py-3 tabular-nums text-slate-700 dark:text-slate-300">
                      {t.rowCount === null ? '—' : formatFaNumber(t.rowCount)}
                    </td>
                    <td className="px-5 py-3 text-slate-500 dark:text-slate-400">
                      {t.error ||
                        (t.name === 'admin_audit_logs'
                          ? 'ثبت گزارش اقدامات ادمین (RLS فعال)'
                          : t.name === 'admin_settings'
                            ? 'تنظیمات زمان اجرای پنل (RLS فعال)'
                            : 'دسترس‌پذیر از طریق Service Role')}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
