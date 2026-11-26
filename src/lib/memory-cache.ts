import { removeDraftsByPrefix, supportsDraftStorage } from "./draft-storage";

const entries = new Map<string, unknown>();

export function readMemoryCache<T>(key: string): T | undefined {
  return entries.get(key) as T | undefined;
}

export function writeMemoryCache<T>(key: string, value: T) {
  entries.set(key, value);
}

export function clearMemoryCacheByPrefix(prefix: string) {
  for (const key of entries.keys()) {
    if (key.startsWith(prefix)) entries.delete(key);
  }
}

export function clearUserMemoryCache(userId: string) {
  clearMemoryCacheByPrefix(`notes:${userId}:`);
}

export function clearDeletedUserLocalData(userId: string) {
  clearUserMemoryCache(userId);
  if (typeof window === "undefined") return;

  if (supportsDraftStorage())
    void removeDraftsByPrefix(`notetracker:drafts:v3:${userId}:`).catch(
      () => undefined,
    );

  try {
    // Remove history left by versions that stored visits on this device.
    window.localStorage.removeItem(`recent-modules:${userId}`);
  } catch {
    // Local storage may be unavailable.
  }
  try {
    const draftPrefixes = [
      `notetracker:drafts:v3-fallback:${userId}:`,
      `notetracker:drafts:v2:${userId}:`,
    ];
    for (let index = window.sessionStorage.length - 1; index >= 0; index--) {
      const key = window.sessionStorage.key(index);
      if (key && draftPrefixes.some((prefix) => key.startsWith(prefix)))
        window.sessionStorage.removeItem(key);
    }
  } catch {
    // Dane lokalne są tylko pamięcią podręczną aplikacji.
  }
}
