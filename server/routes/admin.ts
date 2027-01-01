import { Router, type Request, type Response } from 'express';
import { z } from 'zod';
import { getAppBaseUrl, getBackendPublicOrigin, getConfigStatus } from '../config.ts';
import { adminLimiter, requireAdmin } from '../middleware.ts';
import {
  getAdminClient,
  isTableMissingError,
  listAllAuthUsers,
  revokeAllUserSessions,
} from '../supabase.ts';
import {
  extractSnapshotMetrics,
  generateTempPassword,
  HANDLE_REGEX,
} from '../privacy.ts';
import { writeAuditLog } from '../audit.ts';
import { buildUserActivityTimeline } from '../userActivity.ts';
import { sendPersianPasswordResetEmail, sendTemplatedEmail } from '../mailer.ts';
import {
  ACCOUNT_DELETION_TOKEN_TTL_HOURS,
  createAccountDeletionToken,
} from '../accountDeletion.ts';
import {
  buildCacheKey,
  cacheGet,
  cacheSet,
  invalidateAdminReadCache,
  wantsFreshData,
} from '../cache.ts';
import settingsRoutes from './settings.ts';

const router = Router();

// Enforce rate limiting and strict admin verification on ALL /api/admin/* routes
router.use(adminLimiter);
router.use(requireAdmin);

const CACHEABLE_GET_PATHS = new Set([
  '/overview',
  '/users',
  '/sharing',
  '/audit-logs',
  '/audit/user-activity',
  '/system-health',
  '/settings',
]);

router.use((req, res, next) => {
  if (req.method !== 'GET') {
    res.on('finish', () => {
      if (res.statusCode < 400) invalidateAdminReadCache();
    });
    next();
    return;
  }

  const cacheable =
    CACHEABLE_GET_PATHS.has(req.path) || /^\/users\/[0-9a-f-]{36}$/i.test(req.path);
  if (!cacheable) {
    next();
    return;
  }

  const query = req.query as Record<string, unknown>;
  const fresh = wantsFreshData(query, req.headers['cache-control']);
  const key = buildCacheKey(req.path, query);
  if (!fresh) {
    const hit = cacheGet<unknown>(key);
    if (hit !== undefined) {
      res.setHeader('X-Cache', 'HIT');
      res.json(hit);
      return;
    }
  }

  const originalJson = res.json.bind(res);
  res.json = ((body: unknown) => {
    if (res.statusCode >= 200 && res.statusCode < 300) {
      cacheSet(key, body);
    }
    res.setHeader('X-Cache', fresh ? 'BYPASS' : 'MISS');
    return originalJson(body);
  }) as typeof res.json;

  next();
});

router.use('/settings', settingsRoutes);

const uuidParamSchema = z.string().uuid('شناسه کاربر نامعتبر است.');

const reasonSchema = z
  .string()
  .trim()
  .min(3, 'نوشتن دلیل اقدام (حداقل ۳ کاراکتر) الزامی است.')
  .max(500, 'دلیل اقدام نباید بیشتر از ۵۰۰ کاراکتر باشد.');

const usersQuerySchema = z.object({
  search: z.string().trim().max(120).optional().default(''),
  filter: z
    .enum(['all', 'active', 'banned', 'confirmed', 'unconfirmed', 'synced', 'unsynced'])
    .optional()
    .default('all'),
  sortBy: z
    .enum(['created_at', 'last_sign_in_at', 'snapshot_updated_at'])
    .optional()
    .default('created_at'),
  sortDir: z.enum(['asc', 'desc']).optional().default('desc'),
  page: z.coerce.number().int().min(1).max(1000).optional().default(1),
  limit: z.coerce.number().int().min(5).max(100).optional().default(20),
});

const sendResetSchema = z.object({
  reason: reasonSchema,
  useSmtp: z.boolean().optional().default(true),
});

const tempPasswordSchema = z.object({
  reason: reasonSchema,
  password: z
    .string()
    .min(10, 'رمز موقت باید حداقل ۱۰ کاراکتر باشد.')
    .max(72)
    .optional(),
});

const actionReasonSchema = z.object({
  reason: reasonSchema,
});

const dongRevokeSchema = actionReasonSchema.extend({
  userId: z.string().uuid('شناسه گیرنده نامعتبر است.').optional(),
});

const banSchema = z.object({
  reason: reasonSchema,
  duration: z.enum(['24h', '7d', '30d', 'permanent', 'unban']),
});

const updateProfileSchema = z
  .object({
    reason: reasonSchema,
    display_name: z.string().trim().min(1).max(80).optional(),
    handle: z
      .string()
      .trim()
      .toLowerCase()
      .regex(
        HANDLE_REGEX,
        'شناسه کاربری (handle) باید با حرف کوچک انگلیسی شروع شود و شامل ۳ تا ۲۰ کاراکتر حرف، عدد یا _ باشد.'
      )
      .optional(),
  })
  .refine((data) => data.display_name !== undefined || data.handle !== undefined, {
    message: 'حداقل یکی از فیلدهای نام نمایشی یا handle باید ارسال شود.',
  });

const restoreSnapshotSchema = z.object({
  reason: reasonSchema,
  historyId: z.coerce.number().int().positive('شناسه تاریخچه نامعتبر است.'),
});

const deleteUserSchema = z.object({
  reason: reasonSchema,
  confirmEmail: z.string().trim().email('ایمیل تأیید نامعتبر است.'),
});

const sharingQuerySchema = z.object({
  search: z.string().trim().max(120).optional().default(''),
  kind: z.string().trim().max(40).optional().default('all'),
  section: z.enum(['all', 'assets', 'dong']).optional().default('all'),
  page: z.coerce.number().int().min(1).max(1000).optional().default(1),
  limit: z.coerce.number().int().min(5).max(100).optional().default(25),
});

const userActivityQuerySchema = z.object({
  search: z.string().trim().max(120).optional().default(''),
  action: z.string().trim().max(80).optional().default('all'),
  from: z.string().trim().max(40).optional().default(''),
  to: z.string().trim().max(40).optional().default(''),
  page: z.coerce.number().int().min(1).max(1000).optional().default(1),
  limit: z.coerce.number().int().min(10).max(100).optional().default(30),
});

const auditQuerySchema = z.object({
  action: z.string().trim().max(80).optional().default('all'),
  targetUserId: z.string().trim().max(64).optional().default(''),
  adminEmail: z.string().trim().max(120).optional().default(''),
  from: z.string().trim().max(40).optional().default(''),
  to: z.string().trim().max(40).optional().default(''),
  page: z.coerce.number().int().min(1).max(1000).optional().default(1),
  limit: z.coerce.number().int().min(10).max(100).optional().default(30),
});

function isUserCurrentlyBanned(bannedUntil?: string | null): boolean {
  if (!bannedUntil) return false;
  const dt = new Date(bannedUntil);
  return Number.isFinite(dt.getTime()) && dt.getTime() > Date.now();
}

function safeTimestamp(value?: string | null): number {
  if (!value) return 0;
  const dt = new Date(value);
  return Number.isFinite(dt.getTime()) ? dt.getTime() : 0;
}

function utcDayKey(value?: string | null): string | null {
  const ts = safeTimestamp(value);
  if (!ts) return null;
  return new Date(ts).toISOString().slice(0, 10);
}

function emptyDayBuckets(days = 30): Map<string, number> {
  const buckets = new Map<string, number>();
  const todayUtc = new Date();
  todayUtc.setUTCHours(0, 0, 0, 0);
  for (let i = days - 1; i >= 0; i--) {
    const d = new Date(todayUtc.getTime() - i * 24 * 60 * 60 * 1000);
    buckets.set(d.toISOString().slice(0, 10), 0);
  }
  return buckets;
}

function incrementDayBucket(buckets: Map<string, number>, value?: string | null): void {
  const dayKey = utcDayKey(value);
  if (dayKey && buckets.has(dayKey)) {
    buckets.set(dayKey, (buckets.get(dayKey) || 0) + 1);
  }
}

function bucketsToTrend(buckets: Map<string, number>): Array<{ date: string; count: number }> {
  return Array.from(buckets.entries()).map(([date, count]) => ({ date, count }));
}

function userHasVerifiedMfa(user: { factors?: Array<{ status?: string | null }> | null }): boolean {
  return Array.isArray(user.factors) && user.factors.some((factor) => factor.status === 'verified');
}

function isMissingColumnError(err: { code?: string; message?: string } | null | undefined): boolean {
  if (!err) return false;
  if (err.code === '42703' || err.code === 'PGRST204') return true;
  const msg = (err.message || '').toLowerCase();
  return msg.includes('column') && (msg.includes('does not exist') || msg.includes('could not find'));
}

function isMissingTableOnlyError(err: { code?: string; message?: string } | null | undefined): boolean {
  if (!err || isMissingColumnError(err)) return false;
  return isTableMissingError(err);
}

type AdminClient = ReturnType<typeof getAdminClient>;

async function selectRowsWithFallback(
  admin: AdminClient,
  table: string,
  columnSets: string[],
  apply?: (query: any) => any
): Promise<{ data: Array<Record<string, unknown>> | null; error: { code?: string; message?: string } | null }> {
  let lastError: { code?: string; message?: string } | null = { message: 'query failed' };
  for (const columns of columnSets) {
    let query: any = admin.from(table).select(columns);
    if (apply) query = apply(query);
    const result = await query;
    if (!result.error) {
      return {
        data: Array.isArray(result.data) ? (result.data as Array<Record<string, unknown>>) : [],
        error: null,
      };
    }
    lastError = result.error;
    if (isMissingTableOnlyError(result.error)) {
      return { data: null, error: result.error };
    }
  }
  return { data: null, error: lastError };
}

const DONG_EVENT_COLUMN_SETS = [
  'id, title, owner_id, updated_at, local_id',
  'id, title, name, owner_id, updated_at, created_at',
  'id, title, owner_id, updated_at',
  'id, owner_id, updated_at',
];

const DONG_ACCESS_COLUMN_SETS = [
  'event_id, user_id, handle, display_name, created_at, participant_id',
  'event_id, dong_event_id, user_id, role, created_at',
  'event_id, user_id, created_at',
  'dong_event_id, user_id, created_at',
  'event_id, user_id',
];

function dongEventIdFromRow(row: Record<string, unknown>): string {
  return String(row.event_id || row.dong_event_id || '');
}

function dongEventTitle(row: Record<string, unknown> | undefined): string | null {
  if (!row) return null;
  if (typeof row.title === 'string' && row.title) return row.title;
  if (typeof row.name === 'string' && row.name) return row.name;
  return null;
}

function dongEventUpdatedAt(row: Record<string, unknown> | undefined): string | null {
  if (!row) return null;
  if (typeof row.updated_at === 'string' && row.updated_at) return row.updated_at;
  if (typeof row.created_at === 'string' && row.created_at) return row.created_at;
  return null;
}

interface ProfileRow {
  user_id: string;
  first_name?: string | null;
  last_name?: string | null;
  email?: string | null;
  phone?: string | null;
  avatar_url?: string | null;
  handle?: string | null;
  display_name?: string | null;
  about?: string | null;
  updated_at?: string | null;
}

// ---------------------------------------------------------------------------
// 1. Overview Dashboard
// ---------------------------------------------------------------------------
router.get('/overview', async (req, res) => {
  try {
    const admin = getAdminClient();
    const rangeStart = new Date();
    rangeStart.setUTCHours(0, 0, 0, 0);
    rangeStart.setUTCDate(rangeStart.getUTCDate() - 29);
    const rangeStartIso = rangeStart.toISOString();
    const fresh = wantsFreshData(req.query as Record<string, unknown>, req.headers['cache-control']);

    const [users, snapshotsRes, sharedCountRes, dongCountRes, auditRes, auditTrendRes] = await Promise.all([
      listAllAuthUsers(50, fresh),
      admin.from('snapshots').select('user_id, updated_at'),
      admin.from('shared_assets').select('id', { count: 'exact', head: true }),
      admin.from('dong_events').select('id', { count: 'exact', head: true }),
      admin
        .from('admin_audit_logs')
        .select('id, admin_email, action, target_user_id, details, created_at')
        .order('created_at', { ascending: false })
        .limit(8),
      admin
        .from('admin_audit_logs')
        .select('created_at')
        .gte('created_at', rangeStartIso)
        .order('created_at', { ascending: true })
        .limit(5000),
    ]);

    const now = Date.now();
    const ms7d = 7 * 24 * 60 * 60 * 1000;
    const ms30d = 30 * 24 * 60 * 60 * 1000;

    let active7d = 0;
    let active30d = 0;
    let unconfirmedEmails = 0;
    let bannedUsers = 0;
    let confirmedActive = 0;
    let unconfirmedActive = 0;
    let mfaEnabledUsers = 0;

    const signupBuckets = emptyDayBuckets(30);
    const signInBuckets = emptyDayBuckets(30);
    const snapshotBuckets = emptyDayBuckets(30);
    const auditBuckets = emptyDayBuckets(30);

    for (const u of users) {
      const lastSignIn = safeTimestamp(u.last_sign_in_at);
      if (lastSignIn > 0 && now - lastSignIn <= ms7d) active7d++;
      if (lastSignIn > 0 && now - lastSignIn <= ms30d) active30d++;
      const banned = isUserCurrentlyBanned(u.banned_until);
      if (!u.email_confirmed_at) unconfirmedEmails++;
      if (banned) bannedUsers++;
      else if (!u.email_confirmed_at) unconfirmedActive++;
      else confirmedActive++;
      if (userHasVerifiedMfa(u)) mfaEnabledUsers++;

      incrementDayBucket(signupBuckets, u.created_at);
      incrementDayBucket(signInBuckets, u.last_sign_in_at);
    }

    const syncedUsers =
      !snapshotsRes.error && Array.isArray(snapshotsRes.data) ? snapshotsRes.data.length : 0;

    if (!snapshotsRes.error && Array.isArray(snapshotsRes.data)) {
      for (const row of snapshotsRes.data as Array<{ updated_at?: string | null }>) {
        incrementDayBucket(snapshotBuckets, row.updated_at);
      }
    }

    if (!auditTrendRes.error && Array.isArray(auditTrendRes.data)) {
      for (const row of auditTrendRes.data as Array<{ created_at?: string | null }>) {
        incrementDayBucket(auditBuckets, row.created_at);
      }
    }

    const warnings: string[] = [];
    if (snapshotsRes.error) {
      warnings.push(
        isTableMissingError(snapshotsRes.error)
          ? 'جدول public.snapshots یافت نشد.'
          : `خطا در خواندن snapshots: ${snapshotsRes.error.message}`
      );
    }
    if (sharedCountRes.error) {
      warnings.push(
        isTableMissingError(sharedCountRes.error)
          ? 'جدول public.shared_assets یافت نشد.'
          : `خطا در خواندن shared_assets: ${sharedCountRes.error.message}`
      );
    }
    if (dongCountRes.error) {
      warnings.push(
        isTableMissingError(dongCountRes.error)
          ? 'جدول public.dong_events یافت نشد.'
          : `خطا در خواندن dong_events: ${dongCountRes.error.message}`
      );
    }

    const auditMissing = Boolean(auditRes.error && isTableMissingError(auditRes.error));
    if (auditMissing) {
      warnings.push(
        'جدول public.admin_audit_logs هنوز ایجاد نشده است. برای ثبت و نمایش تاریخچه اقدامات ادمین، فایل مهاجرت SQL را در Supabase اجرا کنید.'
      );
    }

    const unsyncedUsers = Math.max(0, users.length - syncedUsers);
    const active30dOnly = Math.max(0, active30d - active7d);
    const inactiveUsers = Math.max(0, users.length - active30d);
    res.json({
      kpis: {
        totalUsers: users.length,
        active7d,
        active30d,
        syncedUsers,
        unconfirmedEmails,
        bannedUsers,
        sharedAssetsCount: sharedCountRes.error ? null : (sharedCountRes.count ?? 0),
        dongEventsCount: dongCountRes.error ? null : (dongCountRes.count ?? 0),
        mfaEnabledUsers,
      },
      signupTrend: bucketsToTrend(signupBuckets),
      snapshotTrend: bucketsToTrend(snapshotBuckets),
      signInTrend: bucketsToTrend(signInBuckets),
      auditTrend: auditTrendRes.error ? [] : bucketsToTrend(auditBuckets),
      statusBreakdown: [
        { key: 'confirmed', label: 'تأییدشده و آزاد', value: confirmedActive },
        { key: 'unconfirmed', label: 'ایمیل تأییدنشده', value: unconfirmedActive },
        { key: 'banned', label: 'مسدودشده', value: bannedUsers },
      ],
      activityBreakdown: [
        { key: 'active7d', label: 'فعال ۷ روز', value: active7d },
        { key: 'active30d', label: 'فعال ۸ تا ۳۰ روز', value: active30dOnly },
        { key: 'inactive', label: 'غیرفعال بیش از ۳۰ روز', value: inactiveUsers },
      ],
      syncBreakdown: [
        { key: 'synced', label: 'همگام‌شده', value: syncedUsers },
        { key: 'unsynced', label: 'بدون اسنپ‌شات', value: unsyncedUsers },
      ],
      recentAuditLogs: auditRes.error ? [] : auditRes.data || [],
      auditTableMissing: auditMissing,
      warnings,
    });
  } catch (err) {
    res.status(500).json({
      error: err instanceof Error ? err.message : 'خطا در دریافت آمار داشبورد',
    });
  }
});

// ---------------------------------------------------------------------------
// 2. Users Directory (Search, Filter, Sort, Pagination)
// ---------------------------------------------------------------------------
router.get('/users', async (req, res) => {
  const parsed = usersQuerySchema.safeParse(req.query);
  if (!parsed.success) {
    res.status(400).json({ error: 'پارامترهای جستجو نامعتبر است.' });
    return;
  }

  const { search, filter, sortBy, sortDir, page, limit } = parsed.data;
  const normalizedSearch = search.toLowerCase();

  try {
    const admin = getAdminClient();
    const fresh = wantsFreshData(req.query as Record<string, unknown>, req.headers['cache-control']);
    const [authUsers, profilesRes, snapshotsRes] = await Promise.all([
      listAllAuthUsers(50, fresh),
      admin
        .from('profiles')
        .select('user_id, first_name, last_name, email, phone, handle, display_name, updated_at'),
      admin.from('snapshots').select('user_id, updated_at'),
    ]);

    const profileMap = new Map<string, ProfileRow>();
    if (!profilesRes.error && Array.isArray(profilesRes.data)) {
      for (const p of profilesRes.data as ProfileRow[]) {
        profileMap.set(p.user_id, p);
      }
    }

    const snapshotMap = new Map<string, string>();
    if (!snapshotsRes.error && Array.isArray(snapshotsRes.data)) {
      for (const s of snapshotsRes.data as Array<{ user_id: string; updated_at: string }>) {
        snapshotMap.set(s.user_id, s.updated_at);
      }
    }

    let combined = authUsers.map((u) => {
      const profile = profileMap.get(u.id);
      const snapshotUpdatedAt = snapshotMap.get(u.id) || null;
      const banned = isUserCurrentlyBanned(u.banned_until);
      const emailConfirmed = Boolean(u.email_confirmed_at);
      return {
        id: u.id,
        email: u.email || profile?.email || null,
        phone: u.phone || profile?.phone || null,
        handle: profile?.handle || null,
        displayName:
          profile?.display_name ||
          [profile?.first_name, profile?.last_name].filter(Boolean).join(' ').trim() ||
          null,
        createdAt: u.created_at || null,
        lastSignInAt: u.last_sign_in_at || null,
        emailConfirmedAt: u.email_confirmed_at || null,
        bannedUntil: u.banned_until || null,
        isBanned: banned,
        isEmailConfirmed: emailConfirmed,
        hasSnapshot: Boolean(snapshotUpdatedAt),
        snapshotUpdatedAt,
      };
    });

    if (normalizedSearch) {
      combined = combined.filter((row) => {
        const haystacks = [
          row.email,
          row.handle,
          row.displayName,
          row.phone,
          row.id,
        ]
          .filter(Boolean)
          .map((v) => String(v).toLowerCase());
        return haystacks.some((h) => h.includes(normalizedSearch));
      });
    }

    combined = combined.filter((row) => {
      switch (filter) {
        case 'active':
          return !row.isBanned && row.isEmailConfirmed;
        case 'banned':
          return row.isBanned;
        case 'confirmed':
          return row.isEmailConfirmed;
        case 'unconfirmed':
          return !row.isEmailConfirmed;
        case 'synced':
          return row.hasSnapshot;
        case 'unsynced':
          return !row.hasSnapshot;
        default:
          return true;
      }
    });

    const dirMultiplier = sortDir === 'asc' ? 1 : -1;
    combined.sort((a, b) => {
      const aVal =
        sortBy === 'snapshot_updated_at'
          ? safeTimestamp(a.snapshotUpdatedAt)
          : sortBy === 'last_sign_in_at'
            ? safeTimestamp(a.lastSignInAt)
            : safeTimestamp(a.createdAt);
      const bVal =
        sortBy === 'snapshot_updated_at'
          ? safeTimestamp(b.snapshotUpdatedAt)
          : sortBy === 'last_sign_in_at'
            ? safeTimestamp(b.lastSignInAt)
            : safeTimestamp(b.createdAt);
      return (aVal - bVal) * dirMultiplier;
    });

    const total = combined.length;
    const totalPages = Math.max(1, Math.ceil(total / limit));
    const safePage = Math.min(page, totalPages);
    const start = (safePage - 1) * limit;
    const items = combined.slice(start, start + limit);

    res.json({
      items,
      pagination: {
        page: safePage,
        limit,
        total,
        totalPages,
      },
    });
  } catch (err) {
    res.status(500).json({
      error: err instanceof Error ? err.message : 'خطا در دریافت فهرست کاربران',
    });
  }
});

// ---------------------------------------------------------------------------
// 3. User Detail View (Privacy-by-Design: NO raw payload or cardVault)
// ---------------------------------------------------------------------------
router.get('/users/:id', async (req, res) => {
  const idParsed = uuidParamSchema.safeParse(req.params.id);
  if (!idParsed.success) {
    res.status(400).json({ error: idParsed.error.issues[0]?.message });
    return;
  }
  const userId = idParsed.data;

  try {
    const admin = getAdminClient();
    const [authRes, profileRes, snapshotRes, historyRes, sharesRes, accessRes, ownedDongRes, auditRes] =
      await Promise.all([
        admin.auth.admin.getUserById(userId),
        admin
          .from('profiles')
          .select('user_id, first_name, last_name, email, phone, avatar_url, handle, display_name, about, updated_at')
          .eq('user_id', userId)
          .maybeSingle(),
        admin
          .from('snapshots')
          .select('user_id, updated_at, payload')
          .eq('user_id', userId)
          .maybeSingle(),
        admin
          .from('snapshot_history')
          .select('id, user_id, updated_at, saved_at, payload')
          .eq('user_id', userId)
          .order('saved_at', { ascending: false })
          .limit(30),
        admin
          .from('shared_assets')
          .select('id, owner_id, grantee_id, kind, local_id, handle, display_name, updated_at')
          .or(`owner_id.eq.${userId},grantee_id.eq.${userId}`)
          .order('updated_at', { ascending: false }),
        selectRowsWithFallback(admin, 'dong_event_access', DONG_ACCESS_COLUMN_SETS, (query) =>
          query.eq('user_id', userId)
        ),
        selectRowsWithFallback(admin, 'dong_events', DONG_EVENT_COLUMN_SETS, (query) =>
          query.eq('owner_id', userId)
        ),
        admin
          .from('admin_audit_logs')
          .select('id, admin_email, action, target_user_id, details, created_at')
          .eq('target_user_id', userId)
          .order('created_at', { ascending: false })
          .limit(50),
      ]);

    if (authRes.error || !authRes.data?.user) {
      res.status(404).json({ error: 'کاربر مورد نظر یافت نشد.' });
      return;
    }

    const u = authRes.data.user;
    const profile = profileRes.error ? null : (profileRes.data as ProfileRow | null);

    // Strictly extract safe metadata counts — never send raw payload
    const snapshot =
      !snapshotRes.error && snapshotRes.data
        ? {
            updatedAt: snapshotRes.data.updated_at,
            metrics: extractSnapshotMetrics(snapshotRes.data.payload),
          }
        : null;

    const history =
      !historyRes.error && Array.isArray(historyRes.data)
        ? historyRes.data.map((row) => ({
            id: row.id as number,
            updatedAt: row.updated_at as string,
            savedAt: row.saved_at as string,
            metrics: extractSnapshotMetrics(row.payload),
          }))
        : [];

    // Resolve counterparty handles for shared_assets without exposing payload
    const shareRows = !sharesRes.error && Array.isArray(sharesRes.data) ? sharesRes.data : [];
    const counterpartyIds = Array.from(
      new Set(
        shareRows
          .flatMap((s) => [s.owner_id, s.grantee_id])
          .filter((v): v is string => typeof v === 'string' && v.length > 0 && v !== userId)
      )
    );

    const counterpartyMap = new Map<string, { handle: string | null; displayName: string | null }>();
    if (counterpartyIds.length > 0) {
      const { data: cpProfiles } = await admin
        .from('profiles')
        .select('user_id, handle, display_name')
        .in('user_id', counterpartyIds);
      if (Array.isArray(cpProfiles)) {
        for (const cp of cpProfiles as Array<{ user_id: string; handle: string | null; display_name: string | null }>) {
          counterpartyMap.set(cp.user_id, {
            handle: cp.handle,
            displayName: cp.display_name,
          });
        }
      }
    }

    const sharedAssets = shareRows.map((s) => {
      const direction = s.owner_id === userId ? 'outgoing' : 'incoming';
      const otherId = direction === 'outgoing' ? s.grantee_id : s.owner_id;
      const otherProfile = otherId ? counterpartyMap.get(otherId) : null;
      return {
        id: s.id as string,
        direction,
        kind: (s.kind as string) || 'unknown',
        localId: (s.local_id as string) || null,
        label: (s.display_name as string) || null,
        handle: (s.handle as string) || otherProfile?.handle || null,
        counterpartyId: (otherId as string) || null,
        counterpartyHandle: otherProfile?.handle || null,
        counterpartyDisplayName: otherProfile?.displayName || null,
        updatedAt: (s.updated_at as string) || null,
      };
    });

    // Safe dong_events membership metadata only
    const dongEventMap = new Map<
      string,
      { id: string; title: string | null; role: string; updatedAt: string | null }
    >();

    if (!ownedDongRes.error && Array.isArray(ownedDongRes.data)) {
      for (const ev of ownedDongRes.data as Array<Record<string, unknown>>) {
        const eid = String(ev.id || '');
        if (!eid) continue;
        dongEventMap.set(eid, {
          id: eid,
          title: dongEventTitle(ev),
          role: 'مالک',
          updatedAt: dongEventUpdatedAt(ev),
        });
      }
    }

    if (!accessRes.error && Array.isArray(accessRes.data)) {
      const extraEventIds = accessRes.data
        .map((a: Record<string, unknown>) => dongEventIdFromRow(a))
        .filter((eid) => eid && !dongEventMap.has(eid));

      const extraTitles = new Map<string, { title: string | null; updatedAt: string | null }>();
      if (extraEventIds.length > 0) {
        const extraEvsRes = await selectRowsWithFallback(admin, 'dong_events', DONG_EVENT_COLUMN_SETS, (query) =>
          query.in('id', extraEventIds)
        );
        const extraEvs = extraEvsRes.data;
        if (Array.isArray(extraEvs)) {
          for (const ev of extraEvs as Array<Record<string, unknown>>) {
            const eid = String(ev.id || '');
            extraTitles.set(eid, {
              title: dongEventTitle(ev),
              updatedAt: dongEventUpdatedAt(ev),
            });
          }
        }
      }

      for (const a of accessRes.data as Array<Record<string, unknown>>) {
        const eid = dongEventIdFromRow(a);
        if (!eid || dongEventMap.has(eid)) continue;
        const meta = extraTitles.get(eid);
        const roleRaw = typeof a.role === 'string' ? a.role : 'عضو';
        dongEventMap.set(eid, {
          id: eid,
          title: meta?.title || null,
          role: roleRaw === 'owner' ? 'مالک' : 'عضو',
          updatedAt:
            meta?.updatedAt ||
            (typeof a.created_at === 'string' ? a.created_at : null),
        });
      }
    }

    const safeAvatarUrl =
      profile?.avatar_url && /^https?:\/\//i.test(profile.avatar_url)
        ? profile.avatar_url
        : null;

    res.json({
      auth: {
        id: u.id,
        email: u.email || null,
        phone: u.phone || null,
        createdAt: u.created_at || null,
        lastSignInAt: u.last_sign_in_at || null,
        emailConfirmedAt: u.email_confirmed_at || null,
        phoneConfirmedAt: u.phone_confirmed_at || null,
        bannedUntil: u.banned_until || null,
        isBanned: isUserCurrentlyBanned(u.banned_until),
        metadataKeys: Object.keys(u.user_metadata || {}).filter(
          (k) => !/password|secret|token|card|cvv/i.test(k)
        ),
      },
      profile: profile
        ? {
            userId: profile.user_id,
            firstName: profile.first_name || null,
            lastName: profile.last_name || null,
            email: profile.email || null,
            phone: profile.phone || null,
            avatarUrl: safeAvatarUrl,
            handle: profile.handle || null,
            displayName: profile.display_name || null,
            about: profile.about || null,
            updatedAt: profile.updated_at || null,
          }
        : null,
      snapshot,
      snapshotHistory: history,
      sharedAssets,
      dongEvents: Array.from(dongEventMap.values()),
      auditLogs: auditRes.error ? [] : auditRes.data || [],
      auditTableMissing: Boolean(auditRes.error && isTableMissingError(auditRes.error)),
    });
  } catch (err) {
    res.status(500).json({
      error: err instanceof Error ? err.message : 'خطا در دریافت جزئیات کاربر',
    });
  }
});

// ---------------------------------------------------------------------------
// 4. Support Actions on User
// ---------------------------------------------------------------------------
router.post('/users/:id/send-reset', async (req, res) => {
  const idParsed = uuidParamSchema.safeParse(req.params.id);
  const bodyParsed = sendResetSchema.safeParse(req.body);
  if (!idParsed.success) {
    res.status(400).json({ error: idParsed.error.issues[0]?.message });
    return;
  }
  if (!bodyParsed.success) {
    res.status(400).json({ error: bodyParsed.error.issues[0]?.message });
    return;
  }

  const userId = idParsed.data;
  const { reason, useSmtp } = bodyParsed.data;

  try {
    const admin = getAdminClient();
    const { data: userRes, error: userErr } = await admin.auth.admin.getUserById(userId);
    if (userErr || !userRes?.user?.email) {
      res.status(404).json({ error: 'کاربر یا ایمیل معتبر برای او یافت نشد.' });
      return;
    }

    const email = userRes.user.email;
    const { data: profile } = await admin
      .from('profiles')
      .select('display_name')
      .eq('user_id', userId)
      .maybeSingle();

    const redirectTo = getAppBaseUrl();
    if (!redirectTo) {
      res.status(503).json({
        error:
          'آدرس عمومی برنامه تنظیم نشده است. متغیر APP_URL را تنظیم کنید یا یک مبدأ مجاز در CORS_ALLOWED_ORIGINS قرار دهید.',
      });
      return;
    }
    const smtpReady = getConfigStatus().smtpConfigured;

    let deliveryMethod: 'smtp' | 'supabase' = 'supabase';
    let warning: string | undefined;

    if (useSmtp && smtpReady) {
      const { data: linkData, error: linkErr } = await admin.auth.admin.generateLink({
        type: 'recovery',
        email,
        options: { redirectTo },
      });
      const actionLink = linkData?.properties?.action_link;
      if (!linkErr && actionLink) {
        const mailRes = await sendPersianPasswordResetEmail({
          to: email,
          displayName: profile?.display_name || null,
          actionLink,
        });
        if (mailRes.sent) {
          deliveryMethod = 'smtp';
        } else {
          warning = `${mailRes.error} — از سرویس ایمیل پیش‌فرض Supabase استفاده شد.`;
        }
      } else {
        warning = 'تولید لینک اختصاصی برای SMTP ناموفق بود؛ از سرویس ایمیل پیش‌فرض Supabase استفاده شد.';
      }
    }

    if (deliveryMethod === 'supabase') {
      const { error: resetErr } = await admin.auth.resetPasswordForEmail(email, { redirectTo });
      if (resetErr) {
        res.status(500).json({ error: `ارسال لینک بازیابی ناموفق بود: ${resetErr.message}` });
        return;
      }
    }

    const audit = await writeAuditLog({
      adminEmail: req.admin!.email,
      action: 'send_password_reset',
      targetUserId: userId,
      details: { reason, email, deliveryMethod },
    });

    res.json({
      ok: true,
      deliveryMethod,
      message:
        deliveryMethod === 'smtp'
          ? 'ایمیل فارسی بازیابی رمز عبور از طریق SMTP ارسال شد.'
          : 'لینک بازیابی رمز عبور از طریق Supabase Auth ارسال شد.',
      warning,
      audit,
    });
  } catch (err) {
    res.status(500).json({
      error: err instanceof Error ? err.message : 'خطا در ارسال لینک بازیابی رمز',
    });
  }
});

router.post('/users/:id/send-deletion-link', async (req, res) => {
  const idParsed = uuidParamSchema.safeParse(req.params.id);
  const bodyParsed = actionReasonSchema.safeParse(req.body);
  if (!idParsed.success) {
    res.status(400).json({ error: idParsed.error.issues[0]?.message });
    return;
  }
  if (!bodyParsed.success) {
    res.status(400).json({ error: bodyParsed.error.issues[0]?.message });
    return;
  }

  const userId = idParsed.data;
  const { reason } = bodyParsed.data;

  if (userId === req.admin!.id) {
    res.status(400).json({ error: 'امکان ارسال لینک حذف برای حساب ادمین فعلی وجود ندارد.' });
    return;
  }

  try {
    const admin = getAdminClient();
    const { data: userRes, error: userErr } = await admin.auth.admin.getUserById(userId);
    if (userErr || !userRes?.user?.email) {
      res.status(404).json({ error: 'کاربر یا ایمیل معتبر برای او یافت نشد.' });
      return;
    }

    const email = userRes.user.email;
    const { data: profile } = await admin
      .from('profiles')
      .select('display_name')
      .eq('user_id', userId)
      .maybeSingle();

    if (!getConfigStatus().smtpConfigured) {
      res.status(503).json({
        error: 'برای ارسال ایمیل حذف حساب باید تنظیمات SMTP روی سرور کامل باشد.',
      });
      return;
    }

    const backendOrigin = getBackendPublicOrigin();
    if (!backendOrigin) {
      res.status(503).json({
        error:
          'آدرس عمومی سرور مشخص نیست. متغیر ADMIN_PUBLIC_URL را تنظیم کنید یا سرویس را روی Render با RENDER_EXTERNAL_URL اجرا کنید.',
      });
      return;
    }

    const { rawToken } = await createAccountDeletionToken({
      userId,
      email,
      createdBy: req.admin!.email,
    });
    const actionLink = `${backendOrigin}/account-delete?token=${encodeURIComponent(rawToken)}`;
    const mailRes = await sendTemplatedEmail({
      to: email,
      templateKey: 'account_deletion',
      displayName: profile?.display_name || null,
      actionLink,
      expiryHours: ACCOUNT_DELETION_TOKEN_TTL_HOURS,
    });

    if (!mailRes.sent) {
      res.status(502).json({
        error: mailRes.error || 'ارسال ایمیل حذف حساب ناموفق بود.',
      });
      return;
    }

    const audit = await writeAuditLog({
      adminEmail: req.admin!.email,
      action: 'send_account_deletion_link',
      targetUserId: userId,
      details: { reason, email, expiresInHours: ACCOUNT_DELETION_TOKEN_TTL_HOURS },
    });

    res.json({
      ok: true,
      message: 'ایمیل لینک حذف حساب کاربری ارسال شد.',
      audit,
    });
  } catch (err) {
    const code = err && typeof err === 'object' && 'code' in err ? String((err as { code?: string }).code) : '';
    if (code === 'ACCOUNT_DELETION_TABLE_MISSING') {
      res.status(503).json({
        code,
        error: err instanceof Error ? err.message : 'جدول توکن حذف حساب ایجاد نشده است.',
      });
      return;
    }
    res.status(500).json({
      error: err instanceof Error ? err.message : 'خطا در ارسال لینک حذف حساب',
    });
  }
});

router.post('/users/:id/temp-password', async (req, res) => {
  const idParsed = uuidParamSchema.safeParse(req.params.id);
  const bodyParsed = tempPasswordSchema.safeParse(req.body);
  if (!idParsed.success) {
    res.status(400).json({ error: idParsed.error.issues[0]?.message });
    return;
  }
  if (!bodyParsed.success) {
    res.status(400).json({ error: bodyParsed.error.issues[0]?.message });
    return;
  }

  const userId = idParsed.data;
  const { reason } = bodyParsed.data;
  const tempPassword = bodyParsed.data.password || generateTempPassword(16);

  try {
    const admin = getAdminClient();
    const { data: updated, error } = await admin.auth.admin.updateUserById(userId, {
      password: tempPassword,
    });
    if (error || !updated?.user) {
      res.status(500).json({
        error: `تنظیم رمز عبور موقت ناموفق بود: ${error?.message || 'خطای نامشخص'}`,
      });
      return;
    }

    // Never persist the password itself in audit logs
    const audit = await writeAuditLog({
      adminEmail: req.admin!.email,
      action: 'set_temp_password',
      targetUserId: userId,
      details: {
        reason,
        email: updated.user.email || null,
        generatedRandomly: !bodyParsed.data.password,
      },
    });

    res.json({
      ok: true,
      tempPassword,
      message:
        'رمز عبور موقت تنظیم شد. حتماً به کاربر یادآوری کنید پس از ورود رمز خود را تغییر دهد.',
      audit,
    });
  } catch (err) {
    res.status(500).json({
      error: err instanceof Error ? err.message : 'خطا در تنظیم رمز عبور موقت',
    });
  }
});

router.post('/users/:id/confirm-email', async (req, res) => {
  const idParsed = uuidParamSchema.safeParse(req.params.id);
  const bodyParsed = actionReasonSchema.safeParse(req.body);
  if (!idParsed.success) {
    res.status(400).json({ error: idParsed.error.issues[0]?.message });
    return;
  }
  if (!bodyParsed.success) {
    res.status(400).json({ error: bodyParsed.error.issues[0]?.message });
    return;
  }

  const userId = idParsed.data;
  const { reason } = bodyParsed.data;

  try {
    const admin = getAdminClient();
    const { data, error } = await admin.auth.admin.updateUserById(userId, {
      email_confirm: true,
    });
    if (error || !data?.user) {
      res.status(500).json({
        error: `تأیید دستی ایمیل ناموفق بود: ${error?.message || 'خطای نامشخص'}`,
      });
      return;
    }

    const audit = await writeAuditLog({
      adminEmail: req.admin!.email,
      action: 'confirm_email',
      targetUserId: userId,
      details: { reason, email: data.user.email || null },
    });

    res.json({
      ok: true,
      emailConfirmedAt: data.user.email_confirmed_at,
      message: 'ایمیل کاربر با موفقیت به‌صورت دستی تأیید شد.',
      audit,
    });
  } catch (err) {
    res.status(500).json({
      error: err instanceof Error ? err.message : 'خطا در تأیید ایمیل کاربر',
    });
  }
});

router.post('/users/:id/sign-out', async (req, res) => {
  const idParsed = uuidParamSchema.safeParse(req.params.id);
  const bodyParsed = actionReasonSchema.safeParse(req.body);
  if (!idParsed.success) {
    res.status(400).json({ error: idParsed.error.issues[0]?.message });
    return;
  }
  if (!bodyParsed.success) {
    res.status(400).json({ error: bodyParsed.error.issues[0]?.message });
    return;
  }

  const userId = idParsed.data;
  const { reason } = bodyParsed.data;

  try {
    await revokeAllUserSessions(userId);
    const audit = await writeAuditLog({
      adminEmail: req.admin!.email,
      action: 'revoke_sessions',
      targetUserId: userId,
      details: { reason, scope: 'global' },
    });

    res.json({
      ok: true,
      message: 'نشست‌های فعال کاربر در تمام دستگاه‌ها با موفقیت لغو شد.',
      audit,
    });
  } catch (err) {
    res.status(500).json({
      error: err instanceof Error ? err.message : 'خطا در خروج اجباری کاربر',
    });
  }
});

router.post('/users/:id/ban', async (req, res) => {
  const idParsed = uuidParamSchema.safeParse(req.params.id);
  const bodyParsed = banSchema.safeParse(req.body);
  if (!idParsed.success) {
    res.status(400).json({ error: idParsed.error.issues[0]?.message });
    return;
  }
  if (!bodyParsed.success) {
    res.status(400).json({ error: bodyParsed.error.issues[0]?.message });
    return;
  }

  const userId = idParsed.data;
  const { reason, duration } = bodyParsed.data;

  if (userId === req.admin!.id && duration !== 'unban') {
    res.status(400).json({ error: 'امکان مسدودسازی حساب ادمین فعلی وجود ندارد.' });
    return;
  }

  const banDurationMap: Record<typeof duration, string> = {
    '24h': '24h',
    '7d': '168h',
    '30d': '720h',
    permanent: '876000h', // ~100 years
    unban: 'none',
  };

  try {
    const admin = getAdminClient();
    const { data, error } = await admin.auth.admin.updateUserById(userId, {
      ban_duration: banDurationMap[duration],
    });
    if (error || !data?.user) {
      res.status(500).json({
        error: `تغییر وضعیت مسدودیت ناموفق بود: ${error?.message || 'خطای نامشخص'}`,
      });
      return;
    }

    const audit = await writeAuditLog({
      adminEmail: req.admin!.email,
      action: duration === 'unban' ? 'unban_user' : 'ban_user',
      targetUserId: userId,
      details: {
        reason,
        duration,
        bannedUntil: data.user.banned_until || null,
      },
    });

    res.json({
      ok: true,
      bannedUntil: data.user.banned_until || null,
      isBanned: isUserCurrentlyBanned(data.user.banned_until),
      message:
        duration === 'unban'
          ? 'مسدودیت حساب کاربر با موفقیت برداشته شد.'
          : 'حساب کاربر با موفقیت مسدود شد.',
      audit,
    });
  } catch (err) {
    res.status(500).json({
      error: err instanceof Error ? err.message : 'خطا در تغییر وضعیت مسدودیت',
    });
  }
});

router.patch('/users/:id/profile', async (req, res) => {
  const idParsed = uuidParamSchema.safeParse(req.params.id);
  const bodyParsed = updateProfileSchema.safeParse(req.body);
  if (!idParsed.success) {
    res.status(400).json({ error: idParsed.error.issues[0]?.message });
    return;
  }
  if (!bodyParsed.success) {
    res.status(400).json({ error: bodyParsed.error.issues[0]?.message });
    return;
  }

  const userId = idParsed.data;
  const { reason, display_name, handle } = bodyParsed.data;

  try {
    const admin = getAdminClient();

    if (handle !== undefined) {
      const { data: existing, error: checkErr } = await admin
        .from('profiles')
        .select('user_id')
        .eq('handle', handle)
        .neq('user_id', userId)
        .maybeSingle();
      if (checkErr) {
        res.status(500).json({ error: `خطا در بررسی یکتا بودن handle: ${checkErr.message}` });
        return;
      }
      if (existing) {
        res.status(409).json({
          error: 'این شناسه کاربری (handle) قبلاً توسط کاربر دیگری ثبت شده است.',
        });
        return;
      }
    }

    const updates: Record<string, unknown> = {
      updated_at: new Date().toISOString(),
    };
    if (display_name !== undefined) updates.display_name = display_name;
    if (handle !== undefined) updates.handle = handle;

    const { data: currentProfile } = await admin
      .from('profiles')
      .select('user_id, display_name, handle')
      .eq('user_id', userId)
      .maybeSingle();

    if (!currentProfile) {
      const { error: insertErr } = await admin.from('profiles').insert({
        user_id: userId,
        ...updates,
      });
      if (insertErr) {
        res.status(500).json({ error: `ایجاد پروفایل ناموفق بود: ${insertErr.message}` });
        return;
      }
    } else {
      const { error: updateErr } = await admin
        .from('profiles')
        .update(updates)
        .eq('user_id', userId);
      if (updateErr) {
        res.status(500).json({ error: `ویرایش پروفایل ناموفق بود: ${updateErr.message}` });
        return;
      }
    }

    const audit = await writeAuditLog({
      adminEmail: req.admin!.email,
      action: 'update_profile',
      targetUserId: userId,
      details: {
        reason,
        previousDisplayName: currentProfile?.display_name ?? null,
        previousHandle: currentProfile?.handle ?? null,
        newDisplayName: display_name ?? currentProfile?.display_name ?? null,
        newHandle: handle ?? currentProfile?.handle ?? null,
      },
    });

    res.json({
      ok: true,
      message: 'اطلاعات عمومی پروفایل کاربر با موفقیت به‌روزرسانی شد.',
      audit,
    });
  } catch (err) {
    res.status(500).json({
      error: err instanceof Error ? err.message : 'خطا در ویرایش پروفایل',
    });
  }
});

router.post('/users/:id/restore-snapshot', async (req, res) => {
  const idParsed = uuidParamSchema.safeParse(req.params.id);
  const bodyParsed = restoreSnapshotSchema.safeParse(req.body);
  if (!idParsed.success) {
    res.status(400).json({ error: idParsed.error.issues[0]?.message });
    return;
  }
  if (!bodyParsed.success) {
    res.status(400).json({ error: bodyParsed.error.issues[0]?.message });
    return;
  }

  const userId = idParsed.data;
  const { reason, historyId } = bodyParsed.data;

  try {
    const admin = getAdminClient();
    const { data: historyRow, error: histErr } = await admin
      .from('snapshot_history')
      .select('id, user_id, updated_at, saved_at, payload')
      .eq('id', historyId)
      .eq('user_id', userId)
      .maybeSingle();

    if (histErr || !historyRow) {
      res.status(404).json({ error: 'نسخه تاریخچه مورد نظر برای این کاربر یافت نشد.' });
      return;
    }

    const restoredAt = new Date().toISOString();
    const { error: upsertErr } = await admin.from('snapshots').upsert(
      {
        user_id: userId,
        payload: historyRow.payload,
        updated_at: restoredAt,
      },
      { onConflict: 'user_id' }
    );

    if (upsertErr) {
      res.status(500).json({
        error: `بازیابی اسنپ‌شات ناموفق بود: ${upsertErr.message}`,
      });
      return;
    }

    const metrics = extractSnapshotMetrics(historyRow.payload);
    const audit = await writeAuditLog({
      adminEmail: req.admin!.email,
      action: 'restore_snapshot',
      targetUserId: userId,
      details: {
        reason,
        historyId,
        sourceSavedAt: historyRow.saved_at,
        sourceUpdatedAt: historyRow.updated_at,
        restoredAt,
        approxBytes: metrics.approxBytes,
        accountsCount: metrics.accountsCount,
        transactionsCount: metrics.transactionsCount,
      },
    });

    res.json({
      ok: true,
      restoredAt,
      metrics,
      message: 'نسخه انتخاب‌شده با موفقیت به اسنپ‌شات فعلی کاربر بازیابی شد.',
      audit,
    });
  } catch (err) {
    res.status(500).json({
      error: err instanceof Error ? err.message : 'خطا در بازیابی نسخه تاریخچه',
    });
  }
});

router.delete('/users/:id', async (req, res) => {
  const idParsed = uuidParamSchema.safeParse(req.params.id);
  const bodyParsed = deleteUserSchema.safeParse(req.body);
  if (!idParsed.success) {
    res.status(400).json({ error: idParsed.error.issues[0]?.message });
    return;
  }
  if (!bodyParsed.success) {
    res.status(400).json({ error: bodyParsed.error.issues[0]?.message });
    return;
  }

  const userId = idParsed.data;
  const { reason, confirmEmail } = bodyParsed.data;

  if (userId === req.admin!.id) {
    res.status(400).json({ error: 'امکان حذف حساب ادمین فعلی از داخل پنل وجود ندارد.' });
    return;
  }

  try {
    const admin = getAdminClient();
    const { data: userRes, error: userErr } = await admin.auth.admin.getUserById(userId);
    if (userErr || !userRes?.user?.email) {
      res.status(404).json({ error: 'کاربر مورد نظر یافت نشد.' });
      return;
    }

    const actualEmail = userRes.user.email.trim().toLowerCase();
    if (confirmEmail.trim().toLowerCase() !== actualEmail) {
      res.status(400).json({
        error: 'ایمیل واردشده برای تأیید حذف با ایمیل دقیق کاربر مطابقت ندارد.',
      });
      return;
    }

    const { error: delErr } = await admin.auth.admin.deleteUser(userId);
    if (delErr) {
      res.status(500).json({ error: `حذف حساب کاربری ناموفق بود: ${delErr.message}` });
      return;
    }

    const audit = await writeAuditLog({
      adminEmail: req.admin!.email,
      action: 'delete_user',
      targetUserId: userId,
      details: { reason, deletedEmail: actualEmail },
    });

    res.json({
      ok: true,
      message: 'حساب کاربری با موفقیت و به‌صورت کامل حذف شد.',
      audit,
    });
  } catch (err) {
    res.status(500).json({
      error: err instanceof Error ? err.message : 'خطا در حذف حساب کاربر',
    });
  }
});

// ---------------------------------------------------------------------------
// 5. Sharing Monitor (shared_assets & dong_events) — NO sensitive payload
// ---------------------------------------------------------------------------
router.get('/sharing', async (req, res) => {
  const parsed = sharingQuerySchema.safeParse(req.query);
  if (!parsed.success) {
    res.status(400).json({ error: 'پارامترهای فیلتر نامعتبر است.' });
    return;
  }

  const { search, kind, section, page, limit } = parsed.data;
  const normalizedSearch = search.toLowerCase();

  try {
    const admin = getAdminClient();
    const [sharesRes, profilesRes, dongRes, accessRes] = await Promise.all([
      admin
        .from('shared_assets')
        .select('id, owner_id, grantee_id, kind, local_id, handle, display_name, updated_at')
        .order('updated_at', { ascending: false }),
      admin.from('profiles').select('user_id, handle, display_name, email'),
      selectRowsWithFallback(admin, 'dong_events', DONG_EVENT_COLUMN_SETS, (query) =>
        query.order('updated_at', { ascending: false })
      ),
      selectRowsWithFallback(admin, 'dong_event_access', DONG_ACCESS_COLUMN_SETS),
    ]);

    const profileMap = new Map<
      string,
      { handle: string | null; displayName: string | null; email: string | null }
    >();
    if (!profilesRes.error && Array.isArray(profilesRes.data)) {
      for (const p of profilesRes.data as ProfileRow[]) {
        profileMap.set(p.user_id, {
          handle: p.handle || null,
          displayName: p.display_name || null,
          email: p.email || null,
        });
      }
    }

    const shareRows = !sharesRes.error && Array.isArray(sharesRes.data) ? sharesRes.data : [];
    const availableKinds = Array.from(
      new Set(shareRows.map((s) => String(s.kind || 'unknown')).filter(Boolean))
    );

    let mappedShares = shareRows.map((s) => {
      const owner = s.owner_id ? profileMap.get(s.owner_id as string) : null;
      const grantee = s.grantee_id ? profileMap.get(s.grantee_id as string) : null;
      return {
        id: s.id as string,
        ownerId: (s.owner_id as string) || null,
        ownerHandle: owner?.handle || null,
        ownerDisplayName: owner?.displayName || null,
        granteeId: (s.grantee_id as string) || null,
        granteeHandle: grantee?.handle || (s.handle as string) || null,
        granteeDisplayName: grantee?.displayName || null,
        kind: (s.kind as string) || 'unknown',
        localId: (s.local_id as string) || null,
        displayName: (s.display_name as string) || null,
        updatedAt: (s.updated_at as string) || null,
      };
    });

    if (kind !== 'all') {
      mappedShares = mappedShares.filter((s) => s.kind === kind);
    }

    if (normalizedSearch) {
      mappedShares = mappedShares.filter((s) =>
        [
          s.id,
          s.ownerHandle,
          s.ownerDisplayName,
          s.granteeHandle,
          s.granteeDisplayName,
          s.displayName,
          s.localId,
          s.kind,
        ]
          .filter(Boolean)
          .some((v) => String(v).toLowerCase().includes(normalizedSearch))
      );
    }

    const rawDongs = !dongRes.error && Array.isArray(dongRes.data) ? dongRes.data : [];
    const eventMap = new Map<string, Record<string, unknown>>();
    for (const ev of rawDongs) {
      const eid = String(ev.id || '');
      if (eid) eventMap.set(eid, ev);
    }

    const accessRows = !accessRes.error && Array.isArray(accessRes.data) ? accessRes.data : [];
    const memberCountMap = new Map<string, number>();
    const eventsWithShares = new Set<string>();
    const mappedDongShares: Array<{
      id: string;
      eventId: string;
      title: string | null;
      ownerId: string | null;
      ownerHandle: string | null;
      ownerDisplayName: string | null;
      granteeId: string | null;
      granteeHandle: string | null;
      granteeDisplayName: string | null;
      memberCount: number;
      updatedAt: string | null;
    }> = [];

    for (const access of accessRows) {
      const eid = dongEventIdFromRow(access);
      const granteeId = typeof access.user_id === 'string' ? access.user_id : null;
      if (!eid || !granteeId) continue;
      memberCountMap.set(eid, (memberCountMap.get(eid) || 0) + 1);
      const event = eventMap.get(eid);
      const ownerId = event && typeof event.owner_id === 'string' ? event.owner_id : null;
      if (ownerId && granteeId === ownerId) continue;
      eventsWithShares.add(eid);
      const owner = ownerId ? profileMap.get(ownerId) : null;
      const grantee = profileMap.get(granteeId);
      mappedDongShares.push({
        id: `${eid}:${granteeId}`,
        eventId: eid,
        title: dongEventTitle(event),
        ownerId,
        ownerHandle: owner?.handle || null,
        ownerDisplayName: owner?.displayName || null,
        granteeId,
        granteeHandle:
          grantee?.handle || (typeof access.handle === 'string' ? access.handle : null) || null,
        granteeDisplayName:
          grantee?.displayName ||
          (typeof access.display_name === 'string' && access.display_name
            ? access.display_name
            : null),
        memberCount: 0,
        updatedAt:
          (typeof access.created_at === 'string' && access.created_at) || dongEventUpdatedAt(event),
      });
    }

    for (const ev of rawDongs) {
      const eid = String(ev.id || '');
      if (!eid || eventsWithShares.has(eid)) continue;
      const ownerId = typeof ev.owner_id === 'string' ? ev.owner_id : null;
      const owner = ownerId ? profileMap.get(ownerId) : null;
      mappedDongShares.push({
        id: eid,
        eventId: eid,
        title: dongEventTitle(ev),
        ownerId,
        ownerHandle: owner?.handle || null,
        ownerDisplayName: owner?.displayName || null,
        granteeId: null,
        granteeHandle: null,
        granteeDisplayName: null,
        memberCount: memberCountMap.get(eid) || 0,
        updatedAt: dongEventUpdatedAt(ev),
      });
    }

    for (const share of mappedDongShares) {
      share.memberCount = memberCountMap.get(share.eventId) || share.memberCount;
    }

    let mappedDongs = mappedDongShares;
    if (normalizedSearch) {
      mappedDongs = mappedDongs.filter((d) =>
        [
          d.id,
          d.eventId,
          d.title,
          d.ownerHandle,
          d.ownerDisplayName,
          d.granteeHandle,
          d.granteeDisplayName,
        ]
          .filter(Boolean)
          .some((v) => String(v).toLowerCase().includes(normalizedSearch))
      );
    }

    const warnings: string[] = [];
    if (sharesRes.error) {
      warnings.push(
        isTableMissingError(sharesRes.error)
          ? 'جدول public.shared_assets یافت نشد.'
          : `خطا در خواندن shared_assets: ${sharesRes.error.message}`
      );
    }
    if (dongRes.error) {
      warnings.push(
        isMissingTableOnlyError(dongRes.error)
          ? 'جدول public.dong_events یافت نشد.'
          : `خطا در خواندن dong_events: ${dongRes.error.message}`
      );
    }
    if (accessRes.error && !isMissingTableOnlyError(accessRes.error)) {
      warnings.push(`خطا در خواندن dong_event_access: ${accessRes.error.message}`);
    } else if (accessRes.error && isMissingTableOnlyError(accessRes.error)) {
      warnings.push('جدول public.dong_event_access یافت نشد.');
    }

    type SharingItem =
      | ({ type: 'asset' } & (typeof mappedShares)[number])
      | ({ type: 'dong' } & (typeof mappedDongs)[number]);

    const unified: SharingItem[] = [
      ...mappedShares.map((share) => ({ type: 'asset' as const, ...share })),
      ...mappedDongs.map((dong) => ({ type: 'dong' as const, ...dong })),
    ].sort((a, b) => {
      const aTs = a.updatedAt ? new Date(a.updatedAt).getTime() : 0;
      const bTs = b.updatedAt ? new Date(b.updatedAt).getTime() : 0;
      return bTs - aTs;
    });

    const visibleItems =
      section === 'assets'
        ? unified.filter((item) => item.type === 'asset')
        : section === 'dong'
          ? unified.filter((item) => item.type === 'dong')
          : unified;

    const total = visibleItems.length;
    const totalPages = Math.max(1, Math.ceil(total / limit));
    const safePage = Math.min(page, totalPages);
    const pagedItems = visibleItems.slice((safePage - 1) * limit, safePage * limit);
    const pagedShares =
      section === 'assets'
        ? mappedShares.slice((safePage - 1) * limit, safePage * limit)
        : mappedShares;
    const pagedDongs =
      section === 'dong'
        ? mappedDongs.slice((safePage - 1) * limit, safePage * limit)
        : mappedDongs;

    res.json({
      section,
      items: pagedItems,
      sharedAssets: section === 'dong' ? [] : pagedShares,
      pagination: {
        page: safePage,
        limit,
        total,
        totalPages,
      },
      availableKinds,
      dongEvents: section === 'assets' ? mappedDongs : pagedDongs,
      totals: {
        all: mappedShares.length + mappedDongs.length,
        assets: mappedShares.length,
        dong: mappedDongs.length,
      },
      warnings,
    });
  } catch (err) {
    res.status(500).json({
      error: err instanceof Error ? err.message : 'خطا در دریافت وضعیت اشتراک‌گذاری‌ها',
    });
  }
});

router.delete('/sharing/assets/:assetId', async (req, res) => {
  const idParsed = uuidParamSchema.safeParse(req.params.assetId);
  const bodyParsed = actionReasonSchema.safeParse(req.body);
  if (!idParsed.success) {
    res.status(400).json({ error: 'شناسه اشتراک‌گذاری نامعتبر است.' });
    return;
  }
  if (!bodyParsed.success) {
    res.status(400).json({ error: bodyParsed.error.issues[0]?.message });
    return;
  }

  const assetId = idParsed.data;
  const { reason } = bodyParsed.data;

  try {
    const admin = getAdminClient();
    const { data: existing, error: fetchErr } = await admin
      .from('shared_assets')
      .select('id, owner_id, grantee_id, kind, handle, display_name')
      .eq('id', assetId)
      .maybeSingle();

    if (fetchErr || !existing) {
      res.status(404).json({ error: 'رکورد اشتراک‌گذاری مورد نظر یافت نشد.' });
      return;
    }

    const { error: delErr } = await admin.from('shared_assets').delete().eq('id', assetId);
    if (delErr) {
      res.status(500).json({ error: `لغو اشتراک‌گذاری ناموفق بود: ${delErr.message}` });
      return;
    }

    const audit = await writeAuditLog({
      adminEmail: req.admin!.email,
      action: 'revoke_shared_asset',
      targetUserId: (existing.owner_id as string) || null,
      details: {
        reason,
        assetId,
        kind: existing.kind,
        handle: existing.handle,
        displayName: existing.display_name,
        granteeId: existing.grantee_id,
      },
    });

    res.json({
      ok: true,
      message: 'اشتراک‌گذاری مورد نظر با موفقیت لغو و حذف شد.',
      audit,
    });
  } catch (err) {
    res.status(500).json({
      error: err instanceof Error ? err.message : 'خطا در لغو اشتراک‌گذاری',
    });
  }
});

async function findDongAccessRows(
  admin: AdminClient,
  eventId: string,
  userId?: string
): Promise<{ rows: Array<Record<string, unknown>>; eventColumn: 'event_id' | 'dong_event_id'; error: { message?: string } | null }> {
  const attempts: Array<'event_id' | 'dong_event_id'> = ['event_id', 'dong_event_id'];
  let lastError: { message?: string } | null = null;
  for (const eventColumn of attempts) {
    let query = admin
      .from('dong_event_access')
      .select('*')
      .eq(eventColumn, eventId);
    if (userId) query = query.eq('user_id', userId);
    const result = await query;
    if (!result.error) {
      return {
        rows: Array.isArray(result.data) ? (result.data as Array<Record<string, unknown>>) : [],
        eventColumn,
        error: null,
      };
    }
    lastError = result.error;
    if (isMissingTableOnlyError(result.error)) {
      return { rows: [], eventColumn, error: result.error };
    }
  }
  return { rows: [], eventColumn: 'event_id', error: lastError };
}

async function revokeDongShare(req: Request, res: Response) {
  const eventParsed = uuidParamSchema.safeParse(req.params.eventId || req.params.id);
  const userFromParams = req.params.userId
    ? uuidParamSchema.safeParse(req.params.userId)
    : null;
  const bodyParsed = dongRevokeSchema.safeParse(req.body);
  if (!eventParsed.success) {
    res.status(400).json({ error: 'شناسه رویداد دونگ نامعتبر است.' });
    return;
  }
  if (userFromParams && !userFromParams.success) {
    res.status(400).json({ error: 'شناسه گیرنده نامعتبر است.' });
    return;
  }
  if (!bodyParsed.success) {
    res.status(400).json({ error: bodyParsed.error.issues[0]?.message });
    return;
  }

  const eventId = eventParsed.data;
  const requestedUserId = userFromParams?.success ? userFromParams.data : bodyParsed.data.userId;
  const { reason } = bodyParsed.data;

  try {
    const admin = getAdminClient();
    const eventRes = await selectRowsWithFallback(admin, 'dong_events', DONG_EVENT_COLUMN_SETS, (query) =>
      query.eq('id', eventId)
    );
    const event = eventRes.data?.[0];
    if (eventRes.error || !event) {
      res.status(404).json({ error: 'رویداد دونگ مورد نظر یافت نشد.' });
      return;
    }

    const accessLookup = await findDongAccessRows(admin, eventId, requestedUserId);
    if (accessLookup.error) {
      res.status(500).json({ error: `خواندن اشتراک دونگ ناموفق بود: ${accessLookup.error.message}` });
      return;
    }

    const ownerId = typeof event.owner_id === 'string' ? event.owner_id : null;
    const candidateRows = accessLookup.rows.filter((row) => {
      const uid = typeof row.user_id === 'string' ? row.user_id : '';
      return uid && uid !== ownerId;
    });

    if (candidateRows.length === 0) {
      res.status(404).json({ error: 'رکورد اشتراک دونگ مورد نظر یافت نشد.' });
      return;
    }
    if (!requestedUserId && candidateRows.length > 1) {
      res.status(400).json({ error: 'برای لغو اشتراک دونگ باید گیرنده مشخص شود.' });
      return;
    }

    const target = requestedUserId
      ? candidateRows.find((row) => row.user_id === requestedUserId)
      : candidateRows[0];
    if (!target || typeof target.user_id !== 'string') {
      res.status(404).json({ error: 'رکورد اشتراک دونگ مورد نظر یافت نشد.' });
      return;
    }

    const { error: delErr } = await admin
      .from('dong_event_access')
      .delete()
      .eq(accessLookup.eventColumn, eventId)
      .eq('user_id', target.user_id);
    if (delErr) {
      res.status(500).json({ error: `لغو اشتراک دونگ ناموفق بود: ${delErr.message}` });
      return;
    }

    const audit = await writeAuditLog({
      adminEmail: req.admin!.email,
      action: 'revoke_dong_event_access',
      targetUserId: ownerId,
      details: {
        reason,
        eventId,
        userId: target.user_id,
        title: dongEventTitle(event),
        handle: typeof target.handle === 'string' ? target.handle : null,
        displayName: typeof target.display_name === 'string' ? target.display_name : null,
      },
    });

    res.json({
      ok: true,
      message: 'اشتراک رویداد دونگ با موفقیت لغو شد.',
      audit,
    });
  } catch (err) {
    res.status(500).json({
      error: err instanceof Error ? err.message : 'خطا در لغو اشتراک دونگ',
    });
  }
}

router.delete('/sharing/dong/:eventId', (req, res) => {
  void revokeDongShare(req, res);
});
router.delete('/sharing/dong/:eventId/:userId', (req, res) => {
  void revokeDongShare(req, res);
});
router.delete('/sharing/dong-access/:eventId/:userId', (req, res) => {
  void revokeDongShare(req, res);
});

// ---------------------------------------------------------------------------
// 6. Admin Audit Logs + User Activity
// ---------------------------------------------------------------------------
router.get('/audit/user-activity', async (req, res) => {
  const parsed = userActivityQuerySchema.safeParse(req.query);
  if (!parsed.success) {
    res.status(400).json({ error: 'پارامترهای فیلتر اقدامات کاربران نامعتبر است.' });
    return;
  }

  try {
    const fresh = wantsFreshData(req.query as Record<string, unknown>, req.headers['cache-control']);
    const result = await buildUserActivityTimeline({
      ...parsed.data,
      fresh,
    });
    res.json(result);
  } catch (err) {
    res.status(500).json({
      error: err instanceof Error ? err.message : 'خطا در دریافت اقدامات کاربران',
    });
  }
});

router.get('/audit-logs', async (req, res) => {
  const parsed = auditQuerySchema.safeParse(req.query);
  if (!parsed.success) {
    res.status(400).json({ error: 'پارامترهای فیلتر گزارش نامعتبر است.' });
    return;
  }

  const { action, targetUserId, adminEmail, from, to, page, limit } = parsed.data;

  try {
    const admin = getAdminClient();
    let query = admin
      .from('admin_audit_logs')
      .select('id, admin_email, action, target_user_id, details, created_at', { count: 'exact' })
      .order('created_at', { ascending: false });

    if (action && action !== 'all') {
      query = query.eq('action', action);
    }
    if (targetUserId) {
      const uuidCheck = z.string().uuid().safeParse(targetUserId);
      if (!uuidCheck.success) {
        res.json({
          items: [],
          pagination: { page: 1, limit, total: 0, totalPages: 1 },
          tableMissing: false,
        });
        return;
      }
      query = query.eq('target_user_id', uuidCheck.data);
    }
    if (adminEmail) {
      query = query.ilike('admin_email', `%${adminEmail}%`);
    }
    if (from) {
      const fromDt = new Date(from);
      if (Number.isFinite(fromDt.getTime())) {
        query = query.gte('created_at', fromDt.toISOString());
      }
    }
    if (to) {
      const toDt = new Date(to);
      if (Number.isFinite(toDt.getTime())) {
        toDt.setHours(23, 59, 59, 999);
        query = query.lte('created_at', toDt.toISOString());
      }
    }

    const start = (page - 1) * limit;
    const { data, error, count } = await query.range(start, start + limit - 1);

    if (error) {
      if (isTableMissingError(error)) {
        res.json({
          items: [],
          pagination: { page: 1, limit, total: 0, totalPages: 1 },
          tableMissing: true,
          message:
            'جدول public.admin_audit_logs هنوز ایجاد نشده است. لطفاً فایل supabase/migrations/20260101000000_create_admin_audit_logs.sql را در SQL Editor پروژه Supabase اجرا کنید.',
        });
        return;
      }
      res.status(500).json({ error: `خطا در خواندن گزارش اقدامات: ${error.message}` });
      return;
    }

    const total = count ?? 0;
    res.json({
      items: data || [],
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / limit)),
      },
      tableMissing: false,
    });
  } catch (err) {
    res.status(500).json({
      error: err instanceof Error ? err.message : 'خطا در دریافت تاریخچه اقدامات',
    });
  }
});

// ---------------------------------------------------------------------------
// 7. System Health & Connection Status (Read-Only, Zero Secret Leakage)
// ---------------------------------------------------------------------------
router.get('/system-health', async (_req, res) => {
  const cfg = getConfigStatus();
  const checkedAt = new Date().toISOString();

  const tables = [
    'profiles',
    'snapshots',
    'snapshot_history',
    'shared_assets',
    'dong_events',
    'dong_event_access',
    'admin_audit_logs',
    'admin_settings',
    'account_deletion_tokens',
  ] as const;

  let authOk = false;
  let authError: string | null = null;
  let authUserCount: number | null = null;

  const tableStatuses: Array<{
    name: string;
    exists: boolean;
    accessible: boolean;
    rowCount: number | null;
    error: string | null;
  }> = [];

  if (cfg.supabaseConfigured) {
    try {
      const admin = getAdminClient();
      const { data, error } = await admin.auth.admin.listUsers({ page: 1, perPage: 1 });
      if (error) {
        authError = error.message;
      } else {
        authOk = true;
        authUserCount = typeof data?.total === 'number' ? data.total : null;
      }

      const checks = await Promise.all(
        tables.map(async (tableName) => {
          const r = await admin.from(tableName).select('*', { count: 'exact', head: true });
          if (r.error) {
            const missing = isTableMissingError(r.error);
            return {
              name: tableName,
              exists: !missing,
              accessible: false,
              rowCount: null,
              error: missing ? 'جدول در دیتابیس یافت نشد' : r.error.message,
            };
          }
          return {
            name: tableName,
            exists: true,
            accessible: true,
            rowCount: r.count ?? 0,
            error: null,
          };
        })
      );
      tableStatuses.push(...checks);
    } catch (err) {
      authError = err instanceof Error ? err.message : 'خطای نامشخص در اتصال';
    }
  } else {
    authError = 'متغیرهای اتصال Supabase روی سرور تنظیم نشده‌اند.';
  }

  res.json({
    checkedAt,
    environment: {
      supabaseConfigured: cfg.supabaseConfigured,
      missingSupabaseVars: cfg.missingVars,
      smtpConfigured: cfg.smtpConfigured,
      missingSmtpVars: cfg.missingSmtpVars,
      allowedEmailsCount: cfg.allowedEmailsCount,
    },
    auth: {
      connected: authOk,
      userCount: authUserCount,
      error: authError,
    },
    tables: tableStatuses,
  });
});

export default router;
