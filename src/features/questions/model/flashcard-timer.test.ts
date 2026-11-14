import { afterEach, describe, expect, it, vi } from "vitest";
import {
  createCountdown,
  updateCountdown,
  parseTimerSeconds,
  saveFlashcardTimer,
  loadFlashcardTimer,
} from "./flashcard-timer";

afterEach(() => vi.unstubAllGlobals());

describe("flashcard timer", () => {
  it("accepts any finite positive duration including fractions and large values", () => {
    for (const value of ["0.01", "30", "601", "1000000", "1e100"]) {
      expect(parseTimerSeconds(value)).toBe(Number(value));
    }
    for (const value of ["", " ", "0", "-1", "abc", "Infinity", "NaN"]) {
      expect(parseTimerSeconds(value)).toBeNull();
    }
  });

  it("uses elapsed time and stops at zero without advancing a question", () => {
    const timer = createCountdown(3, 100);
    expect(updateCountdown(timer, 1600, true).remaining).toBe(1.5);
    const expired = updateCountdown(timer, 5000, true);
    expect(expired).toEqual({ remaining: 0, startedAt: null });
    expect(updateCountdown(expired, 9000, true)).toEqual(expired);
  });

  it("freezes the remaining duration when the answer is revealed", () => {
    const paused = updateCountdown(createCountdown(30, 0), 2500, false);
    expect(paused.remaining).toBe(27.5);
    expect(updateCountdown(paused, 10000, false)).toEqual(paused);
  });

  it("excludes time spent in a hidden tab", () => {
    const paused = updateCountdown(createCountdown(30, 0), 5000, false);
    const resumed = updateCountdown(paused, 65000, true);
    expect(resumed.remaining).toBe(25);
    expect(updateCountdown(resumed, 67000, true).remaining).toBe(23);
  });

  it("starts a fresh countdown for the next question", () => {
    const previous = updateCountdown(createCountdown(30, 0), 31000, false);
    const next = createCountdown(30, 32000);
    expect(previous.remaining).toBe(0);
    expect(next.remaining).toBe(30);
  });

  it("persists settings per session and tolerates unavailable storage", () => {
    const values = new Map<string, string>();
    vi.stubGlobal("sessionStorage", {
      setItem: (key: string, value: string) => values.set(key, value),
      getItem: (key: string) => values.get(key) ?? null,
    });
    expect(saveFlashcardTimer("one", 0.5)).toBe(true);
    expect(loadFlashcardTimer("one")).toBe(0.5);
    expect(loadFlashcardTimer("two")).toBeNull();
    vi.stubGlobal("sessionStorage", {
      setItem: () => {
        throw new Error("blocked");
      },
      getItem: () => {
        throw new Error("blocked");
      },
    });
    expect(saveFlashcardTimer("one", 30)).toBe(false);
    expect(loadFlashcardTimer("one")).toBeNull();
  });
});
