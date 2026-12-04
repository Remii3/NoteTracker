// @vitest-environment jsdom
import { render } from "@/test/render";
import {
  cleanup,
  fireEvent,
  screen,
  within,
  waitFor,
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

it("does not automatically load more chapters on the module page", () => {
  const observer = vi.fn();
  vi.stubGlobal("IntersectionObserver", observer);
  mount();
  expect(observer).not.toHaveBeenCalled();
  expect(screen.getAllByRole("article")).toHaveLength(20);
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

it("requests server pages of 20 only after clicking and searches across unloaded chapters", async () => {
  const listChaptersPage = vi
    .fn()
    .mockResolvedValueOnce({
      items: chapters.slice(0, 20),
      total: 45,
      hasMore: true,
    })
    .mockResolvedValueOnce({
      items: chapters.slice(20, 40),
      total: 45,
      hasMore: true,
    })
    .mockResolvedValue({ items: [chapters[44]], total: 1, hasMore: false });
  const repository = Object.assign(Object.create(null), { listChaptersPage });
  render(
    <MemoryRouter>
      <ChaptersOverview
        repository={repository}
        cacheScope="test:module"
        chapters={[]}
        moduleId="module"
        onReview={vi.fn()}
        onOpenChapter={vi.fn()}
        onImport={vi.fn()}
      />
    </MemoryRouter>,
  );
  await waitFor(() => expect(screen.getAllByRole("article")).toHaveLength(20));
  expect(listChaptersPage).toHaveBeenCalledTimes(1);
  fireEvent.click(screen.getByRole("button", { name: "Pokaż więcej" }));
  await waitFor(() => expect(screen.getAllByRole("article")).toHaveLength(40));
  expect(listChaptersPage).toHaveBeenLastCalledWith({
    offset: 20,
    limit: 20,
    query: "",
    sort: "manual",
    searchTopics: false,
  });
  fireEvent.change(screen.getByRole("textbox", { name: "Szukaj rozdziału" }), {
    target: { value: "45" },
  });
  await waitFor(() => expect(screen.getAllByRole("article")).toHaveLength(1));
  expect(screen.getByRole("heading", { name: "Rozdział 45" })).toBeTruthy();
  expect(listChaptersPage).toHaveBeenLastCalledWith({
    offset: 0,
    limit: 20,
    query: "45",
    sort: "manual",
    searchTopics: false,
  });
});
