import { useCallback, useEffect, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  ShieldAlert,
  Search,
  Eye,
} from 'lucide-react';
import { ApiError, apiGetSwr, peekAdminCache } from '../lib/api';
import {
  AUDIT_ACTION_LABELS,
  USER_ACTIVITY_FILTERS,
  formatFaDateTime,
  formatFaNumber,
  getAuditActionLabel,
  getUserActivityLabel,
  shortenId,
} from '../lib/format';
import type { AuditLogsResponse, UserActivityResponse } from '../types/admin';
import { ActionMenu } from './ui/ActionMenu';
import { FilterChoice, FilterPopover } from './ui/FilterPopover';
import { PageHeader, RefreshButton } from './ui/PageHeader';
import { StatusPill } from './ui/UserAvatar';

interface AuditLogsViewProps {
  onSelectUser: (userId: string) => void;
}

function actionTone(action: string): 'violet' | 'danger' | 'warning' | 'info' | 'success' {
  if (action.includes('ban') || action.includes('delete')) return 'danger';
  if (action.includes('reset') || action.includes('password')) return 'warning';
  if (action.includes('confirm') || action.includes('unban')) return 'success';
  if (action.includes('share') || action.includes('revoke')) return 'violet';
  return 'info';
}

function userActivityTone(action: string): 'violet' | 'danger' | 'warning' | 'info' | 'success' {
  if (action.includes('recovery') || action.includes('password')) return 'warning';
  if (action.includes('signup') || action.includes('confirm')) return 'success';
  if (action.includes('sync') || action.includes('snapshot')) return 'violet';
  if (action.includes('logout') || action.includes('revoked')) return 'danger';
  return 'info';
}

export function AuditLogsView({ onSelectUser }: AuditLogsViewProps) {
  const [logSource, setLogSource] = useState<'admin' | 'users'>('admin');
  const [action, setAction] = useState('all');
  const [targetUserId, setTargetUserId] = useState('');
  const [adminEmail, setAdminEmail] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [page, setPage] = useState(1);
  const [query, setQuery] = useState('');

  const initialAuditPath =
    '/api/admin/audit-logs?action=all&targetUserId=&adminEmail=&from=&to=&page=1&limit=30';
  const [data, setData] = useState<AuditLogsResponse | null>(() =>
    peekAdminCache<AuditLogsResponse>(initialAuditPath)
  );
  const [loading, setLoading] = useState(() => !peekAdminCache(initialAuditPath));
  const [error, setError] = useState<string | null>(null);
  const [expandedId, setExpandedId] = useState<number | null>(null);
  const initialUserActivityPath =
    '/api/admin/audit/user-activity?search=&action=all&from=&to=&page=1&limit=30';
  const [userActivity, setUserActivity] = useState<UserActivityResponse | null>(() =>
    peekAdminCache<UserActivityResponse>(initialUserActivityPath)
  );
  const [userSearch, setUserSearch] = useState('');

  useEffect(() => {
    const t = window.setTimeout(() => {
      const value = query.trim();
      if (logSource === 'users') {
        setUserSearch(value);
      } else if (value.includes('@')) {
        setAdminEmail(value);
        setTargetUserId('');
      } else {
        setTargetUserId(value);
        setAdminEmail('');
      }
      setPage(1);
    }, 320);
    return () => window.clearTimeout(t);
  }, [query, logSource]);

  const load = useCallback(async (fresh = false) => {
    setError(null);
    if (logSource === 'users') {
      const qs = new URLSearchParams({
        search: userSearch.trim(),
        action,
        from,
        to,
        page: String(page),
        limit: '30',
      });
      try {
        const res = await apiGetSwr<UserActivityResponse>(
          `/api/admin/audit/user-activity?${qs.toString()}`,
          {
            fresh,
            onCache: (cached) => {
              setUserActivity(cached);
              setLoading(false);
            },
          }
        );
        setUserActivity(res);
      } catch (err) {
        setError(err instanceof ApiError ? err.message : 'خطا در دریافت اقدامات کاربران');
      } finally {
        setLoading(false);
      }
      return;
    }

    const qs = new URLSearchParams({
      action,
      targetUserId: targetUserId.trim(),
      adminEmail: adminEmail.trim(),
      from,
      to,
      page: String(page),
      limit: '30',
    });
    try {
      const res = await apiGetSwr<AuditLogsResponse>(`/api/admin/audit-logs?${qs.toString()}`, {
        fresh,
        onCache: (cached) => {
          setData(cached);
          setLoading(false);
        },
      });
      setData(res);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'خطا در دریافت تاریخچه اقدامات');
    } finally {
      setLoading(false);
    }
  }, [action, targetUserId, adminEmail, from, to, page, logSource, userSearch]);

  useEffect(() => {
    load();
  }, [load]);

  const activeFilterCount =
    (action !== 'all' ? 1 : 0) + (from ? 1 : 0) + (to ? 1 : 0);

  return (
    <div className="min-w-0 space-y-3">
      <PageHeader
        title="تاریخچه اقدامات"
        description="اقدامات پشتیبانی ادمین و فعالیت کاربران"
        accent="amber"
        actions={<RefreshButton onClick={() => void load(true)} />}
      />

      <div className="flex max-w-full items-center gap-1 rounded-xl bg-slate-100/80 p-0.5 dark:bg-slate-800/70">
        <button
          type="button"
          onClick={() => {
            setLogSource('admin');
            setAction('all');
            setPage(1);
            setQuery('');
          }}
          className={`rounded-lg px-3 py-1.5 text-xs font-semibold ${
            logSource === 'admin'
              ? 'bg-white text-amber-800 shadow-sm dark:bg-slate-900 dark:text-amber-300'
              : 'text-slate-500 hover:text-slate-800 dark:text-slate-400'
          }`}
        >
          اقدامات ادمین
        </button>
        <button
          type="button"
          onClick={() => {
            setLogSource('users');
            setAction('all');
            setPage(1);
            setQuery('');
          }}
          className={`rounded-lg px-3 py-1.5 text-xs font-semibold ${
            logSource === 'users'
              ? 'bg-white text-amber-800 shadow-sm dark:bg-slate-900 dark:text-amber-300'
              : 'text-slate-500 hover:text-slate-800 dark:text-slate-400'
          }`}
        >
          اقدامات کاربران
        </button>
      </div>

      <div className="flex min-w-0 items-center gap-2">
        <div className="relative min-w-0 flex-1">
          <Search className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-amber-500" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={
              logSource === 'users'
                ? 'جستجو ایمیل یا نام کاربر...'
                : 'جستجو ایمیل ادمین یا UUID کاربر...'
            }
            className="h-10 w-full rounded-xl border border-slate-200 bg-white py-2 pl-3 pr-9 text-slate-900 outline-none focus:border-amber-500 focus:ring-2 focus:ring-amber-500/20 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
          />
        </div>
        <FilterPopover activeCount={activeFilterCount}>
          <p className="mb-2 text-[11px] font-semibold text-slate-500">نوع اقدام</p>
          <div className="flex flex-wrap gap-1.5">
            {logSource === 'users'
              ? USER_ACTIVITY_FILTERS.map((item) => (
                  <FilterChoice
                    key={item.id}
                    active={action === item.id}
                    label={item.label}
                    onClick={() => {
                      setAction(item.id);
                      setPage(1);
                    }}
                  />
                ))
              : (
                <>
                  <FilterChoice active={action === 'all'} label="همه" onClick={() => { setAction('all'); setPage(1); }} />
                  {Object.entries(AUDIT_ACTION_LABELS).map(([key, label]) => (
                    <FilterChoice
                      key={key}
                      active={action === key}
                      label={label}
                      onClick={() => {
                        setAction(key);
                        setPage(1);
                      }}
                    />
                  ))}
                </>
              )}
          </div>
          <div className="mt-3 grid grid-cols-2 gap-2">
            <label className="block text-[11px] text-slate-500">
              از تاریخ
              <input
                type="date"
                dir="ltr"
                value={from}
                onChange={(e) => {
                  setFrom(e.target.value);
                  setPage(1);
                }}
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-slate-800 outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200"
              />
            </label>
            <label className="block text-[11px] text-slate-500">
              تا تاریخ
              <input
                type="date"
                dir="ltr"
                value={to}
                onChange={(e) => {
                  setTo(e.target.value);
                  setPage(1);
                }}
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-slate-800 outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200"
              />
            </label>
          </div>
        </FilterPopover>
      </div>

      {logSource === 'admin' && data?.tableMissing && (
        <div className="rounded-xl border border-amber-200 bg-amber-50/80 p-3 text-xs leading-relaxed text-amber-900 dark:border-amber-900/60 dark:bg-amber-950/30 dark:text-amber-200">
          <div className="flex items-center gap-2 font-semibold">
            <ShieldAlert className="h-4 w-4 shrink-0" />
            <span>جدول گزارش اقدامات هنوز ایجاد نشده است</span>
          </div>
          <p className="mt-1.5">{data.message}</p>
        </div>
      )}

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/35 dark:text-rose-300">
          {error}
        </div>
      )}

      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
        {loading && !(logSource === 'users' ? userActivity : data) ? (
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {Array.from({ length: 7 }).map((_, i) => (
              <div key={i} className="h-12 animate-pulse bg-slate-50/80 dark:bg-slate-800/40" />
            ))}
          </div>
        ) : logSource === 'users' ? (
          !userActivity || userActivity.items.length === 0 ? (
            <div className="px-4 py-10 text-center text-xs text-slate-500">
              هیچ اقدام کاربری با فیلترهای انتخاب‌شده یافت نشد.
            </div>
          ) : (
            <ul className="divide-y divide-slate-100 dark:divide-slate-800">
              {userActivity.items.map((row) => (
                <li key={row.id} className="px-3 py-2">
                  <button
                    type="button"
                    onClick={() => row.userId && onSelectUser(row.userId)}
                    className="flex w-full min-w-0 items-center gap-2.5 text-right"
                  >
                    <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-sky-600 text-[10px] font-bold text-white">
                      {(getUserActivityLabel(row.action) || 'ک').slice(0, 1)}
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex min-w-0 items-center gap-2">
                        <p className="truncate text-sm font-semibold text-slate-900 dark:text-slate-100">
                          {getUserActivityLabel(row.action)}
                        </p>
                        <StatusPill tone={userActivityTone(row.action)}>
                          {row.displayName || 'کاربر'}
                        </StatusPill>
                      </div>
                      <p className="truncate text-[11px] text-slate-500 ltr-inline text-right">
                        {row.email || (row.userId ? shortenId(row.userId) : 'بدون ایمیل')}
                      </p>
                    </div>
                    <span className="hidden shrink-0 text-[11px] tabular-nums text-slate-500 sm:inline">
                      {formatFaDateTime(row.occurredAt)}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )
        ) : !data || data.items.length === 0 ? (
          <div className="px-4 py-10 text-center text-xs text-slate-500">
            هیچ گزارشی با فیلترهای انتخاب‌شده یافت نشد.
          </div>
        ) : (
          <ul className="divide-y divide-slate-100 dark:divide-slate-800">
            {data.items.map((row) => {
              const reason = typeof row.details?.reason === 'string' ? row.details.reason : null;
              const expanded = expandedId === row.id;
              return (
                <li key={row.id} className="px-3 py-2">
                  <div className="flex min-w-0 items-center gap-2.5">
                    <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-amber-500 text-[10px] font-bold text-white">
                      {(getAuditActionLabel(row.action) || 'ا').slice(0, 1)}
                    </span>
                    <button
                      type="button"
                      onClick={() => setExpandedId(expanded ? null : row.id)}
                      className="min-w-0 flex-1 text-right"
                    >
                      <div className="flex min-w-0 items-center gap-2">
                        <p className="truncate text-sm font-semibold text-slate-900 dark:text-slate-100">
                          {getAuditActionLabel(row.action)}
                        </p>
                        <StatusPill tone={actionTone(row.action)}>{reason ? 'با دلیل' : 'گزارش'}</StatusPill>
                      </div>
                      <p className="truncate text-[11px] text-slate-500 ltr-inline text-right">
                        {row.admin_email}
                        {row.target_user_id ? ` · ${shortenId(row.target_user_id)}` : ''}
                      </p>
                    </button>
                    <span className="hidden shrink-0 text-[11px] tabular-nums text-slate-500 sm:inline">
                      {formatFaDateTime(row.created_at)}
                    </span>
                    <ActionMenu
                      ariaLabel="اقدامات گزارش"
                      items={[
                        {
                          id: 'details',
                          label: expanded ? 'بستن جزئیات' : 'جزئیات',
                          tone: 'accent',
                          icon: <Eye className="h-3.5 w-3.5" />,
                          onSelect: () => setExpandedId(expanded ? null : row.id),
                        },
                        {
                          id: 'user',
                          label: 'مشاهده کاربر هدف',
                          hidden: !row.target_user_id,
                          icon: <Eye className="h-3.5 w-3.5" />,
                          onSelect: () => row.target_user_id && onSelectUser(row.target_user_id),
                        },
                      ]}
                    />
                  </div>
                  {expanded && (
                    <pre
                      dir="ltr"
                      className="mt-2 max-w-full overflow-x-auto break-all rounded-lg border border-slate-200 bg-slate-50 p-2.5 text-left font-mono text-[11px] text-slate-700 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-300"
                    >
                      {JSON.stringify(row.details || {}, null, 2)}
                    </pre>
                  )}
                </li>
              );
            })}
          </ul>
        )}

        {(logSource === 'users' ? userActivity : data && !data.tableMissing) && (
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 px-3 py-2.5 text-xs text-slate-600 dark:border-slate-800 dark:text-slate-400">
            <span className="tabular-nums">
              {formatFaNumber(
                (logSource === 'users' ? userActivity?.pagination.total : data?.pagination.total) || 0
              )}{' '}
              گزارش · صفحه{' '}
              {formatFaNumber(
                (logSource === 'users' ? userActivity?.pagination.page : data?.pagination.page) || 1
              )}{' '}
              از{' '}
              {formatFaNumber(
                (logSource === 'users'
                  ? userActivity?.pagination.totalPages
                  : data?.pagination.totalPages) || 1
              )}
            </span>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                disabled={
                  ((logSource === 'users' ? userActivity?.pagination.page : data?.pagination.page) || 1) <=
                  1
                }
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 disabled:opacity-40 dark:border-slate-700"
              >
                <ChevronRight className="h-3.5 w-3.5" />
                <span>قبلی</span>
              </button>
              <button
                type="button"
                disabled={
                  ((logSource === 'users' ? userActivity?.pagination.page : data?.pagination.page) || 1) >=
                  ((logSource === 'users'
                    ? userActivity?.pagination.totalPages
                    : data?.pagination.totalPages) || 1)
                }
                onClick={() => setPage((p) => p + 1)}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 disabled:opacity-40 dark:border-slate-700"
              >
                <span>بعدی</span>
                <ChevronLeft className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
