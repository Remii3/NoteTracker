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
  weeklyGoalEnabled: true,
  weeklyTopics: 5,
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
  return screen.findByLabelText("Liczba tematów na tydzień");
}
it("saves a disabled goal with its last valid value after clearing the input", async () => {
  const input = await mount();
  expect(
    (
      screen.getByRole("button", {
        name: "Zapisz preferencje",
      }) as HTMLButtonElement
    ).disabled,
  ).toBe(true);
  fireEvent.change(input, { target: { value: "" } });
  fireEvent.click(
    screen.getByRole("checkbox", { name: "Włącz cel tygodniowy" }),
  );
  fireEvent.click(screen.getByRole("button", { name: "Zapisz preferencje" }));
  await waitFor(() =>
    expect(repository.save).toHaveBeenCalledWith({
      ...initial,
      weeklyGoalEnabled: false,
    }),
  );
  await waitFor(() =>
    expect(
      (
        screen.getByRole("button", {
          name: "Zapisz preferencje",
        }) as HTMLButtonElement
      ).disabled,
    ).toBe(true),
  );
});
it("discards edits without saving", async () => {
  const input = await mount();
  fireEvent.change(input, { target: { value: "12" } });
  fireEvent.click(screen.getByRole("button", { name: "Odrzuć zmiany" }));
  expect((input as HTMLInputElement).value).toBe("5");
  expect(repository.save).not.toHaveBeenCalled();
});
it("keeps edits after a failed save and allows retry", async () => {
  repository.save.mockRejectedValueOnce(new Error("Offline"));
  const input = await mount();
  fireEvent.change(input, { target: { value: "12" } });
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
  expect((input as HTMLInputElement).value).toBe("12");
  fireEvent.click(screen.getByRole("button", { name: "Zapisz preferencje" }));
  await waitFor(() => expect(repository.save).toHaveBeenCalledTimes(2));
});
it("does not offer editable defaults when loading preferences fails", async () => {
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
  repository.get.mockResolvedValue(initial);
  fireEvent.click(screen.getByRole("button", { name: "Spróbuj ponownie" }));
  await screen.findByLabelText("Liczba tematów na tydzień");
});
