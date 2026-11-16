// @vitest-environment jsdom
import { act, cleanup, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type { StudySession } from "../model/types";
import {
  formatSessionTime,
  useSessionStopwatch,
} from "./use-session-stopwatch";

function session(savedSeconds = 0) {
  return {
    id: "stopwatch-session",
    startedAt: "2026-11-16T10:00:00Z",
    items: [
      { id: "one", activeDurationSeconds: savedSeconds },
      { id: "two", activeDurationSeconds: 0 },
    ],
  } as StudySession;
}
beforeEach(() => {
  localStorage.clear();
  vi.useFakeTimers();
  vi.spyOn(document, "visibilityState", "get").mockReturnValue("visible");
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.restoreAllMocks();
});
const advance = (ms: number) => act(() => vi.advanceTimersByTime(ms));

it("counts across questions and freezes when the session ends", () => {
  const data = session();
  const { result, rerender } = renderHook(
    ({ itemId, running }) => useSessionStopwatch(data, itemId, running),
    { initialProps: { itemId: "one", running: true } },
  );
  advance(3200);
  expect(result.current.itemSeconds()).toBe(3);
  rerender({ itemId: "two", running: true });
  advance(2800);
  rerender({ itemId: "two", running: false });
  expect(result.current.seconds).toBeCloseTo(6);
  advance(10000);
  expect(result.current.seconds).toBeCloseTo(6);
});

it("pauses while hidden and resumes without counting time away", () => {
  const visibility = vi.spyOn(document, "visibilityState", "get");
  const { result } = renderHook(() =>
    useSessionStopwatch(session(), "one", true),
  );
  advance(2000);
  act(() => {
    visibility.mockReturnValue("hidden");
    document.dispatchEvent(new Event("visibilitychange"));
  });
  advance(60000);
  expect(result.current.seconds).toBe(2);
  act(() => {
    visibility.mockReturnValue("visible");
    document.dispatchEvent(new Event("visibilitychange"));
  });
  advance(3000);
  expect(result.current.seconds).toBe(5);
});

it("restores unanswered time and does not double count a saved answer", () => {
  const first = renderHook(() => useSessionStopwatch(session(), "one", true));
  advance(5000);
  first.unmount();
  const restored = renderHook(() =>
    useSessionStopwatch(session(5), "two", true),
  );
  expect(restored.result.current.seconds).toBe(5);
  advance(2000);
  expect(restored.result.current.seconds).toBe(7);
  restored.unmount();
  const resumed = renderHook(() =>
    useSessionStopwatch(session(5), "two", true),
  );
  expect(resumed.result.current.seconds).toBe(7);
});

it("still counts when browser storage is unavailable", () => {
  vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
    throw new Error("blocked");
  });
  vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
    throw new Error("blocked");
  });
  const { result } = renderHook(() =>
    useSessionStopwatch(session(), "one", true),
  );
  advance(2000);
  expect(result.current.seconds).toBe(2);
});

it("formats minutes and hours", () => {
  expect(formatSessionTime(0)).toBe("00:00");
  expect(formatSessionTime(65.9)).toBe("01:05");
  expect(formatSessionTime(3601)).toBe("1:00:01");
});
