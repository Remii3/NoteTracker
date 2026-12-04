import { ImageContent, SortableImage } from "./sortable-image";
import {
  DndContext,
  DragOverlay,
  PointerSensor,
  KeyboardSensor,
  closestCenter,
  pointerWithin,
  useSensor,
  useSensors,
  type DragEndEvent,
  type CollisionDetection,
} from "@dnd-kit/core";
import {
  SortableContext,
  rectSortingStrategy,
  sortableKeyboardCoordinates,
  arrayMove,
} from "@dnd-kit/sortable";
import { useQueryClient } from "@tanstack/react-query";
import {
  workspacePageClass,
  workspaceContentClass,
  workspaceTitleClass,
  workspaceDescriptionClass,
} from "@/features/notes/components/workspace-page-styles";
import { WorkspaceBreadcrumb } from "@/features/notes/components/workspace-breadcrumb";
import { topicPath } from "@/features/navigation/paths";
import { Link, useSearchParams } from "react-router";
import { ArrowUpDown, ArrowUpRight, Images } from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import type {
  GalleryChapterSection,
  TopicImagesService,
} from "../data/topic-images-service";
import type { GalleryImage, TopicImage } from "../types/topic-image";
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";

import { Button } from "@/components/ui/button";
import { pluralizePl } from "@/lib/pluralize-pl";
import { Input } from "@/components/ui/input";
import { ImagePreviewDialog } from "./image-preview-dialog";
import { Skeleton } from "@/components/ui/skeleton";
import type { SortMode } from "../types/workspace-types";

const SECTION_PAGE_SIZE = 4;
const CHAPTER_PAGE_SIZE = 8;
const SORT_LABELS: Record<SortMode, string> = {
  manual: "Kolejność ręczna",
  az: "Rozdziały A–Z",
  za: "Rozdziały Z–A",
  completed: "Ukończone najpierw",
  incomplete: "Nieukończone najpierw",
};

type GallerySnapshot = {
  page: number;
  search: string;
  sort: SortMode;
  sections: GalleryChapterSection[];
  hasMore: boolean;
  hasLoaded: boolean;
  scrollTop: number;
  savedAt: number;
};
type Props = {
  moduleId: string;
  isEditing?: boolean;
  moduleName?: string;
  sortMode: SortMode;
  service?: TopicImagesService;
  onOpenTopic: (chapterId: string, topicId: string) => void;
};

export function GalleryPage({
  moduleId,
  isEditing = false,
  moduleName,
  sortMode,
  service,
  onOpenTopic,
}: Props) {
  const client = useQueryClient();
  const [params, setParams] = useSearchParams();
  const rawPage = params.get("page") ?? "1";
  const pageNumber =
    /^[1-9]\d*$/.test(rawPage) && Number.isSafeInteger(Number(rawPage))
      ? Number(rawPage)
      : 1;
  const previousPage = useRef(pageNumber);
  function goToPage(nextPage: number, replace = false) {
    if (nextPage === pageNumber) return;
    resetGallery();
    setParams(
      (current) => {
        const next = new URLSearchParams(current);
        if (nextPage === 1) next.delete("page");
        else next.set("page", String(nextPage));
        return next;
      },
      { replace },
    );
  }

  const sensors = useSensors(
    useSensor(PointerSensor),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    }),
  );
  const [activeImage, setActiveImage] = useState<GalleryImage | null>(null);
  const [isReordering, setIsReordering] = useState(false);
  const [orderError, setOrderError] = useState<string | null>(null);
  const reorderingRef = useRef(false);
  const cacheKey = useMemo(
    () => ["gallery-view", moduleId] as const,
    [moduleId],
  );
  const [initial] = useState(() => {
    const cached = client.getQueryData<GallerySnapshot>(cacheKey);
    if (!cached) return undefined;
    return !client.getQueryState(cacheKey)?.isInvalidated &&
      Date.now() - cached.savedAt < 300000 &&
      (cached.page ?? 1) === pageNumber
      ? cached
      : {
          ...cached,
          sections: [],
          hasLoaded: false,
          hasMore: true,
          scrollTop: (cached.page ?? 1) === pageNumber ? cached.scrollTop : 0,
        };
  });
  const mainRef = useRef<HTMLElement>(null);
  const scrollRef = useRef(initial?.scrollTop ?? 0);
  const restoreRef = useRef(Boolean(initial));
  const skipFirstRead = useRef(Boolean(initial?.hasLoaded));
  const [search, setSearch] = useState(initial?.search ?? "");
  const [chapterSearch, setChapterSearch] = useState(initial?.search ?? "");
  const [gallerySort, setGallerySort] = useState(initial?.sort ?? sortMode);
  const [sections, setSections] = useState<GalleryChapterSection[]>(
    initial?.sections ?? [],
  );
  const [previewId, setPreviewId] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [hasLoaded, setHasLoaded] = useState(initial?.hasLoaded ?? false);
  const [hasMoreChapters, setHasMoreChapters] = useState(
    initial?.hasMore ?? Boolean(service),
  );
  const [loadingChapterId, setLoadingChapterId] = useState<string | null>(null);
  const [failedChapterId, setFailedChapterId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const sectionsRef = useRef(sections);
  const requestVersionRef = useRef(0);
  const sectionsLoadingRef = useRef(false);
  const chapterRequestsRef = useRef(new Map<string, Promise<GalleryImage[]>>());
  const images = useMemo(
    () => sections.flatMap((section) => section.images),
    [sections],
  );

  function applySections(next: GalleryChapterSection[]) {
    sectionsRef.current = next;
    setSections(next);
  }

  async function loadSections() {
    if (!service || sectionsLoadingRef.current || reorderingRef.current)
      return [];
    const requestVersion = requestVersionRef.current;
    const chapterOffset = (pageNumber - 1) * CHAPTER_PAGE_SIZE;
    sectionsLoadingRef.current = true;
    setIsLoading(true);
    setError(null);
    setFailedChapterId(null);
    try {
      const page = await service.listGallerySections(
        moduleId,
        gallerySort,
        SECTION_PAGE_SIZE,
        chapterOffset,
        CHAPTER_PAGE_SIZE,
        chapterSearch,
        true,
      );
      if (requestVersion !== requestVersionRef.current) {
        for (const image of page.sections.flatMap((section) => section.images))
          URL.revokeObjectURL(image.url);
        return [];
      }
      applySections(page.sections);
      setHasMoreChapters(page.hasMore);
      return page.sections;
    } catch (caughtError) {
      if (requestVersion !== requestVersionRef.current) return [];
      setError(
        caughtError instanceof Error
          ? caughtError.message
          : "Nie udało się pobrać galerii.",
      );
      return [];
    } finally {
      if (requestVersion === requestVersionRef.current) {
        sectionsLoadingRef.current = false;
        setIsLoading(false);
        setHasLoaded(true);
      }
    }
  }

  function loadChapter(chapterId: string) {
    if (reorderingRef.current) return Promise.resolve([]);
    const pending = chapterRequestsRef.current.get(chapterId);
    if (pending) return pending;
    const requestVersion = requestVersionRef.current;
    const section = sectionsRef.current.find(
      (item) => item.chapterId === chapterId,
    );
    if (!service || !section?.hasMore) return Promise.resolve([]);
    setLoadingChapterId(chapterId);
    setError(null);
    setFailedChapterId(null);
    const request = service
      .listChapterGallery(
        moduleId,
        chapterId,
        section.images.length,
        SECTION_PAGE_SIZE,
        true,
      )
      .then((page) => {
        if (requestVersion !== requestVersionRef.current) {
          for (const image of page.images) URL.revokeObjectURL(image.url);
          return [];
        }
        applySections(
          sectionsRef.current.map((item) =>
            item.chapterId === chapterId
              ? {
                  ...item,
                  images: [...item.images, ...page.images],
                  hasMore: page.hasMore,
                  total: page.total,
                }
              : item,
          ),
        );
        return page.images;
      })
      .catch((caughtError: unknown) => {
        if (requestVersion === requestVersionRef.current) {
          setFailedChapterId(chapterId);
          setError(
            caughtError instanceof Error
              ? caughtError.message
              : "Nie udało się pobrać kolejnych zdjęć.",
          );
        }
        return [];
      })
      .finally(() => {
        if (chapterRequestsRef.current.get(chapterId) === request)
          chapterRequestsRef.current.delete(chapterId);
        if (requestVersion === requestVersionRef.current)
          setLoadingChapterId((current) =>
            current === chapterId ? null : current,
          );
      });
    chapterRequestsRef.current.set(chapterId, request);
    return request;
  }

  function resetGallery() {
    requestVersionRef.current += 1;
    chapterRequestsRef.current.clear();
    sectionsLoadingRef.current = false;
    for (const image of sectionsRef.current.flatMap(
      (section) => section.images,
    ))
      URL.revokeObjectURL(image.url);
    applySections([]);
    scrollRef.current = 0;
    if (mainRef.current) mainRef.current.scrollTop = 0;
    setPreviewId(null);
    setHasLoaded(false);
    setHasMoreChapters(Boolean(service));
    setLoadingChapterId(null);
    setError(null);
  }

  useEffect(() => {
    let cancelled = false;
    queueMicrotask(() => {
      if (!cancelled && service) {
        if (previousPage.current !== pageNumber) {
          previousPage.current = pageNumber;
          skipFirstRead.current = false;
          resetGallery();
        }
        if (skipFirstRead.current) {
          skipFirstRead.current = false;
          return;
        }
        void loadSections();
      }
    });
    return () => {
      cancelled = true;
    };
    // Pierwsza paczka jest pobierana po zmianie modułu, usługi, sortowania lub wyszukiwania.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [gallerySort, chapterSearch, moduleId, service, pageNumber]);

  useEffect(() => {
    const timeout = setTimeout(() => {
      const nextSearch = search.trim();
      if (nextSearch === chapterSearch) return;
      resetGallery();
      goToPage(1, true);
      setChapterSearch(nextSearch);
    }, 300);
    return () => clearTimeout(timeout);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [search, chapterSearch]);

  useEffect(
    () => () => {
      requestVersionRef.current += 1;
      for (const image of sectionsRef.current.flatMap(
        (section) => section.images,
      ))
        URL.revokeObjectURL(image.url);
    },
    [],
  );

  useEffect(() => {
    if (
      previousPage.current !== pageNumber ||
      !hasLoaded ||
      isLoading ||
      isReordering ||
      error ||
      search.trim() !== chapterSearch ||
      !service?.download
    )
      return;
    client.setQueryData<GallerySnapshot>(cacheKey, {
      page: pageNumber,
      search: chapterSearch,
      sort: gallerySort,
      sections,
      hasMore: hasMoreChapters,
      hasLoaded,
      scrollTop: scrollRef.current,
      savedAt: Date.now(),
    });
  }, [
    client,
    cacheKey,
    hasLoaded,
    isLoading,
    isReordering,
    error,
    search,
    chapterSearch,
    gallerySort,
    sections,
    hasMoreChapters,
    service,
    pageNumber,
  ]);
  useLayoutEffect(() => {
    if (!restoreRef.current || !hasLoaded || !mainRef.current) return;
    mainRef.current.scrollTop = scrollRef.current;
    restoreRef.current = false;
  }, [hasLoaded, sections]);

  function changeSort(nextSort: SortMode) {
    if (nextSort === gallerySort) return;
    resetGallery();
    goToPage(1, true);
    setGallerySort(nextSort);
  }

  function openTopic(image: GalleryImage) {
    setPreviewId(null);
    onOpenTopic(image.chapterId, image.topicId);
  }

  const collideWithinTopic: CollisionDetection = (args) => {
    const topicId = args.active.data.current?.topicId;
    const hits = pointerWithin(args);
    if (
      hits.some(
        (hit) =>
          args.droppableContainers.find((c) => c.id === hit.id)?.data.current
            ?.topicId !== topicId,
      )
    )
      return [];
    return closestCenter({
      ...args,
      droppableContainers: args.droppableContainers.filter(
        (c) => c.data.current?.topicId === topicId,
      ),
    });
  };

  async function reorderImages({ active, over }: DragEndEvent) {
    setActiveImage(null);
    if (
      !isEditing ||
      !service?.moveRelative ||
      !over ||
      active.id === over.id ||
      reorderingRef.current ||
      sectionsLoadingRef.current ||
      chapterRequestsRef.current.size
    )
      return;
    const current = sectionsRef.current;
    const section = current.find((s) =>
      s.images.some((i) => i.id === active.id),
    );
    const from = section?.images.findIndex((i) => i.id === active.id) ?? -1;
    const to = section?.images.findIndex((i) => i.id === over.id) ?? -1;
    if (
      !section ||
      from < 0 ||
      to < 0 ||
      section.images[from].topicId !== section.images[to].topicId
    )
      return;
    const moved = section.images[from];
    const anchor = section.images[to];
    const version = requestVersionRef.current;
    reorderingRef.current = true;
    setIsReordering(true);
    setOrderError(null);
    void client.invalidateQueries({ queryKey: cacheKey, refetchType: "none" });
    applySections(
      current.map((s) =>
        s === section ? { ...s, images: arrayMove(s.images, from, to) } : s,
      ),
    );
    try {
      await service.moveRelative(moved.topicId, moved.id, anchor.id, to < from);
      void client.invalidateQueries({
        queryKey: ["topic-image-pages", moved.topicId],
        refetchType: "none",
      });
    } catch (error) {
      if (version === requestVersionRef.current) {
        applySections(current);
        setOrderError(
          error instanceof Error
            ? error.message
            : "Nie udało się zapisać kolejności zdjęć. Przywrócono poprzednią kolejność.",
        );
      }
      void client.invalidateQueries({
        queryKey: cacheKey,
        refetchType: "none",
      });
    } finally {
      reorderingRef.current = false;
      if (version === requestVersionRef.current) setIsReordering(false);
    }
  }

  function imageFooter(image: GalleryImage) {
    return (
      <Link
        to={topicPath(image.topicId)}
        className="flex w-full items-start justify-between gap-3 bg-background p-3 text-left outline-none hover:bg-muted/30 focus-visible:ring-3 focus-visible:ring-ring focus-visible:ring-inset"
        onClick={(event) => {
          if (
            event.button !== 0 ||
            event.metaKey ||
            event.ctrlKey ||
            event.shiftKey ||
            event.altKey
          )
            return;
          event.preventDefault();
          openTopic(image);
        }}
      >
        <span className="min-w-0">
          <span className="block truncate text-sm font-medium">
            {image.topicTitle}
          </span>
          <span className="block truncate text-xs text-muted-foreground">
            Otwórz temat
          </span>
        </span>
        <ArrowUpRight className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
      </Link>
    );
  }

  async function requestNextInChapter(current: TopicImage) {
    const image = current as GalleryImage;
    const section = sectionsRef.current.find(
      (item) => item.chapterId === image.chapterId,
    );
    if (!section || section.images.at(-1)?.id !== image.id) return null;
    if (section.hasMore)
      return (await loadChapter(section.chapterId))[0]?.id ?? false;
    return null;
  }

  return (
    <>
      <main
        ref={mainRef}
        className={workspacePageClass}
        onScroll={(event) => {
          scrollRef.current = event.currentTarget.scrollTop;
          client.setQueryData<GallerySnapshot>(cacheKey, (current) =>
            current ? { ...current, scrollTop: scrollRef.current } : current,
          );
        }}
      >
        <div className={workspaceContentClass}>
          <div>
            <WorkspaceBreadcrumb
              moduleId={moduleId}
              moduleName={moduleName}
              pages={[{ label: "Galeria" }]}
            />
            <h1 className={workspaceTitleClass}>Galeria</h1>
            <p className={workspaceDescriptionClass}>
              Zdjęcia uporządkowane według rozdziałów.
            </p>
          </div>

          <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:items-center">
            <Input
              type="search"
              aria-label="Szukaj rozdziału w galerii"
              placeholder="Szukaj rozdziału…"
              value={search}
              disabled={isReordering || Boolean(activeImage)}
              onChange={(event) => setSearch(event.target.value)}
              className="sm:max-w-sm"
            />
            <DropdownMenu>
              <DropdownMenuTrigger
                render={
                  <Button
                    size="sm"
                    variant="outline"
                    aria-label="Sortowanie galerii"
                    disabled={isReordering || Boolean(activeImage)}
                  />
                }
              >
                <ArrowUpDown />
                <span className="truncate">{SORT_LABELS[gallerySort]}</span>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-56">
                <DropdownMenuGroup>
                  <DropdownMenuLabel>Sortowanie galerii</DropdownMenuLabel>
                </DropdownMenuGroup>
                <DropdownMenuRadioGroup
                  value={gallerySort}
                  onValueChange={(value) => changeSort(value as SortMode)}
                >
                  {(Object.entries(SORT_LABELS) as [SortMode, string][]).map(
                    ([value, label]) => (
                      <DropdownMenuRadioItem key={value} value={value}>
                        {label}
                      </DropdownMenuRadioItem>
                    ),
                  )}
                </DropdownMenuRadioGroup>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>

          {orderError && (
            <p role="alert" className="mt-4 text-sm text-destructive">
              {orderError}
            </p>
          )}
          {!service ? (
            <div className="mt-8 rounded-xl border border-dashed py-12 text-center text-sm text-muted-foreground">
              Galeria wymaga skonfigurowanego Workera zdjęć.
            </div>
          ) : sections.length ? (
            <div className="mt-8 space-y-8">
              {sections.map((section) => (
                <section key={section.chapterId}>
                  <div className="mb-4 flex items-end justify-between gap-4">
                    <div>
                      <h2 className="text-xl font-semibold">
                        {section.chapterTitle}
                      </h2>
                      <p className="mt-1 text-sm text-muted-foreground">
                        {section.total}{" "}
                        {pluralizePl(section.total, {
                          one: "zdjęcie",
                          few: "zdjęcia",
                          many: "zdjęć",
                          other: "zdjęcia",
                        })}
                      </p>
                    </div>
                  </div>
                  <DndContext
                    sensors={sensors}
                    collisionDetection={collideWithinTopic}
                    onDragStart={({ active }) =>
                      setActiveImage(
                        section.images.find(
                          (image) => image.id === active.id,
                        ) ?? null,
                      )
                    }
                    onDragCancel={() => setActiveImage(null)}
                    onDragEnd={(event) => void reorderImages(event)}
                  >
                    <div className="grid grid-cols-2 gap-4 md:grid-cols-3 xl:grid-cols-4">
                      {[
                        ...new Set(
                          section.images.map((image) => image.topicId),
                        ),
                      ].map((topicId) => (
                        <SortableContext
                          key={topicId}
                          items={section.images
                            .filter((i) => i.topicId === topicId)
                            .map((i) => i.id)}
                          strategy={rectSortingStrategy}
                        >
                          {section.images
                            .filter((i) => i.topicId === topicId)
                            .map((image) => (
                              <SortableImage
                                key={image.id}
                                image={image}
                                service={service}
                                isEditing={isEditing}
                                disabled={
                                  isLoading ||
                                  Boolean(loadingChapterId) ||
                                  isReordering
                                }
                                canReorder={
                                  Boolean(service?.moveRelative) &&
                                  section.images.filter(
                                    (i) => i.topicId === topicId,
                                  ).length > 1
                                }
                                onOpen={() => setPreviewId(image.id)}
                                footer={imageFooter(image)}
                              />
                            ))}
                        </SortableContext>
                      ))}
                    </div>
                    <DragOverlay adjustScale={false} dropAnimation={null}>
                      {activeImage?.chapterId === section.chapterId && (
                        <div className="pointer-events-none overflow-hidden rounded-xl border bg-background shadow-lg ring-2 ring-primary/40">
                          <div className="aspect-4/3">
                            <ImageContent
                              image={activeImage}
                              service={service}
                              draggable={false}
                              className="size-full object-contain"
                            />
                          </div>
                          {imageFooter(activeImage)}
                        </div>
                      )}
                    </DragOverlay>
                  </DndContext>
                  {section.hasMore && (
                    <div className="mt-4">
                      <Button
                        loading={loadingChapterId === section.chapterId}
                        loadingText="Ładowanie…"
                        variant="outline"
                        disabled={
                          Boolean(loadingChapterId) ||
                          isReordering ||
                          Boolean(activeImage)
                        }
                        onClick={() => void loadChapter(section.chapterId)}
                      >
                        Pokaż więcej w rozdziale
                      </Button>
                    </div>
                  )}
                </section>
              ))}
            </div>
          ) : hasLoaded && !isLoading && !error ? (
            <div className="mt-8 rounded-xl border border-dashed py-14 text-center">
              <Images className="mx-auto size-8 text-muted-foreground" />
              <p className="mt-3 font-medium">
                {pageNumber > 1
                  ? "Na tej stronie nie ma rozdziałów ze zdjęciami"
                  : chapterSearch
                    ? "Nie znaleziono rozdziałów ze zdjęciami"
                    : "Nie masz jeszcze żadnych zdjęć"}
              </p>
              <p className="mt-1 text-sm text-muted-foreground">
                {pageNumber > 1
                  ? "Wróć do poprzedniej strony."
                  : chapterSearch
                    ? "Spróbuj wpisać inną nazwę rozdziału."
                    : "Dodaj zdjęcie w wybranym temacie, a pojawi się ono w galerii."}
              </p>
            </div>
          ) : null}

          {isLoading && !sections.length && (
            <div className="mt-8 space-y-8">
              {Array.from({ length: 2 }, (_, section) => (
                <div key={section}>
                  <Skeleton className="mb-4 h-7 w-48" />
                  <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
                    {Array.from({ length: 4 }, (_, index) => (
                      <Skeleton key={index} className="aspect-4/3 rounded-xl" />
                    ))}
                  </div>
                </div>
              ))}
            </div>
          )}
          {error && (
            <div className="mt-6 rounded-lg border border-destructive/30 bg-destructive/5 p-4 text-sm text-destructive">
              <p role="alert">{error}</p>
              <Button
                className="mt-3"
                variant="outline"
                disabled={isLoading}
                onClick={() =>
                  void (failedChapterId
                    ? loadChapter(failedChapterId)
                    : loadSections())
                }
              >
                Spróbuj ponownie
              </Button>
            </div>
          )}
          {service && (pageNumber > 1 || hasMoreChapters) && (
            <nav
              aria-label="Paginacja rozdziałów galerii"
              className="mt-8 flex items-center justify-center gap-3"
            >
              <Button
                variant="outline"
                disabled={
                  pageNumber === 1 ||
                  isLoading ||
                  isReordering ||
                  Boolean(activeImage)
                }
                onClick={() => goToPage(pageNumber - 1)}
              >
                Poprzednia
              </Button>
              <span
                className="text-sm text-muted-foreground"
                aria-live="polite"
              >
                Strona {pageNumber}
              </span>
              <Button
                variant="outline"
                disabled={
                  !hasLoaded ||
                  !hasMoreChapters ||
                  Boolean(error) ||
                  isLoading ||
                  isReordering ||
                  Boolean(activeImage)
                }
                onClick={() => goToPage(pageNumber + 1)}
              >
                Następna
              </Button>
            </nav>
          )}
        </div>

        <ImagePreviewDialog
          imageService={service}
          images={images}
          previewId={previewId}
          onPreviewChange={setPreviewId}
          getDescription={(item) => {
            const image = item as GalleryImage;
            return `${image.topicTitle} · ${image.chapterTitle}`;
          }}
          descriptionHref={(image) => {
            const target = image as GalleryImage;
            return topicPath(target.topicId);
          }}
          onOpenDescription={(item) => openTopic(item as GalleryImage)}
          onRequestNext={requestNextInChapter}
        />
      </main>
    </>
  );
}
