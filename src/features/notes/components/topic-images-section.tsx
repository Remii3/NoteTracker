import { SortableImage, ImageContent } from "./sortable-image";
import { useRef, useState } from "react";
import { Link } from "react-router";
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
} from "@dnd-kit/sortable";
import { ChevronDown, ImagePlus, Images } from "lucide-react";
import { toast } from "@/components/ui/toast-manager";
import { pluralizePl } from "@/lib/pluralize-pl";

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
import { Button, buttonVariants } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import type { TopicImagesService } from "../data/topic-images-service";
import { useTopicImages } from "../hooks/use-topic-images";
import type { TopicImage } from "../types/topic-image";
import { ImagePreviewDialog } from "./image-preview-dialog";

type Props = {
  topicId: string;
  isEditing: boolean;
  service?: TopicImagesService;
  galleryHref?: string;
};

export function TopicImagesSection({
  topicId,
  isEditing,
  service,
  galleryHref,
}: Props) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [previewId, setPreviewId] = useState<string | null>(null);
  const [pendingDelete, setPendingDelete] = useState<TopicImage | null>(null);
  const [activeImage, setActiveImage] = useState<TopicImage | null>(null);
  const sensors = useSensors(
    useSensor(PointerSensor),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    }),
  );
  const {
    error,
    canRetry,
    images,
    total,
    hasLoaded,
    hasMore,
    isBusy,
    isLoadingMore,
    loadMore,
    retry,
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

  function handleReorder(event: DragEndEvent) {
    setActiveImage(null);
    const { active, over } = event;
    if (!over || active.id === over.id || isReordering) return;
    const from = images.findIndex((image) => image.id === active.id);
    const to = images.findIndex((image) => image.id === over.id);
    if (from < 0 || to < 0) return;
    const next = arrayMove(images, from, to);
    void reorder(
      next.map((image) => image.id),
      String(active.id),
    ).then((saved) => {
      if (!saved)
        toast.add({
          data: { type: "error" },
          description: "Nie udało się zapisać kolejności zdjęć.",
        });
    });
  }

  return (
    <section aria-label="Zdjęcia tematu">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="font-semibold">Zdjęcia</h2>
          <p className="text-sm text-muted-foreground">
            {isLoading ? (
              "Ładowanie zdjęć…"
            ) : !service ? (
              "Zdjęcia są niedostępne"
            ) : !hasLoaded ? (
              "Nie udało się wczytać zdjęć"
            ) : (
              <>
                {total}{" "}
                {pluralizePl(total, {
                  one: "zdjęcie",
                  few: "zdjęcia",
                  many: "zdjęć",
                  other: "zdjęcia",
                })}{" "}
                w tym temacie
              </>
            )}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {galleryHref && service && (
            <Link
              to={galleryHref}
              className={buttonVariants({ variant: "link", size: "sm" })}
            >
              <Images />
              Zobacz w galerii
            </Link>
          )}
          {isEditing && (
            <Button
              loading={isUploading}
              loadingText="Dodawanie…"
              type="button"
              variant="default"
              size="sm"
              disabled={isBusy || !hasLoaded || !service}
              onClick={() => inputRef.current?.click()}
            >
              <ImagePlus />
              Dodaj zdjęcia
            </Button>
          )}
        </div>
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
        <div role="alert" className="mb-4 space-y-2 text-sm text-destructive">
          <p>{error}</p>
          {canRetry && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={isBusy}
              onClick={() => void retry()}
            >
              Spróbuj ponownie
            </Button>
          )}
        </div>
      )}

      <div role="group" aria-label="Lista zdjęć">
        {isLoading ? (
          <div
            aria-label="Ładowanie zdjęć"
            className="grid grid-cols-2 gap-4 lg:grid-cols-4"
          >
            {Array.from({ length: 8 }, (_, index) => (
              <Skeleton key={index} className="aspect-4/3 rounded-xl" />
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
                  <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
                    {images.map((image) => (
                      <SortableImage
                        key={image.id}
                        image={image}
                        service={service}
                        isEditing={isEditing}
                        disabled={isBusy}
                        canReorder={!hasMore || Boolean(service?.moveRelative)}
                        isRemoving={removingId === image.id}
                        onOpen={() => setPreviewId(image.id)}
                        onRemove={() => setPendingDelete(image)}
                      />
                    ))}
                  </div>
                </SortableContext>
                <DragOverlay adjustScale={false} dropAnimation={null}>
                  {activeImage && (
                    <div className="pointer-events-none overflow-hidden rounded-xl border bg-background shadow-lg ring-2 ring-primary/40">
                      <ImageContent
                        image={activeImage}
                        service={service}
                        draggable={false}
                        className="block aspect-4/3 w-full object-contain"
                      />
                    </div>
                  )}
                </DragOverlay>
              </DndContext>
            )}

            {hasLoaded && !error && service && images.length === 0 && (
              <div className="rounded-xl border border-dashed p-6 text-center text-sm text-muted-foreground">
                Ten temat nie ma jeszcze żadnych zdjęć
              </div>
            )}
          </>
        )}
      </div>

      {hasMore && !canRetry && (
        <div className="mt-4 flex flex-col items-center gap-2">
          <p className="text-xs text-muted-foreground">
            Wyświetlono {images.length} z {total} zdjęć
          </p>
          <Button
            type="button"
            variant="outline"
            size="sm"
            loading={isLoadingMore}
            loadingText="Ładowanie zdjęć…"
            disabled={isBusy}
            onClick={() => void loadMore()}
          >
            <ChevronDown />
            Zobacz więcej
          </Button>
        </div>
      )}
      {isEditing && hasMore && !service?.moveRelative && (
        <p className="mt-2 text-xs text-muted-foreground">
          Rozwiń wszystkie zdjęcia, aby zmienić ich kolejność.
        </p>
      )}

      <ImagePreviewDialog
        imageService={service}
        hasMore={hasMore}
        onRequestMore={loadMore}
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
