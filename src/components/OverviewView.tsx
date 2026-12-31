import { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  RefreshCw,
  ArrowLeft,
} from 'lucide-react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { apiRequest, ApiError } from '../lib/api';
import {
  formatFaDateTime,
  formatFaNumber,
  formatShortChartDay,
  getAuditActionLabel,
  shortenId,
} from '../lib/format';
import type { OverviewResponse } from '../types/admin';

interface OverviewViewProps {
  isDark: boolean;
  onNavigateUsers: (filter?: 'all' | 'banned' | 'unconfirmed' | 'synced') => void;
  onNavigateAudit: () => void;
  onSelectUser: (userId: string) => void;
}

export function OverviewView({
  isDark,
  onNavigateUsers,
  onNavigateAudit,
  onSelectUser,
}: OverviewViewProps) {
  const [data, setData] = useState<OverviewResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await apiRequest<OverviewResponse>('/api/admin/overview');
      setData(res);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'خطا در بارگذاری اطلاعات داشبورد');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  if (loading) {
    return (
      <div className="space-y-6">
        <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
          {Array.from({ length: 8 }).map((_, i) => (
            <div
              key={i}
              className="h-24 animate-pulse rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900"
            />
          ))}
        </div>
        <div className="h-72 animate-pulse rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900" />
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="rounded-xl border border-rose-200 bg-rose-50/70 p-6 text-center dark:border-rose-900/60 dark:bg-rose-950/30">
        <p className="text-sm font-medium text-rose-800 dark:text-rose-200">
          {error || 'دریافت آمار داشبورد ناموفق بود.'}
        </p>
        <button
          type="button"
          onClick={load}
          className="mt-4 inline-flex items-center gap-2 rounded-lg bg-rose-600 px-4 py-2 text-xs font-medium text-white hover:bg-rose-700"
        >
          <RefreshCw className="h-3.5 w-3.5" />
          <span>تلاش مجدد</span>
        </button>
      </div>
    );
  }

  const kpiCards: Array<{
    label: string;
    value: number | null;
    note: string;
    tone?: 'default' | 'warning' | 'danger' | 'accent';
    onClick?: () => void;
  }> = [
    {
      label: 'کل کاربران',
      value: data.kpis.totalUsers,
      note: 'حساب‌های ثبت‌شده در Auth',
      onClick: () => onNavigateUsers('all'),
    },
    {
      label: 'فعال (۷ روز گذشته)',
      value: data.kpis.active7d,
      note: 'ورود در هفته اخیر',
      tone: 'accent',
    },
    {
      label: 'فعال (۳۰ روز گذشته)',
      value: data.kpis.active30d,
      note: 'ورود در ماه اخیر',
    },
    {
      label: 'متصل به همگام‌سازی ابری',
      value: data.kpis.syncedUsers,
      note: 'دارای اسنپ‌شات ابری',
      onClick: () => onNavigateUsers('synced'),
    },
    {
      label: 'ایمیل‌های تأییدنشده',
      value: data.kpis.unconfirmedEmails,
      note: 'نیازمند بررسی یا تأیید',
      tone: data.kpis.unconfirmedEmails > 0 ? 'warning' : 'default',
      onClick: () => onNavigateUsers('unconfirmed'),
    },
    {
      label: 'حساب‌های مسدودشده',
      value: data.kpis.bannedUsers,
      note: 'دارای محدودیت دسترسی',
      tone: data.kpis.bannedUsers > 0 ? 'danger' : 'default',
      onClick: () => onNavigateUsers('banned'),
    },
    {
      label: 'اشتراک‌گذاری‌های فعال',
      value: data.kpis.sharedAssetsCount,
      note: 'رکوردهای shared_assets',
    },
    {
      label: 'رویدادهای دونگ',
      value: data.kpis.dongEventsCount,
      note: 'رکوردهای dong_events',
    },
  ];

  const chartStroke = isDark ? '#2dd4bf' : '#0f766e';
  const gridStroke = isDark ? '#1e293b' : '#e2e8f0';
  const tickColor = isDark ? '#94a3b8' : '#64748b';

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900 dark:text-slate-100">داشبورد خلاصه</h1>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            نمای کلی کاربران، وضعیت همگام‌سازی ابری و آخرین فعالیت‌های پشتیبانی
          </p>
        </div>
        <button
          type="button"
          onClick={load}
          className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800 whitespace-nowrap"
        >
          <RefreshCw className="h-3.5 w-3.5" />
          <span>بروزرسانی</span>
        </button>
      </div>

      {data.warnings.length > 0 && (
        <div className="rounded-xl border border-amber-200 bg-amber-50/75 p-4 dark:border-amber-900/60 dark:bg-amber-950/25">
          <div className="flex items-center gap-2 text-xs font-semibold text-amber-800 dark:text-amber-300">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            <span>توجه در اتصال به برخی جداول</span>
          </div>
          <ul className="mt-2 space-y-1 text-xs text-amber-800/90 dark:text-amber-200/85">
            {data.warnings.map((w, idx) => (
              <li key={idx}>• {w}</li>
            ))}
          </ul>
        </div>
      )}

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {kpiCards.map((card) => {
          const valColor =
            card.tone === 'danger'
              ? 'text-rose-600 dark:text-rose-400'
              : card.tone === 'warning'
                ? 'text-amber-600 dark:text-amber-400'
                : card.tone === 'accent'
                  ? 'text-teal-700 dark:text-teal-400'
                  : 'text-slate-900 dark:text-slate-100';

          const content = (
            <>
              <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                {card.label}
              </span>
              <span className={`mt-2 block text-2xl font-bold tabular-nums ${valColor}`}>
                {formatFaNumber(card.value)}
              </span>
              <span className="mt-1 block text-[11px] text-slate-500 dark:text-slate-400">
                {card.note}
              </span>
            </>
          );

          return card.onClick ? (
            <button
              key={card.label}
              type="button"
              onClick={card.onClick}
              className="rounded-xl border border-slate-200 bg-white p-4 text-right transition-colors hover:border-teal-600/50 dark:border-slate-800 dark:bg-slate-900 dark:hover:border-teal-500/50"
            >
              {content}
            </button>
          ) : (
            <div
              key={card.label}
              className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900"
            >
              {content}
            </div>
          );
        })}
      </div>

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
        <section className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900 xl:col-span-2">
          <div className="mb-4 flex items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                روند ثبت‌نام کاربران جدید (۳۰ روز گذشته)
              </h2>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                تعداد حساب‌های جدید ایجادشده در هر روز (بر اساس UTC)
              </p>
            </div>
          </div>
          <div className="h-64 w-full" dir="ltr">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart
                data={data.signupTrend}
                margin={{ top: 8, right: 12, left: -12, bottom: 0 }}
              >
                <defs>
                  <linearGradient id="hySignupFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor={chartStroke} stopOpacity={0.22} />
                    <stop offset="95%" stopColor={chartStroke} stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} vertical={false} />
                <XAxis
                  dataKey="date"
                  tickFormatter={(v) => formatShortChartDay(String(v))}
                  tick={{ fill: tickColor, fontSize: 11 }}
                  axisLine={{ stroke: gridStroke }}
                  tickLine={false}
                  minTickGap={24}
                />
                <YAxis
                  allowDecimals={false}
                  tick={{ fill: tickColor, fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  contentStyle={{
                    backgroundColor: isDark ? '#0f172a' : '#ffffff',
                    borderColor: isDark ? '#334155' : '#e2e8f0',
                    borderRadius: '10px',
                    fontSize: '12px',
                    direction: 'rtl',
                    textAlign: 'right',
                  }}
                  labelFormatter={(label) => formatShortChartDay(String(label))}
                  formatter={(value) => [formatFaNumber(Number(value)), 'ثبت‌نام جدید']}
                />
                <Area
                  type="monotone"
                  dataKey="count"
                  stroke={chartStroke}
                  strokeWidth={2}
                  fillOpacity={1}
                  fill="url(#hySignupFill)"
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </section>

        <section className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <div className="mb-4 flex items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              آخرین اقدامات ادمین
            </h2>
            <button
              type="button"
              onClick={onNavigateAudit}
              className="inline-flex items-center gap-1 text-xs font-medium text-teal-700 hover:text-teal-800 dark:text-teal-400 dark:hover:text-teal-300"
            >
              <span>مشاهده همه</span>
              <ArrowLeft className="h-3.5 w-3.5" />
            </button>
          </div>

          {data.auditTableMissing ? (
            <p className="py-6 text-xs leading-relaxed text-amber-700 dark:text-amber-300">
              جدول <span className="ltr-inline font-mono">public.admin_audit_logs</span> هنوز ساخته نشده است.
            </p>
          ) : data.recentAuditLogs.length === 0 ? (
            <p className="py-8 text-center text-xs text-slate-500 dark:text-slate-400">
              هنوز هیچ اقدام پشتیبانی ثبت نشده است.
            </p>
          ) : (
            <div className="divide-y divide-slate-200 dark:divide-slate-800">
              {data.recentAuditLogs.map((log) => (
                <div key={log.id} className="py-2.5 first:pt-0 last:pb-0">
                  <div className="flex items-start justify-between gap-2">
                    <span className="text-xs font-medium text-slate-900 dark:text-slate-100">
                      {getAuditActionLabel(log.action)}
                    </span>
                    <span className="shrink-0 text-[11px] tabular-nums text-slate-500 dark:text-slate-400">
                      {formatFaDateTime(log.created_at)}
                    </span>
                  </div>
                  <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                    <span className="ltr-inline font-mono">{log.admin_email}</span>
                    {log.target_user_id && (
                      <>
                        <span aria-hidden="true">·</span>
                        <button
                          type="button"
                          onClick={() => onSelectUser(log.target_user_id!)}
                          className="ltr-inline font-mono text-teal-700 hover:underline dark:text-teal-400"
                        >
                          {shortenId(log.target_user_id)}
                        </button>
                      </>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
