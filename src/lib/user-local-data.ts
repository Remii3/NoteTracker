import { removeDraftsByPrefix, supportsDraftStorage } from "./draft-storage";

export async function clearDeletedUserLocalData(userId: string) {
  if (typeof window === "undefined") return;
  // Attempt every storage independently and wait for all operations, including
  // failed ones, before reporting whether cleanup succeeded.
  const results = await Promise.allSettled([
    (async () => {
      if (supportsDraftStorage())
        await removeDraftsByPrefix(`notetracker:drafts:v3:${userId}:`);
    })(),
    (async () => {
      // Remove history left by versions that stored visits on this device.
      window.localStorage.removeItem(`recent-modules:${userId}`);
    })(),
    (async () => {
      const draftPrefixes = [
        `notetracker:drafts:v3-fallback:${userId}:`,
        `notetracker:drafts:v2:${userId}:`,
      ];
      for (let index = window.sessionStorage.length - 1; index >= 0; index--) {
        const key = window.sessionStorage.key(index);
        if (key && draftPrefixes.some((prefix) => key.startsWith(prefix)))
          window.sessionStorage.removeItem(key);
      }
    })(),
  ]);
  const errors = results.flatMap((result) =>
    result.status === "rejected" ? [result.reason] : [],
  );
  if (errors.length)
    throw new AggregateError(
      errors,
      "Nie udało się usunąć wszystkich lokalnych danych konta.",
    );
}
