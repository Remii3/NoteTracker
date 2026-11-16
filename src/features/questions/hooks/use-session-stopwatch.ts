import { useCallback, useEffect, useRef, useState } from "react";
import type { StudySession } from "../model/types";

export function formatSessionTime(seconds: number) {
  const total = Math.max(0, Math.floor(seconds));
  const minutes = Math.floor(total / 60);
  const remainder = String(total % 60).padStart(2, "0");
  return minutes < 60
    ? `${String(minutes).padStart(2, "0")}:${remainder}`
    : `${Math.floor(minutes / 60)}:${String(minutes % 60).padStart(2, "0")}:${remainder}`;
}

// Session IDs identify a single user's session. Keep per-item checkpoints so a
// saved answer and a restored browser checkpoint never count the same time twice.
export function useSessionStopwatch(
  session: StudySession,
  itemId: string,
  running: boolean,
) {
  const key = `study-stopwatch:${session.id}:${session.startedAt}`;
  const [initial] = useState(() => {
    let stored: Record<string, number> = {};
    try {
      const value: unknown = JSON.parse(localStorage.getItem(key) ?? "{}");
      if (value && typeof value === "object" && !Array.isArray(value))
        stored = value as Record<string, number>;
    } catch {
      /* Storage may be unavailable. Timing still works in memory. */
    }
    return Object.fromEntries(
      session.items.map((item) => [
        item.id,
        Math.max(
          item.activeDurationSeconds,
          typeof stored[item.id] === "number" &&
            Number.isFinite(stored[item.id])
            ? Math.max(0, stored[item.id])
            : 0,
        ),
      ]),
    );
  });
  const clock = useRef({
    durations: initial,
    itemId,
    startedAt: null as number | null,
  });
  const [seconds, setSeconds] = useState(() =>
    Object.values(initial).reduce((sum, value) => sum + value, 0),
  );

  const checkpoint = useCallback(() => {
    const state = clock.current;
    const now = performance.now();
    if (state.startedAt !== null) {
      state.durations[state.itemId] =
        (state.durations[state.itemId] ?? 0) +
        Math.max(0, now - state.startedAt) / 1000;
      state.startedAt = now;
    }
    try {
      localStorage.setItem(key, JSON.stringify(state.durations));
    } catch {
      /* Best effort. */
    }
    return Object.values(state.durations).reduce(
      (sum, value) => sum + value,
      0,
    );
  }, [key]);

  useEffect(() => {
    const state = clock.current;
    state.itemId = itemId;
    const update = () => {
      const total = checkpoint();
      state.startedAt =
        running && document.visibilityState === "visible"
          ? performance.now()
          : null;
      setSeconds(total);
    };
    update();
    const interval = window.setInterval(update, 1000);
    const pause = () => {
      checkpoint();
      state.startedAt = null;
    };
    document.addEventListener("visibilitychange", update);
    window.addEventListener("pagehide", pause);
    window.addEventListener("pageshow", update);
    return () => {
      checkpoint();
      state.startedAt = null;
      window.clearInterval(interval);
      document.removeEventListener("visibilitychange", update);
      window.removeEventListener("pagehide", pause);
      window.removeEventListener("pageshow", update);
    };
  }, [checkpoint, itemId, running]);

  return {
    seconds,
    itemSeconds: () => {
      checkpoint();
      return Math.max(1, Math.round(clock.current.durations[itemId] ?? 0));
    },
  };
}
