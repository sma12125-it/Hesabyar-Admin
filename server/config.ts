import dotenv from 'dotenv';
import { getSupabaseRuntimeOverride } from './runtimeOverride.ts';

dotenv.config();

const DEFAULT_ALLOWED_EMAILS = ['SMA12125@gmail.com'];

export interface EmailTemplateSettings {
  emailSubject: string;
  emailHeaderTitle: string;
  emailHeaderSubtitle: string;
  emailBodyText: string;
  emailButtonText: string;
  emailFooterText: string;
}

export const DEFAULT_EMAIL_TEMPLATE: EmailTemplateSettings = {
  emailSubject: 'لینک بازیابی رمز عبور حساب‌یار',
  emailHeaderTitle: 'پشتیبانی حساب‌یار',
  emailHeaderSubtitle: 'بازیابی رمز عبور حساب کاربری',
  emailBodyText:
    'درخواست بازیابی رمز عبور برای حساب شما در نرم‌افزار حساب‌یار توسط تیم پشتیبانی ثبت شده است. برای تنظیم رمز عبور جدید روی دکمه زیر کلیک کنید:',
  emailButtonText: 'تنظیم رمز عبور جدید',
  emailFooterText:
    'اگر شما این درخواست را ثبت نکرده‌اید، این ایمیل را نادیده بگیرید. امنیت حساب شما حفظ خواهد شد.',
};

export interface PersistedSettingsSnapshot {
  appUrl?: string;
  corsAllowedOrigins?: string;
  adminAllowedEmails?: string;
  smtpHost?: string;
  smtpPort?: number;
  smtpUser?: string;
  smtpPass?: string;
  supportFromEmail?: string;
  emailSubject?: string;
  emailHeaderTitle?: string;
  emailHeaderSubtitle?: string;
  emailBodyText?: string;
  emailButtonText?: string;
  emailFooterText?: string;
  emailTemplates?: unknown;
}

export interface ServerConfigStatus {
  supabaseConfigured: boolean;
  missingVars: string[];
  smtpConfigured: boolean;
  missingSmtpVars: string[];
  allowedEmailsCount: number;
}

let persistedSnapshot: PersistedSettingsSnapshot | null = null;

export function setPersistedSettingsSnapshot(snapshot: PersistedSettingsSnapshot | null): void {
  persistedSnapshot = snapshot;
}

export function getPersistedSettingsSnapshot(): PersistedSettingsSnapshot | null {
  return persistedSnapshot;
}

function envString(name: string): string {
  return (process.env[name] || '').trim();
}

function pickPersistedString(key: keyof PersistedSettingsSnapshot): string | undefined {
  if (!persistedSnapshot) return undefined;
  const value = persistedSnapshot[key];
  return typeof value === 'string' ? value : undefined;
}

export function getEnvSupabaseUrl(): string {
  return envString('SUPABASE_URL').replace(/\/+$/, '');
}

export function getEnvSupabaseAnonKey(): string {
  return envString('SUPABASE_ANON_KEY');
}

export function getEnvSupabaseServiceRoleKey(): string {
  return envString('SUPABASE_SERVICE_ROLE_KEY');
}

export function getSupabaseUrl(): string {
  const override = getSupabaseRuntimeOverride();
  if (override?.url) return override.url.replace(/\/+$/, '');
  return getEnvSupabaseUrl();
}

export function getSupabaseAnonKey(): string {
  const override = getSupabaseRuntimeOverride();
  if (override?.anonKey) return override.anonKey;
  return getEnvSupabaseAnonKey();
}

export function getSupabaseServiceRoleKey(): string {
  const override = getSupabaseRuntimeOverride();
  if (override?.serviceRoleKey) return override.serviceRoleKey;
  return getEnvSupabaseServiceRoleKey();
}

export function getAllowedAdminEmails(): string[] {
  const persisted = pickPersistedString('adminAllowedEmails');
  const raw = (persisted !== undefined ? persisted : envString('ADMIN_ALLOWED_EMAILS')).trim();
  const source = raw.length > 0 ? raw.split(',') : DEFAULT_ALLOWED_EMAILS;
  const cleaned = source
    .map((email) => email.trim().toLowerCase())
    .filter((email) => email.length > 0 && email.includes('@'));
  return cleaned.length > 0 ? Array.from(new Set(cleaned)) : DEFAULT_ALLOWED_EMAILS.map((e) => e.toLowerCase());
}

export function isAdminEmailAllowed(email?: string | null): boolean {
  if (!email) return false;
  return getAllowedAdminEmails().includes(email.trim().toLowerCase());
}

export function getSmtpConfig() {
  const persistedHost = pickPersistedString('smtpHost');
  const persistedUser = pickPersistedString('smtpUser');
  const persistedPass = pickPersistedString('smtpPass');
  const persistedFrom = pickPersistedString('supportFromEmail');
  const persistedPort = persistedSnapshot?.smtpPort;

  const host = (persistedHost !== undefined ? persistedHost : envString('SMTP_HOST')).trim();
  const portRaw =
    persistedPort !== undefined && Number.isFinite(persistedPort)
      ? String(persistedPort)
      : envString('SMTP_PORT') || '587';
  const port = Number.parseInt(portRaw, 10);
  const user = (persistedUser !== undefined ? persistedUser : envString('SMTP_USER')).trim();
  const pass = (persistedPass !== undefined && persistedPass.length > 0 ? persistedPass : envString('SMTP_PASS')).trim();
  const from = (persistedFrom !== undefined ? persistedFrom : envString('SUPPORT_FROM_EMAIL')).trim();
  return {
    host,
    port: Number.isFinite(port) && port > 0 ? port : 587,
    user,
    pass,
    from,
  };
}

export function getEmailTemplate(): EmailTemplateSettings {
  return {
    emailSubject: pickPersistedString('emailSubject') || DEFAULT_EMAIL_TEMPLATE.emailSubject,
    emailHeaderTitle: pickPersistedString('emailHeaderTitle') || DEFAULT_EMAIL_TEMPLATE.emailHeaderTitle,
    emailHeaderSubtitle: pickPersistedString('emailHeaderSubtitle') || DEFAULT_EMAIL_TEMPLATE.emailHeaderSubtitle,
    emailBodyText: pickPersistedString('emailBodyText') || DEFAULT_EMAIL_TEMPLATE.emailBodyText,
    emailButtonText: pickPersistedString('emailButtonText') || DEFAULT_EMAIL_TEMPLATE.emailButtonText,
    emailFooterText: pickPersistedString('emailFooterText') || DEFAULT_EMAIL_TEMPLATE.emailFooterText,
  };
}

export function getPersistedEmailTemplatesRaw(): unknown {
  return persistedSnapshot?.emailTemplates;
}

export function getConfigStatus(): ServerConfigStatus {
  const missingVars: string[] = [];
  if (!getSupabaseUrl()) missingVars.push('SUPABASE_URL');
  if (!getSupabaseAnonKey()) missingVars.push('SUPABASE_ANON_KEY');
  if (!getSupabaseServiceRoleKey()) missingVars.push('SUPABASE_SERVICE_ROLE_KEY');

  const smtp = getSmtpConfig();
  const missingSmtpVars: string[] = [];
  if (!smtp.host) missingSmtpVars.push('SMTP_HOST');
  if (!smtp.user) missingSmtpVars.push('SMTP_USER');
  if (!smtp.pass) missingSmtpVars.push('SMTP_PASS');
  if (!smtp.from) missingSmtpVars.push('SUPPORT_FROM_EMAIL');

  return {
    supabaseConfigured: missingVars.length === 0,
    missingVars,
    smtpConfigured: missingSmtpVars.length === 0,
    missingSmtpVars,
    allowedEmailsCount: getAllowedAdminEmails().length,
  };
}

export function normalizeHttpUrl(raw?: string | null): string | null {
  const value = (raw || '').trim().replace(/\/+$/, '');
  if (!value) return null;
  try {
    const parsed = new URL(value);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return null;
    if (parsed.username || parsed.password) return null;
    const path = parsed.pathname === '/' ? '' : parsed.pathname.replace(/\/+$/, '');
    return `${parsed.origin}${path}`;
  } catch {
    return null;
  }
}

export function getEffectiveAppUrl(): string {
  const persisted = pickPersistedString('appUrl');
  if (persisted !== undefined) return persisted;
  return envString('APP_URL');
}

export function getEffectiveCorsAllowedOriginsRaw(): string {
  const persisted = pickPersistedString('corsAllowedOrigins');
  if (persisted !== undefined) return persisted;
  return envString('CORS_ALLOWED_ORIGINS');
}

export function getEffectiveAdminAllowedEmailsRaw(): string {
  const persisted = pickPersistedString('adminAllowedEmails');
  if (persisted !== undefined) return persisted;
  return envString('ADMIN_ALLOWED_EMAILS');
}

/**
 * Public base URL used for password-reset redirects.
 * Never trusts the incoming Host / X-Forwarded-Host header.
 * Prefers APP_URL, then a configured CORS_ALLOWED_ORIGINS entry.
 * Local development may fall back to localhost; production returns null if unset.
 */
/**
 * Public origin of this Express admin backend.
 * Used for account-deletion confirmation links. Never trusts Host headers.
 * Prefers ADMIN_PUBLIC_URL, then Render's RENDER_EXTERNAL_URL.
 */
export function getBackendPublicOrigin(): string | null {
  const explicit = normalizeHttpUrl(envString('ADMIN_PUBLIC_URL'));
  if (explicit) return explicit;
  const renderUrl = normalizeHttpUrl(envString('RENDER_EXTERNAL_URL'));
  if (renderUrl) return renderUrl;
  if (process.env.NODE_ENV !== 'production') {
    const port = (process.env.PORT || '3000').trim() || '3000';
    return `http://localhost:${port}`;
  }
  return null;
}

export function getAppBaseUrl(): string | null {
  const appUrl = normalizeHttpUrl(getEffectiveAppUrl());
  if (appUrl) return appUrl;

  const allowedOrigins = getAllowedCorsOrigins();
  if (allowedOrigins.length > 0) {
    return allowedOrigins[0];
  }

  if (process.env.NODE_ENV !== 'production') {
    const port = (process.env.PORT || '3000').trim() || '3000';
    return `http://localhost:${port}`;
  }

  return null;
}

export const HESABYAR_PAGES_ORIGIN = 'https://sma12125-it.github.io';
export const HESABYAR_PAGES_APP_URL = 'https://sma12125-it.github.io/Hesabyar-new';

function originOfHttpUrl(raw: string): string | null {
  try {
    return new URL(raw).origin;
  } catch {
    return null;
  }
}

export function isTrustedUserAppOrigin(origin: string): boolean {
  const normalized = origin.trim().replace(/\/+$/, '');
  if (!normalized) return false;
  if (normalized === HESABYAR_PAGES_ORIGIN) return true;
  if (getAllowedCorsOrigins().includes(normalized)) return true;
  const appUrl = normalizeHttpUrl(getEffectiveAppUrl());
  return Boolean(appUrl && originOfHttpUrl(appUrl) === normalized);
}

function appendDeleteAccountToken(baseUrl: string, rawToken: string): string {
  const url = new URL(baseUrl);
  url.searchParams.set('deleteAccountToken', rawToken);
  return url.toString();
}

/**
 * Builds the confirmation URL for a user-initiated deletion email.
 * Only trusted app origins may receive the token in the query string.
 */
export function resolveSelfServiceDeletionConfirmUrl(params: {
  appOrigin?: string | null;
  appUrl?: string | null;
  rawToken: string;
}): string | null {
  const appUrl = normalizeHttpUrl(params.appUrl);
  if (appUrl) {
    const origin = originOfHttpUrl(appUrl);
    if (origin && isTrustedUserAppOrigin(origin)) {
      return appendDeleteAccountToken(appUrl, params.rawToken);
    }
  }

  const appOriginRaw = normalizeHttpUrl(params.appOrigin);
  const appOrigin = appOriginRaw ? originOfHttpUrl(appOriginRaw) : null;
  if (appOrigin && isTrustedUserAppOrigin(appOrigin)) {
    if (appOrigin === HESABYAR_PAGES_ORIGIN) {
      return appendDeleteAccountToken(HESABYAR_PAGES_APP_URL, params.rawToken);
    }
    const configuredApp = normalizeHttpUrl(getEffectiveAppUrl());
    if (configuredApp && originOfHttpUrl(configuredApp) === appOrigin) {
      return appendDeleteAccountToken(configuredApp, params.rawToken);
    }
    return appendDeleteAccountToken(`${appOrigin}/`, params.rawToken);
  }

  const backendOrigin = getBackendPublicOrigin();
  if (!backendOrigin) return null;
  return `${backendOrigin}/account-delete?token=${encodeURIComponent(params.rawToken)}`;
}

export function getAllowedCorsOrigins(): string[] {
  const raw = getEffectiveCorsAllowedOriginsRaw().trim();
  if (!raw) return [];
  return Array.from(
    new Set(
      raw
        .split(',')
        .map((origin) => origin.trim().replace(/\/+$/, ''))
        .filter((origin) => /^https?:\/\//i.test(origin) && origin !== '*')
    )
  );
}

export function parseCorsOrigins(raw: string): string[] {
  return Array.from(
    new Set(
      raw
        .split(',')
        .map((origin) => origin.trim().replace(/\/+$/, ''))
        .filter((origin) => origin.length > 0)
    )
  );
}

export function parseAdminEmails(raw: string): string[] {
  return Array.from(
    new Set(
      raw
        .split(',')
        .map((email) => email.trim().toLowerCase())
        .filter((email) => email.length > 0)
    )
  );
}
