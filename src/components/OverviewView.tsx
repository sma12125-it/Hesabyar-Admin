import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { AlertTriangle, ArrowLeft, RefreshCw, Share2, Shield, Users } from 'lucide-react';
import { ApiError, apiGetSwr, peekAdminCache, prefetchAdminGet } from '../lib/api';
import type { DashboardWidgetId } from '../lib/dashboardLayout';
import {
  formatFaDateTime,
  formatFaNumber,
  getAuditActionLabel,
  shortenId,
} from '../lib/format';
import { resolveOverviewCharts } from '../lib/overviewFallback';
import type { OverviewResponse } from '../types/admin';
import {
  DashboardLayoutButton,
  DashboardWidgetBoard,
} from './dashboard/DashboardWidgetBoard';
import {
  ActivityBarChart,
  AuditTrendChart,
  BreakdownDonutChart,
  ChartCard,
  CombinedActivityChart,
  TrendAreaChart,
} from './dashboard/OverviewCharts';
import { getChartTheme } from './dashboard/chartTheme';
import { PageHeader, RefreshButton } from './ui/PageHeader';

interface OverviewViewProps {
  isDark: boolean;
  onNavigateUsers?: (filter?: 'all' | 'banned' | 'unconfirmed' | 'synced') => void;
  onNavigateAudit: () => void;
  onSelectUser: (userId: string) => void;
}

export function OverviewView({
  isDark,
  onNavigateAudit,
  onSelectUser,
}: OverviewViewProps) {
  const [data, setData] = useState<OverviewResponse | null>(() => peekAdminCache<OverviewResponse>('/api/admin/overview'));
  const [loading, setLoading] = useState(() => !peekAdminCache('/api/admin/overview'));
  const [error, setError] = useState<string | null>(null);
  const [customizeMode, setCustomizeMode] = useState(false);

  const load = useCallback(async (fresh = false) => {
    setError(null);
    try {
      const res = await apiGetSwr<OverviewResponse>('/api/admin/overview', {
        fresh,
        onCache: (cached) => {
          setData(cached);
          setLoading(false);
        },
      });
      setData(res);
      prefetchAdminGet('/api/admin/users?search=&filter=all&sortBy=created_at&sortDir=desc&page=1&limit=20');
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'خطا در بارگذاری اطلاعات داشبورد');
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
        <div className="h-48 animate-pulse rounded-2xl border border-slate-200 bg-white sm:h-64 dark:border-slate-800 dark:bg-slate-900" />
        <div className="grid grid-cols-1 gap-3 lg:grid-cols-3">
          {Array.from({ length: 3 }).map((_, i) => (
            <div
              key={i}
              className="h-52 animate-pulse rounded-2xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900"
            />
          ))}
        </div>
      </div>
    );
  }

  if (!data) {
    return (
      <div className="rounded-2xl border border-rose-200 bg-rose-50/70 p-6 text-center dark:border-rose-900/60 dark:bg-rose-950/30">
        <p className="text-sm font-medium text-rose-800 dark:text-rose-200">
          {error || 'دریافت آمار داشبورد ناموفق بود.'}
        </p>
        <button
          type="button"
          onClick={() => void load(true)}
          className="mt-4 inline-flex items-center gap-2 rounded-lg bg-rose-600 px-4 py-2 text-xs font-medium text-white hover:bg-rose-700"
        >
          <RefreshCw className="h-3.5 w-3.5" />
          <span>تلاش مجدد</span>
        </button>
      </div>
    );
  }

  const charts = resolveOverviewCharts(data);
  const theme = getChartTheme(isDark);
  const extraStats = [
    {
      label: 'اشتراک فعال',
      value: data.kpis.sharedAssetsCount,
      icon: Share2,
      tone: 'bg-violet-50 text-violet-700 ring-violet-200 dark:bg-violet-950/40 dark:text-violet-300 dark:ring-violet-900',
    },
    {
      label: 'رویداد دونگ',
      value: data.kpis.dongEventsCount,
      icon: Users,
      tone: 'bg-sky-50 text-sky-700 ring-sky-200 dark:bg-sky-950/40 dark:text-sky-300 dark:ring-sky-900',
    },
    {
      label: 'کاربران MFA',
      value: data.kpis.mfaEnabledUsers ?? 0,
      icon: Shield,
      tone: 'bg-emerald-50 text-emerald-700 ring-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:ring-emerald-900',
    },
  ];

  const renderWidget = (id: DashboardWidgetId): ReactNode => {
    switch (id) {
      case 'combined-activity':
        return (
          <ChartCard
            title="روند فعالیت ۳۰ روز گذشته"
            description="ثبت‌نام جدید، همگام‌سازی ابری و ورود کاربران"
            metric={`${formatFaNumber(data.kpis.totalUsers)} کاربر`}
            accent={theme.indigo}
          >
            <CombinedActivityChart
              isDark={isDark}
              signupTrend={data.signupTrend}
              snapshotTrend={charts.snapshotTrend}
              signInTrend={charts.signInTrend}
            />
          </ChartCard>
        );
      case 'status-breakdown':
        return (
          <ChartCard
            title="وضعیت حساب‌ها"
            description="ترکیب تأیید ایمیل و مسدودیت"
            metric={formatFaNumber(data.kpis.totalUsers)}
            accent={theme.emerald}
          >
            <BreakdownDonutChart
              isDark={isDark}
              data={charts.statusBreakdown}
              colors={[theme.emerald, theme.amber, theme.rose]}
            />
          </ChartCard>
        );
      case 'activity-breakdown':
        return (
          <ChartCard
            title="فعالیت ورود"
            description="فعال ۷ روز، ۸ تا ۳۰ روز و غیرفعال"
            metric={`${formatFaNumber(data.kpis.active7d)} فعال`}
            accent={theme.sky}
          >
            <ActivityBarChart
              isDark={isDark}
              data={charts.activityBreakdown}
              colors={[theme.teal, theme.sky, theme.slate]}
            />
          </ChartCard>
        );
      case 'sync-coverage':
        return (
          <ChartCard
            title="پوشش همگام‌سازی ابری"
            description="سهم کاربران دارای اسنپ‌شات"
            metric={`${formatFaNumber(data.kpis.syncedUsers)} همگام`}
            accent={theme.teal}
          >
            <BreakdownDonutChart
              isDark={isDark}
              data={charts.syncBreakdown}
              colors={[theme.teal, theme.slate]}
            />
          </ChartCard>
        );
      case 'extra-stats':
        return (
          <div className="grid grid-cols-3 gap-2">
            {extraStats.map((stat) => {
              const Icon = stat.icon;
              return (
                <div
                  key={stat.label}
                  className={`flex min-w-0 items-center gap-2 rounded-xl px-2.5 py-2 ring-1 ${stat.tone}`}
                >
                  <Icon className="h-3.5 w-3.5 shrink-0" />
                  <div className="min-w-0">
                    <p className="truncate text-[10px] font-medium opacity-80">{stat.label}</p>
                    <p className="text-sm font-bold tabular-nums">{formatFaNumber(stat.value)}</p>
                  </div>
                </div>
              );
            })}
          </div>
        );
      case 'signup-trend':
        return (
          <ChartCard
            title="روند ثبت‌نام کاربران جدید"
            description="تعداد حساب‌های جدید ایجادشده در هر روز"
            accent={theme.indigo}
          >
            <TrendAreaChart
              isDark={isDark}
              data={data.signupTrend}
              seriesLabel="ثبت‌نام جدید"
              color={theme.indigo}
            />
          </ChartCard>
        );
      case 'recent-audit':
        return (
          <section className="min-w-0 overflow-hidden rounded-2xl border border-slate-200/90 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
            <div className="h-1 w-full bg-gradient-to-l from-violet-500 to-indigo-500" />
            <div className="p-3 sm:p-4">
              <div className="mb-3 flex items-center justify-between gap-2">
                <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  آخرین اقدامات ادمین
                </h2>
                <button
                  type="button"
                  onClick={onNavigateAudit}
                  className="inline-flex items-center gap-1 text-xs font-medium text-violet-700 hover:text-violet-800 dark:text-violet-300"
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
                    <div key={log.id} className="py-2 first:pt-0 last:pb-0">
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
                              className="ltr-inline font-mono text-indigo-700 hover:underline dark:text-indigo-300"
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
            </div>
          </section>
        );
      case 'snapshot-trend':
        return (
          <ChartCard title="روند همگام‌سازی ابری" description="تعداد اسنپ‌شات‌های به‌روزشده در هر روز" accent={theme.teal}>
            <TrendAreaChart
              isDark={isDark}
              data={charts.snapshotTrend}
              seriesLabel="همگام‌سازی"
              color={theme.teal}
              heightClass="h-40 sm:h-52"
            />
          </ChartCard>
        );
      case 'audit-trend':
        return (
          <ChartCard title="فعالیت اقدامات ادمین" description="تعداد گزارش‌های پشتیبانی ثبت‌شده در هر روز" accent={theme.violet}>
            {data.auditTableMissing ? (
              <p className="py-10 text-center text-xs text-amber-700 dark:text-amber-300">
                برای نمایش این نمودار باید جدول تاریخچه اقدامات ایجاد شود.
              </p>
            ) : (
              <AuditTrendChart isDark={isDark} data={charts.auditTrend} />
            )}
          </ChartCard>
        );
    }
  };

  return (
    <div className="min-w-0 space-y-3 sm:space-y-4">
      <PageHeader
        title="داشبورد خلاصه"
        description="نمای تصویری کاربران، همگام‌سازی ابری و فعالیت پشتیبانی"
        accent="teal"
        actions={
          <>
            <DashboardLayoutButton
              active={customizeMode}
              onClick={() => setCustomizeMode((open) => !open)}
            />
            <RefreshButton onClick={() => void load(true)} />
          </>
        }
      />

      {data.warnings.length > 0 && (
        <div className="rounded-xl border border-amber-200 bg-amber-50/75 p-3 dark:border-amber-900/60 dark:bg-amber-950/25">
          <div className="flex items-center gap-2 text-xs font-semibold text-amber-800 dark:text-amber-300">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            <span>توجه در اتصال به برخی جداول</span>
          </div>
          <ul className="mt-1.5 space-y-1 text-xs text-amber-800/90 dark:text-amber-200/85">
            {data.warnings.map((w, idx) => (
              <li key={idx}>• {w}</li>
            ))}
          </ul>
        </div>
      )}

      <DashboardWidgetBoard
        customizeMode={customizeMode}
        onCustomizeModeChange={setCustomizeMode}
        renderWidget={renderWidget}
      />
    </div>
  );
}
