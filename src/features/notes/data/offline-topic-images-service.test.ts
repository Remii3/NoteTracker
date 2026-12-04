import { expect, it, vi, afterEach } from "vitest";
import { OfflineTopicImagesService } from "./offline-topic-images-service";
import type { TopicImagesService } from "./topic-images-service";
import type { OfflineModuleService } from "../offline/offline-module-service";
const storage = vi.hoisted(() => ({
  readOfflineImage: vi.fn(),
  readOfflineTopicImages: vi.fn(),
}));
vi.mock("../offline/offline-storage", () => storage);
afterEach(() => vi.clearAllMocks());
it("loads cached metadata without object URLs and reads the requested offline image blob", async () => {
  const blob = new Blob(["offline-image"]);
  const record = {
    userId: "user",
    moduleId: "module",
    metadata: { id: "image", topicId: "topic", position: 1 },
    blob,
  };
  storage.readOfflineTopicImages.mockResolvedValue([record]);
  storage.readOfflineImage.mockResolvedValue(record);
  const online = {
    listMetadataPage: vi.fn().mockRejectedValue(new Error("Offline")),
    download: vi.fn().mockRejectedValue(new Error("Offline")),
  } as unknown as TopicImagesService;
  const offline = {
    get: vi.fn().mockResolvedValue({ includesImages: true }),
  } as unknown as OfflineModuleService;
  const service = new OfflineTopicImagesService(
    online,
    "user",
    offline,
    "module",
  );
  const page = await service.listMetadataPage("topic", 0, 8);
  expect(page.images[0].url).toBe("");
  expect(await service.download("image")).toBe(blob);
  expect(storage.readOfflineImage).toHaveBeenCalledWith("user", "image");
  storage.readOfflineImage.mockResolvedValue({ ...record, moduleId: "other" });
  await expect(service.download("image")).rejects.toThrow("Offline");
});
