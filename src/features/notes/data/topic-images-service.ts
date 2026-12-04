import type { GalleryImage, TopicImage } from "../types/topic-image";
import type { SortMode } from "../types/workspace-types";

export type TopicImageUploadFailure = {
  filename: string;
  message: string;
};

export type TopicImagesUploadResult = {
  uploaded: TopicImage[];
  failed: TopicImageUploadFailure[];
};

export type GalleryImagesPage = {
  images: GalleryImage[];
  hasMore: boolean;
  total: number;
};

export type TopicImagesPage = {
  images: TopicImage[];
  total: number;
  hasMore: boolean;
};

export type GalleryChapterSection = {
  chapterId: string;
  chapterSlug: string;
  chapterTitle: string;
  images: GalleryImage[];
  hasMore: boolean;
  total: number;
};

export type GallerySectionsPage = {
  sections: GalleryChapterSection[];
  hasMore: boolean;
};

export interface TopicImagesService {
  download?(imageId: string): Promise<Blob>;
  listMetadataPage?(
    topicId: string,
    offset: number,
    limit: number,
  ): Promise<TopicImagesPage>;
  list(topicId: string): Promise<TopicImage[]>;
  listPage(
    topicId: string,
    offset: number,
    limit: number,
  ): Promise<TopicImagesPage>;
  listGallerySections(
    moduleId: string,
    sortMode: SortMode,
    perChapterLimit: number,
    chapterOffset: number,
    chapterLimit: number,
    chapterSearch?: string,
    deferImages?: boolean,
  ): Promise<GallerySectionsPage>;
  listChapterGallery(
    moduleId: string,
    chapterId: string,
    offset: number,
    limit: number,
    deferImages?: boolean,
  ): Promise<GalleryImagesPage>;
  upload(topicId: string, files: File[]): Promise<TopicImagesUploadResult>;
  moveRelative?(
    topicId: string,
    imageId: string,
    anchorId: string,
    before: boolean,
  ): Promise<void>;
  reorder(topicId: string, imageIds: string[]): Promise<void>;
  remove(imageId: string): Promise<void>;
}
