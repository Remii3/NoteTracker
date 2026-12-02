import { useRef, useState, type DragEvent as ReactDragEvent } from "react";
import {
  closestCenter,
  DndContext,
  DragOverlay,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
  type DragEndEvent,
} from "@dnd-kit/core";
import {
  arrayMove,
  rectSortingStrategy,
  SortableContext,
  sortableKeyboardCoordinates,
  useSortable,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { GripVertical, ImagePlus, Trash2 } from "lucide-react";
import { FileDropzone } from "@/components/ui/file-dropzone";
import { toast } from "@/components/ui/toast-manager";

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "cn";
import type { TopicImagesService } from "../data/topic-images-service";
import { useTopicImages } from "../hooks/use-topic-images";
import type { TopicImage } from "../types/topic-image";
import { ImagePreviewDialog } from "./image-preview-dialog";

type Props = {
  topicId: string;
  isEditing: boolean;
  service?: TopicImagesService;
};

type SortableImageProps = {
  image: TopicImage;
  isEditing: boolean;
  disabled: boolean;
  isRemoving: boolean;
  onOpen: () => void;
  onRemove: () => void;
};

function SortableImage({
  image,
  isEditing,
  disabled,
  isRemoving,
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
    disabled: !isEditing || disabled,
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
        "group/image relative overflow-hidden rounded-lg border bg-muted/20",
        isDragging && "opacity-0",
      )}
    >
      <button
        type="button"
        className="block aspect-4/3 w-full cursor-zoom-in outline-none focus-visible:ring-3 focus-visible:ring-ring focus-visible:ring-inset"
        onClick={onOpen}
      >
        <img
          src={image.url}
          alt={image.originalFilename}
          loading="lazy"
          draggable={false}
          className="size-full object-contain"
        />
      </button>
      {isEditing && (
        <>
          <Button
            ref={setActivatorNodeRef}
            type="button"
            variant="outline"
            size="icon-sm"
            className="absolute top-2 left-2 grid size-8 touch-none cursor-grab opacity-100 sm:opacity-0 sm:disabled:opacity-0 sm:group-hover/image:opacity-100 sm:group-hover/image:disabled:opacity-50 sm:focus-visible:opacity-100 active:cursor-grabbing"
            disabled={disabled}
            aria-label={`Przeciągnij ${image.originalFilename}, aby zmienić kolejność`}
            {...attributes}
            {...listeners}
          >
            <GripVertical className="size-4" />
          </Button>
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
        </>
      )}
    </div>
  );
}

export function TopicImagesSection({ topicId, isEditing, service }: Props) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [previewId, setPreviewId] = useState<string | null>(null);
  const [pendingDelete, setPendingDelete] = useState<TopicImage | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [activeImage, setActiveImage] = useState<TopicImage | null>(null);
  const sensors = useSensors(
    useSensor(PointerSensor),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    }),
  );
  const {
    error,
    images,
    isLoading,
    isReordering,
    isUploading,
    remove,
    removingId,
    reorder,
    upload,
  } = useTopicImages(service, topicId);

  async function uploadFiles(files: File[]) {
    const result = await upload(files);
    if (!result) return;
    if (result.uploaded.length)
      toast.add({
        data: { type: "success" },
        description:
          result.uploaded.length === 1
            ? "Dodano zdjęcie."
            : `Dodano ${result.uploaded.length} zdjęć.`,
      });
    if (result.failed.length) {
      toast.add({
        data: { type: "error" },
        description: result.uploaded.length
          ? `Nie udało się dodać ${result.failed.length} z ${files.length} zdjęć.`
          : "Nie udało się dodać zdjęć.",
      });
    }
  }

  function handleDrop(event: ReactDragEvent<HTMLButtonElement>) {
    event.preventDefault();
    setIsDragging(false);
    if (!isEditing || isUploading) return;
    void uploadFiles([...event.dataTransfer.files]);
  }

  function handleReorder(event: DragEndEvent) {
    setActiveImage(null);
    const { active, over } = event;
    if (!over || active.id === over.id || isReordering) return;
    const from = images.findIndex((image) => image.id === active.id);
    const to = images.findIndex((image) => image.id === over.id);
    if (from < 0 || to < 0) return;
    const next = arrayMove(images, from, to);
    void reorder(next.map((image) => image.id)).then((saved) => {
      if (!saved)
        toast.add({
          data: { type: "error" },
          description: "Nie udało się zapisać kolejności zdjęć.",
        });
    });
  }

  return (
    <section>
      <div className="mb-4 flex items-center justify-between gap-4">
        <div>
          <h3 className="font-semibold">Zdjęcia</h3>
          <p className="text-sm text-muted-foreground">
            Prywatne, widoczne tylko dla Ciebie.
          </p>
        </div>
        {isEditing && (
          <Button
            loading={isUploading}
            loadingText="Dodawanie…"
            type="button"
            variant="default"
            size="sm"
            disabled={isUploading || !service}
            onClick={() => inputRef.current?.click()}
          >
            <ImagePlus />
            Dodaj zdjęcia
          </Button>
        )}
      </div>

      <input
        ref={inputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        multiple
        tabIndex={-1}
        className="sr-only"
        onChange={(event) => {
          const files = [...(event.target.files ?? [])];
          event.target.value = "";
          void uploadFiles(files);
        }}
      />

      {error && (
        <p role="alert" className="mb-4 text-sm text-destructive">
          {error}
        </p>
      )}

      {isLoading ? (
        <div
          aria-label="Ładowanie zdjęć"
          className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3"
        >
          {Array.from({ length: 3 }, (_, index) => (
            <Skeleton key={index} className="aspect-4/3 rounded-lg" />
          ))}
        </div>
      ) : (
        <>
          {images.length > 0 && (
            <DndContext
              sensors={sensors}
              collisionDetection={closestCenter}
              onDragStart={({ active }) => {
                setActiveImage(
                  images.find((image) => image.id === active.id) ?? null,
                );
              }}
              onDragCancel={() => setActiveImage(null)}
              onDragEnd={handleReorder}
            >
              <SortableContext
                items={images.map((image) => image.id)}
                strategy={rectSortingStrategy}
              >
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                  {images.map((image) => (
                    <SortableImage
                      key={image.id}
                      image={image}
                      isEditing={isEditing}
                      disabled={
                        isUploading || isReordering || Boolean(removingId)
                      }
                      isRemoving={removingId === image.id}
                      onOpen={() => setPreviewId(image.id)}
                      onRemove={() => setPendingDelete(image)}
                    />
                  ))}
                </div>
              </SortableContext>
              <DragOverlay adjustScale={false} dropAnimation={null}>
                {activeImage && (
                  <div className="pointer-events-none overflow-hidden rounded-lg border bg-background shadow-lg ring-2 ring-primary/40">
                    <img
                      src={activeImage.url}
                      alt={activeImage.originalFilename}
                      draggable={false}
                      className="block aspect-4/3 w-full object-contain"
                    />
                  </div>
                )}
              </DragOverlay>
            </DndContext>
          )}

          {isEditing && (
            <FileDropzone
              loading={isUploading}
              loadingText="Przygotowywanie zdjęć…"
              disabled={isUploading || !service}
              className="mt-4"
              compact
              icon={ImagePlus}
              title="Przeciągnij zdjęcia tutaj"
              description="lub kliknij, aby wybrać pliki"
              hint="JPG, PNG lub WebP, maksymalnie 10 MB"
              isDragging={isDragging}
              onDragStateChange={setIsDragging}
              onClick={() => inputRef.current?.click()}
              onDrop={handleDrop}
            />
          )}

          {!isEditing && images.length === 0 && (
            <div className="rounded-xl border border-dashed p-6 text-center text-sm text-muted-foreground">
              Ten temat nie ma jeszcze żadnych zdjęć
            </div>
          )}
        </>
      )}

      <ImagePreviewDialog
        images={images}
        previewId={previewId}
        onPreviewChange={setPreviewId}
      />

      <AlertDialog
        open={Boolean(pendingDelete)}
        onOpenChange={(open) => !open && setPendingDelete(null)}
      >
        <AlertDialogContent className="sm:max-w-xl">
          <AlertDialogHeader>
            <AlertDialogTitle>Usunąć zdjęcie?</AlertDialogTitle>
            <AlertDialogDescription>
              Tej operacji nie można cofnąć. Zdjęcie zostanie trwale usunięte.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Anuluj</AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              onClick={() => {
                if (!pendingDelete) return;
                const imageId = pendingDelete.id;
                setPendingDelete(null);
                void remove(imageId).then((removed) => {
                  if (removed)
                    toast.add({
                      data: { type: "success" },
                      description: "Usunięto zdjęcie.",
                    });
                });
              }}
            >
              Usuń zdjęcie
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </section>
  );
}
