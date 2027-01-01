import { useCallback, useEffect, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  RefreshCw,
  Search,
  Unlink,
  AlertTriangle,
} from 'lucide-react';
import { apiRequest, ApiError } from '../lib/api';
import {
  formatFaDateTime,
  formatFaNumber,
  getSharedKindLabel,
  shortenId,
} from '../lib/format';
import type { AuditWriteResult, SharingMonitorResponse } from '../types/admin';
import { ConfirmActionModal } from './ui/ConfirmActionModal';
import { useToast } from './ui/Toast';

interface SharingMonitorViewProps {
  onSelectUser: (userId: string) => void;
}

export function SharingMonitorView({ onSelectUser }: SharingMonitorViewProps) {
  const { pushToast } = useToast();
  const [section, setSection] = useState<'assets' | 'dong'>('assets');
  const [searchInput, setSearchInput] = useState('');
  const [search, setSearch] = useState('');
  const [kind, setKind] = useState('all');
  const [page, setPage] = useState(1);

  const [data, setData] = useState<SharingMonitorResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [revokeTarget, setRevokeTarget] = useState<{
    id: string;
    label: string;
    ownerHandle: string | null;
    granteeHandle: string | null;
  } | null>(null);
  const [busy, setBusy] = useState(false);
  const [modalError, setModalError] = useState<string | null>(null);

  useEffect(() => {
    const t = window.setTimeout(() => {
      setSearch(searchInput.trim());
      setPage(1);
    }, 300);
    return () => window.clearTimeout(t);
  }, [searchInput]);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const qs = new URLSearchParams({
        search,
        kind,
        page: String(page),
        limit: '25',
      });
      const res = await apiRequest<SharingMonitorResponse>(`/api/admin/sharing?${qs.toString()}`);
      setData(res);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'خطا در دریافت داده‌های اشتراک‌گذاری');
    } finally {
      setLoading(false);
    }
  }, [search, kind, page]);

  useEffect(() => {
    load();
  }, [load]);

  const handleRevoke = async ({ reason }: { reason: string }) => {
    if (!revokeTarget) return;
    setBusy(true);
    setModalError(null);
    try {
      const res = await apiRequest<{ message: string; audit?: AuditWriteResult }>(
        `/api/admin/sharing/assets/${revokeTarget.id}`,
        { method: 'DELETE', body: JSON.stringify({ reason }) }
      );
      pushToast({ tone: 'success', title: res.message });
      if (res.audit && !res.audit.saved && res.audit.error) {
        pushToast({ tone: 'warning', title: 'هشدار گزارش اقدام', description: res.audit.error });
      }
      setRevokeTarget(null);
      await load();
    } catch (err) {
      setModalError(err instanceof ApiError ? err.message : 'لغو اشتراک‌گذاری ناموفق بود.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="min-w-0 space-y-4 sm:space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-lg font-bold text-slate-900 sm:text-xl dark:text-slate-100">
            مانیتور اشتراک‌گذاری‌ها و دونگ
          </h1>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            فقط فراداده و ارتباط مالک/گیرنده نمایش داده می‌شود (بدون شماره کارت یا payload حساس)
          </p>
        </div>
        <button
          type="button"
          onClick={load}
          className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200"
        >
          <RefreshCw className="h-3.5 w-3.5" />
          <span>بروزرسانی</span>
        </button>
      </div>

      {data && data.warnings.length > 0 && (
        <div className="rounded-xl border border-amber-200 bg-amber-50/75 p-4 text-xs text-amber-800 dark:border-amber-900/60 dark:bg-amber-950/25 dark:text-amber-200">
          <div className="flex items-center gap-2 font-semibold">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            <span>هشدار اتصال جداول</span>
          </div>
          <ul className="mt-1.5 space-y-1">
            {data.warnings.map((w, i) => (
              <li key={i}>• {w}</li>
            ))}
          </ul>
        </div>
      )}

      <div className="flex min-w-0 flex-col gap-3 rounded-xl border border-slate-200 bg-white p-3 dark:border-slate-800 dark:bg-slate-900 sm:p-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex max-w-full items-center gap-1 overflow-x-auto rounded-lg bg-slate-100 p-1 dark:bg-slate-800/80">
          <button
            type="button"
            onClick={() => setSection('assets')}
            className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
              section === 'assets'
                ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-900 dark:text-teal-300'
                : 'text-slate-600 dark:text-slate-300'
            }`}
          >
            دارایی‌های اشتراکی ({formatFaNumber(data?.pagination.total ?? 0)})
          </button>
          <button
            type="button"
            onClick={() => setSection('dong')}
            className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
              section === 'dong'
                ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-900 dark:text-teal-300'
                : 'text-slate-600 dark:text-slate-300'
            }`}
          >
            رویدادهای دونگ ({formatFaNumber(data?.dongEvents.length ?? 0)})
          </button>
        </div>

        <div className="flex min-w-0 flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center">
          <div className="relative w-full min-w-0 sm:w-64">
            <Search className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="search"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="جستجو بر اساس handle یا عنوان..."
              className="w-full rounded-lg border border-slate-300 bg-slate-50 py-2 pl-3 pr-9 text-slate-900 outline-none focus:border-teal-600 focus:bg-white dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
            />
          </div>

          {section === 'assets' && (
            <select
              value={kind}
              onChange={(e) => {
                setKind(e.target.value);
                setPage(1);
              }}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-slate-700 outline-none focus:border-teal-600 sm:w-auto dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200"
            >
              <option value="all">همه انواع دارایی</option>
              {(data?.availableKinds || ['card', 'account']).map((k) => (
                <option key={k} value={k}>
                  {getSharedKindLabel(k)}
                </option>
              ))}
            </select>
          )}
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/35 dark:text-rose-300">
          {error}
        </div>
      )}

      {section === 'assets' ? (
        <>
        <div className="space-y-2 lg:hidden">
          {loading ? (
            Array.from({ length: 4 }).map((_, i) => (
              <div key={i} className="h-28 animate-pulse rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900" />
            ))
          ) : !data || data.sharedAssets.length === 0 ? (
            <div className="rounded-xl border border-slate-200 bg-white px-4 py-10 text-center text-xs text-slate-500 dark:border-slate-800 dark:bg-slate-900">
              موردی یافت نشد.
            </div>
          ) : (
            data.sharedAssets.map((s) => (
              <article key={s.id} className="min-w-0 rounded-xl border border-slate-200 bg-white p-3 dark:border-slate-800 dark:bg-slate-900">
                <div className="font-medium text-slate-900 dark:text-slate-100">{s.displayName || 'بدون برچسب'}</div>
                <div className="mt-0.5 text-[11px] text-slate-500">
                  {getSharedKindLabel(s.kind)} · <span className="ltr-inline font-mono">{shortenId(s.id)}</span>
                </div>
                <div className="mt-2 grid grid-cols-2 gap-2 text-xs">
                  <div className="min-w-0">
                    <p className="text-[11px] text-slate-500">مالک</p>
                    {s.ownerId ? (
                      <button type="button" onClick={() => onSelectUser(s.ownerId!)} className="truncate text-right hover:text-teal-700 dark:hover:text-teal-400">
                        {s.ownerDisplayName || s.ownerHandle || 'کاربر'}
                      </button>
                    ) : '—'}
                  </div>
                  <div className="min-w-0">
                    <p className="text-[11px] text-slate-500">گیرنده</p>
                    {s.granteeId ? (
                      <button type="button" onClick={() => onSelectUser(s.granteeId!)} className="truncate text-right hover:text-teal-700 dark:hover:text-teal-400">
                        {s.granteeDisplayName || s.granteeHandle || 'کاربر'}
                      </button>
                    ) : (s.granteeHandle ? `@${s.granteeHandle}` : '—')}
                  </div>
                </div>
                <div className="mt-3 flex items-center justify-between gap-2">
                  <span className="tabular-nums text-[11px] text-slate-500">{formatFaDateTime(s.updatedAt)}</span>
                  <button
                    type="button"
                    onClick={() => {
                      setModalError(null);
                      setRevokeTarget({
                        id: s.id,
                        label: s.displayName || getSharedKindLabel(s.kind),
                        ownerHandle: s.ownerHandle,
                        granteeHandle: s.granteeHandle,
                      });
                    }}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-rose-200 px-3 py-1.5 text-xs font-medium text-rose-700 dark:border-rose-900/60 dark:text-rose-300"
                  >
                    <Unlink className="h-3.5 w-3.5" />
                    <span>لغو اشتراک</span>
                  </button>
                </div>
              </article>
            ))
          )}
          {data && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white px-3 py-3 text-xs text-slate-600 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-400">
              <span className="tabular-nums">
                مجموع: {formatFaNumber(data.pagination.total)} · صفحه{' '}
                {formatFaNumber(data.pagination.page)} از {formatFaNumber(data.pagination.totalPages)}
              </span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={data.pagination.page <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 disabled:opacity-40 dark:border-slate-700"
                >
                  <ChevronRight className="h-3.5 w-3.5" />
                  <span>قبلی</span>
                </button>
                <button
                  type="button"
                  disabled={data.pagination.page >= data.pagination.totalPages}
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
        <div className="hidden overflow-hidden rounded-xl border border-slate-200 bg-white lg:block dark:border-slate-800 dark:bg-slate-900">
          <div className="max-w-full overflow-x-auto">
            <table className="w-full min-w-[780px] border-collapse text-right text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/80 font-semibold text-slate-600 dark:border-slate-800 dark:bg-slate-950/50 dark:text-slate-300">
                  <th className="px-4 py-3">نوع / برچسب</th>
                  <th className="px-4 py-3">مالک</th>
                  <th className="px-4 py-3">گیرنده</th>
                  <th className="px-4 py-3">آخرین تغییر</th>
                  <th className="px-4 py-3 text-left">اقدام</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                {loading ? (
                  Array.from({ length: 5 }).map((_, i) => (
                    <tr key={i}>
                      <td colSpan={5} className="px-4 py-3.5">
                        <div className="h-4 animate-pulse rounded bg-slate-100 dark:bg-slate-800" />
                      </td>
                    </tr>
                  ))
                ) : !data || data.sharedAssets.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="px-4 py-12 text-center text-slate-500">
                      موردی یافت نشد.
                    </td>
                  </tr>
                ) : (
                  data.sharedAssets.map((s) => (
                    <tr key={s.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                      <td className="px-4 py-3">
                        <div className="font-medium text-slate-900 dark:text-slate-100">
                          {s.displayName || 'بدون برچسب'}
                        </div>
                        <div className="mt-0.5 text-[11px] text-slate-500">
                          {getSharedKindLabel(s.kind)} ·{' '}
                          <span className="ltr-inline font-mono">{shortenId(s.id)}</span>
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        {s.ownerId ? (
                          <button
                            type="button"
                            onClick={() => onSelectUser(s.ownerId!)}
                            className="text-right hover:text-teal-700 dark:hover:text-teal-400"
                          >
                            <div className="font-medium text-slate-800 dark:text-slate-200">
                              {s.ownerDisplayName || 'کاربر'}
                            </div>
                            <div className="ltr-inline font-mono text-[11px] text-slate-500">
                              {s.ownerHandle ? `@${s.ownerHandle}` : shortenId(s.ownerId)}
                            </div>
                          </button>
                        ) : (
                          '—'
                        )}
                      </td>
                      <td className="px-4 py-3">
                        {s.granteeId ? (
                          <button
                            type="button"
                            onClick={() => onSelectUser(s.granteeId!)}
                            className="text-right hover:text-teal-700 dark:hover:text-teal-400"
                          >
                            <div className="font-medium text-slate-800 dark:text-slate-200">
                              {s.granteeDisplayName || 'کاربر'}
                            </div>
                            <div className="ltr-inline font-mono text-[11px] text-slate-500">
                              {s.granteeHandle ? `@${s.granteeHandle}` : shortenId(s.granteeId)}
                            </div>
                          </button>
                        ) : (
                          <span className="ltr-inline font-mono text-slate-500">
                            {s.granteeHandle ? `@${s.granteeHandle}` : '—'}
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3 tabular-nums text-slate-600 dark:text-slate-300">
                        {formatFaDateTime(s.updatedAt)}
                      </td>
                      <td className="px-4 py-3 text-left">
                        <button
                          type="button"
                          onClick={() => {
                            setModalError(null);
                            setRevokeTarget({
                              id: s.id,
                              label: s.displayName || getSharedKindLabel(s.kind),
                              ownerHandle: s.ownerHandle,
                              granteeHandle: s.granteeHandle,
                            });
                          }}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-rose-200 px-3 py-1.5 text-xs font-medium text-rose-700 hover:bg-rose-50 dark:border-rose-900/60 dark:text-rose-300 dark:hover:bg-rose-950/30"
                        >
                          <Unlink className="h-3.5 w-3.5" />
                          <span>لغو اشتراک</span>
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          {data && (
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 px-4 py-3 text-xs text-slate-600 dark:border-slate-800 dark:text-slate-400">
              <span className="tabular-nums">
                مجموع: {formatFaNumber(data.pagination.total)} · صفحه{' '}
                {formatFaNumber(data.pagination.page)} از {formatFaNumber(data.pagination.totalPages)}
              </span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={data.pagination.page <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 disabled:opacity-40 dark:border-slate-700"
                >
                  <ChevronRight className="h-3.5 w-3.5" />
                  <span>قبلی</span>
                </button>
                <button
                  type="button"
                  disabled={data.pagination.page >= data.pagination.totalPages}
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
        </>
      ) : (
        <>
        <div className="space-y-2 lg:hidden">
          {loading ? (
            Array.from({ length: 4 }).map((_, i) => (
              <div key={i} className="h-24 animate-pulse rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900" />
            ))
          ) : !data || data.dongEvents.length === 0 ? (
            <div className="rounded-xl border border-slate-200 bg-white px-4 py-10 text-center text-xs text-slate-500 dark:border-slate-800 dark:bg-slate-900">
              رویداد دونگی یافت نشد.
            </div>
          ) : (
            data.dongEvents.map((ev) => (
              <article key={ev.id} className="min-w-0 rounded-xl border border-slate-200 bg-white p-3 dark:border-slate-800 dark:bg-slate-900">
                <p className="truncate font-medium text-slate-900 dark:text-slate-100">{ev.title || 'بدون عنوان'}</p>
                <p className="mt-1 text-[11px] text-slate-500">
                  {formatFaNumber(ev.memberCount)} نفر · <span className="tabular-nums">{formatFaDateTime(ev.updatedAt)}</span>
                </p>
                {ev.ownerId ? (
                  <button type="button" onClick={() => onSelectUser(ev.ownerId!)} className="mt-2 text-xs text-teal-700 dark:text-teal-400">
                    مالک: {ev.ownerDisplayName || ev.ownerHandle || 'کاربر'}
                  </button>
                ) : null}
              </article>
            ))
          )}
        </div>
        <div className="hidden overflow-hidden rounded-xl border border-slate-200 bg-white lg:block dark:border-slate-800 dark:bg-slate-900">
          <div className="max-w-full overflow-x-auto">
            <table className="w-full min-w-[680px] border-collapse text-right text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/80 font-semibold text-slate-600 dark:border-slate-800 dark:bg-slate-950/50 dark:text-slate-300">
                  <th className="px-4 py-3">عنوان / شناسه رویداد</th>
                  <th className="px-4 py-3">مالک</th>
                  <th className="px-4 py-3">تعداد اعضا</th>
                  <th className="px-4 py-3">آخرین تغییر</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                {loading ? (
                  Array.from({ length: 5 }).map((_, i) => (
                    <tr key={i}>
                      <td colSpan={4} className="px-4 py-3.5">
                        <div className="h-4 animate-pulse rounded bg-slate-100 dark:bg-slate-800" />
                      </td>
                    </tr>
                  ))
                ) : !data || data.dongEvents.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="px-4 py-12 text-center text-slate-500">
                      رویداد دونگی یافت نشد.
                    </td>
                  </tr>
                ) : (
                  data.dongEvents.map((ev) => (
                    <tr key={ev.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                      <td className="px-4 py-3">
                        <div className="font-medium text-slate-900 dark:text-slate-100">
                          {ev.title || 'بدون عنوان'}
                        </div>
                        <div className="ltr-inline font-mono text-[11px] text-slate-500">
                          {shortenId(ev.id)}
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        {ev.ownerId ? (
                          <button
                            type="button"
                            onClick={() => onSelectUser(ev.ownerId!)}
                            className="text-right hover:text-teal-700 dark:hover:text-teal-400"
                          >
                            <div className="font-medium text-slate-800 dark:text-slate-200">
                              {ev.ownerDisplayName || 'کاربر'}
                            </div>
                            <div className="ltr-inline font-mono text-[11px] text-slate-500">
                              {ev.ownerHandle ? `@${ev.ownerHandle}` : shortenId(ev.ownerId)}
                            </div>
                          </button>
                        ) : (
                          '—'
                        )}
                      </td>
                      <td className="px-4 py-3 tabular-nums text-slate-700 dark:text-slate-300">
                        {formatFaNumber(ev.memberCount)} نفر
                      </td>
                      <td className="px-4 py-3 tabular-nums text-slate-600 dark:text-slate-300">
                        {formatFaDateTime(ev.updatedAt)}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
        </>
      )}

      <ConfirmActionModal
        open={Boolean(revokeTarget)}
        title="لغو اشتراک‌گذاری دارایی"
        description={
          revokeTarget
            ? `دارایی «${revokeTarget.label}» از ${revokeTarget.ownerHandle ? `@${revokeTarget.ownerHandle}` : 'مالک'} به ${revokeTarget.granteeHandle ? `@${revokeTarget.granteeHandle}` : 'گیرنده'} لغو و حذف می‌شود.`
            : ''
        }
        confirmLabel="لغو اشتراک‌گذاری"
        tone="danger"
        submitting={busy}
        error={modalError}
        onClose={() => {
          if (!busy) setRevokeTarget(null);
        }}
        onConfirm={handleRevoke}
      />
    </div>
  );
}
