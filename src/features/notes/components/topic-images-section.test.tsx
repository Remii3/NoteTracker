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
}));
vi.mock("../hooks/use-topic-images", () => ({
  useTopicImages: () => ({
    ...state,
    isLoading: false,
    isReordering: false,
    removingId: null,
    error: null,
    remove: vi.fn(),
    reorder: vi.fn(),
  }),
}));
vi.mock("@/components/ui/toast-manager", () => ({ toast: { add: vi.fn() } }));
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
  state.upload.mockReset().mockResolvedValue({ uploaded: [], failed: [] });
});
afterEach(cleanup);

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
