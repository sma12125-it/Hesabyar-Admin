import { useCallback, useEffect, useState } from 'react';
import {
  Ban,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Eye,
  KeyRound,
  LogOut,
  MailCheck,
  Search,
  Trash2,
} from 'lucide-react';
import { ApiError, apiGetSwr, apiRequest, peekAdminCache } from '../lib/api';
import { formatFaNumber, formatRelativeFa } from '../lib/format';
import type {
  UserDirectoryItem,
  UserFilter,
  UserSortBy,
  UsersListResponse,
} from '../types/admin';
import { ConfirmActionModal } from './ui/ConfirmActionModal';
import { useToast } from './ui/Toast';
import { ActionMenu } from './ui/ActionMenu';
import { FilterChoice, FilterPopover } from './ui/FilterPopover';
import { PageHeader, RefreshButton } from './ui/PageHeader';
import { StatusPill, UserAvatar } from './ui/UserAvatar';

interface UsersViewProps {
  initialSearch?: string;
  initialFilter?: UserFilter;
  onSelectUser: (userId: string) => void;
}

const FILTER_OPTIONS: Array<{ value: UserFilter; label: string }> = [
  { value: 'all', label: 'همه' },
  { value: 'active', label: 'فعال' },
  { value: 'banned', label: 'مسدود' },
  { value: 'confirmed', label: 'تأییدشده' },
  { value: 'unconfirmed', label: 'تأییدنشده' },
  { value: 'synced', label: 'دارای سینک' },
  { value: 'unsynced', label: 'بدون سینک' },
];

const SORT_OPTIONS: Array<{ value: UserSortBy; label: string }> = [
  { value: 'created_at', label: 'ثبت‌نام' },
  { value: 'last_sign_in_at', label: 'آخرین ورود' },
  { value: 'snapshot_updated_at', label: 'همگام‌سازی' },
];

type QuickActionType = 'send-reset' | 'send-deletion-link' | 'confirm-email' | 'sign-out' | 'ban' | 'unban';

function userStatus(user: UserDirectoryItem): { label: string; tone: 'success' | 'warning' | 'danger' } {
  if (user.isBanned) return { label: 'مسدود', tone: 'danger' };
  if (user.isEmailConfirmed) return { label: 'فعال', tone: 'success' };
  return { label: 'تأییدنشده', tone: 'warning' };
}

export function UsersView({
  initialSearch = '',
  initialFilter = 'all',
  onSelectUser,
}: UsersViewProps) {
  const { pushToast } = useToast();
  const [searchInput, setSearchInput] = useState(initialSearch);
  const [search, setSearch] = useState(initialSearch);
  const [filter, setFilter] = useState<UserFilter>(initialFilter);
  const [sortBy, setSortBy] = useState<UserSortBy>('created_at');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');
  const [page, setPage] = useState(1);

  const initialUsersPath = `/api/admin/users?${new URLSearchParams({
    search: initialSearch,
    filter: initialFilter,
    sortBy: 'created_at',
    sortDir: 'desc',
    page: '1',
    limit: '20',
  }).toString()}`;
  const [data, setData] = useState<UsersListResponse | null>(() => peekAdminCache<UsersListResponse>(initialUsersPath));
  const [loading, setLoading] = useState(() => !peekAdminCache(initialUsersPath));
  const [error, setError] = useState<string | null>(null);

  const [quickAction, setQuickAction] = useState<{
    type: QuickActionType;
    user: UserDirectoryItem;
  } | null>(null);
  const [banDuration, setBanDuration] = useState<'24h' | '7d' | '30d' | 'permanent'>('7d');
  const [actionBusy, setActionBusy] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  useEffect(() => {
    setSearchInput(initialSearch);
    setSearch(initialSearch);
    setPage(1);
  }, [initialSearch]);

  useEffect(() => {
    setFilter(initialFilter);
    setPage(1);
  }, [initialFilter]);

  useEffect(() => {
    const t = window.setTimeout(() => {
      setSearch(searchInput.trim());
      setPage(1);
    }, 320);
    return () => window.clearTimeout(t);
  }, [searchInput]);

  const load = useCallback(async (fresh = false) => {
    setError(null);
    const qs = new URLSearchParams({
      search,
      filter,
      sortBy,
      sortDir,
      page: String(page),
      limit: '20',
    });
    const path = `/api/admin/users?${qs.toString()}`;
    try {
      const res = await apiGetSwr<UsersListResponse>(path, {
        fresh,
        onCache: (cached) => {
          setData(cached);
          setLoading(false);
        },
      });
      setData(res);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'خطا در دریافت لیست کاربران');
    } finally {
      setLoading(false);
    }
  }, [search, filter, sortBy, sortDir, page]);

  useEffect(() => {
    load();
  }, [load]);

  const executeQuickAction = async ({ reason }: { reason: string }) => {
    if (!quickAction) return;
    setActionBusy(true);
    setActionError(null);
    try {
      const { type, user } = quickAction;
      if (type === 'send-reset') {
        const res = await apiRequest<{ message: string; warning?: string }>(
          `/api/admin/users/${user.id}/send-reset`,
          { method: 'POST', body: JSON.stringify({ reason, useSmtp: true }) }
        );
        pushToast({
          tone: res.warning ? 'warning' : 'success',
          title: res.message,
          description: res.warning,
        });
      } else if (type === 'send-deletion-link') {
        const res = await apiRequest<{ message: string }>(
          `/api/admin/users/${user.id}/send-deletion-link`,
          { method: 'POST', body: JSON.stringify({ reason }) }
        );
        pushToast({ tone: 'success', title: res.message });
      } else if (type === 'confirm-email') {
        const res = await apiRequest<{ message: string }>(
          `/api/admin/users/${user.id}/confirm-email`,
          { method: 'POST', body: JSON.stringify({ reason }) }
        );
        pushToast({ tone: 'success', title: res.message });
      } else if (type === 'sign-out') {
        const res = await apiRequest<{ message: string }>(
          `/api/admin/users/${user.id}/sign-out`,
          { method: 'POST', body: JSON.stringify({ reason }) }
        );
        pushToast({ tone: 'success', title: res.message });
      } else if (type === 'ban') {
        const res = await apiRequest<{ message: string }>(`/api/admin/users/${user.id}/ban`, {
          method: 'POST',
          body: JSON.stringify({ reason, duration: banDuration }),
        });
        pushToast({ tone: 'success', title: res.message });
      } else if (type === 'unban') {
        const res = await apiRequest<{ message: string }>(`/api/admin/users/${user.id}/ban`, {
          method: 'POST',
          body: JSON.stringify({ reason, duration: 'unban' }),
        });
        pushToast({ tone: 'success', title: res.message });
      }
      setQuickAction(null);
      await load(true);
    } catch (err) {
      setActionError(err instanceof ApiError ? err.message : 'اجرای عملیات با خطا مواجه شد.');
    } finally {
      setActionBusy(false);
    }
  };

  const activeFilterCount = (filter !== 'all' ? 1 : 0) + (sortBy !== 'created_at' || sortDir !== 'desc' ? 1 : 0);

  return (
    <div className="min-w-0 space-y-3">
      <PageHeader
        title="مدیریت کاربران"
        description="جستجو بر اساس ایمیل، handle، نام نمایشی، شماره موبایل یا user_id"
        accent="indigo"
        actions={<RefreshButton onClick={() => void load(true)} />}
      />

      <div className="flex min-w-0 items-center gap-2">
        <div className="relative min-w-0 flex-1">
          <Search className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-indigo-400" />
          <input
            type="search"
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            placeholder="جستجو ایمیل، handle، نام..."
            className="h-10 w-full rounded-xl border border-slate-200 bg-white py-2 pl-3 pr-9 text-slate-900 outline-none transition-colors focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
          />
        </div>
        <FilterPopover activeCount={activeFilterCount}>
          <p className="mb-2 text-[11px] font-semibold text-slate-500 dark:text-slate-400">وضعیت حساب</p>
          <div className="flex flex-wrap gap-1.5">
            {FILTER_OPTIONS.map((opt) => (
              <FilterChoice
                key={opt.value}
                active={filter === opt.value}
                label={opt.label}
                onClick={() => {
                  setFilter(opt.value);
                  setPage(1);
                }}
              />
            ))}
          </div>
          <p className="mb-2 mt-3 text-[11px] font-semibold text-slate-500 dark:text-slate-400">مرتب‌سازی</p>
          <div className="flex flex-wrap gap-1.5">
            {SORT_OPTIONS.map((opt) => (
              <FilterChoice
                key={opt.value}
                active={sortBy === opt.value}
                label={opt.label}
                onClick={() => {
                  if (sortBy === opt.value) {
                    setSortDir((d) => (d === 'desc' ? 'asc' : 'desc'));
                  } else {
                    setSortBy(opt.value);
                    setSortDir('desc');
                  }
                  setPage(1);
                }}
              />
            ))}
          </div>
          <p className="mt-2 text-[11px] text-slate-500 dark:text-slate-400">
            جهت فعلی: {sortDir === 'desc' ? 'نزولی' : 'صعودی'}
          </p>
        </FilterPopover>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/35 dark:text-rose-300">
          {error}
        </div>
      )}

      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
        {loading && !data ? (
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {Array.from({ length: 8 }).map((_, i) => (
              <div key={i} className="h-12 animate-pulse bg-slate-50/80 dark:bg-slate-800/40" />
            ))}
          </div>
        ) : !data || data.items.length === 0 ? (
          <div className="px-4 py-10 text-center text-sm text-slate-500 dark:text-slate-400">
            هیچ کاربری با فیلتر و جستجوی فعلی پیدا نشد.
          </div>
        ) : (
          <ul className="divide-y divide-slate-100 dark:divide-slate-800">
            {data.items.map((u) => {
              const status = userStatus(u);
              const title = u.displayName || u.email || 'بدون نام نمایشی';
              return (
                <li key={u.id}>
                  <div
                    role="button"
                    tabIndex={0}
                    data-user-row="true"
                    onClick={() => onSelectUser(u.id)}
                    onKeyDown={(event) => {
                      if (event.key === 'Enter' || event.key === ' ') {
                        event.preventDefault();
                        onSelectUser(u.id);
                      }
                    }}
                    className="flex min-w-0 cursor-pointer items-center gap-2.5 px-3 py-2 transition-colors hover:bg-indigo-50/60 dark:hover:bg-indigo-950/20"
                  >
                    <UserAvatar name={title} banned={u.isBanned} size="sm" />
                    <div className="min-w-0 flex-1">
                      <div className="flex min-w-0 items-center gap-2">
                        <p className="min-w-0 truncate text-sm font-semibold text-slate-900 dark:text-slate-100">
                          {u.displayName || 'بدون نام نمایشی'}
                        </p>
                        <span className="hidden sm:inline">
                          <StatusPill tone={status.tone}>{status.label}</StatusPill>
                        </span>
                        {u.hasSnapshot ? (
                          <span className="hidden md:inline">
                            <StatusPill tone="info">همگام</StatusPill>
                          </span>
                        ) : null}
                      </div>
                      <p className="truncate text-[11px] text-slate-500 ltr-inline text-right dark:text-slate-400">
                        {u.email || u.handle || 'بدون ایمیل'}
                      </p>
                    </div>
                    <span className="sm:hidden">
                      <StatusPill tone={status.tone}>{status.label}</StatusPill>
                    </span>
                    <span className="hidden shrink-0 text-[11px] tabular-nums text-slate-500 lg:inline dark:text-slate-400">
                      {formatRelativeFa(u.lastSignInAt)}
                    </span>
                    <div
                      onClick={(event) => event.stopPropagation()}
                      onKeyDown={(event) => event.stopPropagation()}
                    >
                      <ActionMenu
                        ariaLabel={`اقدامات ${title}`}
                        items={[
                          {
                            id: 'details',
                            label: 'جزئیات',
                            tone: 'accent',
                            icon: <Eye className="h-3.5 w-3.5" />,
                            onSelect: () => onSelectUser(u.id),
                          },
                          {
                            id: 'reset',
                            label: 'ارسال لینک بازیابی رمز',
                            icon: <KeyRound className="h-3.5 w-3.5" />,
                            onSelect: () => {
                              setActionError(null);
                              setQuickAction({ type: 'send-reset', user: u });
                            },
                          },
                          {
                            id: 'delete-link',
                            label: 'ارسال لینک حذف حساب',
                            tone: 'danger',
                            hidden: !u.email,
                            icon: <Trash2 className="h-3.5 w-3.5" />,
                            onSelect: () => {
                              setActionError(null);
                              setQuickAction({ type: 'send-deletion-link', user: u });
                            },
                          },
                          {
                            id: 'confirm',
                            label: 'تأیید دستی ایمیل',
                            hidden: u.isEmailConfirmed,
                            icon: <MailCheck className="h-3.5 w-3.5 text-emerald-600" />,
                            onSelect: () => {
                              setActionError(null);
                              setQuickAction({ type: 'confirm-email', user: u });
                            },
                          },
                          {
                            id: 'signout',
                            label: 'خروج اجباری نشست‌ها',
                            icon: <LogOut className="h-3.5 w-3.5" />,
                            onSelect: () => {
                              setActionError(null);
                              setQuickAction({ type: 'sign-out', user: u });
                            },
                          },
                          u.isBanned
                            ? {
                                id: 'unban',
                                label: 'رفع مسدودیت',
                                tone: 'success',
                                icon: <CheckCircle2 className="h-3.5 w-3.5" />,
                                onSelect: () => {
                                  setActionError(null);
                                  setQuickAction({ type: 'unban', user: u });
                                },
                              }
                            : {
                                id: 'ban',
                                label: 'مسدودسازی کاربر',
                                tone: 'danger',
                                icon: <Ban className="h-3.5 w-3.5" />,
                                onSelect: () => {
                                  setActionError(null);
                                  setQuickAction({ type: 'ban', user: u });
                                },
                              },
                        ]}
                      />
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
        )}

        {data && (
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 px-3 py-2.5 text-xs text-slate-600 dark:border-slate-800 dark:text-slate-400">
            <span className="tabular-nums">
              {formatFaNumber(data.pagination.total)} کاربر · صفحه {formatFaNumber(data.pagination.page)} از{' '}
              {formatFaNumber(data.pagination.totalPages)}
            </span>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                disabled={data.pagination.page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 hover:bg-slate-50 disabled:opacity-40 dark:border-slate-700 dark:hover:bg-slate-800"
              >
                <ChevronRight className="h-3.5 w-3.5" />
                <span>قبلی</span>
              </button>
              <button
                type="button"
                disabled={data.pagination.page >= data.pagination.totalPages}
                onClick={() => setPage((p) => p + 1)}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 hover:bg-slate-50 disabled:opacity-40 dark:border-slate-700 dark:hover:bg-slate-800"
              >
                <span>بعدی</span>
                <ChevronLeft className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        )}
      </div>

      <ConfirmActionModal
        open={Boolean(quickAction)}
        title={
          quickAction?.type === 'send-reset'
            ? 'ارسال لینک بازیابی رمز عبور'
            : quickAction?.type === 'send-deletion-link'
              ? 'ارسال لینک حذف حساب کاربری'
            : quickAction?.type === 'confirm-email'
              ? 'تأیید دستی ایمیل کاربر'
              : quickAction?.type === 'sign-out'
                ? 'خروج اجباری از همه نشست‌ها'
                : quickAction?.type === 'unban'
                  ? 'رفع مسدودیت کاربر'
                  : 'مسدودسازی حساب کاربر'
        }
        description={
          quickAction?.type === 'send-deletion-link'
            ? `برای ${quickAction.user.displayName || 'کاربر'} (${quickAction.user.email || quickAction.user.id}) ایمیل هشدار حذف دائمی حساب و لینک تأیید ارسال می‌شود. حساب تا وقتی کاربر لینک را تأیید نکند حذف نمی‌شود.`
            : quickAction
              ? `کاربر هدف: ${quickAction.user.displayName || ''} (${quickAction.user.email || quickAction.user.id})`
              : ''
        }
        confirmLabel={
          quickAction?.type === 'ban'
            ? 'اعمال مسدودیت'
            : quickAction?.type === 'sign-out'
              ? 'لغو نشست‌ها'
              : quickAction?.type === 'send-deletion-link'
                ? 'ارسال لینک حذف'
                : 'تأیید و اجرا'
        }
        tone={quickAction?.type === 'ban' || quickAction?.type === 'send-deletion-link' ? 'danger' : 'primary'}
        submitting={actionBusy}
        error={actionError}
        onClose={() => {
          if (!actionBusy) setQuickAction(null);
        }}
        onConfirm={executeQuickAction}
      >
        {quickAction?.type === 'ban' && (
          <div>
            <label className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-slate-300">
              مدت‌زمان مسدودیت
            </label>
            <select
              value={banDuration}
              onChange={(e) => setBanDuration(e.target.value as typeof banDuration)}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-slate-900 outline-none focus:border-teal-600 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
            >
              <option value="24h">۲۴ ساعت</option>
              <option value="7d">۷ روز</option>
              <option value="30d">۳۰ روز</option>
              <option value="permanent">دائمی</option>
            </select>
          </div>
        )}
      </ConfirmActionModal>
    </div>
  );
}
