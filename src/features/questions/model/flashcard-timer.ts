export function parseTimerSeconds(value: string): number | null {
  const seconds = Number(value);
  return value.trim() && Number.isFinite(seconds) && seconds > 0
    ? seconds
    : null;
}

export type Countdown = { remaining: number; startedAt: number | null };

export function createCountdown(seconds: number, now: number): Countdown {
  return { remaining: seconds, startedAt: now };
}

export function updateCountdown(
  countdown: Countdown,
  now: number,
  running: boolean,
): Countdown {
  const elapsed =
    countdown.startedAt === null
      ? 0
      : Math.max(0, now - countdown.startedAt) / 1000;
  const remaining = Math.max(0, countdown.remaining - elapsed);
  return { remaining, startedAt: running && remaining > 0 ? now : null };
}

const storageKey = (sessionId: string) => `flashcard-timer:${sessionId}`;

export function saveFlashcardTimer(sessionId: string, seconds: number) {
  try {
    sessionStorage.setItem(storageKey(sessionId), String(seconds));
    return true;
  } catch {
    return false;
  }
}

export function loadFlashcardTimer(sessionId: string): number | null {
  try {
    return parseTimerSeconds(
      sessionStorage.getItem(storageKey(sessionId)) ?? "",
    );
  } catch {
    return null;
  }
}
