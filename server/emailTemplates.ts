import { DEFAULT_EMAIL_TEMPLATE, type EmailTemplateSettings } from './config.ts';
import { escapeHtml } from './privacy.ts';

export const EMAIL_TEMPLATE_BUTTON_COLORS = ['teal', 'rose', 'indigo', 'amber'] as const;
export type EmailTemplateButtonColor = (typeof EMAIL_TEMPLATE_BUTTON_COLORS)[number];

export const SYSTEM_EMAIL_TEMPLATE_KEYS = ['password_reset', 'account_deletion'] as const;
export type SystemEmailTemplateKey = (typeof SYSTEM_EMAIL_TEMPLATE_KEYS)[number];

export interface EmailTemplateRecord {
  id: string;
  key: string;
  name: string;
  description: string;
  category: 'system' | 'custom';
  enabled: boolean;
  subject: string;
  heading: string;
  subtitle: string;
  bodyText: string;
  buttonText: string;
  footerText: string;
  buttonColor: EmailTemplateButtonColor;
}

export const EMAIL_TEMPLATE_VARIABLES = [
  { key: 'app_name', label: 'نام برنامه' },
  { key: 'display_name', label: 'نام کاربر' },
  { key: 'user_email', label: 'ایمیل کاربر' },
  { key: 'action_link', label: 'لینک اقدام' },
  { key: 'expiry_hours', label: 'مهلت اعتبار لینک' },
] as const;

export const DEFAULT_PASSWORD_RESET_TEMPLATE: EmailTemplateRecord = {
  id: 'system-password-reset',
  key: 'password_reset',
  name: 'بازیابی رمز عبور',
  description: 'ایمیل سیستمی ارسال لینک تنظیم رمز عبور جدید برای کاربر.',
  category: 'system',
  enabled: true,
  subject: DEFAULT_EMAIL_TEMPLATE.emailSubject,
  heading: DEFAULT_EMAIL_TEMPLATE.emailHeaderTitle,
  subtitle: DEFAULT_EMAIL_TEMPLATE.emailHeaderSubtitle,
  bodyText: DEFAULT_EMAIL_TEMPLATE.emailBodyText,
  buttonText: DEFAULT_EMAIL_TEMPLATE.emailButtonText,
  footerText: DEFAULT_EMAIL_TEMPLATE.emailFooterText,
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

const BUTTON_COLOR_HEX: Record<EmailTemplateButtonColor, string> = {
  teal: '#0f766e',
  rose: '#e11d48',
  indigo: '#4f46e5',
  amber: '#d97706',
};

const KEY_REGEX = /^[a-z][a-z0-9_]{1,47}$/;

function asString(value: unknown, fallback = ''): string {
  return typeof value === 'string' ? value : fallback;
}

function asBoolean(value: unknown, fallback: boolean): boolean {
  return typeof value === 'boolean' ? value : fallback;
}

function asButtonColor(value: unknown, fallback: EmailTemplateButtonColor): EmailTemplateButtonColor {
  return EMAIL_TEMPLATE_BUTTON_COLORS.includes(value as EmailTemplateButtonColor)
    ? (value as EmailTemplateButtonColor)
    : fallback;
}

function clip(value: string, max: number): string {
  return value.trim().slice(0, max);
}

export function isSystemEmailTemplateKey(key: string): key is SystemEmailTemplateKey {
  return (SYSTEM_EMAIL_TEMPLATE_KEYS as readonly string[]).includes(key);
}

export function passwordResetFieldsFromTemplate(template: EmailTemplateRecord): EmailTemplateSettings {
  return {
    emailSubject: template.subject,
    emailHeaderTitle: template.heading,
    emailHeaderSubtitle: template.subtitle,
    emailBodyText: template.bodyText,
    emailButtonText: template.buttonText,
    emailFooterText: template.footerText,
  };
}

export function passwordResetTemplateFromLegacy(legacy?: Partial<EmailTemplateSettings> | null): EmailTemplateRecord {
  return {
    ...DEFAULT_PASSWORD_RESET_TEMPLATE,
    subject: legacy?.emailSubject?.trim() || DEFAULT_PASSWORD_RESET_TEMPLATE.subject,
    heading: legacy?.emailHeaderTitle?.trim() || DEFAULT_PASSWORD_RESET_TEMPLATE.heading,
    subtitle: legacy?.emailHeaderSubtitle?.trim() || DEFAULT_PASSWORD_RESET_TEMPLATE.subtitle,
    bodyText: legacy?.emailBodyText?.trim() || DEFAULT_PASSWORD_RESET_TEMPLATE.bodyText,
    buttonText: legacy?.emailButtonText?.trim() || DEFAULT_PASSWORD_RESET_TEMPLATE.buttonText,
    footerText: legacy?.emailFooterText?.trim() || DEFAULT_PASSWORD_RESET_TEMPLATE.footerText,
  };
}

function sanitizeTemplate(raw: unknown, fallback?: EmailTemplateRecord): EmailTemplateRecord | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return fallback ? { ...fallback } : null;
  const obj = raw as Record<string, unknown>;
  const key = clip(asString(obj.key, fallback?.key || ''), 48).toLowerCase();
  if (!KEY_REGEX.test(key)) return fallback ? { ...fallback } : null;

  const system = isSystemEmailTemplateKey(key);
  const base = fallback || (system
    ? key === 'account_deletion'
      ? DEFAULT_ACCOUNT_DELETION_TEMPLATE
      : DEFAULT_PASSWORD_RESET_TEMPLATE
    : null);

  const name = clip(asString(obj.name, base?.name || ''), 80);
  const subject = clip(asString(obj.subject, base?.subject || ''), 200);
  const heading = clip(asString(obj.heading, base?.heading || ''), 120);
  const bodyText = clip(asString(obj.bodyText, base?.bodyText || ''), 4000);
  const buttonText = clip(asString(obj.buttonText, base?.buttonText || ''), 80);
  if (!name || !subject || !heading || !bodyText || !buttonText) {
    return base ? { ...base } : null;
  }

  return {
    id: clip(asString(obj.id, base?.id || `tpl-${key}`), 80) || `tpl-${key}`,
    key,
    name,
    description: clip(asString(obj.description, base?.description || ''), 300),
    category: system ? 'system' : 'custom',
    enabled: asBoolean(obj.enabled, base?.enabled ?? true),
    subject,
    heading,
    subtitle: clip(asString(obj.subtitle, base?.subtitle || ''), 200),
    bodyText,
    buttonText,
    footerText: clip(asString(obj.footerText, base?.footerText || ''), 800),
    buttonColor: asButtonColor(obj.buttonColor, base?.buttonColor || (system && key === 'account_deletion' ? 'rose' : 'teal')),
  };
}

export function normalizeEmailTemplates(
  raw: unknown,
  legacy?: Partial<EmailTemplateSettings> | null
): EmailTemplateRecord[] {
  const incoming = Array.isArray(raw) ? raw : [];
  const byKey = new Map<string, EmailTemplateRecord>();

  for (const item of incoming) {
    const parsed = sanitizeTemplate(item);
    if (!parsed) continue;
    if (!byKey.has(parsed.key)) byKey.set(parsed.key, parsed);
  }

  const passwordReset = byKey.get('password_reset')
    ? sanitizeTemplate(byKey.get('password_reset'), passwordResetTemplateFromLegacy(legacy))!
    : passwordResetTemplateFromLegacy(legacy);
  const accountDeletion = byKey.get('account_deletion')
    ? sanitizeTemplate(byKey.get('account_deletion'), DEFAULT_ACCOUNT_DELETION_TEMPLATE)!
    : { ...DEFAULT_ACCOUNT_DELETION_TEMPLATE };

  const custom = Array.from(byKey.values()).filter((item) => item.category === 'custom');
  return [passwordReset, accountDeletion, ...custom].slice(0, 40);
}

export function findEmailTemplate(
  templates: EmailTemplateRecord[],
  key: string
): EmailTemplateRecord | undefined {
  return templates.find((item) => item.key === key);
}

export function applyTemplateVariables(
  input: string,
  vars: Record<string, string>
): string {
  return input.replace(/\{\{\s*([a-z0-9_]+)\s*\}\}/gi, (_, key: string) => vars[key] ?? '');
}

function nl2brEscaped(input: string): string {
  return escapeHtml(input).replace(/\r\n|\r|\n/g, '<br />');
}

export function buildBrandedEmailHtml(params: {
  template: EmailTemplateRecord;
  displayName?: string | null;
  userEmail?: string | null;
  actionLink: string;
  expiryHours?: number;
}): { html: string; text: string; subject: string } {
  const safeUrl = /^https?:\/\//i.test(params.actionLink) ? params.actionLink : '';
  const displayName = (params.displayName || '').trim() || 'کاربر گرامی';
  const vars = {
    app_name: 'حساب‌یار',
    display_name: displayName,
    user_email: (params.userEmail || '').trim(),
    action_link: safeUrl,
    expiry_hours: String(params.expiryHours ?? 24),
  };

  const subject = applyTemplateVariables(params.template.subject, vars);
  const heading = escapeHtml(applyTemplateVariables(params.template.heading, vars));
  const subtitle = escapeHtml(applyTemplateVariables(params.template.subtitle, vars));
  const bodyText = nl2brEscaped(applyTemplateVariables(params.template.bodyText, vars));
  const buttonText = escapeHtml(applyTemplateVariables(params.template.buttonText, vars));
  const footerText = nl2brEscaped(applyTemplateVariables(params.template.footerText, vars));
  const safeName = escapeHtml(displayName);
  const escapedLink = escapeHtml(safeUrl);
  const accent = BUTTON_COLOR_HEX[params.template.buttonColor] || BUTTON_COLOR_HEX.teal;

  const html = `
<!doctype html>
<html lang="fa" dir="rtl">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  </head>
  <body style="margin:0;padding:24px;background:#f8fafc;font-family:Tahoma,Arial,sans-serif;direction:rtl;text-align:right;color:#0f172a;">
    <div style="max-width:560px;margin:0 auto;background:#ffffff;border:1px solid #e2e8f0;border-radius:12px;overflow:hidden;">
      <div style="background:${accent};color:#ffffff;padding:20px 24px;">
        <h1 style="margin:0;font-size:18px;font-weight:700;">${heading}</h1>
        <p style="margin:6px 0 0;font-size:13px;opacity:0.9;">${subtitle}</p>
      </div>
      <div style="padding:24px;line-height:1.8;font-size:14px;">
        <p style="margin:0 0 12px;">سلام ${safeName}،</p>
        <p style="margin:0 0 20px;">${bodyText}</p>
        <div style="text-align:center;margin:24px 0;">
          <a href="${escapedLink}" style="display:inline-block;background:${accent};color:#ffffff;text-decoration:none;padding:12px 24px;border-radius:8px;font-weight:600;font-size:14px;">${buttonText}</a>
        </div>
        <p style="margin:0 0 8px;color:#475569;font-size:12px;">اگر دکمه بالا کار نکرد، لینک زیر را در مرورگر خود کپی کنید:</p>
        <p style="margin:0 0 20px;word-break:break-all;direction:ltr;text-align:left;font-size:12px;color:${accent};">${escapedLink}</p>
        <p style="margin:0;color:#64748b;font-size:12px;border-top:1px solid #e2e8f0;padding-top:16px;">${footerText}</p>
      </div>
    </div>
  </body>
</html>
  `.trim();

  const text = `سلام ${displayName}،\n\n${applyTemplateVariables(params.template.bodyText, vars)}\n${safeUrl}\n\n${applyTemplateVariables(params.template.footerText, vars)}`;

  return { html, text, subject };
}

export function getButtonColorHex(color: EmailTemplateButtonColor): string {
  return BUTTON_COLOR_HEX[color] || BUTTON_COLOR_HEX.teal;
}
