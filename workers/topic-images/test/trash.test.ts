import { afterEach, expect, it, vi } from "vitest";
import worker from "../src/index";

const trashId = "40000001-0000-4000-8000-000000000000";
function setup({ purgeFails = false, r2Fails = false } = {}) {
  const events: string[] = [];
  const deleteImages = vi.fn(async () => {
    events.push("r2-delete");
    if (r2Fails) throw new Error("R2 unavailable");
  });
  const fetchMock = vi.fn(async (url: string) => {
    if (url.endsWith("/auth/v1/user"))
      return Response.json({ id: trashId, email: "user@example.com" });
    if (url.endsWith("/rpc/purge_trash_item")) {
      events.push("db-purge");
      return purgeFails
        ? Response.json({ code: "P0001" }, { status: 400 })
        : new Response(null, { status: 204 });
    }
    if (url.includes("/trash_image_deletions?")) {
      events.push("read-queue");
      return Response.json([{ storage_key: "user/image.webp" }]);
    }
    if (url.endsWith("/rpc/complete_trash_image_deletions")) {
      events.push("acknowledge");
      return new Response(null, { status: 204 });
    }
    throw new Error(`Unexpected request: ${url}`);
  });
  vi.stubGlobal("fetch", fetchMock);
  vi.spyOn(console, "error").mockImplementation(() => {});
  const env = {
    SUPABASE_URL: "https://example.supabase.co",
    SUPABASE_PUBLISHABLE_KEY: "public-test",
    SUPABASE_SECRET_KEY: "private-test",
    ALLOWED_ORIGINS: "https://app.example.com",
    AUTH_RATE_LIMITER: { limit: async () => ({ success: true }) },
    WRITE_RATE_LIMITER: { limit: async () => ({ success: true }) },
    IMAGES: { delete: deleteImages },
  } as unknown as Parameters<typeof worker.fetch>[1];
  const request = new Request(`https://images.example.com/trash/${trashId}`, {
    method: "DELETE",
    headers: { Authorization: "Bearer test-token" },
  });
  return {
    events,
    deleteImages,
    run: () =>
      worker.fetch(request, env, {} as Parameters<typeof worker.fetch>[2]),
  };
}
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

it("commits metadata deletion before deleting R2 objects and acknowledging the queue", async () => {
  const { events, run } = setup();
  expect((await run()).status).toBe(200);
  expect(events).toEqual([
    "db-purge",
    "read-queue",
    "r2-delete",
    "acknowledge",
  ]);
});
it("does not touch R2 if the item was restored or no longer exists", async () => {
  const { events, run, deleteImages } = setup({ purgeFails: true });
  expect((await run()).status).toBe(404);
  expect(deleteImages).not.toHaveBeenCalled();
  expect(events).toEqual(["db-purge"]);
});
it("keeps the cleanup job unacknowledged for retry when R2 fails", async () => {
  const { events, run } = setup({ r2Fails: true });
  expect((await run()).status).toBe(200);
  expect(events).toEqual(["db-purge", "read-queue", "r2-delete"]);
});
