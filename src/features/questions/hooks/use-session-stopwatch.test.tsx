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
  save.mockReset().mockResolvedValue(undefined);
  vi.useFakeTimers();
  vi.spyOn(document, "visibilityState", "get").mockReturnValue("visible");
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.restoreAllMocks();
});
const save = vi.fn().mockResolvedValue(undefined);
const advance = (ms: number) => act(() => vi.advanceTimersByTime(ms));

it("counts across questions and freezes when the session ends", () => {
  const data = session();
  const { result, rerender } = renderHook(
    ({ itemId, running }) => useSessionStopwatch(data, itemId, running, save),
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
    useSessionStopwatch(session(), "one", true, save),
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

it("resumes unanswered time from the database on a different device", async () => {
  const data = session();
  data.items[0].activeDurationMs = 7000;
  data.items[0].questionElapsedMs = 3000;
  const { result, unmount } = renderHook(() =>
    useSessionStopwatch(data, "one", true, save),
  );
  expect(result.current.seconds).toBe(7);
  expect(result.current.questionSeconds).toBe(3);
  advance(2000);
  await act(async () => {
    await result.current.flush();
  });
  expect(save).toHaveBeenLastCalledWith(data.id, [
    expect.objectContaining({
      id: "one",
      activeDurationMs: 9000,
      questionElapsedMs: 5000,
    }),
  ]);
  unmount();
});

it("keeps unsaved checkpoints after a failed request and retries safely", async () => {
  save.mockRejectedValueOnce(new Error("offline"));
  const { result } = renderHook(() =>
    useSessionStopwatch(session(), "one", true, save),
  );
  advance(2000);
  await act(async () => {
    await expect(result.current.flush()).rejects.toThrow("offline");
  });
  expect(result.current.syncFailed).toBe(true);
  await act(async () => {
    await result.current.flush();
  });
  expect(result.current.syncFailed).toBe(false);
  expect(save.mock.calls[0][1]).toEqual(save.mock.calls[1][1]);
});

it("freezes question countdown on reveal while active session time continues", () => {
  const data = session();
  const { result, rerender } = renderHook(
    ({ revealed }) => useSessionStopwatch(data, "one", true, save, revealed),
    { initialProps: { revealed: false } },
  );
  advance(2000);
  rerender({ revealed: true });
  advance(3000);
  expect(result.current.seconds).toBe(5);
  expect(result.current.questionSeconds).toBe(2);
});

it("formats minutes and hours", () => {
  expect(formatSessionTime(0)).toBe("00:00");
  expect(formatSessionTime(65.9)).toBe("01:05");
  expect(formatSessionTime(3601)).toBe("1:00:01");
});
