// @vitest-environment jsdom
import { QueryClient } from "@tanstack/react-query";
import { cleanup, fireEvent, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { render } from "@/test/render";
import { afterEach, expect, it, vi } from "vitest";
import { GalleryPage } from "./gallery-page";
import type { TopicImagesService } from "../data/topic-images-service";
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});
it("shows metadata before a slow image and restores sections, search and scrolling on return", async () => {
  vi.stubGlobal("IntersectionObserver", undefined);
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: 300000 } },
  });
  const image = {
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
        hasMore: false,
        total: 1,
      },
    ],
    hasMore: false,
  });
  const download = vi.fn().mockReturnValue(new Promise(() => {}));
  const service = {
    listGallerySections,
    download,
  } as unknown as TopicImagesService;
  const mount = () =>
    render(
      <MemoryRouter>
        <GalleryPage
          moduleId="module"
          sortMode="manual"
          service={service}
          onOpenTopic={vi.fn()}
        />
      </MemoryRouter>,
      client,
    );
  try {
    const first = mount();
    await screen.findByRole("heading", { name: "Rozdział" });
    await waitFor(() => expect(download).toHaveBeenCalledTimes(1));
    expect(screen.queryByRole("img", { name: "photo.png" })).toBeNull();
    fireEvent.change(screen.getByRole("searchbox"), {
      target: { value: "Rozdział" },
    });
    await waitFor(() => expect(listGallerySections).toHaveBeenCalledTimes(2));
    await waitFor(() =>
      expect(
        client.getQueryData<{ search: string }>(["gallery-view", "module"])
          ?.search,
      ).toBe("Rozdział"),
    );
    const main = screen.getByRole("main");
    main.scrollTop = 230;
    fireEvent.scroll(main);
    first.unmount();
    mount();
    await screen.findByRole("heading", { name: "Rozdział" });
    expect((screen.getByRole("searchbox") as HTMLInputElement).value).toBe(
      "Rozdział",
    );
    expect(screen.getByRole("main").scrollTop).toBe(230);
    expect(listGallerySections).toHaveBeenCalledTimes(2);
  } finally {
    client.clear();
  }
});
