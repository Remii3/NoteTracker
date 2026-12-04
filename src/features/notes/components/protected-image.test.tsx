// @vitest-environment jsdom
import { cleanup, screen, waitFor } from "@testing-library/react";
import { render } from "@/test/render";
import { afterEach, expect, it, vi } from "vitest";
import { ProtectedImage } from "./protected-image";
import type { TopicImage } from "../types/topic-image";
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});
it("shares a file between thumbnail and preview and releases their object URLs", async () => {
  vi.stubGlobal("IntersectionObserver", undefined);
  const createObjectURL = vi
    .fn()
    .mockReturnValueOnce("blob:thumb")
    .mockReturnValueOnce("blob:preview");
  const revokeObjectURL = vi.fn();
  const NativeURL = URL;
  vi.stubGlobal(
    "URL",
    class extends NativeURL {
      static createObjectURL = createObjectURL;
      static revokeObjectURL = revokeObjectURL;
    },
  );
  let finish!: (blob: Blob) => void;
  const download = vi.fn().mockReturnValue(
    new Promise<Blob>((resolve) => {
      finish = resolve;
    }),
  );
  const image: TopicImage = {
    id: "image",
    topicId: "topic",
    storageKey: "key",
    originalFilename: "photo.png",
    format: "png",
    width: 10,
    height: 10,
    bytes: 10,
    position: 0,
    url: "",
  };
  const view = render(
    <>
      <ProtectedImage image={image} service={{ download }} lazy />
      <ProtectedImage image={image} service={{ download }} />
    </>,
  );
  await waitFor(() => expect(download).toHaveBeenCalledTimes(1));
  expect(screen.queryByRole("img")).toBeNull();
  finish(new Blob(["image"]));
  await waitFor(() =>
    expect(screen.getAllByRole("img", { name: "photo.png" })).toHaveLength(2),
  );
  expect(download).toHaveBeenCalledTimes(1);
  view.unmount();
  expect(revokeObjectURL).toHaveBeenCalledWith("blob:thumb");
  expect(revokeObjectURL).toHaveBeenCalledWith("blob:preview");
});
