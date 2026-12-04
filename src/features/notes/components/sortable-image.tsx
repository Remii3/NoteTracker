import type { ComponentProps, ReactNode } from "react";
import { useSortable } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { GripVertical, Trash2 } from "lucide-react";
import { cn } from "cn";
import { Button } from "@/components/ui/button";
import { ProtectedImage } from "./protected-image";
import type { TopicImage } from "../types/topic-image";
import type { TopicImagesService } from "../data/topic-images-service";

export function ImageContent({
  image,
  service,
  ...props
}: Omit<ComponentProps<"img">, "src" | "alt"> & {
  image: TopicImage;
  service?: TopicImagesService;
}) {
  return service?.download && !image.url ? (
    <ProtectedImage
      {...props}
      image={image}
      service={service}
      lazy={props.loading === "lazy"}
    />
  ) : (
    <img {...props} src={image.url} alt={image.originalFilename} />
  );
}

type SortableImageProps = {
  image: TopicImage;
  isEditing: boolean;
  disabled: boolean;
  canReorder: boolean;
  isRemoving?: boolean;
  service?: TopicImagesService;
  footer?: ReactNode;
  onOpen: () => void;
  onRemove?: () => void;
};

export function SortableImage({
  image,
  isEditing,
  disabled,
  canReorder,
  isRemoving = false,
  service,
  footer,
  onOpen,
  onRemove,
}: SortableImageProps) {
  const {
    attributes,
    listeners,
    setNodeRef,
    setActivatorNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({
    id: image.id,
    data: { topicId: image.topicId },
    disabled: !isEditing || disabled || !canReorder,
    transition: { duration: 120, easing: "ease-out" },
  });
  return (
    <div
      ref={setNodeRef}
      style={{
        transform: CSS.Transform.toString(transform),
        transition: isDragging ? undefined : transition,
      }}
      className={cn(
        "group/image relative overflow-hidden rounded-xl border bg-muted/20",
        isDragging && "opacity-0",
      )}
    >
      <button
        type="button"
        className="block aspect-4/3 w-full cursor-zoom-in overflow-hidden outline-none focus-visible:ring-3 focus-visible:ring-ring focus-visible:ring-inset"
        onClick={onOpen}
      >
        <ImageContent
          image={image}
          service={service}
          loading="lazy"
          draggable={false}
          className="size-full object-contain transition-transform duration-200 group-hover/image:scale-[1.02]"
        />
      </button>
      {footer}
      {isEditing && (
        <>
          <Button
            ref={setActivatorNodeRef}
            type="button"
            variant="outline"
            size="icon-sm"
            className="absolute top-2 left-2 grid size-8 touch-none cursor-grab opacity-100 sm:opacity-0 sm:disabled:opacity-0 sm:group-hover/image:opacity-100 sm:group-hover/image:disabled:opacity-50 sm:focus-visible:opacity-100 active:cursor-grabbing"
            disabled={disabled || !canReorder}
            title={
              !canReorder
                ? "Wczytaj więcej zdjęć tego tematu, aby zmienić kolejność"
                : undefined
            }
            aria-label={`Przeciągnij ${image.originalFilename}, aby zmienić kolejność`}
            {...attributes}
            {...listeners}
          >
            <GripVertical className="size-4" />
          </Button>
          {onRemove && (
            <Button
              loading={isRemoving}
              loadingText="Usuwanie…"
              type="button"
              variant="destructive"
              size="icon-sm"
              className="absolute top-2 right-2 opacity-100 sm:opacity-0 sm:disabled:opacity-0 sm:group-hover/image:opacity-100 sm:group-hover/image:disabled:opacity-50 sm:focus-visible:opacity-100"
              disabled={disabled}
              aria-label={`Usuń ${image.originalFilename}`}
              onClick={onRemove}
            >
              <Trash2 />
            </Button>
          )}
        </>
      )}
    </div>
  );
}
