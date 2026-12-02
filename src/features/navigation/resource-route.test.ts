// @vitest-environment jsdom
import { afterEach, expect, it, vi } from "vitest";
import { createQueryClient } from "@/lib/query-client";
const mocks = vi.hoisted(() => ({ from: vi.fn(), offline: vi.fn() }));
vi.mock("@/lib/supabase/client", () => ({ supabase: { from: mocks.from } }));
vi.mock("@/features/notes/offline/offline-storage", () => ({
  listOfflineModules: mocks.offline,
}));
import { resourceRouteOptions } from "./resource-route";
afterEach(() => {
  vi.clearAllMocks();
  vi.unstubAllGlobals();
});
function response(data: unknown, error: unknown = null) {
  const chain = {
    select: vi.fn(),
    eq: vi.fn(),
    is: vi.fn(),
    maybeSingle: vi.fn().mockResolvedValue({ data, error }),
  };
  chain.select.mockReturnValue(chain);
  chain.eq.mockReturnValue(chain);
  chain.is.mockReturnValue(chain);
  mocks.from.mockReturnValue(chain);
  return chain;
}
it.each(["c", "t", "s"] as const)(
  "resolves %s directly and scopes the read to the current user",
  async (kind) => {
    const chain = response(
      kind === "t"
        ? { chapter_id: "chapter", chapters: { module_id: "module" } }
        : { module_id: "module" },
    );
    const client = createQueryClient();
    try {
      expect(
        await client.fetchQuery(resourceRouteOptions("user", kind, "resource")),
      ).toEqual({
        moduleId: "module",
        ...(kind === "c"
          ? { chapterId: "resource" }
          : kind === "t"
            ? { chapterId: "chapter", topicId: "resource" }
            : {}),
      });
      expect(chain.eq).toHaveBeenCalledWith("user_id", "user");
    } finally {
      client.clear();
    }
  },
);
it("does not resurrect a missing or inaccessible resource from offline data after an online response", async () => {
  response(null);
  mocks.offline.mockResolvedValue([
    {
      module: { id: "module" },
      chapters: [],
      topics: [{ id: "topic", chapterId: "chapter" }],
    },
  ]);
  const client = createQueryClient();
  try {
    expect(
      await client.fetchQuery(resourceRouteOptions("user", "t", "topic")),
    ).toBeNull();
    expect(mocks.offline).not.toHaveBeenCalled();
  } finally {
    client.clear();
  }
});
it("opens a saved topic offline without a server request", async () => {
  vi.stubGlobal("navigator", { onLine: false });
  mocks.offline.mockResolvedValue([
    {
      module: { id: "module" },
      chapters: [],
      topics: [{ id: "topic", chapterId: "chapter" }],
    },
  ]);
  const client = createQueryClient();
  try {
    expect(
      await client.fetchQuery(resourceRouteOptions("user", "t", "topic")),
    ).toEqual({ moduleId: "module", chapterId: "chapter", topicId: "topic" });
    expect(mocks.from).not.toHaveBeenCalled();
  } finally {
    client.clear();
  }
});
