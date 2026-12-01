// @vitest-environment jsdom
import { afterEach, expect, it, vi } from "vitest";
import { createQueryClient } from "@/lib/query-client";
import {
  chapterReadOptions,
  topicReadOptions,
} from "@/features/notes/data/notes-read-query";
import { notesKeys } from "@/lib/query-keys";
const reads = vi.hoisted(() => ({
  module: vi.fn().mockResolvedValue({ id: "module", slug: "biology" }),
  chapters: vi
    .fn()
    .mockResolvedValue([
      {
        id: "chapter",
        slug: "intro",
        topics: [],
        topicsCount: 1,
        topicsStatus: "idle",
      },
    ]),
  summary: vi.fn().mockResolvedValue(null),
  topics: vi
    .fn()
    .mockResolvedValue([{ id: "topic", slug: "first", contentLoaded: false }]),
  content: vi.fn().mockResolvedValue({ type: "doc", content: [] }),
}));
vi.mock("@/lib/supabase/client", () => ({ supabase: {} }));
vi.mock("@/features/modules/data/supabase-modules-repository", () => ({
  SupabaseModulesRepository: class {
    getBySlug = reads.module;
    get = reads.module;
  },
}));
vi.mock("@/features/notes/data/supabase-notes-repository", () => ({
  SupabaseNotesRepository: class {
    listChapters = reads.chapters;
    getLearningSummary = reads.summary;
    listChapterTopics = reads.topics;
    getTopicContent = reads.content;
  },
}));
vi.mock("@/features/notes/offline/offline-module-service", () => ({
  OfflineModuleService: class {
    find = vi.fn().mockResolvedValue(null);
  },
}));
vi.mock("@/features/notes/hooks/use-rich-text-module", () => ({
  loadRichTextModule: vi.fn().mockResolvedValue({}),
}));
vi.mock("./route-loaders", () => ({
  routeLoaders: new Proxy({}, { get: () => vi.fn().mockResolvedValue({}) }),
}));
import { navigationTarget, prefetchPage } from "./prefetch-page";
afterEach(() => {
  vi.clearAllMocks();
});
it("excludes external URLs, auth flows and fragment links", () => {
  const origin = "https://app.example.com";
  for (const path of [
    "https://other.example.com/modules",
    "/login",
    "/register",
    "/update-password",
    "/modules#section",
    "mailto:student@example.com",
  ])
    expect(navigationTarget(path, origin)).toBeNull();
  expect(navigationTarget("/biology/chapters/intro/first", origin)).toEqual([
    "biology",
    "chapters",
    "intro",
    "first",
  ]);
  expect(navigationTarget("/", origin)).toEqual([]);
});
it("warms the same chapter and content requests used after clicking, without duplicate reads", async () => {
  const client = createQueryClient();
  try {
    await prefetchPage(client, "user", [
      "biology",
      "chapters",
      "intro",
      "first",
    ]);
    await prefetchPage(client, "user", [
      "biology",
      "chapters",
      "intro",
      "first",
    ]);
    const repository = {
      listChapterTopics: reads.topics,
      getTopicContent: reads.content,
    } as never;
    const key = notesKeys.snapshot("user", "module");
    await client.fetchQuery(chapterReadOptions(key, repository, "chapter"));
    await client.fetchQuery(
      topicReadOptions(key, repository, "chapter", "topic"),
    );
    expect(reads.module).toHaveBeenCalledTimes(1);
    expect(reads.chapters).toHaveBeenCalledTimes(1);
    expect(reads.topics).toHaveBeenCalledTimes(1);
    expect(reads.content).toHaveBeenCalledTimes(1);
  } finally {
    client.clear();
  }
});
