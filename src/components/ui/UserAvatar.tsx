const PALETTE = [
  'bg-teal-600',
  'bg-indigo-600',
  'bg-violet-600',
  'bg-sky-600',
  'bg-emerald-600',
  'bg-amber-600',
  'bg-rose-600',
  'bg-cyan-600',
];

function hashName(value: string) {
  let hash = 0;
  for (let i = 0; i < value.length; i += 1) {
    hash = (hash * 31 + value.charCodeAt(i)) >>> 0;
  }
  return hash;
}

export function UserAvatar({
  name,
  banned,
  size = 'md',
}: {
  name: string;
  banned?: boolean;
  size?: 'sm' | 'md';
}) {
  const letter = (name.trim()[0] || '؟').toUpperCase();
  const color = banned ? 'bg-rose-600' : PALETTE[hashName(name) % PALETTE.length];
  const dim = size === 'sm' ? 'h-8 w-8 text-[11px]' : 'h-9 w-9 text-xs';
  return (
    <span
      className={`inline-flex shrink-0 items-center justify-center rounded-full font-bold text-white ${color} ${dim}`}
      aria-hidden="true"
    >
      {letter}
    </span>
  );
}

export function StatusPill({
  tone,
  children,
}: {
  tone: 'success' | 'warning' | 'danger' | 'info' | 'muted' | 'violet';
  children: string;
}) {
  const cls =
    tone === 'success'
      ? 'bg-emerald-50 text-emerald-700 ring-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:ring-emerald-900'
      : tone === 'warning'
        ? 'bg-amber-50 text-amber-800 ring-amber-200 dark:bg-amber-950/40 dark:text-amber-300 dark:ring-amber-900'
        : tone === 'danger'
          ? 'bg-rose-50 text-rose-700 ring-rose-200 dark:bg-rose-950/40 dark:text-rose-300 dark:ring-rose-900'
          : tone === 'info'
            ? 'bg-sky-50 text-sky-700 ring-sky-200 dark:bg-sky-950/40 dark:text-sky-300 dark:ring-sky-900'
            : tone === 'violet'
              ? 'bg-violet-50 text-violet-700 ring-violet-200 dark:bg-violet-950/40 dark:text-violet-300 dark:ring-violet-900'
              : 'bg-slate-100 text-slate-600 ring-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:ring-slate-700';
  return (
    <span className={`inline-flex max-w-full truncate rounded-full px-2 py-0.5 text-[10px] font-semibold ring-1 ${cls}`}>
      {children}
    </span>
  );
}
