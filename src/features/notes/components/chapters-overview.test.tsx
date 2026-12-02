// @vitest-environment jsdom
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { afterEach, expect, it, vi } from "vitest";
import {
  ChaptersOverview,
  type ChaptersOverviewState,
} from "./chapters-overview";
import type { Chapter } from "../types/model";

const chapters: Chapter[] = Array.from({ length: 45 }, (_, index) => ({
  id: `chapter-${index + 1}`,
  slug: `chapter-${index + 1}`,
  title: `Rozdział ${String(index + 1).padStart(2, "0")}`,
  position: index * 1000,
  topicsCount: 0,
  completedTopicsCount: 0,
  firstIncompleteTopicId: null,
  firstIncompleteTopicSlug: null,
  topics: [],
  topicsStatus: "idle",
}));

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

function mount(
  initialViewState?: ChaptersOverviewState,
  onViewStateChange = vi.fn(),
) {
  const view = render(
    <MemoryRouter>
      <ChaptersOverview
        chapters={chapters}
        moduleId="module"
        onReview={vi.fn()}
        onOpenChapter={vi.fn()}
        onImport={vi.fn()}
        initialViewState={initialViewState}
        onViewStateChange={onViewStateChange}
      />
    </MemoryRouter>,
  );
  return { ...view, onViewStateChange };
}

it("keeps controls in the chapter section and progressively reveals cached chapters", () => {
  mount();
  const section = screen.getByRole("region", { name: "Rozdziały" });
  expect(
    within(section).getByRole("textbox", { name: "Szukaj rozdziału" }),
  ).toBeTruthy();
  expect(
    within(section).getByRole("combobox", { name: "Sortowanie rozdziałów" }),
  ).toBeTruthy();
  expect(screen.getAllByRole("article")).toHaveLength(20);
  expect(
    screen.queryByRole("navigation", { name: "Strony rozdziałów" }),
  ).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "Pokaż więcej" }));
  expect(screen.getAllByRole("article")).toHaveLength(40);
  fireEvent.click(screen.getByRole("button", { name: "Pokaż więcej" }));
  expect(screen.getAllByRole("article")).toHaveLength(45);
  expect(screen.getByRole("status").textContent).toContain("45 z 45");
  expect(screen.queryByRole("button", { name: "Pokaż więcej" })).toBeNull();
});

it("searches the entire dataset and resets the revealed range", () => {
  mount();
  fireEvent.click(screen.getByRole("button", { name: "Pokaż więcej" }));
  const search = screen.getByRole("textbox", { name: "Szukaj rozdziału" });
  fireEvent.change(search, { target: { value: "45" } });
  expect(screen.getAllByRole("article")).toHaveLength(1);
  expect(screen.getByRole("heading", { name: "Rozdział 45" })).toBeTruthy();
  fireEvent.change(search, { target: { value: "brak" } });
  expect(screen.queryByRole("article")).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "Wyczyść wyszukiwanie" }));
  expect(screen.getAllByRole("article")).toHaveLength(20);
});

it("observes the end of the list within the module scroll area", () => {
  const observers: {
    callback: IntersectionObserverCallback;
    options?: IntersectionObserverInit;
    disconnect: ReturnType<typeof vi.fn>;
  }[] = [];
  vi.stubGlobal(
    "IntersectionObserver",
    vi.fn(function (
      callback: IntersectionObserverCallback,
      options?: IntersectionObserverInit,
    ) {
      const observer = {
        callback,
        options,
        observe: vi.fn(),
        disconnect: vi.fn(),
      };
      observers.push(observer);
      return observer;
    }),
  );
  const { unmount } = mount();
  expect(observers[0].options?.root).toBe(screen.getByRole("main"));
  act(() =>
    observers[0].callback(
      [{ isIntersecting: true } as IntersectionObserverEntry],
      {} as IntersectionObserver,
    ),
  );
  expect(screen.getAllByRole("article")).toHaveLength(40);
  expect(observers[0].disconnect).toHaveBeenCalled();
  unmount();
  expect(observers.at(-1)?.disconnect).toHaveBeenCalled();
});

it("restores filters, sort order, revealed chapters and scroll after remounting", () => {
  const initial: ChaptersOverviewState = {
    query: "Rozdział",
    sortMode: "za",
    visibleLimit: 40,
    scrollTop: 320,
  };
  const first = mount(initial);
  expect(screen.getAllByRole("article")).toHaveLength(40);
  expect(screen.getAllByRole("heading", { level: 3 })[0].textContent).toBe(
    "Rozdział 45",
  );
  expect(screen.getByRole("main").scrollTop).toBe(320);
  fireEvent.scroll(screen.getByRole("main"), { target: { scrollTop: 640 } });
  const saved = first.onViewStateChange.mock
    .lastCall![0] as ChaptersOverviewState;
  first.unmount();
  mount(saved);
  expect(
    (
      screen.getByRole("textbox", {
        name: "Szukaj rozdziału",
      }) as HTMLInputElement
    ).value,
  ).toBe("Rozdział");
  expect(screen.getAllByRole("article")).toHaveLength(40);
  expect(screen.getByRole("main").scrollTop).toBe(640);
});

it("sorts the entire list before taking the visible batch", async () => {
  mount();
  fireEvent.click(screen.getByRole("button", { name: "Pokaż więcej" }));
  fireEvent.click(
    screen.getByRole("combobox", { name: "Sortowanie rozdziałów" }),
  );
  const option = await screen.findByRole("option", {
    name: "Alfabetycznie Z–A",
  });
  fireEvent.pointerDown(option, { pointerType: "mouse" });
  fireEvent.click(option);
  expect(screen.getAllByRole("article")).toHaveLength(20);
  expect(screen.getAllByRole("heading", { level: 3 })[0].textContent).toBe(
    "Rozdział 45",
  );
});
