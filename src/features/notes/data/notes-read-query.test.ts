import { chapterPageOptions } from "./chapter-page";
// @vitest-environment jsdom
import { expect, it, vi } from "vitest";
import { createQueryClient } from "@/lib/query-client";
import { notesKeys } from "@/lib/query-keys";
import {
  chapterReadOptions,
  topicReadOptions,
  notesSnapshotOptions,
} from "./notes-read-query";
import { memoryNotesRepository } from "./memory-notes-repository";
import { invalidateNotesQueries } from "./notes-query";

it("shares prefetched reads with navigation and refreshes them after a write", async () => {
  const client = createQueryClient();
  const repository = Object.create(memoryNotesRepository);
  repository.listChapterTopics = vi.fn().mockResolvedValue([]);
  repository.getTopicContent = vi
    .fn()
    .mockResolvedValue({ type: "doc", content: [] });
  repository.listChapters = vi.fn().mockResolvedValue([]);
  repository.getLearningSummary = vi.fn().mockResolvedValue(null);
  const key = notesKeys.snapshot("user", "module");
  try {
    const options = chapterReadOptions(key, repository, "chapter");
    await client.prefetchQuery(options);
    await client.fetchQuery(options);
    expect(repository.listChapterTopics).toHaveBeenCalledTimes(1);
    const content = topicReadOptions(key, repository, "chapter", "topic");
    await client.prefetchQuery(content);
    await client.fetchQuery(content);
    expect(repository.getTopicContent).toHaveBeenCalledTimes(1);
    const snapshot = notesSnapshotOptions(key, repository);
    await client.prefetchQuery(snapshot);
    await client.fetchQuery(snapshot);
    expect(repository.listChapters).toHaveBeenCalledTimes(1);
    await invalidateNotesQueries(client, {
      userId: "user",
      moduleId: "module",
      chapters: [],
    });
    await client.fetchQuery(options);
    await client.fetchQuery(content);
    expect(repository.listChapterTopics).toHaveBeenCalledTimes(2);
    expect(repository.getTopicContent).toHaveBeenCalledTimes(2);
    expect(client.getQueryData(key)).toBeTruthy();
  } finally {
    client.clear();
  }
});

it("shares the first chapter page between snapshot, sidebar and overview", async () => {
  const client = createQueryClient();
  const repository = Object.create(memoryNotesRepository);
  repository.listChaptersPage = vi
    .fn()
    .mockResolvedValue({ items: [], total: 0, hasMore: false });
  repository.getLearningSummary = vi.fn().mockResolvedValue(null);
  try {
    await Promise.all([
      client.fetchQuery(
        notesSnapshotOptions(notesKeys.snapshot("user", "module"), repository),
      ),
      client.fetchQuery(
        chapterPageOptions(repository, "user:module", {
          offset: 0,
          limit: 20,
          query: "",
          sort: "manual",
          searchTopics: true,
        }),
      ),
      client.fetchQuery(
        chapterPageOptions(repository, "user:module", {
          offset: 0,
          limit: 20,
          query: "",
          sort: "manual",
          searchTopics: false,
        }),
      ),
    ]);
    expect(repository.listChaptersPage).toHaveBeenCalledTimes(1);
    await invalidateNotesQueries(client, {
      userId: "user",
      moduleId: "module",
      chapters: [],
    });
    await client.fetchQuery(chapterPageOptions(repository, "user:module", {}));
    expect(repository.listChaptersPage).toHaveBeenCalledTimes(2);
  } finally {
    client.clear();
  }
});
