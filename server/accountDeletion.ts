import crypto from 'crypto';
import { getAdminClient, isTableMissingError } from './supabase.ts';

export const ACCOUNT_DELETION_TOKEN_TTL_HOURS = 24;
export const SELF_SERVICE_DELETION_TTL_SEC = 1800;
const TOKEN_BYTES = 32;
const TOKEN_HEX_REGEX = /^[a-f0-9]{64}$/i;

export const ACCOUNT_DELETION_TABLE_MISSING_MESSAGE =
  'جدول public.account_deletion_tokens هنوز ایجاد نشده است. لطفاً فایل supabase/migrations/20270101020000_email_templates_and_account_deletion.sql را در SQL Editor پروژه Supabase اجرا کنید.';

export function hashAccountDeletionToken(rawToken: string): string {
  return crypto.createHash('sha256').update(rawToken, 'utf8').digest('hex');
}

export function isAccountDeletionTokenFormat(rawToken: string): boolean {
  return TOKEN_HEX_REGEX.test(rawToken.trim());
}

export function maskEmailAddress(email: string): string {
  const trimmed = email.trim();
  const at = trimmed.indexOf('@');
  if (at <= 0) return '***';
  const local = trimmed.slice(0, at);
  const domain = trimmed.slice(at + 1);
  const visible = local.slice(0, Math.min(2, local.length));
  return `${visible}***@${domain}`;
}

function isMissingRelation(error: { code?: string; message?: string } | null | undefined): boolean {
  if (!error) return false;
  if (isTableMissingError(error)) return true;
  const msg = (error.message || '').toLowerCase();
  return msg.includes('account_deletion_tokens') && (msg.includes('does not exist') || msg.includes('could not find'));
}

export async function createAccountDeletionToken(params: {
  userId: string;
  email: string;
  createdBy: string;
  ttlMs?: number;
}): Promise<{ rawToken: string; expiresAt: string }> {
  const admin = getAdminClient();
  const rawToken = crypto.randomBytes(TOKEN_BYTES).toString('hex');
  const tokenHash = hashAccountDeletionToken(rawToken);
  const ttlMs =
    typeof params.ttlMs === 'number' && Number.isFinite(params.ttlMs) && params.ttlMs > 0
      ? params.ttlMs
      : ACCOUNT_DELETION_TOKEN_TTL_HOURS * 60 * 60 * 1000;
  const expiresAt = new Date(Date.now() + ttlMs).toISOString();

  const { error: invalidateError } = await admin
    .from('account_deletion_tokens')
    .update({ used_at: new Date().toISOString() })
    .eq('user_id', params.userId)
    .is('used_at', null);

  if (invalidateError && isMissingRelation(invalidateError)) {
    throw Object.assign(new Error(ACCOUNT_DELETION_TABLE_MISSING_MESSAGE), {
      code: 'ACCOUNT_DELETION_TABLE_MISSING',
    });
  }

  const { error } = await admin.from('account_deletion_tokens').insert({
    user_id: params.userId,
    email: params.email.trim().toLowerCase(),
    token_hash: tokenHash,
    expires_at: expiresAt,
    used_at: null,
    created_by: params.createdBy.toLowerCase(),
  });

  if (error) {
    if (isMissingRelation(error)) {
      throw Object.assign(new Error(ACCOUNT_DELETION_TABLE_MISSING_MESSAGE), {
        code: 'ACCOUNT_DELETION_TABLE_MISSING',
      });
    }
    throw new Error(`ثبت توکن حذف حساب ناموفق بود: ${error.message}`);
  }

  return { rawToken, expiresAt };
}

export interface AccountDeletionTokenRecord {
  id: string;
  userId: string;
  email: string;
  expiresAt: string;
  usedAt: string | null;
}

export async function lookupAccountDeletionToken(
  rawToken: string
): Promise<
  | { ok: true; record: AccountDeletionTokenRecord }
  | { ok: false; reason: 'invalid' | 'expired' | 'used' | 'table_missing' }
> {
  if (!isAccountDeletionTokenFormat(rawToken)) {
    return { ok: false, reason: 'invalid' };
  }

  const admin = getAdminClient();
  const { data, error } = await admin
    .from('account_deletion_tokens')
    .select('id, user_id, email, expires_at, used_at')
    .eq('token_hash', hashAccountDeletionToken(rawToken.trim()))
    .maybeSingle();

  if (error) {
    if (isMissingRelation(error)) return { ok: false, reason: 'table_missing' };
    return { ok: false, reason: 'invalid' };
  }
  if (!data) return { ok: false, reason: 'invalid' };

  const usedAt = typeof data.used_at === 'string' ? data.used_at : null;
  const expiresAt = typeof data.expires_at === 'string' ? data.expires_at : '';
  if (usedAt) return { ok: false, reason: 'used' };
  if (!expiresAt || new Date(expiresAt).getTime() <= Date.now()) {
    return { ok: false, reason: 'expired' };
  }

  return {
    ok: true,
    record: {
      id: String(data.id),
      userId: String(data.user_id),
      email: String(data.email || ''),
      expiresAt,
      usedAt,
    },
  };
}

export async function consumeAccountDeletionToken(
  rawToken: string
): Promise<
  | { ok: true; record: AccountDeletionTokenRecord }
  | { ok: false; reason: 'invalid' | 'expired' | 'used' | 'table_missing' }
> {
  const lookup = await lookupAccountDeletionToken(rawToken);
  if (!lookup.ok) return lookup;

  const admin = getAdminClient();
  const nowIso = new Date().toISOString();
  const { data, error } = await admin
    .from('account_deletion_tokens')
    .update({ used_at: nowIso })
    .eq('id', lookup.record.id)
    .is('used_at', null)
    .gt('expires_at', nowIso)
    .select('id, user_id, email, expires_at, used_at')
    .maybeSingle();

  if (error) {
    if (isMissingRelation(error)) return { ok: false, reason: 'table_missing' };
    return { ok: false, reason: 'invalid' };
  }
  if (!data) {
    const again = await lookupAccountDeletionToken(rawToken);
    if (!again.ok) return again;
    return { ok: false, reason: 'used' };
  }

  return {
    ok: true,
    record: {
      id: String(data.id),
      userId: String(data.user_id),
      email: String(data.email || ''),
      expiresAt: String(data.expires_at || lookup.record.expiresAt),
      usedAt: typeof data.used_at === 'string' ? data.used_at : nowIso,
    },
  };
}
