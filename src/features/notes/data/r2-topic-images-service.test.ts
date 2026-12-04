import type { SupabaseClient } from "@supabase/supabase-js";
import { afterEach, expect, it, vi } from "vitest";
import type { Database } from "@/lib/supabase/database.types";
import { R2TopicImagesService } from "./r2-topic-images-service";

function service() {
  const client = {
    auth: {
      getSession: async () => ({
        data: { session: { access_token: "token" } },
        error: null,
      }),
    },
  } as unknown as SupabaseClient<Database>;
  return new R2TopicImagesService(client, "https://images.example");
}
function metadata(id: string) {
  return {
    id,
    topicId: "topic",
    storageKey: id,
    originalFilename: id,
    format: "png",
    width: 10,
    height: 10,
    bytes: 10,
    position: 0,
  };
}
afterEach(() => vi.unstubAllGlobals());

it("fetches only the requested page of image files", async () => {
  const fetchMock = vi.fn().mockImplementation(async (url: string) => {
    if (url.includes("/topics/"))
      return Response.json({
        images: Array.from({ length: 8 }, (_, index) =>
          metadata(String(index)),
        ),
        total: 25,
        hasMore: true,
      });
    return new Response(new Blob(["image"]));
  });
  vi.stubGlobal("fetch", fetchMock);
  vi.stubGlobal("URL", {
    createObjectURL: vi.fn(() => "blob:test"),
    revokeObjectURL: vi.fn(),
  });
  const page = await service().listPage("topic", 8, 8);
  expect(fetchMock.mock.calls[0][0]).toBe(
    "https://images.example/topics/topic/images?offset=8&limit=8",
  );
  expect(fetchMock).toHaveBeenCalledTimes(9);
  expect(page.images).toHaveLength(8);
  expect(page.total).toBe(25);
});

it("releases every successful blob in a failed download batch", async () => {
  const createObjectURL = vi
    .fn()
    .mockReturnValueOnce("blob:a")
    .mockReturnValueOnce("blob:c");
  const revokeObjectURL = vi.fn();
  vi.stubGlobal("URL", { createObjectURL, revokeObjectURL });
  vi.stubGlobal(
    "fetch",
    vi.fn().mockImplementation(async (url: string) => {
      if (url.includes("/topics/"))
        return Response.json({
          images: [metadata("a"), metadata("b"), metadata("c")],
          total: 3,
          hasMore: false,
        });
      return url.endsWith("/b")
        ? new Response(null, { status: 500 })
        : new Response(new Blob(["image"]));
    }),
  );
  await expect(service().listPage("topic", 0, 8)).rejects.toThrow();
  expect(revokeObjectURL).toHaveBeenCalledWith("blob:a");
  expect(revokeObjectURL).toHaveBeenCalledWith("blob:c");
  expect(revokeObjectURL).toHaveBeenCalledTimes(2);
});

it("returns gallery metadata without waiting for image downloads", async () => {
  const fetchMock = vi.fn().mockResolvedValue(
    Response.json({
      sections: [
        {
          chapterId: "chapter",
          chapterSlug: "chapter",
          chapterTitle: "Chapter",
          images: [metadata("a"), metadata("b")],
          hasMore: false,
          total: 2,
        },
      ],
      hasMore: false,
    }),
  );
  vi.stubGlobal("fetch", fetchMock);
  const page = await service().listGallerySections(
    "module",
    "manual",
    4,
    0,
    8,
    "",
    true,
  );
  expect(fetchMock).toHaveBeenCalledTimes(1);
  expect(page.sections[0].images.map((image) => image.url)).toEqual(["", ""]);
  expect(page.sections[0].total).toBe(2);
});

it("returns topic metadata without downloading any image files", async () => {
  const fetchMock = vi
    .fn()
    .mockResolvedValue(
      Response.json({ images: [metadata("a")], total: 10, hasMore: true }),
    );
  vi.stubGlobal("fetch", fetchMock);
  const page = await service().listMetadataPage("topic", 0, 8);
  expect(page.images[0].url).toBe("");
  expect(page.total).toBe(10);
  expect(fetchMock).toHaveBeenCalledTimes(1);
});
