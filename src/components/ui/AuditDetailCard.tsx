import {
  formatAuditScalar,
  getAuditFieldLabel,
  isAuditLtrKey,
  isAuditPillKey,
  isAuditReasonKey,
  isPlainObject,
} from '../../lib/auditDetails';

interface AuditDetailCardProps {
  details: Record<string, unknown> | null | undefined;
}

function ValueChip({
  value,
  ltr,
}: {
  value: string;
  ltr?: boolean;
}) {
  return (
    <span
      title={value}
      className={`inline-block max-w-full truncate rounded-md bg-white/80 px-1.5 py-0.5 text-[11px] text-slate-800 ring-1 ring-slate-200/80 dark:bg-slate-900/80 dark:text-slate-100 dark:ring-slate-700 ${
        ltr ? 'ltr-inline font-mono' : ''
      }`}
    >
      {value}
    </span>
  );
}

function NestedFields({
  value,
  depth,
}: {
  value: unknown;
  depth: number;
}) {
  if (value === null || value === undefined || value === '') {
    return <span className="text-slate-400">—</span>;
  }

  if (Array.isArray(value)) {
    if (value.length === 0) return <span className="text-slate-400">—</span>;
    const allScalar = value.every(
      (item) => item === null || ['string', 'number', 'boolean'].includes(typeof item)
    );
    if (allScalar) {
      return (
        <div className="flex min-w-0 flex-wrap gap-1">
          {value.map((item, index) => (
            <span
              key={`${String(item)}-${index}`}
              className="inline-flex max-w-full truncate rounded-full bg-indigo-50 px-2 py-0.5 text-[10px] font-semibold text-indigo-700 ring-1 ring-indigo-100 dark:bg-indigo-950/40 dark:text-indigo-300 dark:ring-indigo-900"
            >
              {formatAuditScalar('', item)}
            </span>
          ))}
        </div>
      );
    }
    return (
      <div className="min-w-0 space-y-1.5">
        {value.map((item, index) => (
          <div
            key={index}
            className="min-w-0 rounded-lg bg-white/70 p-2 ring-1 ring-slate-200/70 dark:bg-slate-900/60 dark:ring-slate-700"
          >
            <p className="mb-1 text-[10px] font-semibold text-slate-500">مورد {index + 1}</p>
            <NestedFields value={item} depth={depth + 1} />
          </div>
        ))}
      </div>
    );
  }

  if (isPlainObject(value)) {
    const entries = Object.entries(value);
    if (entries.length === 0) return <span className="text-slate-400">—</span>;
    return (
      <div className={`grid min-w-0 grid-cols-1 gap-1.5 ${depth < 2 ? 'sm:grid-cols-2' : ''}`}>
        {entries.map(([key, nested]) => (
          <div key={key} className="min-w-0 rounded-md bg-slate-50/90 px-2 py-1.5 dark:bg-slate-950/50">
            <p className="text-[10px] text-slate-500 dark:text-slate-400">{getAuditFieldLabel(key)}</p>
            <div className="mt-0.5 min-w-0">
              <NestedFields value={nested} depth={depth + 1} />
            </div>
          </div>
        ))}
      </div>
    );
  }

  const text = formatAuditScalar('', value);
  return <ValueChip value={text} ltr={isAuditLtrKey('', value)} />;
}

function DetailValue({ fieldKey, value }: { fieldKey: string; value: unknown }) {
  if (isAuditPillKey(fieldKey) && Array.isArray(value)) {
    if (value.length === 0) return <span className="text-slate-400">—</span>;
    return (
      <div className="flex min-w-0 flex-wrap gap-1">
        {value.map((item, index) => (
          <span
            key={`${String(item)}-${index}`}
            className="inline-flex max-w-full truncate rounded-full bg-amber-50 px-2 py-0.5 text-[10px] font-semibold text-amber-800 ring-1 ring-amber-100 dark:bg-amber-950/40 dark:text-amber-200 dark:ring-amber-900"
          >
            {typeof item === 'string' ? getAuditFieldLabel(item) : formatAuditScalar(fieldKey, item)}
          </span>
        ))}
      </div>
    );
  }

  if (Array.isArray(value) || isPlainObject(value)) {
    return <NestedFields value={value} depth={0} />;
  }

  const text = formatAuditScalar(fieldKey, value);
  if (text === '—') return <span className="text-slate-400">—</span>;
  return <ValueChip value={text} ltr={isAuditLtrKey(fieldKey, value)} />;
}

export function AuditDetailCard({ details }: AuditDetailCardProps) {
  const entries = Object.entries(details || {}).filter(([, value]) => value !== undefined);
  if (entries.length === 0) {
    return (
      <div className="mt-2 rounded-xl border border-slate-200 bg-slate-50/80 px-3 py-2 text-[11px] text-slate-500 dark:border-slate-700 dark:bg-slate-950/40 dark:text-slate-400">
        جزئیات بیشتری برای این اقدام ثبت نشده است.
      </div>
    );
  }

  const reasonEntry = entries.find(([key]) => isAuditReasonKey(key));
  const otherEntries = entries.filter(([key]) => !isAuditReasonKey(key));

  return (
    <div
      data-audit-detail-card="true"
      className="mt-2 min-w-0 overflow-hidden rounded-xl border border-amber-100 bg-amber-50/40 p-2.5 dark:border-amber-900/40 dark:bg-amber-950/15"
    >
      {reasonEntry && (
        <div className="mb-2 min-w-0 rounded-lg border border-amber-200/80 bg-white/80 px-2.5 py-2 dark:border-amber-900/50 dark:bg-slate-900/70">
          <p className="text-[10px] font-semibold text-amber-700 dark:text-amber-300">دلیل اقدام</p>
          <p className="mt-0.5 break-words text-xs leading-relaxed text-slate-800 dark:text-slate-100">
            {formatAuditScalar('reason', reasonEntry[1])}
          </p>
        </div>
      )}

      {otherEntries.length > 0 && (
        <dl className="grid min-w-0 grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {otherEntries.map(([key, value]) => {
            const wide = Array.isArray(value) || isPlainObject(value);
            return (
              <div
                key={key}
                className={`min-w-0 rounded-lg bg-white/85 px-2 py-1.5 ring-1 ring-slate-200/70 dark:bg-slate-900/70 dark:ring-slate-700 ${
                  wide ? 'sm:col-span-2 lg:col-span-3' : ''
                }`}
              >
                <dt className="text-[10px] leading-4 text-slate-500 dark:text-slate-400">
                  {getAuditFieldLabel(key)}
                </dt>
                <dd className="mt-0.5 min-w-0 break-all text-xs text-slate-900 dark:text-slate-100">
                  <DetailValue fieldKey={key} value={value} />
                </dd>
              </div>
            );
          })}
        </dl>
      )}
    </div>
  );
}
