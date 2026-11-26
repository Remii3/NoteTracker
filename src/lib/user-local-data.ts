import { removeDraftsByPrefix, supportsDraftStorage } from "./draft-storage";

export function clearDeletedUserLocalData(userId: string) {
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
