// @vitest-environment jsdom
import { act, cleanup, waitFor } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { renderHook } from "@/test/render";
import { initialChapters } from "../data/mock-data";
import { memoryNotesRepository } from "../data/memory-notes-repository";
import { useNotesStore } from "./use-notes-store";
import { useWorkspaceUiState } from "./use-workspace-ui-state";
import { useExpandedChapterTopics } from "./use-expanded-chapter-topics";
import type { Topic } from "../types/model";

afterEach(cleanup);
const initialChapter = {
  ...initialChapters[0],
  topics: [],
  topicsStatus: "idle" as const,
};

function setup(listChapterTopics: () => Promise<Topic[]>) {
  const repository = Object.create(memoryNotesRepository);
  repository.listChapterTopics = vi.fn(listChapterTopics);
  const hook = renderHook(() => {
    const store = useNotesStore({
      repository,
      initialChapters: [initialChapter],
    });
    const ui = useWorkspaceUiState({ firstChapterId: initialChapter.id });
    useExpandedChapterTopics(
      store.chapters,
      ui.expandedChapters,
      store.loadChapterTopics,
    );
    return { store, ui };
  });
  return { ...hook, repository };
}

it("loads topics for the chapter expanded on entry without requiring a click or hover", async () => {
  let finish!: (topics: Topic[]) => void;
  const { result, repository } = setup(
    () =>
      new Promise((resolve) => {
        finish = resolve;
      }),
  );
  expect(result.current.ui.expandedChapters.has(initialChapter.id)).toBe(true);
  expect(repository.listChapterTopics).toHaveBeenCalledTimes(1);
  expect(result.current.store.chapters[0].topicsStatus).toBe("loading");
  await act(async () => {
    finish(initialChapters[0].topics);
  });
  await waitFor(() =>
    expect(result.current.store.chapters[0].topicsStatus).toBe("loaded"),
  );
  expect(result.current.store.chapters[0].topics).toEqual(
    initialChapters[0].topics,
  );
  expect(repository.listChapterTopics).toHaveBeenCalledTimes(1);
});

it("does not retry failed requests in a loop", async () => {
  const { result, repository, rerender } = setup(() =>
    Promise.reject(new Error("offline")),
  );
  await waitFor(() =>
    expect(result.current.store.chapters[0].topicsStatus).toBe("error"),
  );
  rerender();
  expect(repository.listChapterTopics).toHaveBeenCalledTimes(1);
});

it("does not reload topics when a loaded chapter is collapsed and expanded", async () => {
  const { result, repository } = setup(() =>
    Promise.resolve(initialChapters[0].topics),
  );
  await waitFor(() =>
    expect(result.current.store.chapters[0].topicsStatus).toBe("loaded"),
  );
  act(() => result.current.ui.toggleExpanded(initialChapter.id, false));
  act(() => result.current.ui.toggleExpanded(initialChapter.id, true));
  expect(repository.listChapterTopics).toHaveBeenCalledTimes(1);
});

it("does not automatically reload topics evicted from the bounded cache", () => {
  const load = vi.fn().mockResolvedValue([]);
  let chapters = [
    { ...initialChapter, topicsStatus: "loaded" as "loaded" | "idle" },
  ];
  const expanded = new Set([initialChapter.id]);
  const hook = renderHook(() =>
    useExpandedChapterTopics(chapters, expanded, load),
  );
  chapters = [{ ...initialChapter, topicsStatus: "idle" }];
  hook.rerender();
  expect(load).not.toHaveBeenCalled();
});
