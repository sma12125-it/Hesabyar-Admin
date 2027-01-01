import { formatFaDateTime, getSharedKindLabel } from './format';

const FIELD_LABELS: Record<string, string> = {
  kind: 'نوع دارایی',
  assetKind: 'نوع دارایی',
  asset_kind: 'نوع دارایی',
  reason: 'دلیل اقدام',
  displayName: 'نام نمایشی',
  display_name: 'نام نمایشی',
  handle: 'شناسه کاربری (Handle)',
  email: 'ایمیل',
  targetEmail: 'ایمیل',
  target_email: 'ایمیل',
  deletedEmail: 'ایمیل حذف‌شده',
  assetId: 'شناسه دارایی',
  asset_id: 'شناسه دارایی',
  granteeId: 'شناسه گیرنده',
  grantee_id: 'شناسه گیرنده',
  ownerId: 'شناسه مالک',
  owner_id: 'شناسه مالک',
  eventId: 'شناسه رویداد دونگ',
  dongEventId: 'شناسه رویداد دونگ',
  event_id: 'شناسه رویداد دونگ',
  dong_event_id: 'شناسه رویداد دونگ',
  eventTitle: 'عنوان',
  title: 'عنوان',
  bannedUntil: 'مدت/تا تاریخ مسدودیت',
  ban_duration: 'مدت/تا تاریخ مسدودیت',
  duration: 'مدت مسدودیت',
  redirectTo: 'آدرس بازگشت',
  redirect_to: 'آدرس بازگشت',
  fields: 'فیلدهای ویرایش‌شده',
  changedFields: 'فیلدهای ویرایش‌شده',
  updatedFields: 'فیلدهای ویرایش‌شده',
  changed_fields: 'فیلدهای ویرایش‌شده',
  before: 'مقدار قبلی',
  after: 'مقدار جدید',
  userId: 'شناسه کاربر',
  user_id: 'شناسه کاربر',
  deliveryMethod: 'روش ارسال',
  generatedRandomly: 'تولید تصادفی',
  scope: 'محدوده',
  previousDisplayName: 'نام نمایشی قبلی',
  previousHandle: 'شناسه قبلی',
  newDisplayName: 'نام نمایشی جدید',
  newHandle: 'شناسه جدید',
  historyId: 'شناسه تاریخچه',
  sourceSavedAt: 'زمان ذخیره نسخه',
  sourceUpdatedAt: 'زمان به‌روزرسانی نسخه',
  restoredAt: 'زمان بازیابی',
  approxBytes: 'حجم تقریبی',
  accountsCount: 'تعداد حساب‌ها',
  transactionsCount: 'تعداد تراکنش‌ها',
  factorId: 'شناسه عامل MFA',
  smtpPassUpdated: 'رمز SMTP به‌روز شد',
  adminEmailsCount: 'تعداد ایمیل‌های ادمین',
  sent: 'ارسال شد',
  error: 'خطا',
  expiresInHours: 'مهلت اعتبار لینک (ساعت)',
  expiresInSec: 'مهلت اعتبار لینک (ثانیه)',
  method: 'روش',
};

const VALUE_LABELS: Record<string, string> = {
  card: 'کارت بانکی',
  account: 'حساب بانکی',
  dong: 'رویداد دونگ',
  smtp: 'SMTP',
  supabase: 'Supabase Auth',
  global: 'سراسری',
  '24h': '۲۴ ساعت',
  '7d': '۷ روز',
  '30d': '۳۰ روز',
  permanent: 'دائمی',
  unban: 'رفع مسدودیت',
  self_service_link: 'لینک تأیید کاربر',
  self_service_request: 'درخواست حذف از برنامه اصلی',
};

const KIND_KEYS = new Set(['kind', 'assetKind', 'asset_kind']);
const PILL_KEYS = new Set([
  'fields',
  'changedFields',
  'updatedFields',
  'changed_fields',
]);
const LTR_KEYS = new Set([
  'handle',
  'previousHandle',
  'newHandle',
  'email',
  'targetEmail',
  'target_email',
  'deletedEmail',
  'assetId',
  'asset_id',
  'granteeId',
  'grantee_id',
  'ownerId',
  'owner_id',
  'eventId',
  'dongEventId',
  'event_id',
  'dong_event_id',
  'userId',
  'user_id',
  'factorId',
  'redirectTo',
  'redirect_to',
]);

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const ISO_DATE_RE =
  /^\d{4}-\d{2}-\d{2}(?:[T\s]\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?(?:Z|[+-]\d{2}:?\d{2})?)?$/;

export function getAuditFieldLabel(key: string): string {
  if (FIELD_LABELS[key]) return FIELD_LABELS[key];
  const spaced = key
    .replace(/[_-]+/g, ' ')
    .replace(/([a-z])([A-Z])/g, '$1 $2')
    .trim();
  return spaced || key;
}

export function isAuditReasonKey(key: string): boolean {
  return key === 'reason';
}

export function isAuditPillKey(key: string): boolean {
  return PILL_KEYS.has(key);
}

export function isAuditLtrKey(key: string, value: unknown): boolean {
  if (LTR_KEYS.has(key)) return true;
  if (typeof value !== 'string') return false;
  return UUID_RE.test(value) || value.includes('@') || /^https?:\/\//i.test(value);
}

function translateScalar(key: string, value: string): string {
  if (KIND_KEYS.has(key)) {
    if (value === 'dong') return 'رویداد دونگ';
    return getSharedKindLabel(value);
  }
  return VALUE_LABELS[value] || value;
}

export function formatAuditScalar(key: string, value: unknown): string {
  if (value === null || value === undefined || value === '') return '—';
  if (typeof value === 'boolean') return value ? 'بله' : 'خیر';
  if (typeof value === 'number') {
    return Number.isFinite(value) ? String(value) : '—';
  }
  if (typeof value === 'string') {
    if (ISO_DATE_RE.test(value) && Number.isFinite(new Date(value).getTime())) {
      return formatFaDateTime(value);
    }
    return translateScalar(key, value);
  }
  return String(value);
}

export function isPlainObject(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}
