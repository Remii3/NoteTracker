import { useQuery } from "@tanstack/react-query";
import { useEffect, useRef, useState, type ComponentProps } from "react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import type { TopicImage } from "../types/topic-image";
import type { TopicImagesService } from "../data/topic-images-service";

export function ProtectedImage({
  image,
  service,
  lazy = false,
  ...props
}: Omit<ComponentProps<"img">, "src" | "alt"> & {
  image: TopicImage;
  service: Pick<TopicImagesService, "download">;
  lazy?: boolean;
}) {
  const root = useRef<HTMLSpanElement>(null);
  const [visible, setVisible] = useState(
    !lazy || typeof IntersectionObserver === "undefined",
  );
  const [source, setSource] = useState<{ blob: Blob; url: string } | null>(
    null,
  );
  useEffect(() => {
    if (visible || !root.current) return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setVisible(true);
          observer.disconnect();
        }
      },
      { rootMargin: "200px" },
    );
    observer.observe(root.current);
    return () => observer.disconnect();
  }, [visible]);
  const resource = useQuery({
    queryKey: ["image-blob", image.id],
    queryFn: () => service.download!(image.id),
    enabled: !image.url && visible && Boolean(service.download),
    staleTime: 300000,
    gcTime: 60000,
  });
  useEffect(() => {
    if (!resource.data) return;
    const url = URL.createObjectURL(resource.data);
    let active = true;
    const blob = resource.data;
    queueMicrotask(() => {
      if (active) setSource({ blob, url });
    });
    return () => {
      active = false;
      URL.revokeObjectURL(url);
    };
  }, [resource.data]);
  const url =
    image.url || (source?.blob === resource.data ? source?.url : undefined);
  if (url) return <img {...props} src={url} alt={image.originalFilename} />;
  return (
    <span
      ref={root}
      className="flex size-full min-h-24 items-center justify-center"
      aria-label={`Ładowanie zdjęcia ${image.originalFilename}`}
    >
      {resource.isError && lazy ? (
        <span className="text-xs text-muted-foreground">
          Nie udało się pobrać zdjęcia. Otwórz podgląd, aby ponowić.
        </span>
      ) : resource.isError ? (
        <Button
          type="button"
          size="sm"
          variant="outline"
          className="pointer-events-auto"
          onClick={(event) => {
            event.stopPropagation();
            void resource.refetch();
          }}
        >
          Ponów pobranie zdjęcia
        </Button>
      ) : (
        <Skeleton className="size-full min-h-24" />
      )}
    </span>
  );
}
