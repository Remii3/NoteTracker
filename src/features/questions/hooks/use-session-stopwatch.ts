import { useCallback, useEffect, useRef, useState } from "react";
import type { StudyProgress, StudySession } from "../model/types";
export { formatSessionTime } from "../model/study-labels";

type SaveProgress = (
  sessionId: string,
  progress: StudyProgress[],
) => Promise<void>;

export function useSessionStopwatch(
  session: StudySession,
  itemId: string,
  running: boolean,
  saveProgress: SaveProgress,
  revealed = false,
) {
  const [initial] = useState(
    () =>
      new Map(
        session.items.map((item) => [
          item.id,
          {
            id: item.id,
            activeDurationMs: Math.max(
              item.activeDurationMs ?? 0,
              item.activeDurationSeconds * 1000,
            ),
            questionElapsedMs: item.questionElapsedMs ?? 0,
            answerRevealed: item.answerRevealed ?? false,
          },
        ]),
      ),
  );
  const clock = useRef({
    items: initial,
    itemId,
    startedAt: null as number | null,
    questionRunning: false,
    dirty: new Set<string>(),
  });
  const [snapshot, setSnapshot] = useState({
    seconds:
      [...initial.values()].reduce(
        (sum, item) => sum + item.activeDurationMs,
        0,
      ) / 1000,
    questionSeconds: (initial.get(itemId)?.questionElapsedMs ?? 0) / 1000,
  });
  const [syncFailed, setSyncFailed] = useState(false);
  const inFlight = useRef<Promise<void> | null>(null);

  const checkpoint = useCallback(() => {
    const state = clock.current;
    const item = state.items.get(state.itemId);
    const now = performance.now();
    if (item && state.startedAt !== null) {
      const delta = Math.max(0, now - state.startedAt);
      item.activeDurationMs += delta;
      if (state.questionRunning) item.questionElapsedMs += delta;
      if (delta > 0) state.dirty.add(item.id);
      state.startedAt = now;
    }
    return {
      seconds:
        [...state.items.values()].reduce(
          (sum, item) => sum + item.activeDurationMs,
          0,
        ) / 1000,
      questionSeconds:
        (state.items.get(state.itemId)?.questionElapsedMs ?? 0) / 1000,
    };
  }, []);

  const flush = useCallback(async () => {
    checkpoint();
    // Serialize saves. A snapshot acknowledged by the server can be discarded
    // only if it has not changed while that request was in flight.
    while (inFlight.current) await inFlight.current;
    if (clock.current.dirty.size) {
      const state = clock.current;
      const entries = [...state.dirty].map((id) => {
        const item = state.items.get(id)!;
        return {
          ...item,
          activeDurationMs: Math.floor(item.activeDurationMs),
          questionElapsedMs: Math.floor(item.questionElapsedMs),
        };
      });
      const task = saveProgress(session.id, entries)
        .then(() => {
          for (const saved of entries) {
            const current = state.items.get(saved.id)!;
            if (
              Math.floor(current.activeDurationMs) === saved.activeDurationMs &&
              Math.floor(current.questionElapsedMs) ===
                saved.questionElapsedMs &&
              current.answerRevealed === saved.answerRevealed
            )
              state.dirty.delete(saved.id);
          }
          setSyncFailed(false);
        })
        .catch((error: unknown) => {
          setSyncFailed(true);
          throw error;
        });
      inFlight.current = task;
      try {
        await task;
      } finally {
        inFlight.current = null;
      }
    }
  }, [checkpoint, saveProgress, session.id]);

  useEffect(() => {
    const state = clock.current;
    state.itemId = itemId;
    const item = state.items.get(itemId);
    if (
      item &&
      revealed &&
      session.mode === "flashcards" &&
      !item.answerRevealed
    ) {
      item.answerRevealed = true;
      state.dirty.add(itemId);
    }
    state.questionRunning = !revealed;
    const update = () => {
      setSnapshot(checkpoint());
      state.startedAt =
        running && document.visibilityState === "visible"
          ? performance.now()
          : null;
    };
    const persist = () => {
      void flush().catch(() => {});
    };
    const visibility = () => {
      update();
      persist();
    };
    const pause = () => {
      checkpoint();
      state.startedAt = null;
      persist();
    };
    update();
    const tick = window.setInterval(update, 250);
    const autosave = window.setInterval(persist, 5000);
    document.addEventListener("visibilitychange", visibility);
    window.addEventListener("pagehide", pause);
    window.addEventListener("pageshow", update);
    window.addEventListener("online", persist);
    return () => {
      checkpoint();
      state.startedAt = null;
      persist();
      window.clearInterval(tick);
      window.clearInterval(autosave);
      document.removeEventListener("visibilitychange", visibility);
      window.removeEventListener("pagehide", pause);
      window.removeEventListener("pageshow", update);
      window.removeEventListener("online", persist);
    };
  }, [checkpoint, flush, itemId, running, revealed, session.mode]);

  return {
    ...snapshot,
    syncFailed,
    flush,
    itemSeconds: () => {
      checkpoint();
      return Math.floor(
        (clock.current.items.get(itemId)?.activeDurationMs ?? 0) / 1000,
      );
    },
  };
}
