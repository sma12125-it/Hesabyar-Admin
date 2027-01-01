import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Search,
  Unlink,
  AlertTriangle,
  Eye,
} from 'lucide-react';
import { ApiError, apiGetSwr, apiRequest, peekAdminCache } from '../lib/api';
import {
  formatFaDateTime,
  formatFaNumber,
  getSharedKindLabel,
} from '../lib/format';
import type {
  AuditWriteResult,
  SharingDongItem,
  SharingMonitorItem,
  SharingMonitorResponse,
} from '../types/admin';
import { ConfirmActionModal } from './ui/ConfirmActionModal';
import { useToast } from './ui/Toast';
import { ActionMenu } from './ui/ActionMenu';
import { FilterChoice, FilterPopover } from './ui/FilterPopover';
import { PageHeader, RefreshButton } from './ui/PageHeader';
import { StatusPill } from './ui/UserAvatar';

interface SharingMonitorViewProps {
  onSelectUser: (userId: string) => void;
}

type SharingSection = 'all' | 'assets' | 'dong';

interface SharingCounts {
  all: number;
  assets: number;
  dong: number;
}

function sortSharingItems(items: SharingMonitorItem[]): SharingMonitorItem[] {
  return [...items].sort((a, b) => {
    const aTs = a.updatedAt ? new Date(a.updatedAt).getTime() : 0;
    const bTs = b.updatedAt ? new Date(b.updatedAt).getTime() : 0;
    return bTs - aTs;
  });
}

function asDongItem(item: SharingDongItem): SharingMonitorItem {
  return {
    type: 'dong',
    ...item,
    eventId: item.eventId || item.id,
    granteeId: item.granteeId ?? null,
    granteeHandle: item.granteeHandle ?? null,
    granteeDisplayName: item.granteeDisplayName ?? null,
  };
}

function resolveSharingItems(
  data: SharingMonitorResponse,
  section: SharingSection
): SharingMonitorItem[] {
  if (Array.isArray(data.items)) {
    return data.items.map((item) => (item.type === 'dong' ? asDongItem(item) : item));
  }

  const assets = (data.sharedAssets || []).map((item) => ({ type: 'asset' as const, ...item }));
  const dongs = (data.dongEvents || []).map((item) => asDongItem(item));
  if (section === 'assets') return assets;
  if (section === 'dong') return dongs;
  return sortSharingItems([...assets, ...dongs]);
}

function resolveSharingCounts(
  data: SharingMonitorResponse,
  previous: SharingCounts
): SharingCounts {
  const assets =
    data.totals?.assets ??
    (data.section === 'dong' ? previous.assets : data.sharedAssets?.length ?? previous.assets);
  const dong =
    data.totals?.dong ??
    (data.section === 'assets' ? previous.dong : data.dongEvents?.length ?? previous.dong);
  const all = data.totals?.all ?? assets + dong;
  return { all, assets, dong };
}

export function SharingMonitorView({ onSelectUser }: SharingMonitorViewProps) {
  const { pushToast } = useToast();
  const [section, setSection] = useState<SharingSection>('all');
  const [searchInput, setSearchInput] = useState('');
  const [search, setSearch] = useState('');
  const [kind, setKind] = useState('all');
  const [page, setPage] = useState(1);

  const initialSharingPath = '/api/admin/sharing?search=&kind=all&section=all&page=1&limit=25';
  const cachedInitial = peekAdminCache<SharingMonitorResponse>(initialSharingPath);
  const [data, setData] = useState<SharingMonitorResponse | null>(() => cachedInitial);
  const countsRef = useRef<SharingCounts>(
    cachedInitial
      ? resolveSharingCounts(cachedInitial, { all: 0, assets: 0, dong: 0 })
      : { all: 0, assets: 0, dong: 0 }
  );
  const requestSeq = useRef(0);
  const [loading, setLoading] = useState(() => !cachedInitial);
  const [error, setError] = useState<string | null>(null);

  const [revokeTarget, setRevokeTarget] = useState<{
    type: 'asset' | 'dong';
    id: string;
    eventId?: string;
    userId?: string | null;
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

  const applyResponse = useCallback((res: SharingMonitorResponse, seq: number) => {
    if (seq !== requestSeq.current) return;
    countsRef.current = resolveSharingCounts(res, countsRef.current);
    setData(res);
    setLoading(false);
  }, []);

  const load = useCallback(async (fresh = false) => {
    const seq = ++requestSeq.current;
    setError(null);
    const qs = new URLSearchParams({
      search,
      kind,
      section,
      page: String(page),
      limit: '25',
    });
    try {
      const res = await apiGetSwr<SharingMonitorResponse>(`/api/admin/sharing?${qs.toString()}`, {
        fresh,
        onCache: (cached) => applyResponse(cached, seq),
      });
      applyResponse(res, seq);
    } catch (err) {
      if (seq !== requestSeq.current) return;
      setError(err instanceof ApiError ? err.message : 'خطا در دریافت داده‌های اشتراک‌گذاری');
    } finally {
      if (seq === requestSeq.current) setLoading(false);
    }
  }, [search, kind, page, section, applyResponse]);

  useEffect(() => {
    load();
  }, [load]);

  const handleRevoke = async ({ reason }: { reason: string }) => {
    if (!revokeTarget) return;
    setBusy(true);
    setModalError(null);
    try {
      const path =
        revokeTarget.type === 'dong'
          ? revokeTarget.userId
            ? `/api/admin/sharing/dong/${revokeTarget.eventId || revokeTarget.id}/${revokeTarget.userId}`
            : `/api/admin/sharing/dong/${revokeTarget.eventId || revokeTarget.id}`
          : `/api/admin/sharing/assets/${revokeTarget.id}`;
      const res = await apiRequest<{ message: string; audit?: AuditWriteResult }>(path, {
        method: 'DELETE',
        body: JSON.stringify({
          reason,
          ...(revokeTarget.type === 'dong' && revokeTarget.userId
            ? { userId: revokeTarget.userId }
            : {}),
        }),
      });
      pushToast({ tone: 'success', title: res.message });
      if (res.audit && !res.audit.saved && res.audit.error) {
        pushToast({ tone: 'warning', title: 'هشدار گزارش اقدام', description: res.audit.error });
      }
      setRevokeTarget(null);
      await load(true);
    } catch (err) {
      setModalError(err instanceof ApiError ? err.message : 'لغو اشتراک‌گذاری ناموفق بود.');
    } finally {
      setBusy(false);
    }
  };

  const activeFilterCount =
    (section !== 'all' ? 1 : 0) + (kind !== 'all' && section !== 'dong' ? 1 : 0);

  const visibleItems = useMemo(
    () => (data ? resolveSharingItems(data, section) : []),
    [data, section]
  );
  const counts = data ? resolveSharingCounts(data, countsRef.current) : countsRef.current;

  return (
    <div className="min-w-0 space-y-3">
      <PageHeader
        title="اشتراک‌گذاری و دونگ"
        description="فقط فراداده و ارتباط مالک/گیرنده نمایش داده می‌شود"
        accent="violet"
        actions={<RefreshButton onClick={() => void load(true)} />}
      />

      {data && data.warnings.length > 0 && (
        <div className="rounded-xl border border-amber-200 bg-amber-50/75 p-3 text-xs text-amber-800 dark:border-amber-900/60 dark:bg-amber-950/25 dark:text-amber-200">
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

      <div className="flex min-w-0 items-center gap-2">
        <div className="relative min-w-0 flex-1">
          <Search className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-violet-400" />
          <input
            type="search"
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            placeholder="جستجو handle یا عنوان..."
            className="h-10 w-full rounded-xl border border-slate-200 bg-white py-2 pl-3 pr-9 text-slate-900 outline-none focus:border-violet-500 focus:ring-2 focus:ring-violet-500/20 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
          />
        </div>
        <FilterPopover activeCount={activeFilterCount}>
          <p className="mb-2 text-[11px] font-semibold text-slate-500">بخش</p>
          <div className="flex flex-wrap gap-1.5">
            <FilterChoice
              active={section === 'all'}
              label={`همه اشتراک‌ها (${formatFaNumber(counts.all)})`}
              onClick={() => {
                setSection('all');
                setPage(1);
              }}
            />
            <FilterChoice
              active={section === 'assets'}
              label={`اشتراک دارایی‌ها (${formatFaNumber(counts.assets)})`}
              onClick={() => {
                setSection('assets');
                setPage(1);
              }}
            />
            <FilterChoice
              active={section === 'dong'}
              label={`رویدادهای دونگ (${formatFaNumber(counts.dong)})`}
              onClick={() => {
                setSection('dong');
                setPage(1);
              }}
            />
          </div>
          {section !== 'dong' && (
            <>
              <p className="mb-2 mt-3 text-[11px] font-semibold text-slate-500">نوع دارایی</p>
              <div className="flex flex-wrap gap-1.5">
                <FilterChoice active={kind === 'all'} label="همه" onClick={() => { setKind('all'); setPage(1); }} />
                {(data?.availableKinds || ['card', 'account']).map((k) => (
                  <FilterChoice
                    key={k}
                    active={kind === k}
                    label={getSharedKindLabel(k)}
                    onClick={() => {
                      setKind(k);
                      setPage(1);
                    }}
                  />
                ))}
              </div>
            </>
          )}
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
            {Array.from({ length: 6 }).map((_, i) => (
              <div key={i} className="h-12 animate-pulse bg-slate-50/80 dark:bg-slate-800/40" />
            ))}
          </div>
        ) : !data || visibleItems.length === 0 ? (
          <div className="px-4 py-10 text-center text-xs text-slate-500">موردی یافت نشد.</div>
        ) : (
          <ul className="divide-y divide-slate-100 dark:divide-slate-800">
            {visibleItems.map((item) =>
              item.type === 'asset' ? (
                <li key={`asset-${item.id}`} className="flex min-w-0 items-center gap-2.5 px-3 py-2">
                  <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-violet-600 text-[10px] font-bold text-white">
                    {(item.displayName || item.kind || 'ا').slice(0, 1)}
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex min-w-0 items-center gap-2">
                      <p className="truncate text-sm font-semibold text-slate-900 dark:text-slate-100">
                        {item.displayName || 'بدون برچسب'}
                      </p>
                      <StatusPill tone="violet">دارایی</StatusPill>
                      <StatusPill tone="muted">{getSharedKindLabel(item.kind)}</StatusPill>
                    </div>
                    <p className="truncate text-[11px] text-slate-500 dark:text-slate-400">
                      {item.ownerDisplayName || item.ownerHandle || 'مالک'} ← {item.granteeDisplayName || item.granteeHandle || 'گیرنده'}
                    </p>
                  </div>
                  <span className="hidden shrink-0 text-[11px] tabular-nums text-slate-500 sm:inline">
                    {formatFaDateTime(item.updatedAt)}
                  </span>
                  <ActionMenu
                    ariaLabel="اقدامات اشتراک"
                    items={[
                      {
                        id: 'owner',
                        label: 'جزئیات مالک',
                        hidden: !item.ownerId,
                        tone: 'accent',
                        icon: <Eye className="h-3.5 w-3.5" />,
                        onSelect: () => item.ownerId && onSelectUser(item.ownerId),
                      },
                      {
                        id: 'grantee',
                        label: 'جزئیات گیرنده',
                        hidden: !item.granteeId,
                        icon: <Eye className="h-3.5 w-3.5" />,
                        onSelect: () => item.granteeId && onSelectUser(item.granteeId),
                      },
                      {
                        id: 'revoke',
                        label: 'لغو اشتراک',
                        tone: 'danger',
                        icon: <Unlink className="h-3.5 w-3.5" />,
                        onSelect: () => {
                          setModalError(null);
                          setRevokeTarget({
                            type: 'asset',
                            id: item.id,
                            label: item.displayName || getSharedKindLabel(item.kind),
                            ownerHandle: item.ownerHandle,
                            granteeHandle: item.granteeHandle,
                          });
                        },
                      },
                    ]}
                  />
                </li>
              ) : (
                <li key={`dong-${item.id}`} className="flex min-w-0 items-center gap-2.5 px-3 py-2">
                  <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-sky-600 text-[10px] font-bold text-white">
                    {(item.title || 'د').slice(0, 1)}
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex min-w-0 items-center gap-2">
                      <p className="truncate text-sm font-semibold text-slate-900 dark:text-slate-100">
                        {item.title || 'بدون عنوان'}
                      </p>
                      <StatusPill tone="info">دونگ</StatusPill>
                    </div>
                    <p className="truncate text-[11px] text-slate-500">
                      {item.granteeId
                        ? `${item.ownerDisplayName || item.ownerHandle || 'مالک'} ← ${item.granteeDisplayName || item.granteeHandle || 'گیرنده'}`
                        : `${item.ownerDisplayName || item.ownerHandle || 'مالک'} · ${formatFaNumber(item.memberCount)} نفر`}
                    </p>
                  </div>
                  <span className="hidden shrink-0 text-[11px] tabular-nums text-slate-500 sm:inline">
                    {formatFaDateTime(item.updatedAt)}
                  </span>
                  <ActionMenu
                    ariaLabel="اقدامات اشتراک دونگ"
                    items={[
                      {
                        id: 'owner',
                        label: 'جزئیات مالک',
                        hidden: !item.ownerId,
                        tone: 'accent',
                        icon: <Eye className="h-3.5 w-3.5" />,
                        onSelect: () => item.ownerId && onSelectUser(item.ownerId),
                      },
                      {
                        id: 'grantee',
                        label: 'جزئیات گیرنده',
                        hidden: !item.granteeId,
                        icon: <Eye className="h-3.5 w-3.5" />,
                        onSelect: () => item.granteeId && onSelectUser(item.granteeId),
                      },
                      {
                        id: 'revoke',
                        label: 'لغو اشتراک',
                        hidden: !item.granteeId,
                        tone: 'danger',
                        icon: <Unlink className="h-3.5 w-3.5" />,
                        onSelect: () => {
                          setModalError(null);
                          setRevokeTarget({
                            type: 'dong',
                            id: item.id,
                            eventId: item.eventId || item.id,
                            userId: item.granteeId,
                            label: item.title || 'رویداد دونگ',
                            ownerHandle: item.ownerHandle,
                            granteeHandle: item.granteeHandle,
                          });
                        },
                      },
                    ]}
                  />
                </li>
              )
            )}
          </ul>
        )}

        {data && (
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 px-3 py-2.5 text-xs text-slate-600 dark:border-slate-800 dark:text-slate-400">
            <span className="tabular-nums">
              {formatFaNumber(data.pagination.total)} · صفحه {formatFaNumber(data.pagination.page)} از{' '}
              {formatFaNumber(data.pagination.totalPages)}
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

      <ConfirmActionModal
        open={Boolean(revokeTarget)}
        title={revokeTarget?.type === 'dong' ? 'لغو اشتراک رویداد دونگ' : 'لغو اشتراک‌گذاری دارایی'}
        description={
          revokeTarget
            ? revokeTarget.type === 'dong'
              ? `دسترسی ${revokeTarget.granteeHandle ? `@${revokeTarget.granteeHandle}` : 'گیرنده'} به رویداد «${revokeTarget.label}» لغو می‌شود.`
              : `دارایی «${revokeTarget.label}» از ${revokeTarget.ownerHandle ? `@${revokeTarget.ownerHandle}` : 'مالک'} به ${revokeTarget.granteeHandle ? `@${revokeTarget.granteeHandle}` : 'گیرنده'} لغو و حذف می‌شود.`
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
