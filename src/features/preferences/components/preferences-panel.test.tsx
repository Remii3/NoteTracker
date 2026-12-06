// @vitest-environment jsdom
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { PreferencesPanel } from "./preferences-panel";
const repository = vi.hoisted(() => ({
  get: vi.fn(),
  save: vi.fn(),
  optimizeFsrs: vi.fn(),
}));
vi.mock("../data/preferences-repository", () => ({
  PreferencesRepository: class {
    get = repository.get;
    save = repository.save;
    optimizeFsrs = repository.optimizeFsrs;
  },
}));
vi.mock("@/lib/supabase/client", () => ({ supabase: {} }));
vi.mock("@/components/ui/toast-manager", () => ({ toast: { add: vi.fn() } }));
const initial = {
  fsrsDesiredRetention: 0.9,
  fsrsReviewCount: 0,
  fsrsOptimizedAt: null,
};
beforeEach(() => {
  repository.get.mockResolvedValue(initial);
  repository.save.mockResolvedValue(undefined);
});
afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});
function mount() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  render(
    <QueryClientProvider client={client}>
      <PreferencesPanel userId="user" />
    </QueryClientProvider>,
  );
  return screen.findByRole("slider");
}
it("keeps FSRS controls and removes the weekly goal from preferences", async () => {
  await mount();
  expect(
    screen.getByRole("heading", { name: "Powtórki FSRS v6" }),
  ).toBeTruthy();
  expect(screen.queryByRole("heading", { name: "Cel tygodniowy" })).toBeNull();
  expect(screen.queryByLabelText("Liczba dni nauki w tygodniu")).toBeNull();
});
it("saves FSRS settings without sending weekly goal fields", async () => {
  const slider = await mount();
  fireEvent.keyDown(slider, { key: "ArrowRight" });
  fireEvent.click(screen.getByRole("button", { name: "Zapisz preferencje" }));
  await waitFor(() =>
    expect(repository.save).toHaveBeenCalledWith({
      ...initial,
      fsrsDesiredRetention: 0.91,
    }),
  );
});
it("discards FSRS edits", async () => {
  const slider = await mount();
  fireEvent.keyDown(slider, { key: "ArrowRight" });
  fireEvent.click(screen.getByRole("button", { name: "Odrzuć zmiany" }));
  expect(screen.getByText("Docelowa retencja: 90%")).toBeTruthy();
  expect(repository.save).not.toHaveBeenCalled();
});
it("keeps edits after failure and allows retry", async () => {
  repository.save.mockRejectedValueOnce(new Error("Offline"));
  const slider = await mount();
  fireEvent.keyDown(slider, { key: "ArrowRight" });
  fireEvent.click(screen.getByRole("button", { name: "Zapisz preferencje" }));
  await waitFor(() => expect(repository.save).toHaveBeenCalledOnce());
  await waitFor(() =>
    expect(
      (
        screen.getByRole("button", {
          name: "Zapisz preferencje",
        }) as HTMLButtonElement
      ).disabled,
    ).toBe(false),
  );
  fireEvent.click(screen.getByRole("button", { name: "Zapisz preferencje" }));
  await waitFor(() => expect(repository.save).toHaveBeenCalledTimes(2));
});
it("does not offer editable defaults when loading fails", async () => {
  repository.get.mockRejectedValue(new Error("Offline"));
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  render(
    <QueryClientProvider client={client}>
      <PreferencesPanel userId="user" />
    </QueryClientProvider>,
  );
  await screen.findByRole("alert");
  expect(
    screen.queryByRole("button", { name: "Zapisz preferencje" }),
  ).toBeNull();
});
