import { useCallback, useEffect, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  RefreshCw,
  ShieldAlert,
  ChevronDown,
  ChevronUp,
} from 'lucide-react';
import { apiRequest, ApiError } from '../lib/api';
import {
  AUDIT_ACTION_LABELS,
  formatFaDateTime,
  formatFaNumber,
  getAuditActionLabel,
  shortenId,
} from '../lib/format';
import type { AuditLogsResponse } from '../types/admin';

interface AuditLogsViewProps {
  onSelectUser: (userId: string) => void;
}

export function AuditLogsView({ onSelectUser }: AuditLogsViewProps) {
  const [action, setAction] = useState('all');
  const [targetUserId, setTargetUserId] = useState('');
  const [adminEmail, setAdminEmail] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [page, setPage] = useState(1);

  const [data, setData] = useState<AuditLogsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [expandedId, setExpandedId] = useState<number | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const qs = new URLSearchParams({
        action,
        targetUserId: targetUserId.trim(),
        adminEmail: adminEmail.trim(),
        from,
        to,
        page: String(page),
        limit: '30',
      });
      const res = await apiRequest<AuditLogsResponse>(`/api/admin/audit-logs?${qs.toString()}`);
      setData(res);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'خطا در دریافت تاریخچه اقدامات');
    } finally {
      setLoading(false);
    }
  }, [action, targetUserId, adminEmail, from, to, page]);

  useEffect(() => {
    load();
  }, [load]);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900 dark:text-slate-100">
            تاریخچه اقدامات ادمین
          </h1>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            گزارش کامل اقدامات پشتیبانی ذخیره‌شده در جدول <span className="ltr-inline font-mono">public.admin_audit_logs</span>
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

      <div className="grid grid-cols-1 gap-3 rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900 sm:grid-cols-2 lg:grid-cols-5">
        <div>
          <label className="mb-1 block text-[11px] text-slate-500 dark:text-slate-400">
            نوع اقدام
          </label>
          <select
            value={action}
            onChange={(e) => {
              setAction(e.target.value);
              setPage(1);
            }}
            className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs text-slate-800 outline-none focus:border-teal-600 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200"
          >
            <option value="all">همه اقدامات</option>
            {Object.entries(AUDIT_ACTION_LABELS).map(([key, label]) => (
              <option key={key} value={key}>
                {label}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="mb-1 block text-[11px] text-slate-500 dark:text-slate-400">
            ایمیل ادمین
          </label>
          <input
            type="text"
            dir="ltr"
            value={adminEmail}
            onChange={(e) => {
              setAdminEmail(e.target.value);
              setPage(1);
            }}
            placeholder="admin@..."
            className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 font-mono text-xs text-slate-800 outline-none focus:border-teal-600 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200"
          />
        </div>

        <div>
          <label className="mb-1 block text-[11px] text-slate-500 dark:text-slate-400">
            شناسه کاربر هدف (UUID)
          </label>
          <input
            type="text"
            dir="ltr"
            value={targetUserId}
            onChange={(e) => {
              setTargetUserId(e.target.value);
              setPage(1);
            }}
            placeholder="uuid..."
            className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 font-mono text-xs text-slate-800 outline-none focus:border-teal-600 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200"
          />
        </div>

        <div>
          <label className="mb-1 block text-[11px] text-slate-500 dark:text-slate-400">
            از تاریخ
          </label>
          <input
            type="date"
            dir="ltr"
            value={from}
            onChange={(e) => {
              setFrom(e.target.value);
              setPage(1);
            }}
            className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs text-slate-800 outline-none focus:border-teal-600 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200"
          />
        </div>

        <div>
          <label className="mb-1 block text-[11px] text-slate-500 dark:text-slate-400">
            تا تاریخ
          </label>
          <input
            type="date"
            dir="ltr"
            value={to}
            onChange={(e) => {
              setTo(e.target.value);
              setPage(1);
            }}
            className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs text-slate-800 outline-none focus:border-teal-600 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200"
          />
        </div>
      </div>

      {data?.tableMissing && (
        <div className="rounded-xl border border-amber-200 bg-amber-50/80 p-4 text-xs leading-relaxed text-amber-900 dark:border-amber-900/60 dark:bg-amber-950/30 dark:text-amber-200">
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

      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[760px] border-collapse text-right text-xs">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/80 font-semibold text-slate-600 dark:border-slate-800 dark:bg-slate-950/50 dark:text-slate-300">
                <th className="px-4 py-3">زمان</th>
                <th className="px-4 py-3">نوع اقدام</th>
                <th className="px-4 py-3">ادمین</th>
                <th className="px-4 py-3">کاربر هدف</th>
                <th className="px-4 py-3">دلیل / جزئیات</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
              {loading ? (
                Array.from({ length: 6 }).map((_, i) => (
                  <tr key={i}>
                    <td colSpan={5} className="px-4 py-3.5">
                      <div className="h-4 animate-pulse rounded bg-slate-100 dark:bg-slate-800" />
                    </td>
                  </tr>
                ))
              ) : !data || data.items.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-4 py-12 text-center text-slate-500">
                    هیچ گزارشی با فیلترهای انتخاب‌شده یافت نشد.
                  </td>
                </tr>
              ) : (
                data.items.map((row) => {
                  const isExpanded = expandedId === row.id;
                  const reason =
                    typeof row.details?.reason === 'string' ? row.details.reason : null;
                  return (
                    <tr
                      key={row.id}
                      className="align-top hover:bg-slate-50/70 dark:hover:bg-slate-800/35"
                    >
                      <td className="px-4 py-3 tabular-nums text-slate-600 dark:text-slate-300 whitespace-nowrap">
                        {formatFaDateTime(row.created_at)}
                      </td>
                      <td className="px-4 py-3 font-medium text-slate-900 dark:text-slate-100 whitespace-nowrap">
                        {getAuditActionLabel(row.action)}
                      </td>
                      <td className="px-4 py-3 font-mono text-[11px] text-slate-600 dark:text-slate-300 ltr-inline text-right whitespace-nowrap">
                        {row.admin_email}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        {row.target_user_id ? (
                          <button
                            type="button"
                            onClick={() => onSelectUser(row.target_user_id!)}
                            className="ltr-inline font-mono text-[11px] text-teal-700 hover:underline dark:text-teal-400"
                          >
                            {shortenId(row.target_user_id)}
                          </button>
                        ) : (
                          '—'
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-start justify-between gap-2">
                          <span className="text-slate-700 dark:text-slate-300">
                            {reason || '—'}
                          </span>
                          <button
                            type="button"
                            onClick={() => setExpandedId(isExpanded ? null : row.id)}
                            className="inline-flex shrink-0 items-center gap-1 rounded px-2 py-0.5 text-[11px] text-teal-700 hover:bg-teal-50 dark:text-teal-400 dark:hover:bg-teal-950/40"
                          >
                            <span>جزئیات</span>
                            {isExpanded ? (
                              <ChevronUp className="h-3 w-3" />
                            ) : (
                              <ChevronDown className="h-3 w-3" />
                            )}
                          </button>
                        </div>
                        {isExpanded && (
                          <pre
                            dir="ltr"
                            className="mt-2 max-w-md overflow-x-auto rounded-lg border border-slate-200 bg-slate-50 p-2.5 text-left font-mono text-[11px] text-slate-700 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-300"
                          >
                            {JSON.stringify(row.details || {}, null, 2)}
                          </pre>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {data && !data.tableMissing && (
          <div className="flex items-center justify-between border-t border-slate-200 px-4 py-3 text-xs text-slate-600 dark:border-slate-800 dark:text-slate-400">
            <span className="tabular-nums">
              مجموع: {formatFaNumber(data.pagination.total)} گزارش · صفحه{' '}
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
    </div>
  );
}
