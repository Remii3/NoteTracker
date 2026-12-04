import { useQueryClient } from "@tanstack/react-query";
import { useCallback, useEffect, useRef, useState } from "react";
import type { TopicImagesService } from "../data/topic-images-service";
import type { TopicImage } from "../types/topic-image";

const PAGE_SIZE = 8;
type Session = {
  active: boolean;
  busy: boolean;
  loaded: boolean;
  images: TopicImage[];
  total: number;
  offset: number;
};
function release(images: TopicImage[]) {
  for (const image of images) URL.revokeObjectURL(image.url);
}

export function useTopicImages(
  service: TopicImagesService | undefined,
  topicId: string,
) {
  const client = useQueryClient();
  const invalidateGallery = () => {
    void client.invalidateQueries({
      queryKey: ["topic-image-pages", topicId],
      refetchType: "none",
    });
    void client.invalidateQueries({
      queryKey: ["gallery-view"],
      refetchType: "none",
    });
  };
  const [images, setImages] = useState<TopicImage[]>([]);
  const [total, setTotal] = useState(0);
  const [hasLoaded, setHasLoaded] = useState(false);
  const [hasMore, setHasMore] = useState(false);
  const [isLoading, setIsLoading] = useState(Boolean(service));
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [isReordering, setIsReordering] = useState(false);
  const [removingId, setRemovingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [canRetry, setCanRetry] = useState(false);
  const sessionRef = useRef<Session | null>(null);

  function publish(session: Session) {
    if (!session.active) return;
    setImages([...session.images]);
    setTotal(session.total);
    setHasLoaded(session.loaded);
    setHasMore(session.loaded && session.offset < session.total);
  }

  const loadPage = useCallback(
    async (session: Session) => {
      if (!service || !topicId || !session.active || session.busy) return;
      session.busy = true;
      if (!session.loaded) setIsLoading(true);
      else setIsLoadingMore(true);
      setError(null);
      setCanRetry(false);
      try {
        const offset = session.offset;
        const page = service.listMetadataPage
          ? await client.fetchQuery({
              queryKey: ["topic-image-pages", topicId, offset, PAGE_SIZE],
              queryFn: () =>
                service.listMetadataPage!(topicId, offset, PAGE_SIZE),
              staleTime: 300000,
              gcTime: 300000,
            })
          : await service.listPage(topicId, offset, PAGE_SIZE);
        if (!session.active) {
          release(page.images);
          return;
        }
        const ids = new Set(session.images.map((image) => image.id));
        for (const image of page.images) {
          if (ids.has(image.id)) release([image]);
          else {
            session.images.push(image);
            ids.add(image.id);
          }
        }
        session.offset += page.images.length;
        session.total = page.total;
        session.loaded = true;
        publish(session);
      } catch (caught) {
        if (session.active) {
          setCanRetry(true);
          setError(
            caught instanceof Error
              ? caught.message
              : "Nie udało się pobrać zdjęć.",
          );
        }
      } finally {
        session.busy = false;
        if (session.active) {
          setIsLoading(false);
          setIsLoadingMore(false);
        }
      }
    },
    [client, service, topicId],
  );

  useEffect(() => {
    const session: Session = {
      active: true,
      busy: false,
      loaded: false,
      images: [],
      total: 0,
      offset: 0,
    };
    sessionRef.current = session;
    queueMicrotask(() => {
      if (!session.active) return;
      setImages([]);
      setTotal(0);
      setHasLoaded(false);
      setHasMore(false);
      setError(null);
      setCanRetry(false);
      setIsUploading(false);
      setIsReordering(false);
      setRemovingId(null);
      setIsLoadingMore(false);
      setIsLoading(Boolean(service && topicId));
      void loadPage(session);
    });
    return () => {
      session.active = false;
      release(session.images);
      session.images = [];
    };
  }, [loadPage, service, topicId]);

  function acquire() {
    const session = sessionRef.current;
    if (!service || !session?.active || !session.loaded || session.busy)
      return null;
    // Lock synchronously, including calls made before React renders again.
    session.busy = true;
    setError(null);
    setCanRetry(false);
    return session;
  }

  const loadMore = useCallback(async () => {
    const session = sessionRef.current;
    if (!session || session.busy) return null;
    const previousLength = session.images.length;
    await loadPage(session);
    return session.active ? (session.images[previousLength]?.id ?? null) : null;
  }, [loadPage]);

  async function upload(files: File[]) {
    if (!files.length) return false;
    const session = acquire();
    if (!session || !service) return false;
    setIsUploading(true);
    try {
      const result = await service.upload(topicId, files);
      if (result.uploaded.length) invalidateGallery();
      if (!session.active) {
        release(result.uploaded);
        return false;
      }
      if (session.offset >= session.total) {
        session.images.push(...result.uploaded);
        session.offset += result.uploaded.length;
      } else {
        // Uploads append at the end; keep the loaded prefix and page cursor intact.
        release(result.uploaded);
      }
      session.total += result.uploaded.length;
      publish(session);
      if (result.failed.length)
        setError(
          `Nie udało się dodać: ${result.failed.map((item) => item.filename).join(", ")}.`,
        );
      return result;
    } catch (caught) {
      if (session.active)
        setError(
          caught instanceof Error
            ? caught.message
            : "Nie udało się dodać zdjęć.",
        );
      return null;
    } finally {
      session.busy = false;
      if (session.active) setIsUploading(false);
    }
  }

  async function remove(imageId: string) {
    const session = acquire();
    if (!session || !service) return false;
    setRemovingId(imageId);
    try {
      await service.remove(imageId);
      invalidateGallery();
      client.removeQueries({ queryKey: ["image-blob", imageId] });
      if (!session.active) return false;
      const removed = session.images.filter((image) => image.id === imageId);
      release(removed);
      session.images = session.images.filter((image) => image.id !== imageId);
      session.offset = Math.max(0, session.offset - removed.length);
      session.total = Math.max(0, session.total - 1);
      publish(session);
      return true;
    } catch (caught) {
      if (session.active)
        setError(
          caught instanceof Error
            ? caught.message
            : "Nie udało się usunąć zdjęcia.",
        );
      return false;
    } finally {
      session.busy = false;
      if (session.active) setRemovingId(null);
    }
  }

  async function reorder(imageIds: string[], movedId?: string) {
    const session = sessionRef.current;
    if (
      !session ||
      (session.offset < session.total && !service?.moveRelative) ||
      imageIds.length !== session.images.length ||
      new Set(imageIds).size !== imageIds.length ||
      imageIds.some((id) => !session.images.some((image) => image.id === id))
    )
      return false;
    if (!acquire() || !service) return false;
    const previous = session.images;
    const byId = new Map(previous.map((image) => [image.id, image]));
    session.images = imageIds.map((id, index) => ({
      ...byId.get(id)!,
      position: index + 1,
    }));
    publish(session);
    setIsReordering(true);
    try {
      const moved =
        movedId ?? imageIds.find((id, index) => id !== previous[index]?.id);
      if (service.moveRelative && moved) {
        const from = previous.findIndex((image) => image.id === moved);
        const to = imageIds.indexOf(moved);
        if (from < 0 || to < 0 || from === to) return true;
        const before = to < from;
        const anchor = imageIds[before ? to + 1 : to - 1];
        if (!anchor) throw new Error("Nie znaleziono sąsiedniego zdjęcia.");
        await service.moveRelative(topicId, moved, anchor, before);
      } else await service.reorder(topicId, imageIds);
      invalidateGallery();
      return session.active;
    } catch (caught) {
      if (session.active) {
        session.images = previous;
        publish(session);
        setError(
          caught instanceof Error
            ? caught.message
            : "Nie udało się zapisać kolejności zdjęć.",
        );
      }
      return false;
    } finally {
      session.busy = false;
      if (session.active) setIsReordering(false);
    }
  }

  return {
    error,
    canRetry,
    images,
    total,
    hasLoaded,
    hasMore,
    isLoading,
    isLoadingMore,
    isUploading,
    isReordering,
    removingId,
    isBusy:
      isLoading ||
      isLoadingMore ||
      isUploading ||
      isReordering ||
      Boolean(removingId),
    loadMore,
    retry: loadMore,
    upload,
    remove,
    reorder,
  };
}
