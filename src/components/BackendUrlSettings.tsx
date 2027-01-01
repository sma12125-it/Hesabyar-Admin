import { useMemo, useState, type FormEvent } from 'react';
import { CheckCircle2, Loader2, RotateCcw, Server } from 'lucide-react';
import {
  clearApiBaseUrlOverride,
  getApiBaseUrl,
  getApiBaseUrlOverride,
  getDefaultApiBaseUrl,
  normalizeApiBaseUrl,
  setApiBaseUrlOverride,
  testBackendUrl,
} from '../lib/api';
import { useToast } from './ui/Toast';

interface BackendUrlSettingsProps {
  variant?: 'card' | 'compact';
  saveLabel?: string;
  onApplied?: () => void;
}

function ActiveUrlValue({ url }: { url: string }) {
  if (!url) {
    return <span>همین مبدأ</span>;
  }
  return (
    <span className="ltr-inline break-all font-mono text-slate-800 dark:text-slate-100">{url}</span>
  );
}

export function BackendUrlSettings({
  variant = 'card',
  saveLabel,
  onApplied,
}: BackendUrlSettingsProps) {
  const { pushToast } = useToast();
  const defaultUrl = getDefaultApiBaseUrl();
  const [activeUrl, setActiveUrl] = useState(() => getApiBaseUrl());
  const [overrideUrl, setOverrideUrl] = useState(() => getApiBaseUrlOverride());
  const [draft, setDraft] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [messageTone, setMessageTone] = useState<'success' | 'error' | 'warning'>('success');

  const resolvedSaveLabel = saveLabel || (variant === 'compact' ? 'تست و ذخیره' : 'تست اتصال و ذخیره');

  const refreshLocalState = () => {
    const nextActive = getApiBaseUrl();
    const nextOverride = getApiBaseUrlOverride();
    setActiveUrl(nextActive);
    setOverrideUrl(nextOverride);
    setDraft('');
  };

  const applyAndNotify = () => {
    refreshLocalState();
    onApplied?.();
  };

  const handleTestAndSave = async (e?: FormEvent) => {
    e?.preventDefault();
    const normalized = normalizeApiBaseUrl(draft);
    if (!normalized) {
      setMessageTone('error');
      setMessage(
        'آدرس سرور نامعتبر است. نشانی باید با پروتکل امن HTTPS شروع شود، یا برای توسعه محلی به localhost یا 127.0.0.1 اشاره کند.'
      );
      return;
    }

    setBusy(true);
    setMessage(null);
    try {
      const result = await testBackendUrl(normalized);
      if (!result.ok) {
        setMessageTone('error');
        setMessage(result.error || 'تست اتصال ناموفق بود. آدرس ذخیره نشد.');
        return;
      }

      setApiBaseUrlOverride(normalized);
      const smtpNote = result.smtpConfigured ? 'SMTP پیکربندی شده است.' : 'SMTP هنوز پیکربندی نشده است.';
      const configNote = result.configured
        ? 'سرور به Supabase متصل است.'
        : 'سرور پاسخ داد اما پیکربندی Supabase کامل نیست.';
      setMessageTone(result.configured ? 'success' : 'warning');
      setMessage(`اتصال برقرار شد. ${configNote} ${smtpNote}`);
      pushToast({
        tone: result.configured ? 'success' : 'warning',
        title: 'آدرس سرور بک‌اند ذخیره شد',
        description: `اتصال برقرار شد. ${configNote}`,
      });
      applyAndNotify();
    } catch (err) {
      setMessageTone('error');
      setMessage(err instanceof Error ? err.message : 'ذخیره آدرس سرور ناموفق بود.');
    } finally {
      setBusy(false);
    }
  };

  const handleReset = async () => {
    setBusy(true);
    setMessage(null);
    try {
      const probeTarget = defaultUrl;
      const result = await testBackendUrl(probeTarget);
      clearApiBaseUrlOverride();
      if (!result.ok) {
        setMessageTone('warning');
        setMessage(
          result.error
            ? `به آدرس پیش‌فرض بازگشتید، اما تست اتصال ناموفق بود: ${result.error}`
            : 'به آدرس پیش‌فرض بازگشتید، اما تست اتصال ناموفق بود.'
        );
      } else {
        setMessageTone('success');
        setMessage('آدرس پیش‌فرض بازیابی شد و اتصال برقرار است.');
        pushToast({
          tone: 'success',
          title: 'آدرس پیش‌فرض بازیابی شد',
        });
      }
      applyAndNotify();
    } finally {
      setBusy(false);
    }
  };

  const statusRows = useMemo(
    () => [
      { label: 'آدرس فعال', value: activeUrl },
      { label: 'آدرس پیش‌فرض ساخت', value: defaultUrl },
    ],
    [activeUrl, defaultUrl]
  );

  const form = (
    <form onSubmit={(e) => void handleTestAndSave(e)} className="space-y-3">
      {variant === 'card' ? (
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          {statusRows.map((row) => (
            <div
              key={row.label}
              className="rounded-lg border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-950"
            >
              <p className="text-[11px] text-slate-500">{row.label}</p>
              <p className="mt-1 text-xs text-slate-800 dark:text-slate-100">
                <ActiveUrlValue url={row.value} />
              </p>
            </div>
          ))}
        </div>
      ) : (
        <p className="text-[11px] leading-relaxed text-slate-600 dark:text-slate-300">
          آدرس فعال: <ActiveUrlValue url={activeUrl} />
        </p>
      )}

      {overrideUrl ? (
        <p className="text-[11px] text-teal-800 dark:text-teal-300">
          یک آدرس سفارشی در همین مرورگر ذخیره شده است و بر مقدار ساخت GitHub Pages اولویت دارد.
        </p>
      ) : null}

      <label className="block">
        <span className="mb-1.5 block text-[11px] font-medium text-slate-600 dark:text-slate-300">
          آدرس جدید سرور Render
        </span>
        <input
          type="url"
          dir="ltr"
          inputMode="url"
          autoComplete="off"
          spellCheck={false}
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          placeholder="https://hesabyar-admin-api.onrender.com"
          className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-left font-mono text-slate-900 outline-none transition-colors focus:border-teal-600 focus:ring-2 focus:ring-teal-600/20 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
        />
      </label>

      <p className="text-[11px] leading-relaxed text-slate-500 dark:text-slate-400">
        فقط آدرس عمومی سرور را وارد کنید. کلیدها و رمزها در این فیلد قرار نمی‌گیرند. مبدأ{' '}
        <span className="ltr-inline font-mono">GitHub Pages</span> باید در{' '}
        <span className="ltr-inline font-mono">CORS_ALLOWED_ORIGINS</span> سرور مجاز باشد.
      </p>

      {message ? (
        <div
          className={`rounded-lg border px-3 py-2 text-[11px] leading-relaxed ${
            messageTone === 'success'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-900/50 dark:bg-emerald-950/30 dark:text-emerald-200'
              : messageTone === 'warning'
                ? 'border-amber-200 bg-amber-50 text-amber-900 dark:border-amber-900/50 dark:bg-amber-950/30 dark:text-amber-200'
                : 'border-rose-200 bg-rose-50 text-rose-800 dark:border-rose-900/50 dark:bg-rose-950/30 dark:text-rose-200'
          }`}
        >
          {messageTone === 'success' ? (
            <span className="inline-flex items-start gap-1.5">
              <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              <span>{message}</span>
            </span>
          ) : (
            message
          )}
        </div>
      ) : null}

      <div className="flex flex-wrap gap-2">
        <button
          type="submit"
          disabled={busy}
          className="inline-flex items-center gap-2 rounded-lg bg-teal-700 px-3.5 py-2 text-xs font-medium text-white hover:bg-teal-800 disabled:opacity-60"
        >
          {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Server className="h-3.5 w-3.5" />}
          <span>{resolvedSaveLabel}</span>
        </button>
        <button
          type="button"
          disabled={busy || !overrideUrl}
          onClick={() => void handleReset()}
          className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200"
        >
          <RotateCcw className="h-3.5 w-3.5" />
          <span>بازگشت به آدرس پیش‌فرض</span>
        </button>
      </div>
    </form>
  );

  if (variant === 'compact') {
    return form;
  }

  return (
    <section className="min-w-0 rounded-xl border border-slate-200 bg-white p-4 sm:p-5 dark:border-slate-800 dark:bg-slate-900">
      <div className="mb-4 flex items-start gap-3">
        <div className="mt-0.5 rounded-lg bg-teal-700/10 p-2 text-teal-800 dark:bg-teal-500/15 dark:text-teal-300">
          <Server className="h-4 w-4" />
        </div>
        <div>
          <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            آدرس سرور بک‌اند (Render)
          </h2>
          <p className="mt-1 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
            اگر آدرس سرویس Render تغییر کرد، لینک جدید را همین‌جا وارد کنید. نیازی به ویرایش متغیر
            VITE_API_BASE_URL در GitHub Actions یا ساخت دوباره GitHub Pages نیست. این مقدار فقط در مرورگر شما ذخیره
            می‌شود.
          </p>
        </div>
      </div>
      {form}
    </section>
  );
}
