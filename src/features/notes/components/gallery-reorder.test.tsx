// @vitest-environment jsdom
import { act, cleanup, screen, waitFor } from "@testing-library/react";
import { render } from "@/test/render";
import { MemoryRouter } from "react-router";
import { afterEach, expect, it, vi } from "vitest";
import type { ComponentProps, ReactNode } from "react";
import type { DndContext } from "@dnd-kit/core";
import type { TopicImagesService } from "../data/topic-images-service";
import type { GalleryImage } from "../types/topic-image";
import { GalleryPage } from "./gallery-page";
const handlers = vi.hoisted(() => ({
  end: null as ComponentProps<typeof DndContext>["onDragEnd"] | null,
}));
vi.mock("@dnd-kit/core", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@dnd-kit/core")>()),
  DndContext: ({
    children,
    onDragEnd,
  }: {
    children: ReactNode;
    onDragEnd: ComponentProps<typeof DndContext>["onDragEnd"];
  }) => {
    handlers.end = onDragEnd;
    return <div>{children}</div>;
  },
  DragOverlay: () => null,
}));
vi.mock("./sortable-image", () => ({
  SortableImage: ({
    image,
    isEditing,
    disabled,
    footer,
  }: {
    image: GalleryImage;
    isEditing: boolean;
    disabled: boolean;
    footer: ReactNode;
  }) => (
    <div
      data-testid="image"
      data-id={image.id}
      data-editing={isEditing}
      data-disabled={disabled}
    >
      {image.id}
      {footer}
    </div>
  ),
  ImageContent: () => null,
}));
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  handlers.end = null;
});
function image(id: string, topicId = "topic"): GalleryImage {
  return {
    id,
    topicId,
    topicTitle: topicId,
    topicSlug: topicId,
    chapterId: "chapter",
    chapterSlug: "chapter",
    chapterTitle: "Chapter",
    storageKey: id,
    originalFilename: id,
    format: "webp",
    width: 10,
    height: 10,
    bytes: 10,
    position: 0,
    url: "",
  };
}
function setup(moveRelative: TopicImagesService["moveRelative"]) {
  vi.stubGlobal("IntersectionObserver", undefined);
  const NativeURL = URL;
  vi.stubGlobal(
    "URL",
    class extends NativeURL {
      static revokeObjectURL = vi.fn();
    },
  );
  const listGallerySections = vi
    .fn()
    .mockResolvedValue({
      sections: [
        {
          chapterId: "chapter",
          chapterSlug: "chapter",
          chapterTitle: "Chapter",
          images: [image("a"), image("b"), image("other", "other-topic")],
          total: 20,
          hasMore: true,
        },
      ],
      hasMore: false,
    });
  const service = {
    listGallerySections,
    moveRelative,
  } as unknown as TopicImagesService;
  render(
    <MemoryRouter>
      <GalleryPage
        moduleId="module"
        sortMode="manual"
        service={service}
        isEditing
        onOpenTopic={vi.fn()}
      />
    </MemoryRouter>,
  );
  return { listGallerySections };
}
function order() {
  return screen.getAllByTestId("image").map((row) => row.dataset.id);
}
function drop(active: string, over: string) {
  handlers.end!({ active: { id: active }, over: { id: over } } as Parameters<
    NonNullable<typeof handlers.end>
  >[0]);
}
it("moves only within a topic on a partial gallery page and keeps the optimistic order", async () => {
  let finish!: () => void;
  const moveRelative = vi.fn().mockReturnValue(
    new Promise<void>((resolve) => {
      finish = resolve;
    }),
  );
  const { listGallerySections } = setup(moveRelative);
  await screen.findByText("a");
  act(() => drop("a", "other"));
  expect(moveRelative).not.toHaveBeenCalled();
  expect(order()).toEqual(["a", "b", "other"]);
  act(() => drop("a", "b"));
  expect(order()).toEqual(["b", "a", "other"]);
  expect(moveRelative).toHaveBeenCalledWith("topic", "a", "b", false);
  expect(
    screen
      .getAllByTestId("image")
      .every((row) => row.dataset.disabled === "true"),
  ).toBe(true);
  await act(async () => {
    finish();
  });
  await waitFor(() =>
    expect(
      screen
        .getAllByTestId("image")
        .every((row) => row.dataset.disabled === "false"),
    ).toBe(true),
  );
  expect(order()).toEqual(["b", "a", "other"]);
  expect(listGallerySections).toHaveBeenCalledTimes(1);
});
it("rolls back a failed gallery move without fetching more chapters", async () => {
  const moveRelative = vi.fn().mockRejectedValue(new Error("Save failed"));
  const { listGallerySections } = setup(moveRelative);
  await screen.findByText("a");
  await act(async () => drop("b", "a"));
  await screen.findByRole("alert");
  expect(moveRelative).toHaveBeenCalledWith("topic", "b", "a", true);
  expect(order()).toEqual(["a", "b", "other"]);
  expect(listGallerySections).toHaveBeenCalledTimes(1);
});
