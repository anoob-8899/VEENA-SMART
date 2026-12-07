/**
 * Lightweight, bounded, role-aware in-memory TTL cache for read-heavy
 * dashboard aggregates. Automatically expires and supports explicit
 * prefix-based invalidation after mutations so stale operational data
 * is never served after writes.
 */

interface CacheEntry<T> {
  value: T;
  expiresAt: number;
  cachedAt: number;
}

const MAX_CACHE_ENTRIES = 200;
const store = new Map<string, CacheEntry<unknown>>();

function pruneIfNeeded(now: number): void {
  if (store.size < MAX_CACHE_ENTRIES) return;
  for (const [k, entry] of store) {
    if (entry.expiresAt <= now) {
      store.delete(k);
    }
  }
  while (store.size >= MAX_CACHE_ENTRIES) {
    const oldest = store.keys().next().value;
    if (!oldest) break;
    store.delete(oldest);
  }
}

export function getCachedValue<T>(key: string): { value: T; cachedAt: number } | null {
  const now = Date.now();
  const entry = store.get(key);
  if (!entry) return null;
  if (entry.expiresAt <= now) {
    store.delete(key);
    return null;
  }
  return { value: entry.value as T, cachedAt: entry.cachedAt };
}

export function setCachedValue<T>(key: string, value: T, ttlMs: number): void {
  const now = Date.now();
  pruneIfNeeded(now);
  store.set(key, {
    value,
    cachedAt: now,
    expiresAt: now + ttlMs,
  });
}

export function invalidateCachePrefix(prefix: string): void {
  for (const key of store.keys()) {
    if (key.startsWith(prefix)) {
      store.delete(key);
    }
  }
}

export function invalidateAdminOverviewCache(): void {
  invalidateCachePrefix("admin:overview:");
}
