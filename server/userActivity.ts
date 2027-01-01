import type { User } from '@supabase/supabase-js';
import { getAdminClient, isTableMissingError, listAllAuthUsers } from './supabase.ts';

export type UserActivitySource = 'auth_user' | 'auth_audit' | 'snapshot' | 'snapshot_history';

export interface UserActivityItem {
  id: string;
  action: string;
  occurredAt: string;
  userId: string | null;
  email: string | null;
  displayName: string | null;
  source: UserActivitySource;
}

export interface UserActivityQuery {
  search: string;
  action: string;
  from: string;
  to: string;
  page: number;
  limit: number;
  fresh: boolean;
}

interface ProfileLite {
  handle: string | null;
  displayName: string | null;
  email: string | null;
}

const ACTION_GROUPS: Record<string, string[]> = {
  recovery: ['recovery_requested', 'user_recovery_requested', 'user_modified_password', 'password_changed'],
  login: ['last_sign_in', 'login', 'logout', 'token_refreshed', 'token_revoked'],
  signup: ['signup', 'user_signedup'],
  email: [
    'confirmation_requested',
    'email_confirmed',
    'email_change_requested',
    'user_confirmation_requested',
  ],
  sync: ['snapshot_sync', 'snapshot_history'],
};

function pushEvent(
  items: UserActivityItem[],
  event: Omit<UserActivityItem, 'id'> & { id?: string }
): void {
  if (!event.occurredAt) return;
  const ts = new Date(event.occurredAt);
  if (!Number.isFinite(ts.getTime())) return;
  items.push({
    id: event.id || `${event.source}:${event.action}:${event.userId || 'none'}:${event.occurredAt}`,
    action: event.action,
    occurredAt: ts.toISOString(),
    userId: event.userId,
    email: event.email,
    displayName: event.displayName,
    source: event.source,
  });
}

function mapAuthAuditAction(raw: string): string {
  const action = raw.trim().toLowerCase();
  if (action === 'user_signedup' || action === 'signup') return 'signup';
  if (action === 'user_recovery_requested') return 'recovery_requested';
  if (action === 'user_modified' || action === 'user_updated') return 'user_updated';
  if (action.includes('password')) return 'password_changed';
  if (action === 'token_refreshed') return 'token_refreshed';
  if (action === 'user_confirmation_requested') return 'confirmation_requested';
  return action || 'unknown';
}

function matchesActionFilter(action: string, filter: string): boolean {
  if (!filter || filter === 'all') return true;
  const group = ACTION_GROUPS[filter];
  if (group) return group.includes(action);
  return action === filter;
}

function inDateRange(iso: string, from: string, to: string): boolean {
  const ts = new Date(iso).getTime();
  if (from) {
    const fromTs = new Date(from).getTime();
    if (Number.isFinite(fromTs) && ts < fromTs) return false;
  }
  if (to) {
    const toDate = new Date(to);
    if (Number.isFinite(toDate.getTime())) {
      toDate.setHours(23, 59, 59, 999);
      if (ts > toDate.getTime()) return false;
    }
  }
  return true;
}

async function loadProfiles(): Promise<Map<string, ProfileLite>> {
  const map = new Map<string, ProfileLite>();
  try {
    const admin = getAdminClient();
    const { data, error } = await admin.from('profiles').select('user_id, handle, display_name, email');
    if (error || !Array.isArray(data)) return map;
    for (const row of data as Array<Record<string, unknown>>) {
      const userId = typeof row.user_id === 'string' ? row.user_id : '';
      if (!userId) continue;
      map.set(userId, {
        handle: typeof row.handle === 'string' ? row.handle : null,
        displayName: typeof row.display_name === 'string' ? row.display_name : null,
        email: typeof row.email === 'string' ? row.email : null,
      });
    }
  } catch {
    // Profiles are optional enrichment.
  }
  return map;
}

async function fetchAuthAuditLogs(limit: number): Promise<{
  rows: Array<Record<string, unknown>>;
  available: boolean;
}> {
  try {
    const admin = getAdminClient();
    const { data, error } = await admin.rpc('admin_get_auth_audit_logs', { p_limit: limit });
    if (error || !Array.isArray(data)) {
      return { rows: [], available: false };
    }
    return { rows: data as Array<Record<string, unknown>>, available: true };
  } catch {
    return { rows: [], available: false };
  }
}

function userLabel(user: User, profile?: ProfileLite): { email: string | null; displayName: string | null } {
  return {
    email: user.email || profile?.email || null,
    displayName: profile?.displayName || profile?.handle || null,
  };
}

export async function buildUserActivityTimeline(query: UserActivityQuery): Promise<{
  items: UserActivityItem[];
  pagination: { page: number; limit: number; total: number; totalPages: number };
  warnings: string[];
  authAuditAvailable: boolean;
}> {
  const warnings: string[] = [];
  const items: UserActivityItem[] = [];
  const [users, profiles, snapshotsRes, historyRes, authAudit] = await Promise.all([
    listAllAuthUsers(50, query.fresh),
    loadProfiles(),
    getAdminClient().from('snapshots').select('user_id, updated_at'),
    getAdminClient()
      .from('snapshot_history')
      .select('id, user_id, saved_at, updated_at')
      .order('saved_at', { ascending: false })
      .limit(500),
    fetchAuthAuditLogs(500),
  ]);

  const usersById = new Map(users.map((user) => [user.id, user]));

  for (const user of users) {
    const profile = profiles.get(user.id);
    const labels = userLabel(user, profile);
    pushEvent(items, {
      action: 'signup',
      occurredAt: user.created_at,
      userId: user.id,
      ...labels,
      source: 'auth_user',
    });
    if (user.recovery_sent_at) {
      pushEvent(items, {
        action: 'recovery_requested',
        occurredAt: user.recovery_sent_at,
        userId: user.id,
        ...labels,
        source: 'auth_user',
      });
    }
    if (user.confirmation_sent_at) {
      pushEvent(items, {
        action: 'confirmation_requested',
        occurredAt: user.confirmation_sent_at,
        userId: user.id,
        ...labels,
        source: 'auth_user',
      });
    }
    if (user.email_confirmed_at) {
      pushEvent(items, {
        action: 'email_confirmed',
        occurredAt: user.email_confirmed_at,
        userId: user.id,
        ...labels,
        source: 'auth_user',
      });
    }
    if (user.email_change_sent_at) {
      pushEvent(items, {
        action: 'email_change_requested',
        occurredAt: user.email_change_sent_at,
        userId: user.id,
        ...labels,
        source: 'auth_user',
      });
    }
    if (user.last_sign_in_at) {
      pushEvent(items, {
        action: 'last_sign_in',
        occurredAt: user.last_sign_in_at,
        userId: user.id,
        ...labels,
        source: 'auth_user',
      });
    }
  }

  if (snapshotsRes.error) {
    warnings.push(
      isTableMissingError(snapshotsRes.error)
        ? 'جدول public.snapshots یافت نشد.'
        : `خطا در خواندن snapshots: ${snapshotsRes.error.message}`
    );
  } else if (Array.isArray(snapshotsRes.data)) {
    for (const row of snapshotsRes.data as Array<Record<string, unknown>>) {
      const userId = typeof row.user_id === 'string' ? row.user_id : null;
      const occurredAt = typeof row.updated_at === 'string' ? row.updated_at : '';
      const user = userId ? usersById.get(userId) : undefined;
      const profile = userId ? profiles.get(userId) : undefined;
      pushEvent(items, {
        action: 'snapshot_sync',
        occurredAt,
        userId,
        email: user?.email || profile?.email || null,
        displayName: profile?.displayName || profile?.handle || null,
        source: 'snapshot',
      });
    }
  }

  if (historyRes.error) {
    if (!isTableMissingError(historyRes.error)) {
      warnings.push(`خطا در خواندن snapshot_history: ${historyRes.error.message}`);
    }
  } else if (Array.isArray(historyRes.data)) {
    for (const row of historyRes.data as Array<Record<string, unknown>>) {
      const userId = typeof row.user_id === 'string' ? row.user_id : null;
      const occurredAt =
        (typeof row.saved_at === 'string' && row.saved_at) ||
        (typeof row.updated_at === 'string' && row.updated_at) ||
        '';
      const user = userId ? usersById.get(userId) : undefined;
      const profile = userId ? profiles.get(userId) : undefined;
      pushEvent(items, {
        id: `snapshot_history:${String(row.id || occurredAt)}`,
        action: 'snapshot_history',
        occurredAt,
        userId,
        email: user?.email || profile?.email || null,
        displayName: profile?.displayName || profile?.handle || null,
        source: 'snapshot_history',
      });
    }
  }

  if (authAudit.available) {
    for (const row of authAudit.rows) {
      const rawAction = typeof row.action === 'string' ? row.action : 'unknown';
      const action = mapAuthAuditAction(rawAction);
      const userId = typeof row.user_id === 'string' ? row.user_id : null;
      const occurredAt = typeof row.created_at === 'string' ? row.created_at : '';
      const user = userId ? usersById.get(userId) : undefined;
      const profile = userId ? profiles.get(userId) : undefined;
      const email =
        (typeof row.email === 'string' && row.email) || user?.email || profile?.email || null;
      const duplicate = items.some((item) => {
        if (item.userId !== userId) return false;
        const sameGroup =
          item.action === action ||
          (ACTION_GROUPS.login.includes(item.action) && ACTION_GROUPS.login.includes(action)) ||
          (ACTION_GROUPS.signup.includes(item.action) && ACTION_GROUPS.signup.includes(action)) ||
          (ACTION_GROUPS.recovery.includes(item.action) && ACTION_GROUPS.recovery.includes(action)) ||
          (ACTION_GROUPS.email.includes(item.action) && ACTION_GROUPS.email.includes(action));
        if (!sameGroup) return false;
        return Math.abs(new Date(item.occurredAt).getTime() - new Date(occurredAt).getTime()) < 5000;
      });
      if (duplicate) continue;
      pushEvent(items, {
        id: `auth_audit:${String(row.id || occurredAt)}`,
        action,
        occurredAt,
        userId,
        email,
        displayName: profile?.displayName || profile?.handle || null,
        source: 'auth_audit',
      });
    }
  }

  const search = query.search.trim().toLowerCase();
  const filtered = items
    .filter((item) => matchesActionFilter(item.action, query.action))
    .filter((item) => inDateRange(item.occurredAt, query.from, query.to))
    .filter((item) => {
      if (!search) return true;
      return [item.email, item.displayName, item.userId, item.action]
        .filter(Boolean)
        .some((value) => String(value).toLowerCase().includes(search));
    })
    .sort((a, b) => new Date(b.occurredAt).getTime() - new Date(a.occurredAt).getTime());

  const total = filtered.length;
  const totalPages = Math.max(1, Math.ceil(total / query.limit));
  const page = Math.min(query.page, totalPages);
  const start = (page - 1) * query.limit;

  return {
    items: filtered.slice(start, start + query.limit),
    pagination: {
      page,
      limit: query.limit,
      total,
      totalPages,
    },
    warnings,
    authAuditAvailable: authAudit.available,
  };
}
