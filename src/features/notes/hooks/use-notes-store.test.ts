// @vitest-environment jsdom
import { act, cleanup, waitFor } from "@testing-library/react";
import { QueryClient } from "@tanstack/react-query";
import { renderHook } from "@/test/render";
import { notesKeys } from "@/lib/query-keys";
import { afterEach, expect, it, vi } from "vitest";
import { useNotesStore } from "./use-notes-store";
import { memoryNotesRepository } from "../data/memory-notes-repository";
import { initialChapters } from "../data/mock-data";
afterEach(() => {
  cleanup();
});

it("observes a cache-only snapshot without warning about a missing query function", () => {
  const consoleError = vi.spyOn(console, "error").mockImplementation(() => {});
  const client = new QueryClient();
  try {
    const hook = renderHook(
      () => useNotesStore({ cacheKey: notesKeys.snapshot("test", "module") }),
      client,
    );
    hook.rerender();
    expect(
      consoleError.mock.calls
        .flat()
        .some(
          (message) =>
            typeof message === "string" && message.includes("No queryFn"),
        ),
    ).toBe(false);
    hook.unmount();
  } finally {
    consoleError.mockRestore();
    client.clear();
  }
});

it("retains a committed deletion when refreshing summaries fails", async () => {
  const repository = Object.create(memoryNotesRepository);
  repository.deleteChapter = vi.fn().mockResolvedValue(undefined);
  repository.listChapters = vi.fn().mockRejectedValue(new Error("offline"));
  const { result } = renderHook(() =>
    useNotesStore({ repository, initialChapters }),
  );
  let saved;
  await act(async () => {
    saved = await result.current.removeItem({
      kind: "chapter",
      id: initialChapters[0].id,
      title: initialChapters[0].title,
    });
  });
  expect(saved).toBe(true);
  expect(
    result.current.chapters.some((c) => c.id === initialChapters[0].id),
  ).toBe(false);
  expect(result.current.error).toContain("Zmiana została zapisana");
});

it("distinguishes failed initial loading from an empty workspace and retries", async () => {
  const repository = Object.create(memoryNotesRepository);
  repository.listChapters = vi
    .fn()
    .mockRejectedValueOnce(new Error("offline"))
    .mockResolvedValue(initialChapters);
  repository.getLearningSummary = vi.fn().mockResolvedValue(null);
  const { result } = renderHook(() =>
    useNotesStore({ repository, initialChapters: [] }),
  );
  await act(async () => {
    await result.current.load();
  });
  expect(result.current.loadFailed).toBe(true);
  await act(async () => {
    await result.current.load();
  });
  expect(result.current.loadFailed).toBe(false);
  expect(result.current.chapters).toHaveLength(initialChapters.length);
});

it("deduplicates content requests and allows an explicit retry after failure", async () => {
  const repository = Object.create(memoryNotesRepository);
  const content = { type: "doc", content: [] };
  repository.getTopicContent = vi
    .fn()
    .mockRejectedValueOnce(new Error("offline"))
    .mockResolvedValue(content);
  const chapters = structuredClone(initialChapters);
  const chapter = chapters[0];
  const topic = chapter.topics[0];
  topic.contentLoaded = false;
  const { result } = renderHook(() =>
    useNotesStore({ repository, initialChapters: chapters }),
  );
  await act(async () => {
    await Promise.all([
      result.current.loadTopicContent(chapter.id, topic.id),
      result.current.loadTopicContent(chapter.id, topic.id),
    ]);
  });
  expect(repository.getTopicContent).toHaveBeenCalledTimes(1);
  expect(result.current.contentErrors[topic.id]).toBe("offline");
  await act(async () => {
    await result.current.loadTopicContent(chapter.id, topic.id);
  });
  expect(result.current.contentErrors[topic.id]).toBeUndefined();
  expect(result.current.chapters[0].topics[0].contentLoaded).toBe(true);
});

it("restores a workspace from cache and revalidates without a loading state", async () => {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  const cacheKey = notesKeys.snapshot("test", "module");
  const first = renderHook(
    () =>
      useNotesStore({
        repository: memoryNotesRepository,
        initialChapters,
        cacheKey,
      }),
    client,
  );
  await act(async () => {
    await first.result.current.load();
  });
  await waitFor(() =>
    expect(client.getQueryData(cacheKey)).not.toBeUndefined(),
  );
  first.unmount();

  const second = renderHook(
    () =>
      useNotesStore({
        repository: memoryNotesRepository,
        initialChapters: [],
        loadOnMount: true,
        cacheKey,
      }),
    client,
  );
  expect(second.result.current.isLoading).toBe(false);
  expect(second.result.current.chapters).toHaveLength(initialChapters.length);
  expect(second.result.current.chapters[0].topicsStatus).toBe("loaded");
  second.unmount();
  client.clear();
});

it("isolates cached notes by account and module", async () => {
  const client = new QueryClient();
  const key = notesKeys.snapshot("first-user", "module");
  client.setQueryData(key, {
    chapters: initialChapters,
    learningSummary: null,
  });
  for (const cacheKey of [
    notesKeys.snapshot("other-user", "module"),
    notesKeys.snapshot("first-user", "other-module"),
  ]) {
    const hook = renderHook(
      () => useNotesStore({ initialChapters: [], cacheKey }),
      client,
    );
    expect(hook.result.current.chapters).toEqual([]);
    hook.unmount();
  }
  client.clear();
});

it("retains an observed snapshot and collects it after leaving the workspace", async () => {
  const client = new QueryClient({
    defaultOptions: { queries: { gcTime: 20, retry: false } },
  });
  const cacheKey = notesKeys.snapshot("test", "module");
  client.setQueryData(cacheKey, {
    chapters: initialChapters,
    learningSummary: null,
  });
  const hook = renderHook(() => useNotesStore({ cacheKey }), client);
  await new Promise((resolve) => setTimeout(resolve, 40));
  expect(client.getQueryData(cacheKey)).toBeDefined();
  hook.unmount();
  await waitFor(() => expect(client.getQueryData(cacheKey)).toBeUndefined());
  client.clear();
});

it("discards a cached workspace when its query is removed", () => {
  const client = new QueryClient();
  const cacheKey = notesKeys.snapshot("test", "module");
  client.setQueryData(cacheKey, {
    chapters: initialChapters,
    learningSummary: null,
  });
  client.removeQueries({ queryKey: notesKeys.all });
  const hook = renderHook(
    () => useNotesStore({ initialChapters: [], cacheKey }),
    client,
  );
  expect(hook.result.current.chapters).toEqual([]);
  hook.unmount();
  client.clear();
});

it("uses prefetched module data on mount without another request", async () => {
  const { createQueryClient } = await import("@/lib/query-client");
  const { notesSnapshotOptions, chapterReadOptions, topicReadOptions } =
    await import("../data/notes-read-query");
  const client = createQueryClient();
  const key = notesKeys.snapshot("prefetch-user", "prefetch-module");
  const original = initialChapters[0];
  const topic = { ...original.topics[0], contentLoaded: false };
  const repository = Object.create(memoryNotesRepository);
  repository.listChapters = vi
    .fn()
    .mockResolvedValue([{ ...original, topics: [], topicsStatus: "idle" }]);
  repository.getLearningSummary = vi.fn().mockResolvedValue(null);
  repository.listChapterTopics = vi.fn().mockResolvedValue([topic]);
  repository.getTopicContent = vi
    .fn()
    .mockResolvedValue(original.topics[0].content);
  try {
    await client.prefetchQuery(notesSnapshotOptions(key, repository));
    await client.prefetchQuery(
      chapterReadOptions(key, repository, original.id),
    );
    await client.prefetchQuery(
      topicReadOptions(key, repository, original.id, topic.id),
    );
    const hook = renderHook(
      () => useNotesStore({ repository, cacheKey: key, loadOnMount: true }),
      client,
    );
    expect(hook.result.current.isLoading).toBe(false);
    await act(async () => {
      await hook.result.current.loadChapterTopics(original.id);
      await hook.result.current.loadTopicContent(original.id, topic.id);
    });
    expect(repository.listChapters).toHaveBeenCalledTimes(1);
    expect(repository.listChapterTopics).toHaveBeenCalledTimes(1);
    expect(repository.getTopicContent).toHaveBeenCalledTimes(1);
    expect(hook.result.current.chapters[0].topics[0].contentLoaded).toBe(true);
    hook.unmount();
  } finally {
    client.clear();
  }
});

it("clears old arrow destinations during reordering and reloads them after saving", async () => {
  const chapter = initialChapters[0];
  const current = chapter.topics[chapter.topics.length - 2];
  const last = chapter.topics[chapter.topics.length - 1];
  const repository = Object.create(memoryNotesRepository);
  repository.getTopicNavigation = vi
    .fn()
    .mockResolvedValueOnce({
      previous: null,
      next: { topicId: last.id },
      currentIndex: 1,
      total: chapter.topics.length,
    })
    .mockResolvedValue({
      previous: { topicId: last.id },
      next: null,
      currentIndex: 2,
      total: chapter.topics.length,
    });
  let saved!: () => void;
  repository.reorderTopics = vi.fn().mockReturnValue(
    new Promise<void>((resolve) => {
      saved = resolve;
    }),
  );
  repository.listChapters = vi.fn().mockResolvedValue([chapter]);
  repository.getLearningSummary = vi.fn().mockResolvedValue(null);
  const { result } = renderHook(() =>
    useNotesStore({ repository, initialChapters: [chapter] }),
  );
  await act(async () => {
    await result.current.loadTopicNavigation(current.id);
  });
  expect(result.current.topicNavigation?.next?.topicId).toBe(last.id);
  const previous = result.current.chapters;
  const reordered = [
    { ...chapter, topics: [...chapter.topics.slice(0, -2), last, current] },
  ];
  act(() => result.current.previewChapters(() => reordered));
  expect(result.current.topicNavigation).toBeNull();
  let pending!: Promise<boolean>;
  act(() => {
    pending = result.current.commitDrag(previous, reordered, "topic", last.id);
  });
  expect(result.current.topicNavigation).toBeNull();
  await act(async () => {
    saved();
    await pending;
  });
  expect(repository.getTopicNavigation).toHaveBeenLastCalledWith(current.id);
  expect(result.current.topicNavigation?.next).toBeNull();
  expect(result.current.topicNavigation?.previous?.topicId).toBe(last.id);
});

it("loads only the first chapter page and resolves an unloaded active chapter separately", async () => {
  const first = initialChapters[0];
  const extra = {
    ...first,
    id: "unloaded-chapter",
    slug: "unloaded",
    position: 999000,
  };
  const repository = Object.create(memoryNotesRepository);
  repository.listChapters = vi
    .fn()
    .mockRejectedValue(new Error("Full list must not be fetched"));
  repository.listChaptersPage = vi
    .fn()
    .mockImplementation(async (options: { chapterId?: string }) => ({
      items: options.chapterId ? [extra] : [first],
      total: 50,
      hasMore: !options.chapterId,
    }));
  const { result } = renderHook(() =>
    useNotesStore({ repository, initialChapters: [], loadOnMount: true }),
  );
  await waitFor(() => expect(result.current.isLoading).toBe(false));
  expect(result.current.chapters.map((c) => c.id)).toEqual([first.id]);
  await act(async () => {
    await result.current.ensureChapter(extra.id);
  });
  expect(result.current.chapters.map((c) => c.id)).toEqual([
    first.id,
    extra.id,
  ]);
  expect(repository.listChaptersPage).toHaveBeenLastCalledWith({
    chapterId: extra.id,
  });
  expect(repository.listChapters).not.toHaveBeenCalled();
});

it("persists a relative chapter move without sending the partial list as a full order", async () => {
  const first = { ...initialChapters[0], id: "first", position: 1000 };
  const last = { ...initialChapters[0], id: "last", position: 20000 };
  const repository = Object.create(memoryNotesRepository);
  repository.moveChapterRelative = vi.fn().mockResolvedValue(undefined);
  repository.reorderChapters = vi.fn();
  repository.listChaptersPage = vi
    .fn()
    .mockResolvedValue({ items: [last, first], total: 2, hasMore: false });
  const { result } = renderHook(() =>
    useNotesStore({ repository, initialChapters: [first, last] }),
  );
  await act(async () => {
    await result.current.commitDrag(
      [first, last],
      [last, first],
      "chapter",
      first.id,
    );
  });
  expect(repository.moveChapterRelative).toHaveBeenCalledWith(
    first.id,
    last.id,
    false,
  );
  expect(repository.reorderChapters).not.toHaveBeenCalled();
  expect(repository.listChaptersPage).toHaveBeenCalledWith({
    chapterIds: ["first", "last"],
    limit: 100,
  });
});
