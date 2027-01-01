import { useCallback, useEffect, useState } from 'react';
import { CheckCircle2, RefreshCw, XCircle, AlertTriangle } from 'lucide-react';
import { ApiError, apiGetSwr, peekAdminCache } from '../lib/api';
import { formatFaDateTime, formatFaNumber } from '../lib/format';
import type { SystemHealthResponse } from '../types/admin';
import { PageHeader, RefreshButton } from './ui/PageHeader';
import { StatusPill } from './ui/UserAvatar';

export function SystemHealthView() {
  const [data, setData] = useState<SystemHealthResponse | null>(() =>
    peekAdminCache<SystemHealthResponse>('/api/admin/system-health')
  );
  const [loading, setLoading] = useState(() => !peekAdminCache('/api/admin/system-health'));
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async (fresh = false) => {
    setError(null);
    try {
      const res = await apiGetSwr<SystemHealthResponse>('/api/admin/system-health', {
        fresh,
        onCache: (cached) => {
          setData(cached);
          setLoading(false);
        },
      });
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

  if (loading && !data) {
    return (
      <div className="space-y-3">
        <div className="h-24 animate-pulse rounded-2xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900" />
        <div className="h-48 animate-pulse rounded-2xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900" />
      </div>
    );
  }

  if (!data) {
    return (
      <div className="rounded-2xl border border-rose-200 bg-rose-50/70 p-6 text-center dark:border-rose-900/60 dark:bg-rose-950/30">
        <p className="text-sm text-rose-800 dark:text-rose-200">
          {error || 'بررسی وضعیت سیستم ناموفق بود.'}
        </p>
        <button
          type="button"
          onClick={() => void load(true)}
          className="mt-4 inline-flex items-center gap-2 rounded-lg bg-rose-600 px-4 py-2 text-xs font-medium text-white hover:bg-rose-700"
        >
          <RefreshCw className="h-3.5 w-3.5" />
          <span>بررسی مجدد</span>
        </button>
      </div>
    );
  }

  const cards = [
    {
      label: 'Supabase Auth',
      ok: data.auth.connected,
      value: data.auth.connected ? 'متصل' : 'قطع / خطا',
      note: data.auth.connected
        ? `مدیران مجاز: ${formatFaNumber(data.environment.allowedEmailsCount)}`
        : data.auth.error || 'عدم دسترسی',
      tone: data.auth.connected ? 'emerald' : 'rose',
    },
    {
      label: 'کلیدهای سرور',
      ok: data.environment.supabaseConfigured,
      value: data.environment.supabaseConfigured ? 'تنظیم شده' : 'ناقص',
      note: data.environment.supabaseConfigured
        ? 'فقط در محیط امن سرور'
        : data.environment.missingSupabaseVars.join('، '),
      tone: data.environment.supabaseConfigured ? 'indigo' : 'rose',
    },
    {
      label: 'SMTP پشتیبانی',
      ok: data.environment.smtpConfigured,
      value: data.environment.smtpConfigured ? 'تنظیم‌شده' : 'اختیاری / خاموش',
      note: data.environment.smtpConfigured
        ? 'ایمیل فارسی برندشده فعال است'
        : 'بازیابی از طریق Supabase Auth',
      tone: data.environment.smtpConfigured ? 'amber' : 'amber',
    },
  ] as const;

  const toneClass = {
    emerald: 'from-emerald-500 to-teal-500 bg-emerald-50 text-emerald-800 dark:bg-emerald-950/30 dark:text-emerald-300',
    indigo: 'from-indigo-500 to-violet-500 bg-indigo-50 text-indigo-800 dark:bg-indigo-950/30 dark:text-indigo-300',
    amber: 'from-amber-500 to-orange-500 bg-amber-50 text-amber-800 dark:bg-amber-950/30 dark:text-amber-300',
    rose: 'from-rose-500 to-orange-500 bg-rose-50 text-rose-800 dark:bg-rose-950/30 dark:text-rose-300',
  };

  return (
    <div className="min-w-0 space-y-3">
      <PageHeader
        title="وضعیت سیستم"
        description={`آخرین بررسی: ${formatFaDateTime(data.checkedAt)}`}
        accent="emerald"
        actions={<RefreshButton onClick={() => void load(true)} label="بررسی مجدد" />}
      />

      <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
        {cards.map((card) => (
          <div
            key={card.label}
            className="min-w-0 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900"
          >
            <div className={`h-1 bg-gradient-to-l ${toneClass[card.tone].split(' ')[0]} ${toneClass[card.tone].split(' ')[1]}`} />
            <div className="p-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">{card.label}</span>
                {card.ok ? (
                  <CheckCircle2 className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                ) : card.tone === 'amber' ? (
                  <AlertTriangle className="h-4 w-4 text-amber-600 dark:text-amber-400" />
                ) : (
                  <XCircle className="h-4 w-4 text-rose-600 dark:text-rose-400" />
                )}
              </div>
              <p className="mt-1 text-sm font-bold text-slate-900 dark:text-slate-100">{card.value}</p>
              <p className="mt-0.5 truncate text-[11px] text-slate-500 dark:text-slate-400">{card.note}</p>
            </div>
          </div>
        ))}
      </div>

      <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <div className="border-b border-slate-200 px-3 py-2.5 dark:border-slate-800">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">جداول دیتابیس</h2>
        </div>
        {data.tables.length === 0 ? (
          <p className="px-4 py-8 text-center text-xs text-slate-500">
            برای بررسی جداول ابتدا باید اتصال Supabase برقرار شود.
          </p>
        ) : (
          <ul className="divide-y divide-slate-100 dark:divide-slate-800">
            {data.tables.map((t) => (
              <li key={t.name} className="flex min-w-0 items-center gap-2.5 px-3 py-2">
                <span
                  className={`inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-white ${
                    t.accessible ? 'bg-emerald-600' : !t.exists ? 'bg-amber-500' : 'bg-rose-600'
                  }`}
                >
                  {t.accessible ? <CheckCircle2 className="h-4 w-4" /> : <AlertTriangle className="h-4 w-4" />}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate font-mono text-xs text-slate-900 ltr-inline text-right dark:text-slate-100">
                    public.{t.name}
                  </p>
                  <p className="truncate text-[11px] text-slate-500">
                    {t.error ||
                      (t.name === 'admin_audit_logs'
                        ? 'گزارش اقدامات ادمین'
                        : t.name === 'admin_settings'
                          ? 'تنظیمات پنل'
                          : t.name === 'account_deletion_tokens'
                            ? 'توکن‌های حذف حساب'
                            : 'دسترس‌پذیر')}
                  </p>
                </div>
                <StatusPill tone={t.accessible ? 'success' : !t.exists ? 'warning' : 'danger'}>
                  {t.accessible ? 'متصل' : !t.exists ? 'ایجاد نشده' : 'خطا'}
                </StatusPill>
                <span className="hidden shrink-0 text-[11px] tabular-nums text-slate-500 sm:inline">
                  {t.rowCount === null ? '—' : formatFaNumber(t.rowCount)}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
