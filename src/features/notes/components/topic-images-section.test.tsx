// @vitest-environment jsdom
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type { TopicImage } from "../types/topic-image";
import type { TopicImagesService } from "../data/topic-images-service";
import { TopicImagesSection } from "./topic-images-section";

const state = vi.hoisted(() => ({
  images: [] as TopicImage[],
  upload: vi.fn(),
  isUploading: false,
  isLoading: false,
  error: null as string | null,
  hasLoaded: true,
  hasMore: false,
  isBusy: false,
  loadMore: vi.fn(),
  retry: vi.fn(),
}));
vi.mock("../hooks/use-topic-images", () => ({
  useTopicImages: () => ({
    total: state.images.length,
    isLoadingMore: false,
    canRetry: Boolean(state.error),
    isReordering: false,
    removingId: null,
    remove: vi.fn(),
    reorder: vi.fn(),
    ...state,
  }),
}));
vi.mock("@/components/ui/toast-manager", () => ({ toast: { add: vi.fn() } }));
vi.mock("./protected-image", () => ({
  ProtectedImage: ({
    image,
    service,
  }: {
    image: TopicImage;
    service: TopicImagesService;
  }) => (
    <img
      alt={image.originalFilename}
      data-protected={Boolean(service.download)}
    />
  ),
}));
const service = {} as TopicImagesService;
const image: TopicImage = {
  id: "image",
  topicId: "topic",
  storageKey: "image.png",
  originalFilename: "image.png",
  format: "png",
  width: 100,
  height: 100,
  bytes: 100,
  position: 0,
  url: "/image.png",
};
beforeEach(() => {
  state.images = [];
  state.isUploading = false;
  state.isLoading = false;
  state.error = null;
  state.hasLoaded = true;
  state.hasMore = false;
  state.isBusy = false;
  state.loadMore.mockReset();
  state.retry.mockReset();
  state.upload.mockReset().mockResolvedValue({ uploaded: [], failed: [] });
});
afterEach(cleanup);

it("requests remaining topic gallery pages only after clicking", async () => {
  state.images = [image];
  state.hasMore = true;
  render(
    <TopicImagesSection topicId="topic" isEditing={false} service={service} />,
  );
  expect(state.loadMore).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("button", { name: /więcej/i }));
  await waitFor(() => expect(state.loadMore).toHaveBeenCalledOnce());
});

it("does not announce an empty topic while loading or after a failure", () => {
  state.isLoading = true;
  state.hasLoaded = false;
  const { rerender } = render(
    <TopicImagesSection topicId="topic" isEditing service={service} />,
  );
  expect(screen.getByText("Ładowanie zdjęć…")).toBeTruthy();
  expect(
    screen.queryByText("Ten temat nie ma jeszcze żadnych zdjęć"),
  ).toBeNull();
  state.isLoading = false;
  state.error = "Błąd pobierania";
  rerender(<TopicImagesSection topicId="topic" isEditing service={service} />);
  expect(
    screen.queryByText("Ten temat nie ma jeszcze żadnych zdjęć"),
  ).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "Spróbuj ponownie" }));
  expect(state.retry).toHaveBeenCalledOnce();
});

it("expands paginated images and disables reordering until all are loaded", () => {
  state.images = [image];
  state.hasMore = true;
  render(<TopicImagesSection topicId="topic" isEditing service={service} />);
  expect(
    (
      screen.getByRole("button", {
        name: /aby zmienić kolejność/,
      }) as HTMLButtonElement
    ).disabled,
  ).toBe(true);
  fireEvent.click(screen.getByRole("button", { name: /Zobacz więcej/ }));
  expect(state.loadMore).toHaveBeenCalledOnce();
});

it("shows the empty message and adds images only through the file picker", async () => {
  const { container } = render(
    <TopicImagesSection topicId="topic" isEditing service={service} />,
  );
  expect(
    screen.getByText("Ten temat nie ma jeszcze żadnych zdjęć"),
  ).toBeTruthy();
  const input = container.querySelector("input[type=file]") as HTMLInputElement;
  const click = vi.spyOn(input, "click");
  fireEvent.click(screen.getByRole("button", { name: "Dodaj zdjęcia" }));
  expect(click).toHaveBeenCalledOnce();
  const files = [
    new File(["a"], "a.png", { type: "image/png" }),
    new File(["b"], "b.png", { type: "image/png" }),
  ];
  fireEvent.change(input, { target: { files } });
  await waitFor(() =>
    expect(state.upload).toHaveBeenCalledExactlyOnceWith(files),
  );
});

it("ignores dropped files and preserves the image reorder handle", () => {
  state.images = [image];
  render(<TopicImagesSection topicId="topic" isEditing service={service} />);
  expect(
    screen.getByRole("button", {
      name: "Przeciągnij image.png, aby zmienić kolejność",
    }),
  ).toBeTruthy();
  fireEvent.drop(screen.getByRole("group", { name: "Lista zdjęć" }), {
    dataTransfer: { types: ["Files"], files: [new File([], "new.png")] },
  });
  expect(state.upload).not.toHaveBeenCalled();
});

it("hides upload and reorder controls in preview mode", () => {
  state.images = [image];
  render(
    <TopicImagesSection topicId="topic" isEditing={false} service={service} />,
  );
  expect(screen.queryByRole("button", { name: "Dodaj zdjęcia" })).toBeNull();
  expect(
    screen.queryByRole("button", { name: /aby zmienić kolejność/ }),
  ).toBeNull();
});

it("uses protected images in both thumbnails and preview and loads the next page", async () => {
  state.images = [{ ...image, url: "" }];
  state.hasMore = true;
  state.loadMore.mockResolvedValue(null);
  const protectedService = {
    ...service,
    download: vi.fn(),
    moveRelative: vi.fn(),
  };
  render(
    <TopicImagesSection topicId="topic" isEditing service={protectedService} />,
  );
  expect(screen.queryByText(/Rozwiń wszystkie zdjęcia/)).toBeNull();
  expect(screen.getByAltText("image.png").getAttribute("data-protected")).toBe(
    "true",
  );
  fireEvent.click(screen.getByAltText("image.png"));
  await waitFor(() =>
    expect(screen.getAllByAltText("image.png")).toHaveLength(2),
  );
  expect(
    screen
      .getAllByAltText("image.png")
      .every((element) => element.getAttribute("data-protected") === "true"),
  ).toBe(true);
  fireEvent.click(screen.getByRole("button", { name: "Następne zdjęcie" }));
  await waitFor(() => expect(state.loadMore).toHaveBeenCalledOnce());
});
