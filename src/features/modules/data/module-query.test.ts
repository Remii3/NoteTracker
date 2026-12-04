// @vitest-environment jsdom
import { afterEach, expect, it, vi } from "vitest";
import { createQueryClient } from "@/lib/query-client";
import { InfiniteQueryObserver } from "@tanstack/react-query";
import {
  moduleKeys,
  moduleListQueryOptions,
  moduleQueryOptions,
  moduleSlugQueryOptions,
} from "./module-query";
import type { Module } from "./modules-repository";

afterEach(() => vi.restoreAllMocks());

function setup() {
  const client = createQueryClient();
  const module = {
    id: "module-id",
    slug: "biology",
    name: "Biologia",
  } as Module;
  const repository = {
    get: vi.fn().mockResolvedValue(module),
    getBySlug: vi.fn().mockResolvedValue(module),
  };
  const findOffline = vi.fn().mockResolvedValue(null);
  const options = moduleQueryOptions({
    userId: "user",
    moduleId: "module-id",
    repository,
    findOffline,
  });
  return { client, module, repository, findOffline, options };
}

it("uses an explicit ID without inferring its format", async () => {
  const { client, repository, findOffline } = setup();
  try {
    await client.fetchQuery(
      moduleQueryOptions({
        userId: "user",
        moduleId: "module-id",
        repository,
        findOffline,
      }),
    );
    expect(repository.get).toHaveBeenCalledWith("module-id");
    expect(repository.getBySlug).not.toHaveBeenCalled();
  } finally {
    client.clear();
  }
});

it("treats a slug as a slug even when it looks like a UUID", async () => {
  const { client, repository, findOffline } = setup();
  const slug = "550e8400-e29b-41d4-a716-446655440000";
  try {
    await client.fetchQuery(
      moduleSlugQueryOptions(
        {
          userId: "user",
          moduleSlug: slug,
          repository,
          findOffline,
        },
        client,
      ),
    );
    expect(repository.getBySlug).toHaveBeenCalledWith(slug);
    expect(repository.get).not.toHaveBeenCalled();
  } finally {
    client.clear();
  }
});

it("reuses fresh data and separates users and modules", async () => {
  const { client, repository, options } = setup();
  try {
    await client.fetchQuery(options);
    await client.fetchQuery(options);
    expect(repository.get).toHaveBeenCalledTimes(1);
    await client.fetchQuery({
      ...options,
      queryKey: ["users", "other", "modules", "detail", "biology"],
    });
    await client.fetchQuery({
      ...options,
      queryKey: ["users", "user", "modules", "detail", "chemistry"],
    });
    expect(repository.get).toHaveBeenCalledTimes(3);
    await client.invalidateQueries();
    await client.fetchQuery(options);
    expect(repository.get).toHaveBeenCalledTimes(4);
  } finally {
    client.clear();
  }
});

it("reads a stored module without a network request when offline", async () => {
  vi.spyOn(navigator, "onLine", "get").mockReturnValue(false);
  const { client, module, repository, findOffline, options } = setup();
  findOffline.mockResolvedValue({ module });
  try {
    expect(await client.fetchQuery(options)).toEqual(module);
    expect(repository.get).not.toHaveBeenCalled();
  } finally {
    client.clear();
  }
});

it("uses offline data after a request failure and preserves errors without a fallback", async () => {
  const { client, module, repository, findOffline, options } = setup();
  repository.get.mockRejectedValue(new Error("connection failed"));
  findOffline.mockResolvedValueOnce({ module });
  try {
    expect(await client.fetchQuery(options)).toEqual(module);
    client.clear();
    await expect(
      client.fetchQuery({ ...options, retry: false }),
    ).rejects.toThrow("connection failed");
  } finally {
    client.clear();
  }
});

it("does not retain data in a new client after a page reload", async () => {
  const { client, options } = setup();
  const freshClient = createQueryClient();
  try {
    await client.fetchQuery(options);
    expect(freshClient.getQueryData(options.queryKey)).toBeUndefined();
  } finally {
    client.clear();
    freshClient.clear();
  }
});

it("caches list pages, separates searches and reloads after a write", async () => {
  const { client, module } = setup();
  const repository = {
    listPinned: vi.fn().mockResolvedValue([]),
    listPage: vi
      .fn()
      .mockResolvedValueOnce({ modules: [module], hasMore: true })
      .mockResolvedValue({
        modules: [{ ...module, id: "second" }],
        hasMore: false,
      }),
  };
  const options = moduleListQueryOptions({
    userId: "user",
    query: "",
    repository,
  });
  const observer = new InfiniteQueryObserver(client, options);
  try {
    await client.fetchInfiniteQuery(options);
    await observer.fetchNextPage();
    expect(repository.listPage).toHaveBeenNthCalledWith(2, "", 1, 20);
    expect(repository.listPinned).not.toHaveBeenCalled();
    expect(client.getQueryData(options.queryKey)?.pages).toHaveLength(2);
    await client.fetchInfiniteQuery(options);
    expect(repository.listPage).toHaveBeenCalledTimes(2);
    await client.fetchInfiniteQuery(
      moduleListQueryOptions({ userId: "user", query: "cell", repository }),
    );
    expect(repository.listPage).toHaveBeenLastCalledWith("cell", 0, 20);
    await client.invalidateQueries({ queryKey: moduleKeys.all("user") });
    await client.fetchInfiniteQuery(options);
    expect(repository.listPage).toHaveBeenLastCalledWith("", 0, 20);
  } finally {
    observer.destroy();
    client.clear();
  }
});

it("filters offline pinned and unpinned modules together", async () => {
  vi.spyOn(navigator, "onLine", "get").mockReturnValue(false);
  const { client, module } = setup();
  const repository = { listPinned: vi.fn(), listPage: vi.fn() };
  const offlineService = {
    list: vi
      .fn()
      .mockResolvedValue([
        { module: { ...module, id: "pinned", isPinned: true, name: "Chemia" } },
        { module: { ...module, isPinned: false } },
      ]),
  };
  try {
    const result = await client.fetchInfiniteQuery(
      moduleListQueryOptions({
        userId: "user",
        query: "brak",
        repository,
        offlineService,
      }),
    );
    expect(result.pages[0].pinned).toHaveLength(0);
    expect(result.pages[0].modules).toHaveLength(0);
    expect(result.pages[0].hasMore).toBe(false);
    expect(repository.listPage).not.toHaveBeenCalled();
  } finally {
    client.clear();
  }
});

it("counts pinned rows in the next server offset and never fetches a separate pinned list", async () => {
  const { client, module } = setup();
  const repository = {
    listPinned: vi.fn(),
    listPage: vi
      .fn()
      .mockResolvedValueOnce({
        modules: Array.from({ length: 20 }, (_, i) => ({
          ...module,
          id: String(i),
          isPinned: true,
        })),
        hasMore: true,
      })
      .mockResolvedValue({
        modules: [{ ...module, id: "regular", isPinned: false }],
        hasMore: false,
      }),
  };
  const options = moduleListQueryOptions({
    userId: "user",
    query: "",
    repository,
  });
  const observer = new InfiniteQueryObserver(client, options);
  try {
    await client.fetchInfiniteQuery(options);
    await observer.fetchNextPage();
    expect(repository.listPage).toHaveBeenLastCalledWith("", 20, 20);
    expect(repository.listPinned).not.toHaveBeenCalled();
    expect(client.getQueryData(options.queryKey)?.pages[0].pinned).toHaveLength(
      20,
    );
  } finally {
    client.clear();
  }
});
