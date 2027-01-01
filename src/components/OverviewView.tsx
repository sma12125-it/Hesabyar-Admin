import { useCallback, useEffect, useState } from 'react';
import { AlertTriangle, RefreshCw, ArrowLeft } from 'lucide-react';
import { apiRequest, ApiError } from '../lib/api';
import {
  formatFaDateTime,
  formatFaNumber,
  formatFaPercent,
  getAuditActionLabel,
  shortenId,
} from '../lib/format';
import { resolveOverviewCharts } from '../lib/overviewFallback';
import type { OverviewResponse } from '../types/admin';
import {
  ActivityBarChart,
  AuditTrendChart,
  BreakdownDonutChart,
  ChartCard,
  CombinedActivityChart,
  TrendAreaChart,
} from './dashboard/OverviewCharts';
import { getChartTheme } from './dashboard/chartTheme';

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
      <div className="space-y-4 sm:space-y-6">
        <div className="grid grid-cols-2 gap-2.5 sm:gap-4 lg:grid-cols-4">
          {Array.from({ length: 8 }).map((_, i) => (
            <div
              key={i}
              className="h-[4.75rem] animate-pulse rounded-xl border border-slate-200 bg-white sm:h-24 dark:border-slate-800 dark:bg-slate-900"
            />
          ))}
        </div>
        <div className="h-56 animate-pulse rounded-xl border border-slate-200 bg-white sm:h-72 dark:border-slate-800 dark:bg-slate-900" />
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
      label: 'فعال ۷ روز',
      value: data.kpis.active7d,
      note: 'ورود در هفته اخیر',
      tone: 'accent',
    },
    {
      label: 'فعال ۳۰ روز',
      value: data.kpis.active30d,
      note: 'ورود در ماه اخیر',
    },
    {
      label: 'همگام‌سازی ابری',
      value: data.kpis.syncedUsers,
      note: 'دارای اسنپ‌شات ابری',
      onClick: () => onNavigateUsers('synced'),
    },
    {
      label: 'ایمیل تأییدنشده',
      value: data.kpis.unconfirmedEmails,
      note: 'نیازمند بررسی یا تأیید',
      tone: data.kpis.unconfirmedEmails > 0 ? 'warning' : 'default',
      onClick: () => onNavigateUsers('unconfirmed'),
    },
    {
      label: 'حساب مسدود',
      value: data.kpis.bannedUsers,
      note: 'دارای محدودیت دسترسی',
      tone: data.kpis.bannedUsers > 0 ? 'danger' : 'default',
      onClick: () => onNavigateUsers('banned'),
    },
    {
      label: 'اشتراک فعال',
      value: data.kpis.sharedAssetsCount,
      note: 'رکوردهای shared_assets',
    },
    {
      label: 'رویداد دونگ',
      value: data.kpis.dongEventsCount,
      note: 'رکوردهای dong_events',
    },
  ];

  const charts = resolveOverviewCharts(data);
  const theme = getChartTheme(isDark);
  const syncRate =
    data.kpis.totalUsers > 0 ? (data.kpis.syncedUsers / data.kpis.totalUsers) * 100 : 0;
  const activeRate =
    data.kpis.totalUsers > 0 ? (data.kpis.active7d / data.kpis.totalUsers) * 100 : 0;

  return (
    <div className="min-w-0 space-y-4 sm:space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-lg font-bold text-slate-900 sm:text-xl dark:text-slate-100">داشبورد خلاصه</h1>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            نمای کلی کاربران، وضعیت همگام‌سازی ابری و آخرین فعالیت‌های پشتیبانی
          </p>
        </div>
        <button
          type="button"
          onClick={load}
          className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 sm:px-3.5 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800 whitespace-nowrap"
        >
          <RefreshCw className="h-3.5 w-3.5" />
          <span>بروزرسانی</span>
        </button>
      </div>

      {data.warnings.length > 0 && (
        <div className="rounded-xl border border-amber-200 bg-amber-50/75 p-3.5 sm:p-4 dark:border-amber-900/60 dark:bg-amber-950/25">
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

      <div className="grid grid-cols-2 gap-2.5 sm:gap-4 lg:grid-cols-4">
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
              <span className="block truncate text-[11px] font-medium text-slate-500 sm:text-xs dark:text-slate-400">
                {card.label}
              </span>
              <span className={`mt-1 block text-xl font-bold tabular-nums sm:mt-2 sm:text-2xl ${valColor}`}>
                {formatFaNumber(card.value)}
              </span>
              <span className="mt-1 hidden text-[11px] text-slate-500 sm:block dark:text-slate-400">
                {card.note}
              </span>
            </>
          );

          return card.onClick ? (
            <button
              key={card.label}
              type="button"
              onClick={card.onClick}
              className="min-w-0 rounded-xl border border-slate-200 bg-white p-3 text-right transition-colors hover:border-teal-600/50 sm:p-4 dark:border-slate-800 dark:bg-slate-900 dark:hover:border-teal-500/50"
            >
              {content}
            </button>
          ) : (
            <div
              key={card.label}
              className="min-w-0 rounded-xl border border-slate-200 bg-white p-3 sm:p-4 dark:border-slate-800 dark:bg-slate-900"
            >
              {content}
            </div>
          );
        })}
      </div>

      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 sm:gap-4">
        <div className="min-w-0 rounded-xl border border-slate-200 bg-white p-3 sm:p-4 dark:border-slate-800 dark:bg-slate-900">
          <p className="text-[11px] text-slate-500 dark:text-slate-400">نرخ فعالیت ۷ روز</p>
          <p className="mt-1 text-lg font-bold tabular-nums text-teal-700 sm:text-xl dark:text-teal-400">
            {formatFaPercent(activeRate, 1)}
          </p>
        </div>
        <div className="min-w-0 rounded-xl border border-slate-200 bg-white p-3 sm:p-4 dark:border-slate-800 dark:bg-slate-900">
          <p className="text-[11px] text-slate-500 dark:text-slate-400">پوشش همگام‌سازی</p>
          <p className="mt-1 text-lg font-bold tabular-nums text-sky-700 sm:text-xl dark:text-sky-400">
            {formatFaPercent(syncRate, 1)}
          </p>
        </div>
        <div className="col-span-2 min-w-0 rounded-xl border border-slate-200 bg-white p-3 sm:col-span-1 sm:p-4 dark:border-slate-800 dark:bg-slate-900">
          <p className="text-[11px] text-slate-500 dark:text-slate-400">کاربران با MFA</p>
          <p className="mt-1 text-lg font-bold tabular-nums text-slate-900 sm:text-xl dark:text-slate-100">
            {formatFaNumber(data.kpis.mfaEnabledUsers ?? 0)}
          </p>
        </div>
      </div>

      <ChartCard
        title="روند فعالیت ۳۰ روز گذشته"
        description="ثبت‌نام جدید، به‌روزرسانی اسنپ‌شات ابری و آخرین ورود کاربران در هر روز (UTC)"
      >
        <CombinedActivityChart
          isDark={isDark}
          signupTrend={data.signupTrend}
          snapshotTrend={charts.snapshotTrend}
          signInTrend={charts.signInTrend}
        />
      </ChartCard>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2 xl:grid-cols-3">
        <ChartCard title="وضعیت حساب‌ها" description="ترکیب تأیید ایمیل و مسدودیت">
          <BreakdownDonutChart
            isDark={isDark}
            data={charts.statusBreakdown}
            colors={[theme.emerald, theme.amber, theme.rose]}
          />
        </ChartCard>
        <ChartCard title="فعالیت ورود" description="کاربران فعال در ۷ روز، ۳۰ روز و غیرفعال">
          <ActivityBarChart
            isDark={isDark}
            data={charts.activityBreakdown}
            colors={[theme.teal, theme.sky, theme.slate]}
          />
        </ChartCard>
        <ChartCard
          title="پوشش همگام‌سازی ابری"
          description="سهم کاربران دارای اسنپ‌شات"
          className="lg:col-span-2 xl:col-span-1"
        >
          <BreakdownDonutChart
            isDark={isDark}
            data={charts.syncBreakdown}
            colors={[theme.teal, theme.slate]}
          />
        </ChartCard>
      </div>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
        <ChartCard
          title="روند ثبت‌نام کاربران جدید"
          description="تعداد حساب‌های جدید ایجادشده در هر روز"
          className="xl:col-span-2"
        >
          <TrendAreaChart isDark={isDark} data={data.signupTrend} seriesLabel="ثبت‌نام جدید" />
        </ChartCard>

        <section className="min-w-0 rounded-xl border border-slate-200 bg-white p-3.5 sm:p-5 dark:border-slate-800 dark:bg-slate-900">
          <div className="mb-3 flex items-center justify-between gap-2 sm:mb-4">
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
                    <span className="min-w-0 text-xs font-medium text-slate-900 dark:text-slate-100">
                      {getAuditActionLabel(log.action)}
                    </span>
                    <span className="shrink-0 text-[11px] tabular-nums text-slate-500 dark:text-slate-400">
                      {formatFaDateTime(log.created_at)}
                    </span>
                  </div>
                  <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                    <span className="ltr-inline max-w-full truncate font-mono">{log.admin_email}</span>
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

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <ChartCard title="روند همگام‌سازی ابری" description="تعداد اسنپ‌شات‌های به‌روزشده در هر روز">
          <TrendAreaChart
            isDark={isDark}
            data={charts.snapshotTrend}
            seriesLabel="همگام‌سازی"
            color={theme.sky}
            heightClass="h-48 sm:h-56"
          />
        </ChartCard>
        <ChartCard title="فعالیت اقدامات ادمین" description="تعداد گزارش‌های پشتیبانی ثبت‌شده در هر روز">
          {data.auditTableMissing ? (
            <p className="py-10 text-center text-xs text-amber-700 dark:text-amber-300">
              برای نمایش این نمودار باید جدول تاریخچه اقدامات ایجاد شود.
            </p>
          ) : (
            <AuditTrendChart isDark={isDark} data={charts.auditTrend} />
          )}
        </ChartCard>
      </div>
    </div>
  );
}
