import { useCallback, useEffect, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  ChevronLeft,
  ChevronRight,
  RefreshCw,
  Search,
  Eye,
  MoreHorizontal,
  MailCheck,
  Ban,
  CheckCircle2,
  LogOut,
  KeyRound,
} from 'lucide-react';
import { apiRequest, ApiError } from '../lib/api';
import { formatFaDateTime, formatFaNumber, formatRelativeFa, shortenId } from '../lib/format';
import type {
  UserDirectoryItem,
  UserFilter,
  UserSortBy,
  UsersListResponse,
} from '../types/admin';
import { ConfirmActionModal } from './ui/ConfirmActionModal';
import { useToast } from './ui/Toast';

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

type QuickActionType = 'send-reset' | 'confirm-email' | 'sign-out' | 'ban' | 'unban';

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

  const [data, setData] = useState<UsersListResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [openMenuUserId, setOpenMenuUserId] = useState<string | null>(null);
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

  useEffect(() => {
    if (!openMenuUserId) return;
    const close = () => setOpenMenuUserId(null);
    window.addEventListener('click', close);
    return () => window.removeEventListener('click', close);
  }, [openMenuUserId]);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const qs = new URLSearchParams({
        search,
        filter,
        sortBy,
        sortDir,
        page: String(page),
        limit: '20',
      });
      const res = await apiRequest<UsersListResponse>(`/api/admin/users?${qs.toString()}`);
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

  const toggleSort = (col: UserSortBy) => {
    if (sortBy === col) {
      setSortDir((d) => (d === 'desc' ? 'asc' : 'desc'));
    } else {
      setSortBy(col);
      setSortDir('desc');
    }
    setPage(1);
  };

  const renderSortIcon = (col: UserSortBy) => {
    if (sortBy !== col) return null;
    return sortDir === 'desc' ? (
      <ArrowDown className="h-3.5 w-3.5 text-teal-700 dark:text-teal-400" />
    ) : (
      <ArrowUp className="h-3.5 w-3.5 text-teal-700 dark:text-teal-400" />
    );
  };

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
      await load();
    } catch (err) {
      setActionError(err instanceof ApiError ? err.message : 'اجرای عملیات با خطا مواجه شد.');
    } finally {
      setActionBusy(false);
    }
  };

  return (
    <div className="min-w-0 space-y-4 sm:space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-lg font-bold text-slate-900 sm:text-xl dark:text-slate-100">مدیریت کاربران</h1>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            جستجو بر اساس ایمیل، handle، نام نمایشی، شماره موبایل یا user_id
          </p>
        </div>
        <button
          type="button"
          onClick={load}
          className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800 whitespace-nowrap"
        >
          <RefreshCw className="h-3.5 w-3.5" />
          <span>بروزرسانی</span>
        </button>
      </div>

      <div className="flex min-w-0 flex-col gap-3 rounded-xl border border-slate-200 bg-white p-3 dark:border-slate-800 dark:bg-slate-900 sm:p-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="relative w-full min-w-0 lg:max-w-sm">
          <Search className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="search"
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            placeholder="جستجو ایمیل، handle، نام، موبایل..."
            className="w-full rounded-lg border border-slate-300 bg-slate-50 py-2 pl-3 pr-9 text-slate-900 outline-none transition-colors focus:border-teal-600 focus:bg-white focus:ring-2 focus:ring-teal-600/20 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:focus:bg-slate-950"
          />
        </div>

        <div className="flex max-w-full flex-wrap items-center gap-1 rounded-lg bg-slate-100 p-1 dark:bg-slate-800/80">
          {FILTER_OPTIONS.map((opt) => (
            <button
              key={opt.value}
              type="button"
              onClick={() => {
                setFilter(opt.value);
                setPage(1);
              }}
              className={`rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                filter === opt.value
                  ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-900 dark:text-teal-300'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/35 dark:text-rose-300">
          {error}
        </div>
      )}

      <div className="space-y-2 lg:hidden">
        {loading ? (
          Array.from({ length: 5 }).map((_, i) => (
            <div
              key={i}
              className="h-24 animate-pulse rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900"
            />
          ))
        ) : !data || data.items.length === 0 ? (
          <div className="rounded-xl border border-slate-200 bg-white px-4 py-10 text-center text-sm text-slate-500 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-400">
            هیچ کاربری با فیلتر و جستجوی فعلی پیدا نشد.
          </div>
        ) : (
          data.items.map((u) => (
            <article
              key={u.id}
              className="min-w-0 rounded-xl border border-slate-200 bg-white p-3 dark:border-slate-800 dark:bg-slate-900"
            >
              <button type="button" onClick={() => onSelectUser(u.id)} className="w-full min-w-0 text-right">
                <div className="truncate font-medium text-slate-900 dark:text-slate-100">
                  {u.displayName || 'بدون نام نمایشی'}
                  {u.handle && (
                    <span className="mr-2 font-mono text-xs font-normal text-slate-500 ltr-inline dark:text-slate-400">
                      @{u.handle}
                    </span>
                  )}
                </div>
                <div className="mt-1 truncate text-xs text-slate-500 ltr-inline text-right dark:text-slate-400">
                  {u.email || 'بدون ایمیل'}
                </div>
              </button>
              <div className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] text-slate-500 dark:text-slate-400">
                {u.isBanned ? (
                  <span className="font-medium text-rose-600 dark:text-rose-400">مسدود</span>
                ) : u.isEmailConfirmed ? (
                  <span className="font-medium text-emerald-700 dark:text-emerald-400">فعال</span>
                ) : (
                  <span className="font-medium text-amber-700 dark:text-amber-400">تأییدنشده</span>
                )}
                <span aria-hidden="true">·</span>
                <span>{u.hasSnapshot ? 'همگام‌شده' : 'بدون سینک'}</span>
                <span aria-hidden="true">·</span>
                <span className="tabular-nums">{formatRelativeFa(u.lastSignInAt)}</span>
              </div>
              <div className="mt-3 flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => onSelectUser(u.id)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:border-slate-700 dark:text-slate-200"
                >
                  <Eye className="h-3.5 w-3.5" />
                  <span>جزئیات</span>
                </button>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setOpenMenuUserId((curr) => (curr === u.id ? null : u.id));
                  }}
                  className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 text-slate-500 dark:border-slate-700"
                  aria-label="منوی سریع کاربر"
                >
                  <MoreHorizontal className="h-4 w-4" />
                </button>
              </div>
              {openMenuUserId === u.id && (
                <div
                  onClick={(e) => e.stopPropagation()}
                  className="mt-2 rounded-xl border border-slate-200 bg-slate-50 py-1.5 text-right dark:border-slate-700 dark:bg-slate-950"
                >
                  <button
                    type="button"
                    onClick={() => {
                      setOpenMenuUserId(null);
                      setActionError(null);
                      setQuickAction({ type: 'send-reset', user: u });
                    }}
                    className="flex w-full items-center gap-2 px-3 py-2 text-xs text-slate-700 dark:text-slate-200"
                  >
                    <KeyRound className="h-3.5 w-3.5 text-slate-400" />
                    <span>ارسال لینک بازیابی رمز</span>
                  </button>
                  {!u.isEmailConfirmed && (
                    <button
                      type="button"
                      onClick={() => {
                        setOpenMenuUserId(null);
                        setActionError(null);
                        setQuickAction({ type: 'confirm-email', user: u });
                      }}
                      className="flex w-full items-center gap-2 px-3 py-2 text-xs text-slate-700 dark:text-slate-200"
                    >
                      <MailCheck className="h-3.5 w-3.5 text-emerald-600" />
                      <span>تأیید دستی ایمیل</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      setOpenMenuUserId(null);
                      setActionError(null);
                      setQuickAction({ type: 'sign-out', user: u });
                    }}
                    className="flex w-full items-center gap-2 px-3 py-2 text-xs text-slate-700 dark:text-slate-200"
                  >
                    <LogOut className="h-3.5 w-3.5 text-slate-400" />
                    <span>خروج اجباری نشست‌ها</span>
                  </button>
                  {u.isBanned ? (
                    <button
                      type="button"
                      onClick={() => {
                        setOpenMenuUserId(null);
                        setActionError(null);
                        setQuickAction({ type: 'unban', user: u });
                      }}
                      className="flex w-full items-center gap-2 px-3 py-2 text-xs text-emerald-700 dark:text-emerald-400"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      <span>رفع مسدودیت</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        setOpenMenuUserId(null);
                        setActionError(null);
                        setQuickAction({ type: 'ban', user: u });
                      }}
                      className="flex w-full items-center gap-2 px-3 py-2 text-xs text-rose-600 dark:text-rose-400"
                    >
                      <Ban className="h-3.5 w-3.5" />
                      <span>مسدودسازی کاربر</span>
                    </button>
                  )}
                </div>
              )}
            </article>
          ))
        )}
        {data && (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-3 py-3 text-xs text-slate-600 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-400">
            <span className="tabular-nums">
              مجموع: {formatFaNumber(data.pagination.total)} کاربر · صفحه{' '}
              {formatFaNumber(data.pagination.page)} از {formatFaNumber(data.pagination.totalPages)}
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

      <div className="hidden overflow-hidden rounded-xl border border-slate-200 bg-white lg:block dark:border-slate-800 dark:bg-slate-900">
        <div className="max-w-full overflow-x-auto">
          <table className="w-full min-w-[820px] border-collapse text-right text-sm">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/80 text-xs font-semibold text-slate-600 dark:border-slate-800 dark:bg-slate-950/50 dark:text-slate-300">
                <th className="px-4 py-3">کاربر</th>
                <th className="px-4 py-3">وضعیت حساب</th>
                <th className="px-4 py-3">
                  <button
                    type="button"
                    onClick={() => toggleSort('created_at')}
                    className="inline-flex items-center gap-1 hover:text-slate-900 dark:hover:text-white"
                  >
                    <span>ثبت‌نام</span>
                    {renderSortIcon('created_at')}
                  </button>
                </th>
                <th className="px-4 py-3">
                  <button
                    type="button"
                    onClick={() => toggleSort('last_sign_in_at')}
                    className="inline-flex items-center gap-1 hover:text-slate-900 dark:hover:text-white"
                  >
                    <span>آخرین ورود</span>
                    {renderSortIcon('last_sign_in_at')}
                  </button>
                </th>
                <th className="px-4 py-3">
                  <button
                    type="button"
                    onClick={() => toggleSort('snapshot_updated_at')}
                    className="inline-flex items-center gap-1 hover:text-slate-900 dark:hover:text-white"
                  >
                    <span>همگام‌سازی ابری</span>
                    {renderSortIcon('snapshot_updated_at')}
                  </button>
                </th>
                <th className="px-4 py-3 text-left">اقدامات</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
              {loading ? (
                Array.from({ length: 6 }).map((_, i) => (
                  <tr key={i}>
                    <td colSpan={6} className="px-4 py-3.5">
                      <div className="h-5 animate-pulse rounded bg-slate-100 dark:bg-slate-800" />
                    </td>
                  </tr>
                ))
              ) : !data || data.items.length === 0 ? (
                <tr>
                  <td
                    colSpan={6}
                    className="px-4 py-12 text-center text-sm text-slate-500 dark:text-slate-400"
                  >
                    هیچ کاربری با فیلتر و جستجوی فعلی پیدا نشد.
                  </td>
                </tr>
              ) : (
                data.items.map((u) => (
                  <tr
                    key={u.id}
                    className="transition-colors hover:bg-slate-50/80 dark:hover:bg-slate-800/40"
                  >
                    <td className="px-4 py-3">
                      <button
                        type="button"
                        onClick={() => onSelectUser(u.id)}
                        className="group text-right"
                      >
                        <div className="font-medium text-slate-900 group-hover:text-teal-700 dark:text-slate-100 dark:group-hover:text-teal-400">
                          {u.displayName || 'بدون نام نمایشی'}
                          {u.handle && (
                            <span className="mr-2 font-mono text-xs font-normal text-slate-500 dark:text-slate-400 ltr-inline">
                              @{u.handle}
                            </span>
                          )}
                        </div>
                        <div className="mt-0.5 flex flex-wrap items-center gap-x-2 text-xs text-slate-500 dark:text-slate-400">
                          <span className="ltr-inline font-mono">{u.email || 'بدون ایمیل'}</span>
                          {u.phone && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="ltr-inline font-mono">{u.phone}</span>
                            </>
                          )}
                          <span aria-hidden="true">·</span>
                          <span className="ltr-inline font-mono text-[11px]">{shortenId(u.id)}</span>
                        </div>
                      </button>
                    </td>

                    <td className="px-4 py-3 text-xs">
                      <div className="flex flex-col gap-0.5">
                        {u.isBanned ? (
                          <span className="font-medium text-rose-600 dark:text-rose-400">مسدود</span>
                        ) : u.isEmailConfirmed ? (
                          <span className="font-medium text-emerald-700 dark:text-emerald-400">
                            فعال · ایمیل تأییدشده
                          </span>
                        ) : (
                          <span className="font-medium text-amber-700 dark:text-amber-400">
                            تأییدنشده
                          </span>
                        )}
                      </div>
                    </td>

                    <td className="px-4 py-3 text-xs tabular-nums text-slate-600 dark:text-slate-300">
                      {formatFaDateTime(u.createdAt)}
                    </td>

                    <td className="px-4 py-3 text-xs text-slate-600 dark:text-slate-300">
                      <span className="tabular-nums">{formatRelativeFa(u.lastSignInAt)}</span>
                    </td>

                    <td className="px-4 py-3 text-xs">
                      {u.hasSnapshot ? (
                        <div>
                          <span className="font-medium text-teal-700 dark:text-teal-400">
                            همگام‌شده
                          </span>
                          <span className="block text-[11px] tabular-nums text-slate-500 dark:text-slate-400">
                            {formatRelativeFa(u.snapshotUpdatedAt)}
                          </span>
                        </div>
                      ) : (
                        <span className="text-slate-400 dark:text-slate-500">
                          بدون اسنپ‌شات
                        </span>
                      )}
                    </td>

                    <td className="px-4 py-3 text-left">
                      <div className="relative inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => onSelectUser(u.id)}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:border-teal-600/50 hover:text-teal-700 dark:border-slate-700 dark:text-slate-200 dark:hover:border-teal-500/50 dark:hover:text-teal-400 whitespace-nowrap"
                        >
                          <Eye className="h-3.5 w-3.5" />
                          <span>جزئیات</span>
                        </button>

                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setOpenMenuUserId((curr) => (curr === u.id ? null : u.id));
                          }}
                          className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-transparent text-slate-500 hover:border-slate-200 hover:bg-slate-100 hover:text-slate-800 dark:hover:border-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-100"
                          aria-label="منوی سریع کاربر"
                        >
                          <MoreHorizontal className="h-4 w-4" />
                        </button>

                        {openMenuUserId === u.id && (
                          <div
                            onClick={(e) => e.stopPropagation()}
                            className="absolute left-0 top-9 z-30 w-48 rounded-xl border border-slate-200 bg-white py-1.5 text-right shadow-xl dark:border-slate-700 dark:bg-slate-900"
                          >
                            <button
                              type="button"
                              onClick={() => {
                                setOpenMenuUserId(null);
                                setActionError(null);
                                setQuickAction({ type: 'send-reset', user: u });
                              }}
                              className="flex w-full items-center gap-2 px-3 py-2 text-xs text-slate-700 hover:bg-slate-50 dark:text-slate-200 dark:hover:bg-slate-800"
                            >
                              <KeyRound className="h-3.5 w-3.5 text-slate-400" />
                              <span>ارسال لینک بازیابی رمز</span>
                            </button>

                            {!u.isEmailConfirmed && (
                              <button
                                type="button"
                                onClick={() => {
                                  setOpenMenuUserId(null);
                                  setActionError(null);
                                  setQuickAction({ type: 'confirm-email', user: u });
                                }}
                                className="flex w-full items-center gap-2 px-3 py-2 text-xs text-slate-700 hover:bg-slate-50 dark:text-slate-200 dark:hover:bg-slate-800"
                              >
                                <MailCheck className="h-3.5 w-3.5 text-emerald-600" />
                                <span>تأیید دستی ایمیل</span>
                              </button>
                            )}

                            <button
                              type="button"
                              onClick={() => {
                                setOpenMenuUserId(null);
                                setActionError(null);
                                setQuickAction({ type: 'sign-out', user: u });
                              }}
                              className="flex w-full items-center gap-2 px-3 py-2 text-xs text-slate-700 hover:bg-slate-50 dark:text-slate-200 dark:hover:bg-slate-800"
                            >
                              <LogOut className="h-3.5 w-3.5 text-slate-400" />
                              <span>خروج اجباری نشست‌ها</span>
                            </button>

                            {u.isBanned ? (
                              <button
                                type="button"
                                onClick={() => {
                                  setOpenMenuUserId(null);
                                  setActionError(null);
                                  setQuickAction({ type: 'unban', user: u });
                                }}
                                className="flex w-full items-center gap-2 px-3 py-2 text-xs text-emerald-700 hover:bg-emerald-50 dark:text-emerald-400 dark:hover:bg-emerald-950/30"
                              >
                                <CheckCircle2 className="h-3.5 w-3.5" />
                                <span>رفع مسدودیت</span>
                              </button>
                            ) : (
                              <button
                                type="button"
                                onClick={() => {
                                  setOpenMenuUserId(null);
                                  setActionError(null);
                                  setQuickAction({ type: 'ban', user: u });
                                }}
                                className="flex w-full items-center gap-2 px-3 py-2 text-xs text-rose-600 hover:bg-rose-50 dark:text-rose-400 dark:hover:bg-rose-950/30"
                              >
                                <Ban className="h-3.5 w-3.5" />
                                <span>مسدودسازی کاربر</span>
                              </button>
                            )}
                          </div>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {data && (
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 px-4 py-3 text-xs text-slate-600 dark:border-slate-800 dark:text-slate-400">
            <span className="tabular-nums">
              مجموع: {formatFaNumber(data.pagination.total)} کاربر · صفحه{' '}
              {formatFaNumber(data.pagination.page)} از {formatFaNumber(data.pagination.totalPages)}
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
            : quickAction?.type === 'confirm-email'
              ? 'تأیید دستی ایمیل کاربر'
              : quickAction?.type === 'sign-out'
                ? 'خروج اجباری از همه نشست‌ها'
                : quickAction?.type === 'unban'
                  ? 'رفع مسدودیت کاربر'
                  : 'مسدودسازی حساب کاربر'
        }
        description={
          quickAction
            ? `کاربر هدف: ${quickAction.user.displayName || ''} (${quickAction.user.email || quickAction.user.id})`
            : ''
        }
        confirmLabel={
          quickAction?.type === 'ban'
            ? 'اعمال مسدودیت'
            : quickAction?.type === 'sign-out'
              ? 'لغو نشست‌ها'
              : 'تأیید و اجرا'
        }
        tone={quickAction?.type === 'ban' ? 'danger' : 'primary'}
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
