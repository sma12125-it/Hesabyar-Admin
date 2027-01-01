export function Skeleton({ className = '' }: { className?: string }) {
  return (
    <div
      className={`animate-pulse rounded-2xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900 ${className}`}
    />
  );
}

export function PageSkeleton({ rows = 6 }: { rows?: number }) {
  return (
    <div className="min-w-0 space-y-3">
      <div className="flex items-center justify-between gap-3">
        <Skeleton className="h-7 w-40" />
        <Skeleton className="h-9 w-9" />
      </div>
      <Skeleton className="h-10 w-full" />
      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
        {Array.from({ length: rows }).map((_, index) => (
          <div
            key={index}
            className="h-12 animate-pulse border-b border-slate-100 bg-slate-50/80 last:border-b-0 dark:border-slate-800 dark:bg-slate-800/40"
          />
        ))}
      </div>
    </div>
  );
}
