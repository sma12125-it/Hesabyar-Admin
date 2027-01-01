import crypto from 'crypto';
import {
  DEFAULT_EMAIL_TEMPLATE,
  getConfigStatus,
  getEffectiveAdminAllowedEmailsRaw,
  getEffectiveAppUrl,
  getEffectiveCorsAllowedOriginsRaw,
  getEmailTemplate,
  getPersistedEmailTemplatesRaw,
  getSmtpConfig,
  getSupabaseAnonKey,
  getSupabaseServiceRoleKey,
  getSupabaseUrl,
  setPersistedSettingsSnapshot,
  type PersistedSettingsSnapshot,
} from './config.ts';
import { getAdminClient, isColumnMissingError, isTableMissingError } from './supabase.ts';
import { isSupabaseRuntimeOverrideActive } from './runtimeOverride.ts';
import {
  findEmailTemplate,
  normalizeEmailTemplates,
  passwordResetFieldsFromTemplate,
  type EmailTemplateRecord,
} from './emailTemplates.ts';

const CACHE_TTL_MS = 30_000;
const ENC_PREFIX = 'enc:v1:';

export interface StoredSettingsJson {
  appUrl?: string;
  corsAllowedOrigins?: string;
  adminAllowedEmails?: string;
  smtpHost?: string;
  smtpPort?: number;
  smtpUser?: string;
  smtpPassEnc?: string;
  supportFromEmail?: string;
  emailSubject?: string;
  emailHeaderTitle?: string;
  emailHeaderSubtitle?: string;
  emailBodyText?: string;
  emailButtonText?: string;
  emailFooterText?: string;
  emailTemplates?: EmailTemplateRecord[];
}

export interface SettingsLoadState {
  tableMissing: boolean;
  hasRow: boolean;
  updatedAt: string | null;
  updatedBy: string | null;
  decryptFailed: boolean;
  emailTemplatesColumnMissing: boolean;
}

interface CacheEntry {
  loadedAt: number;
  stored: StoredSettingsJson | null;
  state: SettingsLoadState;
}

let cache: CacheEntry | null = null;
let loadPromise: Promise<CacheEntry> | null = null;

function deriveEncryptionKey(): Buffer | null {
  const secret = getSupabaseServiceRoleKey();
  if (!secret) return null;
  return crypto.createHash('sha256').update(`hesabyar-admin-settings-v1:${secret}`).digest();
}

export function encryptSecret(plain: string): string {
  const key = deriveEncryptionKey();
  if (!key) {
    throw new Error('برای رمزنگاری رمز SMTP باید SUPABASE_SERVICE_ROLE_KEY روی سرور تنظیم شده باشد.');
  }
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const encrypted = Buffer.concat([cipher.update(plain, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${ENC_PREFIX}${iv.toString('base64url')}:${tag.toString('base64url')}:${encrypted.toString('base64url')}`;
}

export function decryptSecret(payload: string): string | null {
  if (!payload.startsWith(ENC_PREFIX)) return null;
  const key = deriveEncryptionKey();
  if (!key) return null;
  const parts = payload.slice(ENC_PREFIX.length).split(':');
  if (parts.length !== 3) return null;
  try {
    const iv = Buffer.from(parts[0], 'base64url');
    const tag = Buffer.from(parts[1], 'base64url');
    const encrypted = Buffer.from(parts[2], 'base64url');
    const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv);
    decipher.setAuthTag(tag);
    return Buffer.concat([decipher.update(encrypted), decipher.final()]).toString('utf8');
  } catch {
    return null;
  }
}

function asOptionalString(value: unknown): string | undefined {
  return typeof value === 'string' ? value : undefined;
}

function asOptionalPort(value: unknown): number | undefined {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value === 'string' && value.trim()) {
    const parsed = Number.parseInt(value, 10);
    if (Number.isFinite(parsed)) return parsed;
  }
  return undefined;
}

function parseStoredSettings(raw: unknown): StoredSettingsJson {
  const obj = raw && typeof raw === 'object' && !Array.isArray(raw) ? (raw as Record<string, unknown>) : {};
  return {
    appUrl: asOptionalString(obj.appUrl),
    corsAllowedOrigins: asOptionalString(obj.corsAllowedOrigins),
    adminAllowedEmails: asOptionalString(obj.adminAllowedEmails),
    smtpHost: asOptionalString(obj.smtpHost),
    smtpPort: asOptionalPort(obj.smtpPort),
    smtpUser: asOptionalString(obj.smtpUser),
    smtpPassEnc: asOptionalString(obj.smtpPassEnc),
    supportFromEmail: asOptionalString(obj.supportFromEmail),
    emailSubject: asOptionalString(obj.emailSubject),
    emailHeaderTitle: asOptionalString(obj.emailHeaderTitle),
    emailHeaderSubtitle: asOptionalString(obj.emailHeaderSubtitle),
    emailBodyText: asOptionalString(obj.emailBodyText),
    emailButtonText: asOptionalString(obj.emailButtonText),
    emailFooterText: asOptionalString(obj.emailFooterText),
    emailTemplates: Array.isArray(obj.emailTemplates)
      ? normalizeEmailTemplates(obj.emailTemplates, {
          emailSubject: asOptionalString(obj.emailSubject),
          emailHeaderTitle: asOptionalString(obj.emailHeaderTitle),
          emailHeaderSubtitle: asOptionalString(obj.emailHeaderSubtitle),
          emailBodyText: asOptionalString(obj.emailBodyText),
          emailButtonText: asOptionalString(obj.emailButtonText),
          emailFooterText: asOptionalString(obj.emailFooterText),
        })
      : undefined,
  };
}

function applySnapshotFromStored(stored: StoredSettingsJson | null): { decryptFailed: boolean } {
  if (!stored) {
    setPersistedSettingsSnapshot(null);
    return { decryptFailed: false };
  }

  let smtpPass: string | undefined;
  let decryptFailed = false;
  if (stored.smtpPassEnc) {
    const decrypted = decryptSecret(stored.smtpPassEnc);
    if (decrypted === null) {
      decryptFailed = true;
    } else {
      smtpPass = decrypted;
    }
  }

  const snapshot: PersistedSettingsSnapshot = {
    appUrl: stored.appUrl,
    corsAllowedOrigins: stored.corsAllowedOrigins,
    adminAllowedEmails: stored.adminAllowedEmails,
    smtpHost: stored.smtpHost,
    smtpPort: stored.smtpPort,
    smtpUser: stored.smtpUser,
    smtpPass,
    supportFromEmail: stored.supportFromEmail,
    emailSubject: stored.emailSubject,
    emailHeaderTitle: stored.emailHeaderTitle,
    emailHeaderSubtitle: stored.emailHeaderSubtitle,
    emailBodyText: stored.emailBodyText,
    emailButtonText: stored.emailButtonText,
    emailFooterText: stored.emailFooterText,
    emailTemplates: stored.emailTemplates,
  };
  setPersistedSettingsSnapshot(snapshot);
  return { decryptFailed };
}

async function loadFromDatabase(): Promise<CacheEntry> {
  const emptyState: SettingsLoadState = {
    tableMissing: false,
    hasRow: false,
    updatedAt: null,
    updatedBy: null,
    decryptFailed: false,
    emailTemplatesColumnMissing: false,
  };

  if (!getConfigStatus().supabaseConfigured) {
    setPersistedSettingsSnapshot(null);
    return { loadedAt: Date.now(), stored: null, state: emptyState };
  }

  try {
    const admin = getAdminClient();
    let emailTemplatesColumnMissing = false;
    let query = await admin
      .from('admin_settings')
      .select('settings, email_templates, updated_at, updated_by')
      .eq('id', 1)
      .maybeSingle();

    if (query.error && isColumnMissingError(query.error, 'email_templates')) {
      emailTemplatesColumnMissing = true;
      query = await admin
        .from('admin_settings')
        .select('settings, updated_at, updated_by')
        .eq('id', 1)
        .maybeSingle();
    }

    const { data, error } = query;

    if (error) {
      if (isTableMissingError(error)) {
        setPersistedSettingsSnapshot(null);
        return {
          loadedAt: Date.now(),
          stored: null,
          state: { ...emptyState, tableMissing: true },
        };
      }
      setPersistedSettingsSnapshot(null);
      return { loadedAt: Date.now(), stored: null, state: emptyState };
    }

    if (!data) {
      setPersistedSettingsSnapshot(null);
      return {
        loadedAt: Date.now(),
        stored: null,
        state: { ...emptyState, emailTemplatesColumnMissing },
      };
    }

    const stored = parseStoredSettings(data.settings);
    const columnTemplates = !emailTemplatesColumnMissing && Array.isArray((data as { email_templates?: unknown }).email_templates)
      ? (data as { email_templates?: unknown }).email_templates
      : undefined;
    stored.emailTemplates = normalizeEmailTemplates(
      Array.isArray(columnTemplates) && columnTemplates.length > 0
        ? columnTemplates
        : stored.emailTemplates,
      stored
    );
    const passwordReset = findEmailTemplate(stored.emailTemplates, 'password_reset');
    if (passwordReset) {
      const synced = passwordResetFieldsFromTemplate(passwordReset);
      stored.emailSubject = stored.emailSubject || synced.emailSubject;
      stored.emailHeaderTitle = stored.emailHeaderTitle || synced.emailHeaderTitle;
      stored.emailHeaderSubtitle = stored.emailHeaderSubtitle || synced.emailHeaderSubtitle;
      stored.emailBodyText = stored.emailBodyText || synced.emailBodyText;
      stored.emailButtonText = stored.emailButtonText || synced.emailButtonText;
      stored.emailFooterText = stored.emailFooterText || synced.emailFooterText;
    }
    const { decryptFailed } = applySnapshotFromStored(stored);
    return {
      loadedAt: Date.now(),
      stored,
      state: {
        tableMissing: false,
        hasRow: true,
        updatedAt: typeof data.updated_at === 'string' ? data.updated_at : null,
        updatedBy: typeof data.updated_by === 'string' ? data.updated_by : null,
        decryptFailed,
        emailTemplatesColumnMissing,
      },
    };
  } catch {
    setPersistedSettingsSnapshot(null);
    return { loadedAt: Date.now(), stored: null, state: emptyState };
  }
}

export function invalidateSettingsCache(): void {
  cache = null;
  loadPromise = null;
}

export async function ensureSettingsLoaded(force = false): Promise<SettingsLoadState> {
  if (!force && cache && Date.now() - cache.loadedAt < CACHE_TTL_MS) {
    applySnapshotFromStored(cache.stored);
    return cache.state;
  }

  if (!loadPromise) {
    loadPromise = loadFromDatabase().finally(() => {
      loadPromise = null;
    });
  }

  cache = await loadPromise;
  return cache.state;
}

export function getSettingsLoadState(): SettingsLoadState {
  return (
    cache?.state || {
      tableMissing: false,
      hasRow: false,
      updatedAt: null,
      updatedBy: null,
      decryptFailed: false,
      emailTemplatesColumnMissing: false,
    }
  );
}

export function getStoredSettings(): StoredSettingsJson | null {
  return cache?.stored || null;
}

export interface PublicAdminSettings {
  appUrl: string;
  corsAllowedOrigins: string;
  adminAllowedEmails: string;
  smtpHost: string;
  smtpPort: number;
  smtpUser: string;
  smtpPassConfigured: boolean;
  supportFromEmail: string;
  emailSubject: string;
  emailHeaderTitle: string;
  emailHeaderSubtitle: string;
  emailBodyText: string;
  emailButtonText: string;
  emailFooterText: string;
  emailTemplates: EmailTemplateRecord[];
  emailTemplatesColumnMissing: boolean;
  supabaseUrl: string;
  supabaseAnonKeyConfigured: boolean;
  supabaseServiceRoleKeyConfigured: boolean;
  runtimeDbOverrideActive: boolean;
  settingsTableMissing: boolean;
  settingsRowPresent: boolean;
  smtpPassDecryptFailed: boolean;
  updatedAt: string | null;
  updatedBy: string | null;
}

export async function getPublicAdminSettings(): Promise<PublicAdminSettings> {
  const state = await ensureSettingsLoaded();
  const smtp = getSmtpConfig();
  const templates = normalizeEmailTemplates(getPersistedEmailTemplatesRaw(), getEmailTemplate());
  const passwordReset = findEmailTemplate(templates, 'password_reset');
  const template = passwordReset ? passwordResetFieldsFromTemplate(passwordReset) : getEmailTemplate();
  return {
    appUrl: getEffectiveAppUrl(),
    corsAllowedOrigins: getEffectiveCorsAllowedOriginsRaw(),
    adminAllowedEmails: getEffectiveAdminAllowedEmailsRaw(),
    smtpHost: smtp.host,
    smtpPort: smtp.port,
    smtpUser: smtp.user,
    smtpPassConfigured: Boolean(smtp.pass),
    supportFromEmail: smtp.from,
    emailSubject: template.emailSubject,
    emailHeaderTitle: template.emailHeaderTitle,
    emailHeaderSubtitle: template.emailHeaderSubtitle,
    emailBodyText: template.emailBodyText,
    emailButtonText: template.emailButtonText,
    emailFooterText: template.emailFooterText,
    emailTemplates: templates,
    emailTemplatesColumnMissing: state.emailTemplatesColumnMissing,
    supabaseUrl: getSupabaseUrl(),
    supabaseAnonKeyConfigured: Boolean(getSupabaseAnonKey()),
    supabaseServiceRoleKeyConfigured: Boolean(getSupabaseServiceRoleKey()),
    runtimeDbOverrideActive: isSupabaseRuntimeOverrideActive(),
    settingsTableMissing: state.tableMissing,
    settingsRowPresent: state.hasRow,
    smtpPassDecryptFailed: state.decryptFailed,
    updatedAt: state.updatedAt,
    updatedBy: state.updatedBy,
  };
}

export interface SettingsPatch {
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

export async function saveAdminSettings(params: {
  patch: SettingsPatch;
  updatedBy: string;
}): Promise<{ stored: StoredSettingsJson; changedFields: string[] }> {
  await ensureSettingsLoaded(true);
  const state = getSettingsLoadState();
  if (state.tableMissing) {
    throw Object.assign(new Error('SETTINGS_TABLE_MISSING'), { code: 'SETTINGS_TABLE_MISSING' });
  }

  const current = getStoredSettings() || {};
  const next: StoredSettingsJson = { ...current };
  const changedFields: string[] = [];

  const assignString = (key: keyof StoredSettingsJson, value: string | undefined) => {
    if (value === undefined) return;
    if (next[key] !== value) changedFields.push(key);
    (next as Record<string, unknown>)[key] = value;
  };

  assignString('appUrl', params.patch.appUrl);
  assignString('corsAllowedOrigins', params.patch.corsAllowedOrigins);
  assignString('adminAllowedEmails', params.patch.adminAllowedEmails);
  assignString('smtpHost', params.patch.smtpHost);
  assignString('smtpUser', params.patch.smtpUser);
  assignString('supportFromEmail', params.patch.supportFromEmail);
  assignString('emailSubject', params.patch.emailSubject);
  assignString('emailHeaderTitle', params.patch.emailHeaderTitle);
  assignString('emailHeaderSubtitle', params.patch.emailHeaderSubtitle);
  assignString('emailBodyText', params.patch.emailBodyText);
  assignString('emailButtonText', params.patch.emailButtonText);
  assignString('emailFooterText', params.patch.emailFooterText);

  const legacyTouched =
    params.patch.emailSubject !== undefined ||
    params.patch.emailHeaderTitle !== undefined ||
    params.patch.emailHeaderSubtitle !== undefined ||
    params.patch.emailBodyText !== undefined ||
    params.patch.emailButtonText !== undefined ||
    params.patch.emailFooterText !== undefined;

  if (params.patch.emailTemplates !== undefined) {
    next.emailTemplates = normalizeEmailTemplates(params.patch.emailTemplates, next);
    changedFields.push('emailTemplates');
  } else {
    const templates = normalizeEmailTemplates(next.emailTemplates, next);
    if (legacyTouched) {
      next.emailTemplates = templates.map((template) =>
        template.key === 'password_reset'
          ? {
              ...template,
              subject: next.emailSubject || template.subject,
              heading: next.emailHeaderTitle || template.heading,
              subtitle: next.emailHeaderSubtitle || template.subtitle,
              bodyText: next.emailBodyText || template.bodyText,
              buttonText: next.emailButtonText || template.buttonText,
              footerText: next.emailFooterText || template.footerText,
            }
          : template
      );
      changedFields.push('emailTemplates');
    } else {
      next.emailTemplates = templates;
    }
  }

  const passwordReset = findEmailTemplate(next.emailTemplates || [], 'password_reset');
  if (passwordReset) {
    const synced = passwordResetFieldsFromTemplate(passwordReset);
    next.emailSubject = synced.emailSubject;
    next.emailHeaderTitle = synced.emailHeaderTitle;
    next.emailHeaderSubtitle = synced.emailHeaderSubtitle;
    next.emailBodyText = synced.emailBodyText;
    next.emailButtonText = synced.emailButtonText;
    next.emailFooterText = synced.emailFooterText;
  }

  if (params.patch.smtpPort !== undefined) {
    if (next.smtpPort !== params.patch.smtpPort) changedFields.push('smtpPort');
    next.smtpPort = params.patch.smtpPort;
  }

  if (params.patch.smtpPass !== undefined && params.patch.smtpPass.trim().length > 0) {
    next.smtpPassEnc = encryptSecret(params.patch.smtpPass.trim());
    changedFields.push('smtpPass');
  }

  const admin = getAdminClient();
  const rowPayload: Record<string, unknown> = {
    id: 1,
    settings: next,
    updated_at: new Date().toISOString(),
    updated_by: params.updatedBy.toLowerCase(),
  };
  if (!state.emailTemplatesColumnMissing) {
    rowPayload.email_templates = next.emailTemplates || [];
  }

  let { error } = await admin.from('admin_settings').upsert(rowPayload, { onConflict: 'id' });

  if (error && isColumnMissingError(error, 'email_templates')) {
    delete rowPayload.email_templates;
    const retry = await admin.from('admin_settings').upsert(rowPayload, { onConflict: 'id' });
    error = retry.error;
  }

  if (error) {
    if (isTableMissingError(error)) {
      throw Object.assign(new Error('SETTINGS_TABLE_MISSING'), { code: 'SETTINGS_TABLE_MISSING' });
    }
    throw new Error(`ذخیره تنظیمات ناموفق بود: ${error.message}`);
  }

  invalidateSettingsCache();
  await ensureSettingsLoaded(true);
  return { stored: next, changedFields: Array.from(new Set(changedFields)) };
}

export { DEFAULT_EMAIL_TEMPLATE };
