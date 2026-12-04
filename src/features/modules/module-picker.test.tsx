// @vitest-environment jsdom
import { cleanup, fireEvent, screen, waitFor } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { render } from "@/test/render";
import type { ReactNode } from "react";
import type { Module, ModulesRepository } from "./data/modules-repository";
import { ModulePicker } from "./module-picker";

vi.mock("@/layout/app-header-actions", () => ({
  AppHeaderActions: ({ children }: { children: ReactNode }) => children,
}));
vi.mock("@/components/ui/toast-manager", () => ({ toast: { add: vi.fn() } }));
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});
const module = {
  id: "module",
  name: "Biologia",
  slug: "biology",
  isPinned: false,
  position: 0,
  chaptersCount: 0,
  topicsCount: 0,
  completedChaptersCount: 0,
  completedTopicsCount: 0,
} satisfies Module;

it("supports manual loading without IntersectionObserver and retries only a failed next page", async () => {
  vi.stubGlobal("IntersectionObserver", undefined);
  HTMLElement.prototype.scrollTo = vi.fn();
  const listPage = vi
    .fn()
    .mockResolvedValueOnce({ modules: [module], hasMore: true })
    .mockRejectedValueOnce(new Error("Offline"))
    .mockResolvedValueOnce({
      modules: [{ ...module, id: "next", name: "Chemia" }],
      hasMore: false,
    });
  const repository = {
    listPinned: vi.fn().mockResolvedValue([]),
    listPage,
  } as unknown as ModulesRepository;
  render(
    <ModulePicker userId="user" repository={repository} onSelect={vi.fn()} />,
  );
  await screen.findByText("Biologia");
  fireEvent.click(screen.getByRole("button", { name: "Pokaż więcej" }));
  await screen.findByText("Nie udało się pobrać modułów.");
  expect(screen.getByText("Biologia")).toBeTruthy();
  expect(listPage).toHaveBeenCalledTimes(2);
  fireEvent.click(screen.getByRole("button", { name: "Spróbuj ponownie" }));
  await screen.findByText("Chemia");
  await waitFor(() => expect(listPage).toHaveBeenCalledTimes(3));
  expect(listPage.mock.calls.map((call) => call[1])).toEqual([0, 1, 1]);
  expect(screen.queryByRole("button", { name: "Pokaż więcej" })).toBeNull();
});
