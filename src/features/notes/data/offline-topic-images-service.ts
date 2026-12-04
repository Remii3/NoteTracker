import type { OfflineModuleService } from "../offline/offline-module-service";
import {
  readOfflineTopicImages,
  readOfflineImage,
} from "../offline/offline-storage";
import type {
  GalleryImagesPage,
  GallerySectionsPage,
  TopicImagesService,
} from "./topic-images-service";

export class OfflineTopicImagesService implements TopicImagesService {
  private readonly online: TopicImagesService;
  private readonly userId: string;
  private readonly offline: OfflineModuleService;
  private readonly moduleId: string;

  constructor(
    online: TopicImagesService,
    userId: string,
    offline: OfflineModuleService,
    moduleId: string,
  ) {
    this.online = online;
    this.userId = userId;
    this.offline = offline;
    this.moduleId = moduleId;
  }

  async download(imageId: string) {
    try {
      if (!this.online.download)
        throw new Error("Pobieranie zdjęć nie jest skonfigurowane.");
      return await this.online.download(imageId);
    } catch (error) {
      const image = await readOfflineImage(this.userId, imageId);
      if (!image || image.moduleId !== this.moduleId) throw error;
      return image.blob;
    }
  }
  async listMetadataPage(topicId: string, offset: number, limit: number) {
    try {
      if (!this.online.listMetadataPage)
        throw new Error("Brak odczytu metadanych zdjęć.");
      return await this.online.listMetadataPage(topicId, offset, limit);
    } catch (error) {
      const [records, snapshot] = await Promise.all([
        readOfflineTopicImages(this.userId, topicId),
        this.offline.get(this.moduleId),
      ]);
      if (!snapshot?.includesImages) throw error;
      records.sort(
        (a, b) =>
          a.metadata.position - b.metadata.position ||
          a.metadata.id.localeCompare(b.metadata.id),
      );
      return {
        images: records
          .slice(offset, offset + limit)
          .map((record) => ({ ...record.metadata, url: "" })),
        total: records.length,
        hasMore: offset + limit < records.length,
      };
    }
  }

  async list(topicId: string) {
    try {
      return await this.online.list(topicId);
    } catch (error) {
      const [records, snapshot] = await Promise.all([
        readOfflineTopicImages(this.userId, topicId),
        this.offline.get(this.moduleId),
      ]);
      if (!snapshot?.includesImages) throw error;
      return records
        .sort(
          (first, second) =>
            first.metadata.position - second.metadata.position ||
            first.metadata.id.localeCompare(second.metadata.id),
        )
        .map((record) => ({
          ...record.metadata,
          url: URL.createObjectURL(record.blob),
        }));
    }
  }

  async listPage(topicId: string, offset: number, limit: number) {
    try {
      return await this.online.listPage(topicId, offset, limit);
    } catch (error) {
      const [records, snapshot] = await Promise.all([
        readOfflineTopicImages(this.userId, topicId),
        this.offline.get(this.moduleId),
      ]);
      if (!snapshot?.includesImages) throw error;
      records.sort(
        (a, b) =>
          a.metadata.position - b.metadata.position ||
          a.metadata.id.localeCompare(b.metadata.id),
      );
      return {
        images: records.slice(offset, offset + limit).map((record) => ({
          ...record.metadata,
          url: URL.createObjectURL(record.blob),
        })),
        total: records.length,
        hasMore: offset + limit < records.length,
      };
    }
  }

  listGallerySections(
    ...args: Parameters<TopicImagesService["listGallerySections"]>
  ): Promise<GallerySectionsPage> {
    return this.online.listGallerySections(...args);
  }
  listChapterGallery(
    ...args: Parameters<TopicImagesService["listChapterGallery"]>
  ): Promise<GalleryImagesPage> {
    return this.online.listChapterGallery(...args);
  }
  upload(...args: Parameters<TopicImagesService["upload"]>) {
    return this.online.upload(...args).then((result) => {
      void this.offline.syncStored(this.moduleId).catch(() => undefined);
      return result;
    });
  }
  async moveRelative(
    topicId: string,
    imageId: string,
    anchorId: string,
    before: boolean,
  ) {
    if (!this.online.moveRelative)
      throw new Error("Zmiana kolejności wymaga nowszej wersji usługi zdjęć.");
    await this.online.moveRelative(topicId, imageId, anchorId, before);
    void this.offline.syncStored(this.moduleId).catch(() => undefined);
  }
  reorder(...args: Parameters<TopicImagesService["reorder"]>) {
    return this.online.reorder(...args).then(() => {
      void this.offline.syncStored(this.moduleId).catch(() => undefined);
    });
  }
  remove(...args: Parameters<TopicImagesService["remove"]>) {
    return this.online.remove(...args).then(() => {
      void this.offline.syncStored(this.moduleId).catch(() => undefined);
    });
  }
}
