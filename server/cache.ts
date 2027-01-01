interface CacheEntry<T> {
  value: T;
  expiresAt: number;
}

const DEFAULT_TTL_MS = 50_000;
const MAX_ENTRIES = 200;

const store = new Map<string, CacheEntry<unknown>>();

function pruneExpired(now = Date.now()): void {
  for (const [key, entry] of store) {
    if (entry.expiresAt <= now) store.delete(key);
  }
}

function evictIfNeeded(): void {
  if (store.size < MAX_ENTRIES) return;
  pruneExpired();
  while (store.size >= MAX_ENTRIES) {
    const oldest = store.keys().next().value;
    if (!oldest) break;
    store.delete(oldest);
  }
}

export function cacheGet<T>(key: string): T | undefined {
  const entry = store.get(key);
  if (!entry) return undefined;
  if (entry.expiresAt <= Date.now()) {
    store.delete(key);
    return undefined;
  }
  // Refresh insertion order for simple LRU behaviour.
  store.delete(key);
  store.set(key, entry);
  return entry.value as T;
}

export function cacheSet<T>(key: string, value: T, ttlMs = DEFAULT_TTL_MS): void {
  evictIfNeeded();
  store.set(key, { value, expiresAt: Date.now() + ttlMs });
}

export function cacheInvalidate(prefix?: string): void {
  if (!prefix) {
    store.clear();
    return;
  }
  for (const key of store.keys()) {
    if (key === prefix || key.startsWith(prefix)) store.delete(key);
  }
}

export function invalidateAdminReadCache(): void {
  cacheInvalidate();
}

export function cacheStats(): { size: number; maxEntries: number; ttlMs: number } {
  pruneExpired();
  return { size: store.size, maxEntries: MAX_ENTRIES, ttlMs: DEFAULT_TTL_MS };
}

export function wantsFreshData(query: Record<string, unknown>, cacheControl?: string | string[]): boolean {
  const fresh = query.fresh;
  if (fresh === '1' || fresh === 'true') return true;
  const header = Array.isArray(cacheControl) ? cacheControl.join(',') : cacheControl || '';
  return /\bno-cache\b|\bno-store\b/i.test(header);
}

export function buildCacheKey(route: string, query: Record<string, unknown>): string {
  const params = Object.entries(query)
    .filter(([key]) => key !== 'fresh')
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([key, value]) => `${key}=${Array.isArray(value) ? value.join(',') : String(value ?? '')}`)
    .join('&');
  return params ? `${route}?${params}` : route;
}

export const ADMIN_CACHE_TTL_MS = DEFAULT_TTL_MS;
