const faNumber = new Intl.NumberFormat('fa-IR');
const faDateTime = new Intl.DateTimeFormat('fa-IR', {
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
});
const faDate = new Intl.DateTimeFormat('fa-IR', {
  year: 'numeric',
  month: 'short',
  day: 'numeric',
});
const faShortDay = new Intl.DateTimeFormat('fa-IR', {
  month: 'short',
  day: 'numeric',
});

export function formatFaNumber(value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return '—';
  return faNumber.format(value);
}

export function formatFaPercent(value: number | null | undefined, digits = 0): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return '—';
  return `${faNumber.format(Number(value.toFixed(digits)))}٪`;
}

export function formatFaDateTime(value: string | null | undefined): string {
  if (!value) return 'ثبت نشده';
  const d = new Date(value);
  if (!Number.isFinite(d.getTime())) return '—';
  return faDateTime.format(d);
}

export function formatFaDate(value: string | null | undefined): string {
  if (!value) return 'ثبت نشده';
  const d = new Date(value);
  if (!Number.isFinite(d.getTime())) return '—';
  return faDate.format(d);
}

export function formatShortChartDay(isoDate: string): string {
  const d = new Date(`${isoDate}T00:00:00Z`);
  if (!Number.isFinite(d.getTime())) return isoDate;
  return faShortDay.format(d);
}

export function formatRelativeFa(value: string | null | undefined): string {
  if (!value) return 'هرگز';
  const d = new Date(value);
  if (!Number.isFinite(d.getTime())) return '—';
  const diffSec = Math.round((Date.now() - d.getTime()) / 1000);
  if (diffSec < 0) {
    const absMin = Math.round(Math.abs(diffSec) / 60);
    if (absMin < 60) return `تا ${faNumber.format(absMin)} دقیقه دیگر`;
    const absHr = Math.round(absMin / 60);
    if (absHr < 48) return `تا ${faNumber.format(absHr)} ساعت دیگر`;
    return `تا ${faNumber.format(Math.round(absHr / 24))} روز دیگر`;
  }
  if (diffSec < 60) return 'لحظاتی پیش';
  const min = Math.floor(diffSec / 60);
  if (min < 60) return `${faNumber.format(min)} دقیقه پیش`;
  const hr = Math.floor(min / 60);
  if (hr < 24) return `${faNumber.format(hr)} ساعت پیش`;
  const days = Math.floor(hr / 24);
  if (days < 30) return `${faNumber.format(days)} روز پیش`;
  return formatFaDate(value);
}

export function formatBytesFa(bytes: number | null | undefined): string {
  if (bytes === null || bytes === undefined || !Number.isFinite(bytes) || bytes < 0) return '—';
  if (bytes < 1024) return `${faNumber.format(bytes)} بایت`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${faNumber.format(Number(kb.toFixed(1)))} کیلوبایت`;
  const mb = kb / 1024;
  return `${faNumber.format(Number(mb.toFixed(2)))} مگابایت`;
}

export const AUDIT_ACTION_LABELS: Record<string, string> = {
  send_password_reset: 'ارسال لینک بازیابی رمز',
  send_account_deletion_link: 'ارسال لینک حذف حساب',
  user_requested_account_deletion: 'درخواست حذف حساب توسط کاربر',
  account_deleted_by_user_link: 'حذف حساب با لینک کاربر',
  set_temp_password: 'تنظیم رمز عبور موقت',
  confirm_email: 'تأیید دستی ایمیل',
  revoke_sessions: 'خروج اجباری از نشست‌ها',
  ban_user: 'مسدودسازی کاربر',
  unban_user: 'رفع مسدودیت کاربر',
  update_profile: 'ویرایش پروفایل عمومی',
  restore_snapshot: 'بازیابی نسخه تاریخچه',
  delete_user: 'حذف کامل حساب کاربری',
  revoke_shared_asset: 'لغو اشتراک‌گذاری دارایی',
  revoke_dong_event_access: 'لغو اشتراک رویداد دونگ',
  admin_mfa_enabled: 'فعال‌سازی MFA ادمین',
  admin_mfa_disabled: 'غیرفعال‌سازی MFA ادمین',
  update_admin_settings: 'به‌روزرسانی تنظیمات پنل',
  apply_supabase_override: 'اعمال اتصال لحظه‌ای Supabase',
  test_smtp: 'ارسال ایمیل آزمایشی SMTP',
};

export function getAuditActionLabel(action: string): string {
  return AUDIT_ACTION_LABELS[action] || action;
}

export const USER_ACTIVITY_LABELS: Record<string, string> = {
  signup: 'ثبت‌نام',
  user_signedup: 'ثبت‌نام',
  recovery_requested: 'درخواست بازیابی رمز',
  user_recovery_requested: 'درخواست بازیابی رمز',
  password_changed: 'تغییر رمز عبور',
  user_modified_password: 'تغییر رمز عبور',
  confirmation_requested: 'درخواست تأیید ایمیل',
  user_confirmation_requested: 'درخواست تأیید ایمیل',
  email_confirmed: 'تأیید ایمیل',
  email_change_requested: 'درخواست تغییر ایمیل',
  last_sign_in: 'آخرین ورود',
  login: 'ورود',
  logout: 'خروج',
  token_refreshed: 'تمدید نشست',
  token_revoked: 'ابطال نشست',
  user_updated: 'به‌روزرسانی حساب',
  snapshot_sync: 'همگام‌سازی ابری',
  snapshot_history: 'ذخیره تاریخچه اسنپ‌شات',
};

export const USER_ACTIVITY_FILTERS: Array<{ id: string; label: string }> = [
  { id: 'all', label: 'همه' },
  { id: 'recovery', label: 'درخواست بازیابی/ریست رمز' },
  { id: 'login', label: 'ورود' },
  { id: 'signup', label: 'ثبت‌نام' },
  { id: 'email', label: 'تأیید ایمیل' },
  { id: 'sync', label: 'همگام‌سازی' },
];

export function getUserActivityLabel(action: string): string {
  return USER_ACTIVITY_LABELS[action] || action;
}

export const SHARED_KIND_LABELS: Record<string, string> = {
  card: 'کارت بانکی',
  account: 'حساب بانکی',
  plan: 'قسط / برنامه',
  installment: 'قسط',
  debt: 'بدهی / طلب',
  cheque: 'چک',
  dong: 'رویداد دونگ',
  unknown: 'نامشخص',
};

export function getSharedKindLabel(kind: string): string {
  return SHARED_KIND_LABELS[kind] || kind;
}

export function shortenId(id: string | null | undefined): string {
  if (!id) return '—';
  if (id.length <= 12) return id;
  return `${id.slice(0, 8)}…${id.slice(-4)}`;
}
