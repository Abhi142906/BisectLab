interface CacheEntry<T> {
  value: T;
  expiresAt: number;
  cachedAt: number;
}

const CACHE_PREFIX = 'bisectlab_cache_v1:';
const memoryStore = new Map<string, CacheEntry<unknown>>();

function hasLocalStorage(): boolean {
  try {
    return typeof window !== 'undefined' && typeof window.localStorage !== 'undefined';
  } catch {
    return false;
  }
}

export function getCachedValue<T>(key: string): { hit: boolean; value: T | null } {
  const fullKey = `${CACHE_PREFIX}${key}`;
  const now = Date.now();

  const memEntry = memoryStore.get(fullKey) as CacheEntry<T> | undefined;
  if (memEntry) {
    if (memEntry.expiresAt > now) {
      return { hit: true, value: memEntry.value };
    }
    memoryStore.delete(fullKey);
  }

  if (hasLocalStorage()) {
    try {
      const raw = window.localStorage.getItem(fullKey);
      if (raw) {
        const parsed = JSON.parse(raw) as CacheEntry<T>;
        if (parsed && typeof parsed.expiresAt === 'number' && parsed.expiresAt > now) {
          memoryStore.set(fullKey, parsed);
          return { hit: true, value: parsed.value };
        }
        window.localStorage.removeItem(fullKey);
      }
    } catch {
      // Ignore storage read errors in restricted iframes
    }
  }

  return { hit: false, value: null };
}

export function setCachedValue<T>(key: string, value: T, ttlMs: number): void {
  const fullKey = `${CACHE_PREFIX}${key}`;
  const now = Date.now();
  const entry: CacheEntry<T> = {
    value,
    cachedAt: now,
    expiresAt: now + ttlMs,
  };

  memoryStore.set(fullKey, entry);

  if (hasLocalStorage()) {
    try {
      window.localStorage.setItem(fullKey, JSON.stringify(entry));
    } catch {
      // Ignore quota errors in restricted browsers
    }
  }
}

export function clearLocalCache(): void {
  memoryStore.clear();
  if (hasLocalStorage()) {
    try {
      const keysToDelete: string[] = [];
      for (let i = 0; i < window.localStorage.length; i += 1) {
        const key = window.localStorage.key(i);
        if (key && key.startsWith(CACHE_PREFIX)) {
          keysToDelete.push(key);
        }
      }
      keysToDelete.forEach((k) => window.localStorage.removeItem(k));
    } catch {
      // Ignore storage errors
    }
  }
}

export function buildTutorCacheKey(
  problemId: string,
  action: string,
  input: string,
  stateKey: string,
): string {
  const normalized = input.trim().toLowerCase().replace(/\s+/g, ' ');
  return `tutor:${problemId}:${action}:${stateKey}:${normalized}`;
}
