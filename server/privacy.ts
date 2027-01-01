import crypto from 'crypto';

export const HANDLE_REGEX = /^[a-z][a-z0-9_]{2,19}$/;

export interface SafeSnapshotMetrics {
  approxBytes: number;
  accountsCount: number;
  transactionsCount: number;
  plansCount: number;
  itemsCount: number;
  pocketsCount: number;
  pocketTransfersCount: number;
  customCategoriesCount: number;
  budgetsCount: number;
  goalsCount: number;
  investmentsCount: number;
  dongEventsCount: number;
  chequesCount: number;
  chequeBooksCount: number;
  debtsCount: number;
  remindersCount: number;
  savedFiltersCount: number;
  tombstonesCount: number;
  currencyUnit: string | null;
  origin: string | null;
  hasCardVault: boolean;
}

function safeCount(value: unknown): number {
  if (Array.isArray(value)) return value.length;
  if (value && typeof value === 'object') return Object.keys(value).length;
  return 0;
}

function safeShortString(value: unknown, maxLen = 32): string | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  if (!trimmed) return null;
  return trimmed.slice(0, maxLen);
}

/**
 * Privacy-by-Design extractor:
 * Reads a user snapshot jsonb strictly on the server and outputs ONLY
 * numeric counts and non-sensitive operational metadata.
 * NEVER returns cardVault contents, card numbers, CVV2, passwords,
 * transaction text, descriptions, or raw payload fragments.
 */
export function extractSnapshotMetrics(payload: unknown): SafeSnapshotMetrics {
  const obj =
    payload && typeof payload === 'object' && !Array.isArray(payload)
      ? (payload as Record<string, unknown>)
      : {};

  let approxBytes = 0;
  try {
    approxBytes = Buffer.byteLength(JSON.stringify(obj), 'utf8');
  } catch {
    approxBytes = 0;
  }

  const cardVault = obj.cardVault;
  const hasCardVault =
    Array.isArray(cardVault)
      ? cardVault.length > 0
      : Boolean(cardVault && typeof cardVault === 'object' && Object.keys(cardVault).length > 0);

  return {
    approxBytes,
    accountsCount: safeCount(obj.accounts),
    transactionsCount: safeCount(obj.transactions),
    plansCount: safeCount(obj.plans),
    itemsCount: safeCount(obj.items),
    pocketsCount: safeCount(obj.pockets),
    pocketTransfersCount: safeCount(obj.pocketTransfers),
    customCategoriesCount: safeCount(obj.customCategories),
    budgetsCount: safeCount(obj.budgets),
    goalsCount: safeCount(obj.goals),
    investmentsCount: safeCount(obj.investments),
    dongEventsCount: safeCount(obj.dongEvents),
    chequesCount: safeCount(obj.cheques),
    chequeBooksCount: safeCount(obj.chequeBooks),
    debtsCount: safeCount(obj.debts),
    remindersCount: safeCount(obj.reminders),
    savedFiltersCount: safeCount(obj.savedFilters),
    tombstonesCount: safeCount(obj.tombstones),
    currencyUnit: safeShortString(obj.currencyUnit, 16),
    origin: safeShortString(obj.origin, 40),
    hasCardVault,
  };
}

/**
 * Generates a cryptographically strong temporary password containing
 * uppercase, lowercase, digits, and safe symbols.
 */
export function generateTempPassword(length = 16): string {
  const upper = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
  const lower = 'abcdefghijkmnopqrstuvwxyz';
  const digits = '23456789';
  const symbols = '!@#$%^&*-_+=?';
  const all = upper + lower + digits + symbols;

  const chars: string[] = [
    upper[crypto.randomInt(upper.length)],
    lower[crypto.randomInt(lower.length)],
    digits[crypto.randomInt(digits.length)],
    symbols[crypto.randomInt(symbols.length)],
  ];

  for (let i = chars.length; i < length; i++) {
    chars.push(all[crypto.randomInt(all.length)]);
  }

  // Fisher-Yates shuffle using CSPRNG
  for (let i = chars.length - 1; i > 0; i--) {
    const j = crypto.randomInt(i + 1);
    const tmp = chars[i];
    chars[i] = chars[j];
    chars[j] = tmp;
  }

  return chars.join('');
}

export function escapeHtml(input: string): string {
  return input
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function sanitizeAuditDetails(details: Record<string, unknown>): Record<string, unknown> {
  const blockedKeys = new Set([
    'password',
    'tempPassword',
    'secret',
    'token',
    'accessToken',
    'refreshToken',
    'cardVault',
    'cvv',
    'cvv2',
    'pin',
    'payload',
    'cardNumber',
    'pan',
    'smtpPass',
    'smtp_pass',
    'SMTP_PASS',
    'smtpPassEnc',
    'supabaseAnonKey',
    'supabaseServiceRoleKey',
    'SUPABASE_ANON_KEY',
    'SUPABASE_SERVICE_ROLE_KEY',
    'anonKey',
    'serviceRoleKey',
    'service_role_key',
  ]);
  const output: Record<string, unknown> = {};
  for (const [key, val] of Object.entries(details)) {
    if (blockedKeys.has(key)) continue;
    output[key] = val;
  }
  return output;
}
