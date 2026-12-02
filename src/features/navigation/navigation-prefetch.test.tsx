// @vitest-environment jsdom
import { act, cleanup, fireEvent } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { render } from "@/test/render";
import { NavigationPrefetch } from "./navigation-prefetch";
const mocks = vi.hoisted(() => ({
  prefetch: vi.fn().mockResolvedValue(undefined),
}));
vi.mock("@/features/auth", () => ({
  useAuth: () => ({ user: { id: "user" } }),
}));
vi.mock("./prefetch-page", () => ({
  navigationTarget: (url: string) =>
    new URL(url).pathname.split("/").filter(Boolean),
  prefetchPage: mocks.prefetch,
}));
beforeEach(() => {
  vi.useFakeTimers();
  vi.spyOn(navigator, "onLine", "get").mockReturnValue(true);
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.restoreAllMocks();
  mocks.prefetch.mockClear();
});
const tick = async (ms: number) =>
  act(async () => {
    await vi.advanceTimersByTimeAsync(ms);
  });

it("waits for intent, cancels on leave, and supports buttons with a destination", async () => {
  const view = render(
    <>
      <NavigationPrefetch />
      <a href="/modules">Modules</a>
      <button data-prefetch-to="/m/biology">Module</button>
    </>,
  );
  const link = view.getByText("Modules");
  fireEvent.pointerOver(link);
  await tick(149);
  expect(mocks.prefetch).not.toHaveBeenCalled();
  fireEvent.pointerOut(link);
  await tick(200);
  expect(mocks.prefetch).not.toHaveBeenCalled();
  fireEvent.pointerOver(view.getByText("Module"));
  await tick(150);
  expect(mocks.prefetch).toHaveBeenCalledWith(expect.anything(), "user", [
    "m",
    "biology",
  ]);
});
it("prefetches on keyboard focus and touch without clicking", async () => {
  const view = render(
    <>
      <NavigationPrefetch />
      <a href="/modules">Modules</a>
      <a href="/trash">Trash</a>
    </>,
  );
  fireEvent.focusIn(view.getByText("Modules"));
  await tick(0);
  fireEvent.touchStart(view.getByText("Trash"));
  await tick(0);
  expect(mocks.prefetch.mock.calls.map((call) => call[2])).toEqual([
    ["modules"],
    ["trash"],
  ]);
});
it("skips external links, downloads, disabled controls, opt-outs and offline requests", async () => {
  const view = render(
    <>
      <NavigationPrefetch />
      <a href="https://example.com/modules">External</a>
      <a href="/modules" download>
        Download
      </a>
      <a href="/modules" data-prefetch="false">
        Disabled prefetch
      </a>
      <button disabled data-prefetch-to="/trash">
        Disabled
      </button>
      <a href="/modules">Offline</a>
    </>,
  );
  for (const name of [
    "External",
    "Download",
    "Disabled prefetch",
    "Disabled",
  ]) {
    fireEvent.focusIn(view.getByText(name));
    await tick(0);
  }
  vi.spyOn(navigator, "onLine", "get").mockReturnValue(false);
  fireEvent.focusIn(view.getByText("Offline"));
  await tick(0);
  expect(mocks.prefetch).not.toHaveBeenCalled();
});
it("cancels a scheduled prefetch on unmount", async () => {
  const view = render(
    <>
      <NavigationPrefetch />
      <a href="/modules">Modules</a>
    </>,
  );
  fireEvent.pointerOver(view.getByText("Modules"));
  view.unmount();
  await tick(200);
  expect(mocks.prefetch).not.toHaveBeenCalled();
});
