const STORAGE_PREFIX = 'hesabyar-admin-swr:';
const DEFAULT_TTL_MS = 45_000;

interface CacheRecord<T> {
  data: T;
  storedAt: number;
}

const memory = new Map<string, CacheRecord<unknown>>();

function storageKey(key: string): string {
  return `${STORAGE_PREFIX}${key}`;
}

export function peekAdminCache<T>(key: string): T | null {
  const mem = memory.get(key);
  if (mem) return mem.data as T;
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.sessionStorage.getItem(storageKey(key));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as CacheRecord<T>;
    if (!parsed || typeof parsed.storedAt !== 'number') return null;
    memory.set(key, parsed);
    return parsed.data;
  } catch {
    return null;
  }
}

export function isAdminCacheStale(key: string, ttlMs = DEFAULT_TTL_MS): boolean {
  const mem = memory.get(key);
  if (mem) return Date.now() - mem.storedAt > ttlMs;
  if (typeof window === 'undefined') return true;
  try {
    const raw = window.sessionStorage.getItem(storageKey(key));
    if (!raw) return true;
    const parsed = JSON.parse(raw) as CacheRecord<unknown>;
    return Date.now() - parsed.storedAt > ttlMs;
  } catch {
    return true;
  }
}

export function writeAdminCache<T>(key: string, data: T): void {
  const record: CacheRecord<T> = { data, storedAt: Date.now() };
  memory.set(key, record);
  if (typeof window === 'undefined') return;
  try {
    window.sessionStorage.setItem(storageKey(key), JSON.stringify(record));
  } catch {
    // Ignore quota / private-mode failures; memory cache still works.
  }
}

export function invalidateAdminClientCache(match?: string | string[]): void {
  const prefixes = match ? (Array.isArray(match) ? match : [match]) : null;
  for (const key of [...memory.keys()]) {
    if (!prefixes || prefixes.some((prefix) => key.includes(prefix))) {
      memory.delete(key);
    }
  }
  if (typeof window === 'undefined') return;
  try {
    const toRemove: string[] = [];
    for (let i = 0; i < window.sessionStorage.length; i += 1) {
      const key = window.sessionStorage.key(i);
      if (!key || !key.startsWith(STORAGE_PREFIX)) continue;
      const bare = key.slice(STORAGE_PREFIX.length);
      if (!prefixes || prefixes.some((prefix) => bare.includes(prefix))) {
        toRemove.push(key);
      }
    }
    for (const key of toRemove) window.sessionStorage.removeItem(key);
  } catch {
    // ignore
  }
}

export function clearAdminClientCache(): void {
  memory.clear();
  if (typeof window === 'undefined') return;
  try {
    const toRemove: string[] = [];
    for (let i = 0; i < window.sessionStorage.length; i += 1) {
      const key = window.sessionStorage.key(i);
      if (key?.startsWith(STORAGE_PREFIX)) toRemove.push(key);
    }
    for (const key of toRemove) window.sessionStorage.removeItem(key);
  } catch {
    // ignore
  }
}

export function withFreshParam(path: string, fresh?: boolean): string {
  if (!fresh) return path;
  return path.includes('?') ? `${path}&fresh=1` : `${path}?fresh=1`;
}
