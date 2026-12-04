// @vitest-environment jsdom
import { render } from "@/test/render";
import { cleanup, fireEvent, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { MemoryRouter, useLocation, useNavigate } from "react-router";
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

function NavigationState() {
  const location = useLocation();
  const navigate = useNavigate();
  return (
    <>
      <output data-testid="url">{location.search}</output>
      <button onClick={() => navigate(-1)}>Wstecz przeglądarki</button>
    </>
  );
}

it("fetches separate chapter pages and supports URL, browser back and filter reset", async () => {
  const listGallerySections = vi
    .fn()
    .mockImplementation(async (_module, _sort, _size, offset) => ({
      sections: [
        {
          chapterId: `chapter-${offset}`,
          chapterSlug: `chapter-${offset}`,
          chapterTitle: `Rozdział ${offset}`,
          images: [],
          total: 1,
          hasMore: false,
        },
      ],
      hasMore: offset < 16,
    }));
  render(
    <MemoryRouter initialEntries={["/gallery?page=2&keep=yes"]}>
      <NavigationState />
      <GalleryPage
        moduleId="module"
        sortMode="manual"
        service={{ listGallerySections } as unknown as TopicImagesService}
        onOpenTopic={vi.fn()}
      />
    </MemoryRouter>,
  );
  await screen.findByRole("heading", { name: "Rozdział 8" });
  expect(listGallerySections).toHaveBeenLastCalledWith(
    "module",
    "manual",
    4,
    8,
    8,
    "",
    true,
  );
  fireEvent.click(screen.getByRole("button", { name: "Następna" }));
  await screen.findByRole("heading", { name: "Rozdział 16" });
  expect(screen.queryByRole("heading", { name: "Rozdział 8" })).toBeNull();
  expect(screen.getByTestId("url").textContent).toBe("?page=3&keep=yes");
  expect(
    (screen.getByRole("button", { name: "Następna" }) as HTMLButtonElement)
      .disabled,
  ).toBe(true);
  fireEvent.click(screen.getByRole("button", { name: "Wstecz przeglądarki" }));
  await screen.findByRole("heading", { name: "Rozdział 8" });
  fireEvent.change(screen.getByRole("searchbox"), {
    target: { value: "Kości" },
  });
  await screen.findByRole("heading", { name: "Rozdział 0" });
  expect(listGallerySections).toHaveBeenLastCalledWith(
    "module",
    "manual",
    4,
    0,
    8,
    "Kości",
    true,
  );
  expect(screen.getByTestId("url").textContent).toBe("?keep=yes");
});

it("retries a failed chapter page at the same offset", async () => {
  const listGallerySections = vi
    .fn()
    .mockRejectedValueOnce(new Error("Offline"))
    .mockResolvedValue({ sections: [], hasMore: false });
  render(
    <MemoryRouter initialEntries={["/gallery?page=4"]}>
      <GalleryPage
        moduleId="module"
        sortMode="manual"
        service={{ listGallerySections } as unknown as TopicImagesService}
        onOpenTopic={vi.fn()}
      />
    </MemoryRouter>,
  );
  await screen.findByRole("alert");
  fireEvent.click(screen.getByRole("button", { name: "Spróbuj ponownie" }));
  await screen.findByText("Na tej stronie nie ma rozdziałów ze zdjęciami");
  expect(listGallerySections).toHaveBeenCalledTimes(2);
  expect(listGallerySections).toHaveBeenLastCalledWith(
    "module",
    "manual",
    4,
    24,
    8,
    "",
    true,
  );
  expect(
    (screen.getByRole("button", { name: "Poprzednia" }) as HTMLButtonElement)
      .disabled,
  ).toBe(false);
});
