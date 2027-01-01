import type { EmailTemplateButtonColor, EmailTemplateRecord } from '../types/admin';

export const EMAIL_TEMPLATE_VARIABLES = [
  { key: 'app_name', label: 'نام برنامه' },
  { key: 'display_name', label: 'نام کاربر' },
  { key: 'user_email', label: 'ایمیل کاربر' },
  { key: 'action_link', label: 'لینک اقدام' },
  { key: 'expiry_hours', label: 'مهلت اعتبار' },
] as const;

export const BUTTON_COLOR_OPTIONS: Array<{ id: EmailTemplateButtonColor; label: string; className: string }> = [
  { id: 'teal', label: 'سبزآبی', className: 'bg-teal-700' },
  { id: 'rose', label: 'قرمز', className: 'bg-rose-600' },
  { id: 'indigo', label: 'نیلی', className: 'bg-indigo-600' },
  { id: 'amber', label: 'کهربایی', className: 'bg-amber-600' },
];

const BUTTON_COLOR_HEX: Record<EmailTemplateButtonColor, string> = {
  teal: '#0f766e',
  rose: '#e11d48',
  indigo: '#4f46e5',
  amber: '#d97706',
};

export const DEFAULT_PASSWORD_RESET_TEMPLATE: EmailTemplateRecord = {
  id: 'system-password-reset',
  key: 'password_reset',
  name: 'بازیابی رمز عبور',
  description: 'ایمیل سیستمی ارسال لینک تنظیم رمز عبور جدید برای کاربر.',
  category: 'system',
  enabled: true,
  subject: 'لینک بازیابی رمز عبور حساب‌یار',
  heading: 'پشتیبانی حساب‌یار',
  subtitle: 'بازیابی رمز عبور حساب کاربری',
  bodyText:
    'درخواست بازیابی رمز عبور برای حساب شما در نرم‌افزار حساب‌یار توسط تیم پشتیبانی ثبت شده است. برای تنظیم رمز عبور جدید روی دکمه زیر کلیک کنید:',
  buttonText: 'تنظیم رمز عبور جدید',
  footerText:
    'اگر شما این درخواست را ثبت نکرده‌اید، این ایمیل را نادیده بگیرید. امنیت حساب شما حفظ خواهد شد.',
  buttonColor: 'teal',
};

export const DEFAULT_ACCOUNT_DELETION_TEMPLATE: EmailTemplateRecord = {
  id: 'system-account-deletion',
  key: 'account_deletion',
  name: 'حذف حساب کاربری',
  description: 'ایمیل سیستمی هشدار حذف دائمی حساب به‌همراه لینک تأیید.',
  category: 'system',
  enabled: true,
  subject: 'تأیید حذف حساب کاربری حساب‌یار',
  heading: 'پشتیبانی حساب‌یار',
  subtitle: 'حذف دائمی حساب کاربری',
  bodyText:
    'درخواست حذف حساب کاربری شما در نرم‌افزار حساب‌یار ثبت شده است. حذف حساب دائمی است و اطلاعات مالی، همگام‌سازی ابری و دسترسی ورود برای همیشه پاک می‌شود. اگر شما این درخواست را ثبت نکرده‌اید، این ایمیل را نادیده بگیرید. برای ادامه روی دکمه زیر کلیک کنید:',
  buttonText: 'تأیید و حذف حساب کاربری',
  footerText:
    'این لینک تا {{expiry_hours}} ساعت معتبر است و فقط یک‌بار قابل استفاده است. پس از حذف، امکان بازیابی حساب وجود ندارد.',
  buttonColor: 'rose',
};

export function createCustomEmailTemplate(): EmailTemplateRecord {
  const stamp = Date.now().toString(36);
  return {
    id: `custom-${stamp}`,
    key: `custom_${stamp}`,
    name: 'قالب سفارشی جدید',
    description: '',
    category: 'custom',
    enabled: true,
    subject: 'پیام پشتیبانی حساب‌یار',
    heading: 'پشتیبانی حساب‌یار',
    subtitle: 'اطلاع‌رسانی حساب کاربری',
    bodyText: 'این یک قالب سفارشی است. متن ایمیل را مطابق نیاز پشتیبانی ویرایش کنید.',
    buttonText: 'مشاهده جزئیات',
    footerText: 'این پیام از طرف پشتیبانی حساب‌یار ارسال شده است.',
    buttonColor: 'indigo',
  };
}

function escapeHtml(input: string): string {
  return input
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function applyVars(input: string, vars: Record<string, string>): string {
  return input.replace(/\{\{\s*([a-z0-9_]+)\s*\}\}/gi, (_, key: string) => vars[key] ?? '');
}

export function buildEmailPreviewHtml(template: EmailTemplateRecord): string {
  const vars = {
    app_name: 'حساب‌یار',
    display_name: 'کاربر نمونه',
    user_email: 'user@example.com',
    action_link: 'https://example.com/action',
    expiry_hours: template.key === 'password_reset' ? '1' : '24',
  };
  const accent = BUTTON_COLOR_HEX[template.buttonColor] || BUTTON_COLOR_HEX.teal;
  const heading = escapeHtml(applyVars(template.heading, vars) || '—');
  const subtitle = escapeHtml(applyVars(template.subtitle, vars) || '—');
  const body = escapeHtml(applyVars(template.bodyText, vars) || '—').replace(/\r\n|\r|\n/g, '<br />');
  const button = escapeHtml(applyVars(template.buttonText, vars) || '—');
  const footer = escapeHtml(applyVars(template.footerText, vars) || '—').replace(/\r\n|\r|\n/g, '<br />');

  return `<!doctype html>
<html lang="fa" dir="rtl">
  <head><meta charset="UTF-8" /><meta name="viewport" content="width=device-width, initial-scale=1.0" /></head>
  <body style="margin:0;padding:16px;background:#f8fafc;font-family:Tahoma,Arial,sans-serif;direction:rtl;text-align:right;color:#0f172a;">
    <div style="max-width:560px;margin:0 auto;background:#ffffff;border:1px solid #e2e8f0;border-radius:12px;overflow:hidden;">
      <div style="background:${accent};color:#ffffff;padding:20px 24px;">
        <h1 style="margin:0;font-size:18px;font-weight:700;">${heading}</h1>
        <p style="margin:6px 0 0;font-size:13px;opacity:0.9;">${subtitle}</p>
      </div>
      <div style="padding:24px;line-height:1.8;font-size:14px;">
        <p style="margin:0 0 12px;">سلام کاربر نمونه،</p>
        <p style="margin:0 0 20px;">${body}</p>
        <div style="text-align:center;margin:24px 0;">
          <a href="https://example.com/action" style="display:inline-block;background:${accent};color:#ffffff;text-decoration:none;padding:12px 24px;border-radius:8px;font-weight:600;font-size:14px;">${button}</a>
        </div>
        <p style="margin:0 0 8px;color:#475569;font-size:12px;">اگر دکمه بالا کار نکرد، لینک زیر را در مرورگر خود کپی کنید:</p>
        <p style="margin:0 0 20px;word-break:break-all;direction:ltr;text-align:left;font-size:12px;color:${accent};">https://example.com/action</p>
        <p style="margin:0;color:#64748b;font-size:12px;border-top:1px solid #e2e8f0;padding-top:16px;">${footer}</p>
      </div>
    </div>
  </body>
</html>`;
}

export function defaultTemplateForKey(key: string): EmailTemplateRecord | null {
  if (key === 'password_reset') return { ...DEFAULT_PASSWORD_RESET_TEMPLATE };
  if (key === 'account_deletion') return { ...DEFAULT_ACCOUNT_DELETION_TEMPLATE };
  return null;
}
