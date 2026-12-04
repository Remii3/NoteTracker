// @vitest-environment jsdom
import { render } from "@/test/render";
import { cleanup, fireEvent, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { afterEach, expect, it, vi } from "vitest";
import { ChapterOverview } from "./chapter-overview";
import { ChaptersOverview } from "./chapters-overview";
import type { Chapter } from "../types/model";
const chapter: Chapter = {
  id: "chapter",
  slug: "intro",
  title: "Wprowadzenie",
  position: 1000,
  topicsStatus: "loaded",
  topicsCount: 2,
  completedTopicsCount: 1,
  firstIncompleteTopicId: "second",
  firstIncompleteTopicSlug: "second",
  topics: [
    {
      id: "second",
      slug: "second",
      title: "Drugi temat",
      completed: false,
      position: 2000,
      content: {},
    },
    {
      id: "first",
      slug: "first",
      title: "Pierwszy temat",
      completed: true,
      position: 1000,
      content: {},
    },
  ],
};
afterEach(cleanup);
function renderChapter(value = chapter) {
  const actions = {
    onOpenTopic: vi.fn(),
    onRetry: vi.fn(),
    onAddContent: vi.fn(),
  };
  render(
    <MemoryRouter>
      <ChapterOverview
        chapter={value}
        moduleId="module"
        moduleName="Biologia"
        {...actions}
      />
    </MemoryRouter>,
  );
  return actions;
}
it("shows topics in learning order and continues directly to the unfinished topic", () => {
  const actions = renderChapter();
  const links = screen
    .getAllByRole("link")
    .filter((link) => link.hasAttribute("href"));
  expect(links.map((link) => link.getAttribute("href"))).toEqual([
    "/m/module",
    "/t/first",
    "/t/second",
  ]);
  fireEvent.click(screen.getByRole("button", { name: "Kontynuuj naukę" }));
  expect(actions.onOpenTopic).toHaveBeenCalledWith("chapter", "second");
});
it("offers direct review for a completed chapter", () => {
  const actions = renderChapter({
    ...chapter,
    completedTopicsCount: 2,
    firstIncompleteTopicId: null,
    topics: chapter.topics.map((topic) => ({ ...topic, completed: true })),
  });
  expect(screen.getByText("Rozdział ukończony")).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "Przejrzyj materiał" }));
  expect(actions.onOpenTopic).toHaveBeenCalledWith("chapter", "first");
});
it("offers adding topics in an empty chapter", () => {
  const actions = renderChapter({
    ...chapter,
    topicsCount: 0,
    completedTopicsCount: 0,
    firstIncompleteTopicId: null,
    topics: [],
  });
  fireEvent.click(screen.getByRole("button", { name: "Dodaj tematy" }));
  expect(actions.onAddContent).toHaveBeenCalledOnce();
  expect(screen.queryByRole("button", { name: /naukę/ })).toBeNull();
});
it("keeps the chapter heading during loading and exposes retry after failure", () => {
  renderChapter({ ...chapter, topicsStatus: "loading", topics: [] });
  expect(screen.getByRole("heading", { name: "Wprowadzenie" })).toBeTruthy();
  expect(
    screen.getByRole("status", { name: "Ładowanie tematów rozdziału" }),
  ).toBeTruthy();
  cleanup();
  const actions = renderChapter({
    ...chapter,
    topicsStatus: "error",
    topics: [],
  });
  fireEvent.click(screen.getByRole("button", { name: "Spróbuj ponownie" }));
  expect(actions.onRetry).toHaveBeenCalledOnce();
});
it("separates opening a chapter from continuing learning on the module overview", () => {
  const open = vi.fn();
  render(
    <MemoryRouter>
      <ChaptersOverview
        moduleId="module"
        moduleName="Biologia"
        chapters={[chapter]}
        onOpenChapter={open}
        onImport={vi.fn()}
        onReview={vi.fn()}
      />
    </MemoryRouter>,
  );
  expect(
    screen.getByRole("heading", { level: 1, name: "Biologia" }),
  ).toBeTruthy();
  const chapterLink = screen.getByRole("link", { name: "Wprowadzenie" });
  expect(chapterLink.getAttribute("href")).toBe("/c/chapter");
  fireEvent.click(chapterLink);
  expect(open).toHaveBeenLastCalledWith("chapter", "");
  fireEvent.click(
    screen.getByRole("button", { name: "Kontynuuj: Wprowadzenie" }),
  );
  expect(open).toHaveBeenLastCalledWith("chapter", "second");
  expect(
    screen.getByRole("link", { name: "Baza pytań" }).getAttribute("href"),
  ).toBe("/m/module/questions");
});
it("labels a new module with start and a completed module with review", () => {
  const review = vi.fn();
  const props = {
    moduleId: "module",
    moduleName: "Biologia",
    onOpenChapter: vi.fn(),
    onImport: vi.fn(),
    onReview: review,
  };
  render(
    <MemoryRouter>
      <ChaptersOverview
        {...props}
        chapters={[
          {
            ...chapter,
            completedTopicsCount: 0,
            topics: chapter.topics.map((topic) => ({
              ...topic,
              completed: false,
            })),
          },
        ]}
      />
    </MemoryRouter>,
  );
  expect(screen.getByRole("button", { name: "Rozpocznij naukę" })).toBeTruthy();
  cleanup();
  render(
    <MemoryRouter>
      <ChaptersOverview
        {...props}
        chapters={[
          {
            ...chapter,
            completedTopicsCount: 2,
            topics: chapter.topics.map((topic) => ({
              ...topic,
              completed: true,
            })),
          },
        ]}
      />
    </MemoryRouter>,
  );
  fireEvent.click(screen.getByRole("button", { name: "Przejrzyj materiał" }));
  expect(review).toHaveBeenCalledOnce();
});
