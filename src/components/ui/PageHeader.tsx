import type { ReactNode } from 'react';
import { RefreshCw } from 'lucide-react';

interface PageHeaderProps {
  title: string;
  description?: string;
  actions?: ReactNode;
  accent?: 'teal' | 'indigo' | 'violet' | 'amber' | 'emerald' | 'sky';
}

const ACCENT: Record<NonNullable<PageHeaderProps['accent']>, string> = {
  teal: 'from-teal-500 to-cyan-500',
  indigo: 'from-indigo-500 to-violet-500',
  violet: 'from-violet-500 to-fuchsia-500',
  amber: 'from-amber-500 to-orange-500',
  emerald: 'from-emerald-500 to-teal-500',
  sky: 'from-sky-500 to-indigo-500',
};

export function PageHeader({
  title,
  description,
  actions,
  accent = 'teal',
}: PageHeaderProps) {
  return (
    <div className="flex min-w-0 items-start justify-between gap-3">
      <div className="min-w-0">
        <div className="flex items-center gap-2">
          <span className={`h-5 w-1.5 shrink-0 rounded-full bg-gradient-to-b ${ACCENT[accent]}`} />
          <h1 className="truncate text-base font-bold text-slate-900 sm:text-lg dark:text-slate-100">
            {title}
          </h1>
        </div>
        {description ? (
          <p className="mt-1 hidden text-xs text-slate-500 sm:block dark:text-slate-400">{description}</p>
        ) : null}
      </div>
      {actions ? <div className="flex shrink-0 items-center gap-2">{actions}</div> : null}
    </div>
  );
}

export function RefreshButton({
  onClick,
  label = 'بروزرسانی',
}: {
  onClick: () => void;
  label?: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-700 transition-colors hover:border-teal-300 hover:bg-teal-50 hover:text-teal-800 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:border-teal-700 dark:hover:bg-teal-950/40 dark:hover:text-teal-300"
    >
      <RefreshCw className="h-3.5 w-3.5" />
      <span className="hidden sm:inline">{label}</span>
    </button>
  );
}
