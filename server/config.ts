import dotenv from 'dotenv';

dotenv.config();

const DEFAULT_ALLOWED_EMAILS = ['SMA12125@gmail.com'];

export interface ServerConfigStatus {
  supabaseConfigured: boolean;
  missingVars: string[];
  smtpConfigured: boolean;
  missingSmtpVars: string[];
  allowedEmailsCount: number;
}

export function getSupabaseUrl(): string {
  return (process.env.SUPABASE_URL || '').trim().replace(/\/+$/, '');
}

export function getSupabaseAnonKey(): string {
  return (process.env.SUPABASE_ANON_KEY || '').trim();
}

export function getSupabaseServiceRoleKey(): string {
  return (process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim();
}

export function getAllowedAdminEmails(): string[] {
  const raw = (process.env.ADMIN_ALLOWED_EMAILS || '').trim();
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
  const host = (process.env.SMTP_HOST || '').trim();
  const portRaw = (process.env.SMTP_PORT || '587').trim();
  const port = Number.parseInt(portRaw, 10);
  const user = (process.env.SMTP_USER || '').trim();
  const pass = (process.env.SMTP_PASS || '').trim();
  const from = (process.env.SUPPORT_FROM_EMAIL || '').trim();
  return {
    host,
    port: Number.isFinite(port) && port > 0 ? port : 587,
    user,
    pass,
    from,
  };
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

function normalizeHttpUrl(raw?: string | null): string | null {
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

/**
 * Public base URL used for password-reset redirects.
 * Never trusts the incoming Host / X-Forwarded-Host header.
 * Prefers APP_URL, then a configured CORS_ALLOWED_ORIGINS entry.
 * Local development may fall back to localhost; production returns null if unset.
 */
export function getAppBaseUrl(): string | null {
  const appUrl = normalizeHttpUrl(process.env.APP_URL);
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

export function getAllowedCorsOrigins(): string[] {
  const raw = (process.env.CORS_ALLOWED_ORIGINS || '').trim();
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
