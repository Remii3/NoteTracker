// @vitest-environment jsdom
import { renderHook } from "@/test/render";
import { act, cleanup, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type { TopicImage } from "../types/topic-image";
import type {
  TopicImagesPage,
  TopicImagesService,
} from "../data/topic-images-service";
import { useTopicImages } from "./use-topic-images";

function image(id: string): TopicImage {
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
    url: `blob:${id}`,
  };
}
function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason: Error) => void;
  const promise = new Promise<T>((yes, no) => {
    resolve = yes;
    reject = no;
  });
  return { promise, resolve, reject };
}
function setup() {
  const listPage = vi.fn<TopicImagesService["listPage"]>();
  const upload = vi.fn<TopicImagesService["upload"]>();
  const reorder = vi.fn<TopicImagesService["reorder"]>();
  const remove = vi.fn<TopicImagesService["remove"]>().mockResolvedValue();
  const service = {
    listPage,
    upload,
    reorder,
    remove,
  } as unknown as TopicImagesService;
  return { listPage, upload, reorder, remove, service };
}
beforeEach(() => vi.stubGlobal("URL", { revokeObjectURL: vi.fn() }));
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

it("loads eight images per page and preserves existing images on a page failure", async () => {
  const { service, listPage } = setup();
  const first = Array.from({ length: 8 }, (_, index) => image(String(index)));
  listPage
    .mockResolvedValueOnce({ images: first, total: 10, hasMore: true })
    .mockRejectedValueOnce(new Error("Offline"))
    .mockResolvedValueOnce({
      images: [image("8"), image("9")],
      total: 10,
      hasMore: false,
    });
  const { result } = renderHook(() => useTopicImages(service, "topic"));
  await waitFor(() => expect(result.current.hasLoaded).toBe(true));
  expect(listPage).toHaveBeenCalledWith("topic", 0, 8);
  await act(() => result.current.loadMore());
  expect(result.current.images).toHaveLength(8);
  expect(result.current.error).toBe("Offline");
  await act(() => result.current.retry());
  expect(listPage).toHaveBeenLastCalledWith("topic", 8, 8);
  expect(result.current.images).toHaveLength(10);
  expect(result.current.hasMore).toBe(false);
});

it("releases image URLs when a response arrives after leaving the topic", async () => {
  const { service, listPage } = setup();
  const pending = deferred<TopicImagesPage>();
  listPage.mockReturnValue(pending.promise);
  const { unmount } = renderHook(() => useTopicImages(service, "topic"));
  await waitFor(() => expect(listPage).toHaveBeenCalledOnce());
  unmount();
  await act(async () =>
    pending.resolve({ images: [image("late")], total: 1, hasMore: false }),
  );
  expect(URL.revokeObjectURL).toHaveBeenCalledWith("blob:late");
});

it("blocks uploads during initial loading and locks concurrent mutations synchronously", async () => {
  const { service, listPage, upload, remove } = setup();
  const initial = deferred<TopicImagesPage>();
  const pendingUpload =
    deferred<Awaited<ReturnType<TopicImagesService["upload"]>>>();
  listPage.mockReturnValue(initial.promise);
  upload.mockReturnValue(pendingUpload.promise);
  const { result } = renderHook(() => useTopicImages(service, "topic"));
  const files = [new File([], "a.png")];
  await act(() => result.current.upload(files));
  expect(upload).not.toHaveBeenCalled();
  await act(async () =>
    initial.resolve({ images: [], total: 0, hasMore: false }),
  );
  let uploading!: Promise<unknown>;
  act(() => {
    uploading = result.current.upload(files);
  });
  await act(() => result.current.remove("a"));
  expect(remove).not.toHaveBeenCalled();
  await act(async () => {
    pendingUpload.resolve({ uploaded: [image("a")], failed: [] });
    await uploading;
  });
  expect(result.current.images.map((item) => item.id)).toEqual(["a"]);
});

it("rejects partial reordering and blocks uploads while a full reorder is pending", async () => {
  const { service, listPage, upload, reorder } = setup();
  listPage
    .mockResolvedValueOnce({ images: [image("a")], total: 2, hasMore: true })
    .mockResolvedValueOnce({ images: [image("b")], total: 2, hasMore: false });
  const { result } = renderHook(() => useTopicImages(service, "topic"));
  await waitFor(() => expect(result.current.hasLoaded).toBe(true));
  await act(() => result.current.reorder(["a"]));
  expect(reorder).not.toHaveBeenCalled();
  await act(() => result.current.loadMore());
  const pending = deferred<void>();
  reorder.mockReturnValue(pending.promise);
  let reordering!: Promise<boolean>;
  act(() => {
    reordering = result.current.reorder(["b", "a"]);
  });
  await act(() => result.current.upload([new File([], "c.png")]));
  expect(upload).not.toHaveBeenCalled();
  await act(async () => {
    pending.reject(new Error("Save failed"));
    await reordering;
  });
  expect(result.current.images.map((item) => item.id)).toEqual(["a", "b"]);
});

it("keeps the pagination offset correct when removing a loaded image", async () => {
  const { service, listPage } = setup();
  listPage
    .mockResolvedValueOnce({
      images: [image("a"), image("b")],
      total: 3,
      hasMore: true,
    })
    .mockResolvedValueOnce({ images: [image("c")], total: 2, hasMore: false });
  const { result } = renderHook(() => useTopicImages(service, "topic"));
  await waitFor(() => expect(result.current.hasLoaded).toBe(true));
  await act(() => result.current.remove("a"));
  await act(() => result.current.loadMore());
  expect(listPage).toHaveBeenLastCalledWith("topic", 1, 8);
  expect(result.current.images.map((item) => item.id)).toEqual(["b", "c"]);
});

it("reorders a loaded prefix relative to a neighbour and rolls back a failed save", async () => {
  const { service, listPage, reorder } = setup();
  const moveRelative = vi.fn<NonNullable<TopicImagesService["moveRelative"]>>();
  service.moveRelative = moveRelative;
  listPage
    .mockResolvedValueOnce({
      images: [image("a"), image("b")],
      total: 10,
      hasMore: true,
    })
    .mockResolvedValueOnce({ images: [image("c")], total: 10, hasMore: true });
  const { result } = renderHook(() => useTopicImages(service, "topic"));
  await waitFor(() => expect(result.current.hasLoaded).toBe(true));
  const pending = deferred<void>();
  moveRelative.mockReturnValueOnce(pending.promise);
  let moving!: Promise<boolean>;
  act(() => {
    moving = result.current.reorder(["b", "a"], "b");
  });
  expect(result.current.images.map((i) => i.id)).toEqual(["b", "a"]);
  expect(moveRelative).toHaveBeenCalledWith("topic", "b", "a", true);
  await act(async () => {
    pending.reject(new Error("Save failed"));
    await moving;
  });
  expect(result.current.images.map((i) => i.id)).toEqual(["a", "b"]);
  moveRelative.mockResolvedValueOnce(undefined);
  await act(() => result.current.reorder(["b", "a"], "a"));
  expect(moveRelative).toHaveBeenLastCalledWith("topic", "a", "b", false);
  expect(reorder).not.toHaveBeenCalled();
  await act(() => result.current.loadMore());
  expect(listPage).toHaveBeenLastCalledWith("topic", 2, 8);
  expect(result.current.images.map((i) => i.id)).toEqual(["b", "a", "c"]);
});

it("reuses cached metadata on return and invalidates it after an image mutation", async () => {
  const { QueryClient } = await import("@tanstack/react-query");
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: 300000 } },
  });
  const { service, listPage } = setup();
  const listMetadataPage = vi
    .fn()
    .mockResolvedValue({
      images: [{ ...image("a"), url: "" }],
      total: 1,
      hasMore: false,
    });
  service.listMetadataPage = listMetadataPage;
  try {
    const first = renderHook(() => useTopicImages(service, "topic"), client);
    await waitFor(() => expect(first.result.current.hasLoaded).toBe(true));
    first.unmount();
    const second = renderHook(() => useTopicImages(service, "topic"), client);
    await waitFor(() => expect(second.result.current.hasLoaded).toBe(true));
    expect(listMetadataPage).toHaveBeenCalledTimes(1);
    expect(listPage).not.toHaveBeenCalled();
    await act(() => second.result.current.remove("a"));
    expect(
      client.getQueryState(["topic-image-pages", "topic", 0, 8])?.isInvalidated,
    ).toBe(true);
    second.unmount();
  } finally {
    client.clear();
  }
});
