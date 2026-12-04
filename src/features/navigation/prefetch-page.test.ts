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
  chapters: vi.fn().mockResolvedValue([
    {
      id: "chapter",
      slug: "intro",
      topics: [],
      topicsCount: 1,
      topicsStatus: "idle",
    },
  ]),
  page: vi.fn(),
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
    listChaptersPage = reads.page;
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
reads.page.mockImplementation(async () => ({
  items: await reads.chapters(),
  total: 1,
  hasMore: false,
}));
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
  expect(navigationTarget("/m/biology/chapters/intro/first", origin)).toEqual([
    "m",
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
      "m",
      "biology",
      "chapters",
      "intro",
      "first",
    ]);
    await prefetchPage(client, "user", [
      "m",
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

it("treats a module named settings as a module during prefetch", async () => {
  const client = createQueryClient();
  try {
    expect(navigationTarget("/m/settings", "https://app.example.com")).toEqual([
      "m",
      "settings",
    ]);
    expect(navigationTarget("/m", "https://app.example.com")).toBeNull();
    expect(navigationTarget("/biology", "https://app.example.com")).toBeNull();
    await prefetchPage(client, "user", ["m", "settings"]);
    expect(reads.module).toHaveBeenCalledWith("settings");
    expect(reads.chapters).toHaveBeenCalled();
  } finally {
    client.clear();
  }
});

it("prefetches a topic by ID using the same metadata and content cache as direct navigation", async () => {
  const client = createQueryClient();
  const moduleId = "10000000-0000-4000-8000-000000000001";
  try {
    client.setQueryData(["resource-route", "user", "t", "topic"], {
      moduleId,
      chapterId: "chapter",
      topicId: "topic",
    });
    expect(navigationTarget("/t/topic", "https://app.example.com")).toEqual([
      "t",
      "topic",
    ]);
    await prefetchPage(client, "user", ["t", "topic"]);
    expect(reads.module).toHaveBeenCalledWith(moduleId);
    expect(reads.topics).toHaveBeenCalledWith("chapter");
    expect(reads.content).toHaveBeenCalledWith("chapter", "topic");
    expect(
      client.getQueryData(notesKeys.snapshot("user", moduleId)),
    ).toBeTruthy();
  } finally {
    client.clear();
  }
});

it("prefetches a chapter overview without downloading topic content", async () => {
  const client = createQueryClient();
  const moduleId = "10000000-0000-4000-8000-000000000001";
  try {
    client.setQueryData(["resource-route", "user", "c", "chapter"], {
      moduleId,
      chapterId: "chapter",
    });
    await prefetchPage(client, "user", ["c", "chapter"]);
    expect(reads.topics).toHaveBeenCalledWith("chapter");
    expect(reads.content).not.toHaveBeenCalled();
  } finally {
    client.clear();
  }
});

it("prefetches a topic even when its chapter is outside the loaded sidebar page", async () => {
  const client = createQueryClient();
  const moduleId = "10000000-0000-4000-8000-000000000001";
  const chapterId = "10000000-0000-4000-8000-000000000021";
  try {
    client.setQueryData(notesKeys.snapshot("user", moduleId), {
      chapters: [],
      learningSummary: null,
    });
    client.setQueryData(["resource-route", "user", "t", "topic"], {
      moduleId,
      chapterId,
      topicId: "topic",
    });
    reads.page.mockResolvedValueOnce({
      items: [
        {
          id: chapterId,
          slug: chapterId,
          topics: [],
          topicsStatus: "idle",
          topicsCount: 1,
        },
      ],
      total: 1,
      hasMore: false,
    });
    await prefetchPage(client, "user", ["t", "topic"]);
    expect(reads.page).toHaveBeenCalledWith(
      expect.objectContaining({ chapterId }),
    );
    expect(reads.topics).toHaveBeenCalledWith(chapterId);
    expect(reads.content).toHaveBeenCalledWith(chapterId, "topic");
  } finally {
    client.clear();
  }
});
