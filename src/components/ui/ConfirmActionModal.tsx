import { useEffect, useState, type ReactNode } from 'react';
import { X, Loader2, ShieldAlert } from 'lucide-react';

interface ConfirmActionModalProps {
  open: boolean;
  title: string;
  description: string;
  confirmLabel: string;
  cancelLabel?: string;
  tone?: 'primary' | 'danger' | 'warning';
  requireReason?: boolean;
  reasonLabel?: string;
  reasonPlaceholder?: string;
  confirmEmailTarget?: string | null;
  submitting?: boolean;
  error?: string | null;
  children?: ReactNode;
  onClose: () => void;
  onConfirm: (payload: { reason: string; confirmEmail: string }) => void;
}

export function ConfirmActionModal({
  open,
  title,
  description,
  confirmLabel,
  cancelLabel = 'انصراف',
  tone = 'primary',
  requireReason = true,
  reasonLabel = 'دلیل اقدام (الزامی، در گزارش ادمین ثبت می‌شود)',
  reasonPlaceholder = 'مثال: درخواست کاربر از طریق تیکت پشتیبانی...',
  confirmEmailTarget,
  submitting = false,
  error,
  children,
  onClose,
  onConfirm,
}: ConfirmActionModalProps) {
  const [reason, setReason] = useState('');
  const [confirmEmail, setConfirmEmail] = useState('');

  useEffect(() => {
    if (open) {
      setReason('');
      setConfirmEmail('');
    }
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !submitting) onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, submitting, onClose]);

  if (!open) return null;

  const reasonOk = !requireReason || reason.trim().length >= 3;
  const emailOk =
    !confirmEmailTarget ||
    confirmEmail.trim().toLowerCase() === confirmEmailTarget.trim().toLowerCase();
  const canSubmit = reasonOk && emailOk && !submitting;

  const btnClasses =
    tone === 'danger'
      ? 'bg-rose-600 text-white hover:bg-rose-700 focus-visible:ring-rose-500 disabled:bg-rose-600/40'
      : tone === 'warning'
        ? 'bg-amber-600 text-white hover:bg-amber-700 focus-visible:ring-amber-500 disabled:bg-amber-600/40'
        : 'bg-teal-700 text-white hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-500 focus-visible:ring-teal-500 disabled:bg-teal-700/40';

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/55 p-0 backdrop-blur-[2px] sm:items-center sm:p-4"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget && !submitting) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        className="safe-pb max-h-[92dvh] w-full max-w-lg overflow-y-auto rounded-t-2xl border border-slate-200 bg-white shadow-2xl sm:rounded-2xl dark:border-slate-800 dark:bg-slate-900"
      >
        <div className="flex items-start justify-between gap-4 border-b border-slate-200 px-4 py-4 sm:px-6 dark:border-slate-800">
          <div className="min-w-0">
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">{title}</h2>
            <p className="mt-1 break-words text-xs leading-relaxed text-slate-600 dark:text-slate-400">
              {description}
            </p>
          </div>
          <button
            type="button"
            disabled={submitting}
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
            aria-label="بستن"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!canSubmit) return;
            onConfirm({ reason: reason.trim(), confirmEmail: confirmEmail.trim() });
          }}
          className="space-y-4 px-4 py-5 sm:px-6"
        >
          {children}

          {confirmEmailTarget && (
            <div className="rounded-xl border border-rose-200 bg-rose-50/70 p-3.5 dark:border-rose-900/60 dark:bg-rose-950/30">
              <div className="flex items-center gap-2 text-xs font-semibold text-rose-700 dark:text-rose-300">
                <ShieldAlert className="h-4 w-4 shrink-0" />
                <span>تأیید دومرحله‌ای حذف حساب</span>
              </div>
              <p className="mt-1.5 text-xs leading-relaxed text-rose-700/90 dark:text-rose-300/90">
                برای تأیید قطعی، ایمیل دقیق کاربر یعنی{' '}
                <span className="ltr-inline font-mono font-semibold">{confirmEmailTarget}</span> را
                در کادر زیر تایپ کنید.
              </p>
              <input
                type="email"
                dir="ltr"
                value={confirmEmail}
                onChange={(e) => setConfirmEmail(e.target.value)}
                placeholder={confirmEmailTarget}
                className="mt-2.5 w-full rounded-lg border border-rose-300 bg-white px-3 py-2 text-left font-mono text-slate-900 outline-none focus:border-rose-500 focus:ring-2 focus:ring-rose-500/20 dark:border-rose-800 dark:bg-slate-950 dark:text-slate-100"
                autoComplete="off"
              />
            </div>
          )}

          {requireReason && (
            <div>
              <label className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-slate-300">
                {reasonLabel}
              </label>
              <textarea
                rows={3}
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder={reasonPlaceholder}
                maxLength={500}
                className="w-full resize-none rounded-lg border border-slate-300 bg-white px-3 py-2 text-slate-900 outline-none transition-colors focus:border-teal-600 focus:ring-2 focus:ring-teal-600/20 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              />
              <div className="mt-1 flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
                <span>حداقل ۳ کاراکتر الزامی است</span>
                <span className="tabular-nums">{reason.length}/500</span>
              </div>
            </div>
          )}

          {error && (
            <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-300">
              {error}
            </div>
          )}

          <div className="flex items-center justify-end gap-2.5 border-t border-slate-200 pt-4 dark:border-slate-800">
            <button
              type="button"
              disabled={submitting}
              onClick={onClose}
              className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700 whitespace-nowrap shrink-0"
            >
              {cancelLabel}
            </button>
            <button
              type="submit"
              disabled={!canSubmit}
              className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 disabled:cursor-not-allowed whitespace-nowrap shrink-0 ${btnClasses}`}
            >
              {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
              <span>{confirmLabel}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
