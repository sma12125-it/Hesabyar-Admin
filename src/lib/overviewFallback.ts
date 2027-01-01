import type { OverviewBreakdownItem, OverviewResponse, OverviewTrendPoint } from '../types/admin';

function emptyTrend(source: OverviewTrendPoint[]): OverviewTrendPoint[] {
  return source.map((point) => ({ date: point.date, count: 0 }));
}

export function resolveOverviewCharts(data: OverviewResponse) {
  const totalUsers = data.kpis.totalUsers;
  const syncedUsers = data.kpis.syncedUsers;
  const unsyncedUsers = Math.max(0, totalUsers - syncedUsers);
  const active30dOnly = Math.max(0, data.kpis.active30d - data.kpis.active7d);
  const inactiveUsers = Math.max(0, totalUsers - data.kpis.active30d);

  const statusBreakdown: OverviewBreakdownItem[] =
    data.statusBreakdown && data.statusBreakdown.length > 0
      ? data.statusBreakdown
      : [
          {
            key: 'confirmed',
            label: 'تأییدشده',
            value: Math.max(0, totalUsers - data.kpis.unconfirmedEmails - data.kpis.bannedUsers),
          },
          { key: 'unconfirmed', label: 'ایمیل تأییدنشده', value: data.kpis.unconfirmedEmails },
          { key: 'banned', label: 'مسدودشده', value: data.kpis.bannedUsers },
        ];

  const activityBreakdown: OverviewBreakdownItem[] =
    data.activityBreakdown && data.activityBreakdown.length > 0
      ? data.activityBreakdown
      : [
          { key: 'active7d', label: 'فعال ۷ روز', value: data.kpis.active7d },
          { key: 'active30d', label: 'فعال ۸ تا ۳۰ روز', value: active30dOnly },
          { key: 'inactive', label: 'غیرفعال بیش از ۳۰ روز', value: inactiveUsers },
        ];

  const syncBreakdown: OverviewBreakdownItem[] =
    data.syncBreakdown && data.syncBreakdown.length > 0
      ? data.syncBreakdown
      : [
          { key: 'synced', label: 'همگام‌شده', value: syncedUsers },
          { key: 'unsynced', label: 'بدون اسنپ‌شات', value: unsyncedUsers },
        ];

  return {
    snapshotTrend: data.snapshotTrend?.length ? data.snapshotTrend : emptyTrend(data.signupTrend),
    signInTrend: data.signInTrend?.length ? data.signInTrend : emptyTrend(data.signupTrend),
    auditTrend: data.auditTrend?.length ? data.auditTrend : emptyTrend(data.signupTrend),
    statusBreakdown,
    activityBreakdown,
    syncBreakdown,
  };
}
