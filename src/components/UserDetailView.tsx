import { useCallback, useEffect, useState } from 'react';
import {
  ArrowRight,
  Ban,
  Check,
  CheckCircle2,
  Copy,
  History,
  KeyRound,
  LogOut,
  MailCheck,
  Pencil,
  RefreshCw,
  RotateCcw,
  ShieldAlert,
  Trash2,
  Unlink,
  Lock,
} from 'lucide-react';
import { apiRequest, ApiError } from '../lib/api';
import {
  formatBytesFa,
  formatFaDateTime,
  formatFaNumber,
  formatRelativeFa,
  getAuditActionLabel,
  getSharedKindLabel,
  shortenId,
} from '../lib/format';
import type {
  AuditWriteResult,
  UserDetailResponse,
  UserSharedAsset,
} from '../types/admin';
import { ConfirmActionModal } from './ui/ConfirmActionModal';
import { useToast } from './ui/Toast';

interface UserDetailViewProps {
  userId: string;
  smtpConfigured: boolean;
  onBack: () => void;
  onUserDeleted: () => void;
}

type DetailTab = 'overview' | 'history' | 'sharing' | 'audit';

type ActiveModal =
  | { kind: 'send-reset' }
  | { kind: 'temp-password' }
  | { kind: 'confirm-email' }
  | { kind: 'sign-out' }
  | { kind: 'ban' }
  | { kind: 'unban' }
  | { kind: 'edit-profile' }
  | { kind: 'restore-snapshot'; historyId: number; savedAt: string }
  | { kind: 'revoke-share'; asset: UserSharedAsset }
  | { kind: 'delete-user' }
  | null;

export function UserDetailView({
  userId,
  smtpConfigured,
  onBack,
  onUserDeleted,
}: UserDetailViewProps) {
  const { pushToast } = useToast();
  const [data, setData] = useState<UserDetailResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [tab, setTab] = useState<DetailTab>('overview');

  const [modal, setModal] = useState<ActiveModal>(null);
  const [submitting, setSubmitting] = useState(false);
  const [modalError, setModalError] = useState<string | null>(null);

  // Modal fields
  const [useSmtp, setUseSmtp] = useState(true);
  const [banDuration, setBanDuration] = useState<'24h' | '7d' | '30d' | 'permanent'>('7d');
  const [editDisplayName, setEditDisplayName] = useState('');
  const [editHandle, setEditHandle] = useState('');
  const [generatedPassword, setGeneratedPassword] = useState<string | null>(null);
  const [copiedPass, setCopiedPass] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await apiRequest<UserDetailResponse>(`/api/admin/users/${userId}`);
      setData(res);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'خطا در دریافت جزئیات کاربر');
    } finally {
      setLoading(false);
    }
  }, [userId]);

  useEffect(() => {
    load();
    setTab('overview');
  }, [load]);

  const notifyAuditWarning = (audit?: AuditWriteResult) => {
    if (audit && !audit.saved && audit.error) {
      pushToast({
        tone: 'warning',
        title: 'هشدار ثبت گزارش اقدام',
        description: audit.error,
      });
    }
  };

  const openEditProfile = () => {
    setEditDisplayName(data?.profile?.displayName || '');
    setEditHandle(data?.profile?.handle || '');
    setModalError(null);
    setModal({ kind: 'edit-profile' });
  };

  const handleConfirm = async ({
    reason,
    confirmEmail,
  }: {
    reason: string;
    confirmEmail: string;
  }) => {
    if (!modal || !data) return;
    setSubmitting(true);
    setModalError(null);

    try {
      if (modal.kind === 'send-reset') {
        const res = await apiRequest<{
          message: string;
          warning?: string;
          audit?: AuditWriteResult;
        }>(`/api/admin/users/${userId}/send-reset`, {
          method: 'POST',
          body: JSON.stringify({ reason, useSmtp: smtpConfigured && useSmtp }),
        });
        pushToast({
          tone: res.warning ? 'warning' : 'success',
          title: res.message,
          description: res.warning,
        });
        notifyAuditWarning(res.audit);
        setModal(null);
      } else if (modal.kind === 'temp-password') {
        const res = await apiRequest<{
          tempPassword: string;
          message: string;
          audit?: AuditWriteResult;
        }>(`/api/admin/users/${userId}/temp-password`, {
          method: 'POST',
          body: JSON.stringify({ reason }),
        });
        setGeneratedPassword(res.tempPassword);
        setCopiedPass(false);
        pushToast({ tone: 'success', title: 'رمز عبور موقت تنظیم شد' });
        notifyAuditWarning(res.audit);
        setModal(null);
      } else if (modal.kind === 'confirm-email') {
        const res = await apiRequest<{ message: string; audit?: AuditWriteResult }>(
          `/api/admin/users/${userId}/confirm-email`,
          { method: 'POST', body: JSON.stringify({ reason }) }
        );
        pushToast({ tone: 'success', title: res.message });
        notifyAuditWarning(res.audit);
        setModal(null);
      } else if (modal.kind === 'sign-out') {
        const res = await apiRequest<{ message: string; audit?: AuditWriteResult }>(
          `/api/admin/users/${userId}/sign-out`,
          { method: 'POST', body: JSON.stringify({ reason }) }
        );
        pushToast({ tone: 'success', title: res.message });
        notifyAuditWarning(res.audit);
        setModal(null);
      } else if (modal.kind === 'ban' || modal.kind === 'unban') {
        const res = await apiRequest<{ message: string; audit?: AuditWriteResult }>(
          `/api/admin/users/${userId}/ban`,
          {
            method: 'POST',
            body: JSON.stringify({
              reason,
              duration: modal.kind === 'unban' ? 'unban' : banDuration,
            }),
          }
        );
        pushToast({ tone: 'success', title: res.message });
        notifyAuditWarning(res.audit);
        setModal(null);
      } else if (modal.kind === 'edit-profile') {
        const payload: Record<string, string> = { reason };
        if (editDisplayName.trim()) payload.display_name = editDisplayName.trim();
        if (editHandle.trim()) payload.handle = editHandle.trim().toLowerCase();
        const res = await apiRequest<{ message: string; audit?: AuditWriteResult }>(
          `/api/admin/users/${userId}/profile`,
          { method: 'PATCH', body: JSON.stringify(payload) }
        );
        pushToast({ tone: 'success', title: res.message });
        notifyAuditWarning(res.audit);
        setModal(null);
      } else if (modal.kind === 'restore-snapshot') {
        const res = await apiRequest<{ message: string; audit?: AuditWriteResult }>(
          `/api/admin/users/${userId}/restore-snapshot`,
          {
            method: 'POST',
            body: JSON.stringify({ reason, historyId: modal.historyId }),
          }
        );
        pushToast({ tone: 'success', title: res.message });
        notifyAuditWarning(res.audit);
        setModal(null);
      } else if (modal.kind === 'revoke-share') {
        const res = await apiRequest<{ message: string; audit?: AuditWriteResult }>(
          `/api/admin/sharing/assets/${modal.asset.id}`,
          { method: 'DELETE', body: JSON.stringify({ reason }) }
        );
        pushToast({ tone: 'success', title: res.message });
        notifyAuditWarning(res.audit);
        setModal(null);
      } else if (modal.kind === 'delete-user') {
        const res = await apiRequest<{ message: string; audit?: AuditWriteResult }>(
          `/api/admin/users/${userId}`,
          { method: 'DELETE', body: JSON.stringify({ reason, confirmEmail }) }
        );
        pushToast({ tone: 'success', title: res.message });
        notifyAuditWarning(res.audit);
        setModal(null);
        onUserDeleted();
        return;
      }

      await load();
    } catch (err) {
      setModalError(err instanceof ApiError ? err.message : 'اجرای عملیات ناموفق بود.');
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="space-y-5">
        <div className="h-24 animate-pulse rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900" />
        <div className="h-64 animate-pulse rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900" />
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="space-y-4">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white"
        >
          <ArrowRight className="h-4 w-4" />
          <span>بازگشت به فهرست کاربران</span>
        </button>
        <div className="rounded-xl border border-rose-200 bg-rose-50/70 p-6 text-center dark:border-rose-900/60 dark:bg-rose-950/30">
          <p className="text-sm text-rose-800 dark:text-rose-200">
            {error || 'اطلاعات کاربر یافت نشد.'}
          </p>
        </div>
      </div>
    );
  }

  const displayName =
    data.profile?.displayName ||
    [data.profile?.firstName, data.profile?.lastName].filter(Boolean).join(' ').trim() ||
    'بدون نام نمایشی';

  const metrics = data.snapshot?.metrics;

  return (
    <div className="min-w-0 space-y-4 sm:space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 transition-colors hover:text-teal-700 dark:text-slate-400 dark:hover:text-teal-400"
        >
          <ArrowRight className="h-4 w-4" />
          <span>بازگشت به فهرست کاربران</span>
        </button>
        <button
          type="button"
          onClick={load}
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
        >
          <RefreshCw className="h-3.5 w-3.5" />
          <span>بروزرسانی</span>
        </button>
      </div>

      {/* User Header */}
      <div className="min-w-0 rounded-xl border border-slate-200 bg-white p-4 sm:p-5 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-col gap-5 lg:flex-row lg:items-start lg:justify-between">
          <div className="min-w-0">
            <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
              <h1 className="break-words text-lg font-bold text-slate-900 sm:text-xl dark:text-slate-100">{displayName}</h1>
              {data.profile?.handle && (
                <span className="ltr-inline font-mono text-sm text-teal-700 dark:text-teal-400">
                  @{data.profile.handle}
                </span>
              )}
            </div>
            <div className="mt-2 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-slate-600 dark:text-slate-400">
              <span className="ltr-inline max-w-full break-all font-mono">{data.auth.email || 'بدون ایمیل'}</span>
              <span aria-hidden="true">·</span>
              <span className="ltr-inline max-w-full break-all font-mono">{data.auth.id}</span>
              <span aria-hidden="true">·</span>
              {data.auth.isBanned ? (
                <span className="font-semibold text-rose-600 dark:text-rose-400">
                  مسدود (تا {formatFaDateTime(data.auth.bannedUntil)})
                </span>
              ) : data.auth.emailConfirmedAt ? (
                <span className="font-semibold text-emerald-700 dark:text-emerald-400">
                  فعال · ایمیل تأییدشده
                </span>
              ) : (
                <span className="font-semibold text-amber-700 dark:text-amber-400">
                  ایمیل تأییدنشده
                </span>
              )}
            </div>
          </div>

          {/* Support actions bar */}
          <div className="flex max-w-full flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setModalError(null);
                setModal({ kind: 'send-reset' });
              }}
              className="inline-flex items-center gap-1.5 rounded-lg bg-teal-700 px-3 py-2 text-xs font-medium text-white hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-500 whitespace-nowrap"
            >
              <KeyRound className="h-3.5 w-3.5" />
              <span>لینک بازیابی رمز</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setModalError(null);
                setModal({ kind: 'temp-password' });
              }}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700 whitespace-nowrap"
            >
              <Lock className="h-3.5 w-3.5" />
              <span>رمز عبور موقت</span>
            </button>

            {!data.auth.emailConfirmedAt && (
              <button
                type="button"
                onClick={() => {
                  setModalError(null);
                  setModal({ kind: 'confirm-email' });
                }}
                className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-300 bg-white px-3 py-2 text-xs font-medium text-emerald-700 hover:bg-emerald-50 dark:border-emerald-800 dark:bg-slate-900 dark:text-emerald-400 dark:hover:bg-emerald-950/30 whitespace-nowrap"
              >
                <MailCheck className="h-3.5 w-3.5" />
                <span>تأیید دستی ایمیل</span>
              </button>
            )}

            <button
              type="button"
              onClick={openEditProfile}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700 whitespace-nowrap"
            >
              <Pencil className="h-3.5 w-3.5" />
              <span>ویرایش پروفایل</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setModalError(null);
                setModal({ kind: 'sign-out' });
              }}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700 whitespace-nowrap"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span>خروج اجباری</span>
            </button>

            {data.auth.isBanned ? (
              <button
                type="button"
                onClick={() => {
                  setModalError(null);
                  setModal({ kind: 'unban' });
                }}
                className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-300 bg-white px-3 py-2 text-xs font-medium text-emerald-700 hover:bg-emerald-50 dark:border-emerald-800 dark:bg-slate-900 dark:text-emerald-400 whitespace-nowrap"
              >
                <CheckCircle2 className="h-3.5 w-3.5" />
                <span>رفع مسدودیت</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => {
                  setModalError(null);
                  setModal({ kind: 'ban' });
                }}
                className="inline-flex items-center gap-1.5 rounded-lg border border-amber-300 bg-white px-3 py-2 text-xs font-medium text-amber-700 hover:bg-amber-50 dark:border-amber-800 dark:bg-slate-900 dark:text-amber-400 whitespace-nowrap"
              >
                <Ban className="h-3.5 w-3.5" />
                <span>مسدودسازی</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => {
                setModalError(null);
                setModal({ kind: 'delete-user' });
              }}
              className="inline-flex items-center gap-1.5 rounded-lg border border-rose-300 bg-white px-3 py-2 text-xs font-medium text-rose-700 hover:bg-rose-50 dark:border-rose-800 dark:bg-slate-900 dark:text-rose-400 dark:hover:bg-rose-950/30 whitespace-nowrap"
            >
              <Trash2 className="h-3.5 w-3.5" />
              <span>حذف حساب</span>
            </button>
          </div>
        </div>
      </div>

      {/* Temporary Password One-Time Banner */}
      {generatedPassword && (
        <div className="rounded-xl border border-teal-300 bg-teal-50 p-4 dark:border-teal-800 dark:bg-teal-950/40">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-xs font-semibold text-teal-900 dark:text-teal-200">
                رمز عبور موقت جدید (فقط همین یک بار نمایش داده می‌شود)
              </p>
              <p className="mt-1 text-[11px] text-teal-800 dark:text-teal-300/90">
                لطفاً این رمز را به‌صورت امن در اختیار کاربر بگذارید و تأکید کنید بلافاصله پس از ورود رمز خود را تغییر دهد.
              </p>
            </div>
            <div className="flex max-w-full flex-wrap items-center gap-2">
              <code className="max-w-full break-all rounded-lg border border-teal-200 bg-white px-3 py-1.5 font-mono text-sm font-semibold text-slate-900 dark:border-teal-700 dark:bg-slate-950 dark:text-teal-100 ltr-inline">
                {generatedPassword}
              </code>
              <button
                type="button"
                onClick={async () => {
                  await navigator.clipboard.writeText(generatedPassword);
                  setCopiedPass(true);
                  setTimeout(() => setCopiedPass(false), 1800);
                }}
                className="inline-flex items-center gap-1.5 rounded-lg bg-teal-700 px-3 py-1.5 text-xs font-medium text-white hover:bg-teal-800"
              >
                {copiedPass ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                <span>{copiedPass ? 'کپی شد' : 'کپی'}</span>
              </button>
              <button
                type="button"
                onClick={() => setGeneratedPassword(null)}
                className="rounded-lg px-2.5 py-1.5 text-xs text-teal-800 hover:bg-teal-100 dark:text-teal-300 dark:hover:bg-teal-900/50"
              >
                بستن
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Tabs */}
      <div className="flex max-w-full items-center gap-1 overflow-x-auto border-b border-slate-200 dark:border-slate-800">
        {(
          [
            { id: 'overview', label: 'نمای کلی و سلامت سینک' },
            {
              id: 'history',
              label: `تاریخچه اسنپ‌شات‌ها (${formatFaNumber(data.snapshotHistory.length)})`,
            },
            {
              id: 'sharing',
              label: `اشتراک‌گذاری و دونگ (${formatFaNumber(data.sharedAssets.length + data.dongEvents.length)})`,
            },
            {
              id: 'audit',
              label: `تاریخچه اقدامات (${formatFaNumber(data.auditLogs.length)})`,
            },
          ] as Array<{ id: DetailTab; label: string }>
        ).map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id)}
            className={`border-b-2 px-4 py-2.5 text-xs font-semibold transition-colors whitespace-nowrap ${
              tab === t.id
                ? 'border-teal-700 text-teal-700 dark:border-teal-400 dark:text-teal-300'
                : 'border-transparent text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* Tab Content */}
      {tab === 'overview' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <section className="min-w-0 rounded-xl border border-slate-200 bg-white p-4 sm:p-5 dark:border-slate-800 dark:bg-slate-900">
            <h2 className="mb-4 text-sm font-semibold text-slate-900 dark:text-slate-100">
              اطلاعات پروفایل عمومی
            </h2>
            <dl className="divide-y divide-slate-200 text-xs dark:divide-slate-800">
              {[
                { label: 'نام نمایشی', value: data.profile?.displayName || '—' },
                {
                  label: 'نام و نام خانوادگی',
                  value:
                    [data.profile?.firstName, data.profile?.lastName].filter(Boolean).join(' ') ||
                    '—',
                },
                { label: 'شناسه کاربری (handle)', value: data.profile?.handle ? `@${data.profile.handle}` : '—', mono: true },
                { label: 'ایمیل پروفایل', value: data.profile?.email || '—', mono: true },
                { label: 'شماره تماس', value: data.profile?.phone || data.auth.phone || '—', mono: true },
                { label: 'درباره', value: data.profile?.about || '—' },
                { label: 'آخرین ویرایش پروفایل', value: formatFaDateTime(data.profile?.updatedAt) },
              ].map((row) => (
                <div key={row.label} className="flex flex-col gap-1 py-2.5 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
                  <dt className="text-slate-500 dark:text-slate-400">{row.label}</dt>
                  <dd
                    className={`min-w-0 break-all text-slate-900 sm:text-left dark:text-slate-100 ${
                      row.mono ? 'ltr-inline font-mono' : ''
                    }`}
                  >
                    {row.value}
                  </dd>
                </div>
              ))}
            </dl>
          </section>

          <section className="min-w-0 rounded-xl border border-slate-200 bg-white p-4 sm:p-5 dark:border-slate-800 dark:bg-slate-900">
            <h2 className="mb-4 text-sm font-semibold text-slate-900 dark:text-slate-100">
              متادیتای احراز هویت (Auth)
            </h2>
            <dl className="divide-y divide-slate-200 text-xs dark:divide-slate-800">
              {[
                { label: 'شناسه یکتا (user_id)', value: data.auth.id, mono: true },
                { label: 'ایمیل احراز هویت', value: data.auth.email || '—', mono: true },
                { label: 'تاریخ ثبت‌نام', value: formatFaDateTime(data.auth.createdAt) },
                {
                  label: 'آخرین ورود',
                  value: `${formatFaDateTime(data.auth.lastSignInAt)} (${formatRelativeFa(data.auth.lastSignInAt)})`,
                },
                {
                  label: 'تأیید ایمیل',
                  value: data.auth.emailConfirmedAt
                    ? formatFaDateTime(data.auth.emailConfirmedAt)
                    : 'تأیید نشده',
                },
                {
                  label: 'تأیید شماره موبایل',
                  value: data.auth.phoneConfirmedAt
                    ? formatFaDateTime(data.auth.phoneConfirmedAt)
                    : 'تأیید نشده',
                },
                {
                  label: 'وضعیت مسدودیت',
                  value: data.auth.isBanned
                    ? `مسدود تا ${formatFaDateTime(data.auth.bannedUntil)}`
                    : 'آزاد',
                },
              ].map((row) => (
                <div key={row.label} className="flex flex-col gap-1 py-2.5 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
                  <dt className="text-slate-500 dark:text-slate-400">{row.label}</dt>
                  <dd
                    className={`min-w-0 break-all text-slate-900 sm:text-left dark:text-slate-100 ${
                      row.mono ? 'ltr-inline font-mono text-[11px]' : ''
                    }`}
                  >
                    {row.value}
                  </dd>
                </div>
              ))}
            </dl>
          </section>

          <section className="min-w-0 rounded-xl border border-slate-200 bg-white p-4 sm:p-5 dark:border-slate-800 dark:bg-slate-900 lg:col-span-2">
            <div className="mb-4 flex flex-wrap items-start justify-between gap-2">
              <div>
                <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  سلامت همگام‌سازی ابری (فقط فراداده و آمار عددی)
                </h2>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                  به‌منظور حفظ حریم خصوصی کاربران، محتوای مالی خام، تراکنش‌ها و <span className="ltr-inline font-mono">cardVault</span> هرگز از سرور خارج یا نمایش داده نمی‌شود.
                </p>
              </div>
              {data.snapshot && (
                <span className="text-xs tabular-nums text-teal-700 dark:text-teal-400">
                  آخرین همگام‌سازی: {formatFaDateTime(data.snapshot.updatedAt)} · حجم تقریبی:{' '}
                  {formatBytesFa(data.snapshot.metrics.approxBytes)}
                </span>
              )}
            </div>

            {!metrics ? (
              <div className="rounded-lg border border-slate-200 bg-slate-50/70 py-8 text-center text-xs text-slate-500 dark:border-slate-800 dark:bg-slate-950/40 dark:text-slate-400">
                هنوز هیچ اسنپ‌شات ابری برای این کاربر ذخیره نشده است.
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 sm:gap-3 lg:grid-cols-7">
                {[
                  { label: 'حساب‌ها', value: metrics.accountsCount },
                  { label: 'تراکنش‌ها', value: metrics.transactionsCount },
                  { label: 'اقساط / برنامه‌ها', value: metrics.plansCount },
                  { label: 'چک‌ها', value: metrics.chequesCount },
                  { label: 'بدهی / طلب', value: metrics.debtsCount },
                  { label: 'رویدادهای دونگ', value: metrics.dongEventsCount },
                  { label: 'یادآورها', value: metrics.remindersCount },
                  { label: 'پاکت‌ها', value: metrics.pocketsCount },
                  { label: 'بودجه‌ها', value: metrics.budgetsCount },
                  { label: 'اهداف', value: metrics.goalsCount },
                  { label: 'سرمایه‌گذاری‌ها', value: metrics.investmentsCount },
                  { label: 'دسته‌های سفارشی', value: metrics.customCategoriesCount },
                  { label: 'آیتم‌ها', value: metrics.itemsCount },
                  { label: 'دسته چک‌ها', value: metrics.chequeBooksCount },
                ].map((stat) => (
                  <div
                    key={stat.label}
                    className="rounded-lg border border-slate-200/80 bg-slate-50/70 p-3 dark:border-slate-800 dark:bg-slate-950/40"
                  >
                    <span className="block text-[11px] text-slate-500 dark:text-slate-400">
                      {stat.label}
                    </span>
                    <span className="mt-1 block text-lg font-bold tabular-nums text-slate-900 dark:text-slate-100">
                      {formatFaNumber(stat.value)}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      )}

      {tab === 'history' && (
        <section className="overflow-hidden rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
          <div className="border-b border-slate-200 px-5 py-4 dark:border-slate-800">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              تاریخچه ۳۰ روزه اسنپ‌شات‌ها
            </h2>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              فقط تاریخ ذخیره‌سازی، حجم تقریبی و شمارش عددی موجودیت‌ها نمایش داده می‌شود. بازیابی هر نسخه، اسنپ‌شات فعلی کاربر را جایگزین می‌کند.
            </p>
          </div>
          {data.snapshotHistory.length === 0 ? (
            <div className="flex flex-col items-center gap-2 py-12 text-xs text-slate-500 dark:text-slate-400">
              <History className="h-5 w-5 text-slate-400" />
              <span>هیچ نسخه تاریخچه‌ای برای این کاربر ثبت نشده است.</span>
            </div>
          ) : (
            <div className="max-w-full overflow-x-auto">
              <table className="w-full min-w-[720px] border-collapse text-right text-xs">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50/70 text-slate-600 dark:border-slate-800 dark:bg-slate-950/40 dark:text-slate-300">
                    <th className="px-4 py-3 font-semibold">شناسه</th>
                    <th className="px-4 py-3 font-semibold">زمان ذخیره</th>
                    <th className="px-4 py-3 font-semibold">حجم</th>
                    <th className="px-4 py-3 font-semibold">حساب / تراکنش</th>
                    <th className="px-4 py-3 font-semibold">قسط / چک / بدهی</th>
                    <th className="px-4 py-3 font-semibold text-left">اقدام</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                  {data.snapshotHistory.map((h) => (
                    <tr key={h.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                      <td className="px-4 py-3 font-mono tabular-nums text-slate-500">#{h.id}</td>
                      <td className="px-4 py-3 tabular-nums text-slate-800 dark:text-slate-200">
                        <div>{formatFaDateTime(h.savedAt)}</div>
                        <div className="text-[11px] text-slate-400">
                          {formatRelativeFa(h.savedAt)}
                        </div>
                      </td>
                      <td className="px-4 py-3 tabular-nums text-slate-600 dark:text-slate-300">
                        {formatBytesFa(h.metrics.approxBytes)}
                      </td>
                      <td className="px-4 py-3 tabular-nums text-slate-700 dark:text-slate-300">
                        {formatFaNumber(h.metrics.accountsCount)} حساب ·{' '}
                        {formatFaNumber(h.metrics.transactionsCount)} تراکنش
                      </td>
                      <td className="px-4 py-3 tabular-nums text-slate-700 dark:text-slate-300">
                        {formatFaNumber(h.metrics.plansCount)} قسط ·{' '}
                        {formatFaNumber(h.metrics.chequesCount)} چک ·{' '}
                        {formatFaNumber(h.metrics.debtsCount)} بدهی
                      </td>
                      <td className="px-4 py-3 text-left">
                        <button
                          type="button"
                          onClick={() => {
                            setModalError(null);
                            setModal({
                              kind: 'restore-snapshot',
                              historyId: h.id,
                              savedAt: h.savedAt,
                            });
                          }}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-teal-300 px-3 py-1.5 text-xs font-medium text-teal-700 hover:bg-teal-50 dark:border-teal-800 dark:text-teal-300 dark:hover:bg-teal-950/40 whitespace-nowrap"
                        >
                          <RotateCcw className="h-3.5 w-3.5" />
                          <span>بازیابی به فعلی</span>
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}

      {tab === 'sharing' && (
        <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
          <section className="overflow-hidden rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
            <div className="border-b border-slate-200 px-5 py-4 dark:border-slate-800">
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                دارایی‌های به‌اشتراک‌گذاشته‌شده ({formatFaNumber(data.sharedAssets.length)})
              </h2>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                بدون نمایش شماره کارت یا اطلاعات محرمانه payload
              </p>
            </div>
            {data.sharedAssets.length === 0 ? (
              <p className="py-10 text-center text-xs text-slate-500 dark:text-slate-400">
                اشتراک‌گذاری فعالی برای این کاربر ثبت نشده است.
              </p>
            ) : (
              <div className="divide-y divide-slate-200 dark:divide-slate-800">
                {data.sharedAssets.map((asset) => (
                  <div
                    key={asset.id}
                    className="flex flex-col gap-3 px-4 py-3.5 text-xs sm:flex-row sm:items-center sm:justify-between sm:px-5"
                  >
                    <div className="min-w-0">
                      <div className="font-medium text-slate-900 dark:text-slate-100">
                        {asset.label || getSharedKindLabel(asset.kind)}
                        <span className="mr-2 font-normal text-slate-500">
                          · {asset.direction === 'outgoing' ? 'ارسالی' : 'دریافتی'}
                        </span>
                      </div>
                      <div className="mt-1 flex flex-wrap items-center gap-x-2 text-[11px] text-slate-500 dark:text-slate-400">
                        <span>{getSharedKindLabel(asset.kind)}</span>
                        <span aria-hidden="true">·</span>
                        <span className="ltr-inline font-mono">
                          طرف مقابل: {asset.counterpartyHandle ? `@${asset.counterpartyHandle}` : shortenId(asset.counterpartyId)}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="tabular-nums">{formatFaDateTime(asset.updatedAt)}</span>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setModalError(null);
                        setModal({ kind: 'revoke-share', asset });
                      }}
                      className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-rose-200 px-2.5 py-1.5 text-[11px] font-medium text-rose-700 hover:bg-rose-50 dark:border-rose-900/60 dark:text-rose-300 dark:hover:bg-rose-950/30"
                    >
                      <Unlink className="h-3 w-3" />
                      <span>لغو اشتراک</span>
                    </button>
                  </div>
                ))}
              </div>
            )}
          </section>

          <section className="overflow-hidden rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
            <div className="border-b border-slate-200 px-5 py-4 dark:border-slate-800">
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                رویدادهای دونگ مرتبط ({formatFaNumber(data.dongEvents.length)})
              </h2>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                فقط فراداده عضویت و عنوان رویداد
              </p>
            </div>
            {data.dongEvents.length === 0 ? (
              <p className="py-10 text-center text-xs text-slate-500 dark:text-slate-400">
                این کاربر در هیچ رویداد دونگی عضو نیست.
              </p>
            ) : (
              <div className="divide-y divide-slate-200 dark:divide-slate-800">
                {data.dongEvents.map((ev) => (
                  <div
                    key={ev.id}
                    className="flex items-center justify-between gap-3 px-5 py-3.5 text-xs"
                  >
                    <div className="min-w-0">
                      <p className="truncate font-medium text-slate-900 dark:text-slate-100">
                        {ev.title || `رویداد ${shortenId(ev.id)}`}
                      </p>
                      <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                        نقش: {ev.role} · شناسه: <span className="ltr-inline font-mono">{shortenId(ev.id)}</span>
                      </p>
                    </div>
                    <span className="shrink-0 tabular-nums text-[11px] text-slate-500">
                      {formatFaDateTime(ev.updatedAt)}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      )}

      {tab === 'audit' && (
        <section className="overflow-hidden rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
          <div className="border-b border-slate-200 px-5 py-4 dark:border-slate-800">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              تاریخچه اقدامات پشتیبانی روی این کاربر
            </h2>
          </div>
          {data.auditTableMissing ? (
            <div className="flex items-center gap-2 p-6 text-xs text-amber-700 dark:text-amber-300">
              <ShieldAlert className="h-4 w-4 shrink-0" />
              <span>جدول public.admin_audit_logs هنوز ایجاد نشده است.</span>
            </div>
          ) : data.auditLogs.length === 0 ? (
            <p className="py-10 text-center text-xs text-slate-500 dark:text-slate-400">
              هنوز هیچ اقدام پشتیبانی برای این کاربر ثبت نشده است.
            </p>
          ) : (
            <div className="divide-y divide-slate-200 dark:divide-slate-800">
              {data.auditLogs.map((log) => (
                <div key={log.id} className="px-5 py-3.5 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-semibold text-slate-900 dark:text-slate-100">
                      {getAuditActionLabel(log.action)}
                    </span>
                    <span className="tabular-nums text-slate-500">
                      {formatFaDateTime(log.created_at)}
                    </span>
                  </div>
                  <div className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                    توسط: <span className="ltr-inline font-mono">{log.admin_email}</span>
                    {typeof log.details?.reason === 'string' && (
                      <>
                        <span className="mx-2">·</span>
                        <span>دلیل: {log.details.reason}</span>
                      </>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {/* Confirmation Modals */}
      <ConfirmActionModal
        open={Boolean(modal)}
        title={
          modal?.kind === 'send-reset'
            ? 'ارسال لینک بازیابی رمز عبور'
            : modal?.kind === 'temp-password'
              ? 'تولید و تنظیم رمز عبور موقت'
              : modal?.kind === 'confirm-email'
                ? 'تأیید دستی ایمیل کاربر'
                : modal?.kind === 'sign-out'
                  ? 'خروج اجباری از تمام نشست‌ها'
                  : modal?.kind === 'ban'
                    ? 'مسدودسازی حساب کاربر'
                    : modal?.kind === 'unban'
                      ? 'رفع مسدودیت کاربر'
                      : modal?.kind === 'edit-profile'
                        ? 'ویرایش پشتیبانی پروفایل عمومی'
                        : modal?.kind === 'restore-snapshot'
                          ? 'بازیابی نسخه تاریخچه به اسنپ‌شات فعلی'
                          : modal?.kind === 'revoke-share'
                            ? 'لغو اشتراک‌گذاری دارایی'
                            : modal?.kind === 'delete-user'
                              ? 'حذف کامل حساب کاربری'
                              : ''
        }
        description={
          modal?.kind === 'restore-snapshot'
            ? `نسخه #${modal.historyId} مربوط به ${formatFaDateTime(modal.savedAt)} جایگزین اسنپ‌شات فعلی کاربر می‌شود.`
            : modal?.kind === 'delete-user'
              ? 'این عملیات غیرقابل بازگشت است و حساب کاربری در Supabase Auth حذف خواهد شد.'
              : `کاربر هدف: ${displayName} (${data.auth.email || data.auth.id})`
        }
        confirmLabel={
          modal?.kind === 'delete-user'
            ? 'حذف قطعی حساب'
            : modal?.kind === 'ban'
              ? 'اعمال مسدودیت'
              : modal?.kind === 'revoke-share'
                ? 'لغو اشتراک‌گذاری'
                : modal?.kind === 'restore-snapshot'
                  ? 'بازیابی نسخه'
                  : 'تأیید و اجرا'
        }
        tone={
          modal?.kind === 'delete-user' ||
          modal?.kind === 'ban' ||
          modal?.kind === 'revoke-share'
            ? 'danger'
            : modal?.kind === 'restore-snapshot'
              ? 'warning'
              : 'primary'
        }
        confirmEmailTarget={modal?.kind === 'delete-user' ? data.auth.email : null}
        submitting={submitting}
        error={modalError}
        onClose={() => {
          if (!submitting) setModal(null);
        }}
        onConfirm={handleConfirm}
      >
        {modal?.kind === 'send-reset' && smtpConfigured && (
          <label className="flex cursor-pointer items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs text-slate-700 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-300">
            <input
              type="checkbox"
              checked={useSmtp}
              onChange={(e) => setUseSmtp(e.target.checked)}
              className="h-4 w-4 rounded border-slate-300 text-teal-700 focus:ring-teal-600"
            />
            <span>ارسال ایمیل فارسی برندشده با نام حساب‌یار از طریق SMTP سرور</span>
          </label>
        )}

        {modal?.kind === 'ban' && (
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

        {modal?.kind === 'edit-profile' && (
          <div className="space-y-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                نام نمایشی
              </label>
              <input
                type="text"
                value={editDisplayName}
                onChange={(e) => setEditDisplayName(e.target.value)}
                maxLength={80}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-slate-900 outline-none focus:border-teal-600 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                شناسه کاربری (handle)
              </label>
              <input
                type="text"
                dir="ltr"
                value={editHandle}
                onChange={(e) => setEditHandle(e.target.value.toLowerCase())}
                placeholder="ali_reza"
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-left font-mono text-slate-900 outline-none focus:border-teal-600 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              />
              <p className="mt-1 text-[11px] text-slate-500">
                فقط حروف کوچک انگلیسی، عدد و _ (شروع با حرف، ۳ تا ۲۰ کاراکتر)
              </p>
            </div>
          </div>
        )}
      </ConfirmActionModal>
    </div>
  );
}
