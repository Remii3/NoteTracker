// @vitest-environment jsdom
import { render } from "@/test/render";
import { cleanup, fireEvent, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { MemoryRouter } from "react-router";
import type { TopicImagesService } from "../data/topic-images-service";
import type { GalleryImage } from "../types/topic-image";
import { GalleryPage } from "./gallery-page";

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

it("keeps existing images and retries a failed chapter page rather than fetching other chapters", async () => {
  vi.stubGlobal("IntersectionObserver", undefined);
  const NativeURL = URL;
  vi.stubGlobal(
    "URL",
    class extends NativeURL {
      static revokeObjectURL = vi.fn();
    },
  );
  const image: GalleryImage = {
    id: "one",
    topicId: "topic",
    storageKey: "one",
    originalFilename: "one.png",
    format: "png",
    width: 10,
    height: 10,
    bytes: 10,
    position: 0,
    url: "blob:one",
    chapterId: "chapter",
    chapterSlug: "chapter",
    chapterTitle: "Rozdział",
    topicSlug: "topic",
    topicTitle: "Temat",
  };
  const listGallerySections = vi.fn().mockResolvedValue({
    sections: [
      {
        chapterId: "chapter",
        chapterSlug: "chapter",
        chapterTitle: "Rozdział",
        images: [image],
        total: 2,
        hasMore: true,
      },
    ],
    hasMore: false,
  });
  const listChapterGallery = vi
    .fn()
    .mockRejectedValueOnce(new Error("Offline"))
    .mockResolvedValueOnce({
      images: [
        { ...image, id: "two", url: "blob:two", originalFilename: "two.png" },
      ],
      total: 2,
      hasMore: false,
    });
  render(
    <MemoryRouter>
      <GalleryPage
        moduleId="module"
        sortMode="manual"
        service={
          {
            listGallerySections,
            listChapterGallery,
          } as unknown as TopicImagesService
        }
        onOpenTopic={vi.fn()}
      />
    </MemoryRouter>,
  );
  await screen.findByRole("img", { name: "one.png" });
  fireEvent.click(
    screen.getByRole("button", { name: "Pokaż więcej w rozdziale" }),
  );
  await screen.findByRole("alert");
  expect(screen.getByRole("img", { name: "one.png" })).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "Spróbuj ponownie" }));
  await screen.findByRole("img", { name: "two.png" });
  expect(listGallerySections).toHaveBeenCalledTimes(1);
  expect(listGallerySections).toHaveBeenCalledWith(
    "module",
    "manual",
    4,
    0,
    8,
    "",
    true,
  );
  expect(listChapterGallery).toHaveBeenCalledTimes(2);
  expect(listChapterGallery).toHaveBeenLastCalledWith(
    "module",
    "chapter",
    1,
    4,
    true,
  );
});
