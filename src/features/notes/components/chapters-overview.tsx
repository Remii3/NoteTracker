import { useChapterPages } from "../hooks/use-chapter-pages";
import type { NotesRepository } from "../data/notes-repository";
import { Skeleton } from "@/components/ui/skeleton";
import {
  workspacePageClass,
  workspaceContentClass,
  workspaceTitleClass,
  workspaceDescriptionClass,
} from "@/features/notes/components/workspace-page-styles";
import {
  chapterPath,
  topicPath,
  modulePath,
} from "@/features/navigation/paths";
import {
  ArrowRight,
  ArrowUpDown,
  CheckCircle2,
  FileUp,
  Search,
  Sparkles,
} from "lucide-react";
import type { Chapter, LearningSummary } from "../types/model";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  compareChapterTitles,
  getProgress,
  selectDashboardSummary,
  selectNextLearningTopic,
} from "../lib/chapter-selectors";
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import type { ReactNode } from "react";

import { Link } from "react-router";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Progress } from "@/components/ui/progress";
import { AppHeaderActions } from "@/layout/app-header-actions";

const CHAPTER_BATCH_SIZE = 20;
type OverviewSortMode =
  "manual" | "az" | "za" | "progress-desc" | "progress-asc";

const SORT_LABELS: Record<OverviewSortMode, string> = {
  manual: "Ustalona kolejność",
  az: "Alfabetycznie A–Z",
  za: "Alfabetycznie Z–A",
  "progress-desc": "Największy postęp",
  "progress-asc": "Najmniejszy postęp",
};

export type ChaptersOverviewState = {
  query: string;
  sortMode: OverviewSortMode;
  visibleLimit: number;
  scrollTop: number;
};

type Props = {
  repository?: NotesRepository;
  cacheScope?: string;
  initialViewState?: ChaptersOverviewState;
  onViewStateChange?: (state: ChaptersOverviewState) => void;
  description?: ReactNode;
  chapters: Chapter[];
  moduleName?: string;
  moduleId: string;
  onReview: () => void;
  reviewing?: boolean;
  summary?: LearningSummary | null;
  onOpenChapter: (chapterId: string, topicId: string) => void;
  onImport: () => void;
  onSummarize?: () => void;
  onAddContent?: () => void;
};

export function ChaptersOverview({
  repository,
  cacheScope,
  initialViewState,
  onViewStateChange,
  description,
  chapters,
  moduleName,
  moduleId,
  onReview,
  reviewing,
  summary,
  onOpenChapter,
  onImport,
  onSummarize,
  onAddContent,
}: Props) {
  const [query, setQuery] = useState(initialViewState?.query ?? "");
  const [visibleLimit, setVisibleLimit] = useState(
    initialViewState?.visibleLimit ?? CHAPTER_BATCH_SIZE,
  );
  const [sortMode, setSortMode] = useState<OverviewSortMode>(
    initialViewState?.sortMode ?? "manual",
  );
  const mainRef = useRef<HTMLElement>(null);
  const pages = useChapterPages(
    repository,
    cacheScope ?? moduleId,
    query,
    sortMode,
  );
  const scrollTop = useRef(initialViewState?.scrollTop ?? 0);
  const initialScrollTop = useRef(initialViewState?.scrollTop ?? 0);

  const scrollRestored = useRef(false);
  useLayoutEffect(() => {
    if (
      scrollRestored.current ||
      (repository && (pages.isPending || pages.isDebouncing))
    )
      return;
    if (mainRef.current) mainRef.current.scrollTop = initialScrollTop.current;
    scrollRestored.current = true;
  }, [repository, pages.isPending, pages.isDebouncing, pages.data]);

  useEffect(() => {
    onViewStateChange?.({
      query,
      sortMode,
      visibleLimit,
      scrollTop: scrollTop.current,
    });
  }, [query, sortMode, visibleLimit, onViewStateChange]);
  const localSummary = selectDashboardSummary(chapters);
  const completedTopics =
    summary?.completedTopics ?? localSummary.completedTopics;
  const totalTopics = summary?.totalTopics ?? localSummary.totalTopics;
  const nextTopic = summary?.nextTopic ?? selectNextLearningTopic(chapters);
  const moduleProgress = getProgress(completedTopics, totalTopics);
  const filteredChapters = useMemo(() => {
    const phrase = query.trim().toLocaleLowerCase("pl");
    const filtered = phrase
      ? chapters.filter((chapter) =>
          chapter.title.toLocaleLowerCase("pl").includes(phrase),
        )
      : chapters;
    return [...filtered].sort((first, second) => {
      if (sortMode === "manual") return first.position - second.position;
      if (sortMode === "az")
        return compareChapterTitles(first.title, second.title);
      if (sortMode === "za")
        return compareChapterTitles(second.title, first.title);

      const firstProgress = getProgress(
        first.completedTopicsCount,
        first.topicsCount,
      );
      const secondProgress = getProgress(
        second.completedTopicsCount,
        second.topicsCount,
      );
      const progressOrder =
        sortMode === "progress-desc"
          ? secondProgress - firstProgress
          : firstProgress - secondProgress;
      return progressOrder || first.position - second.position;
    });
  }, [chapters, query, sortMode]);
  const visibleChapters = repository
    ? pages.items
    : filteredChapters.slice(0, visibleLimit);
  const hasMore = repository
    ? pages.hasNextPage
    : visibleLimit < filteredChapters.length;

  const searchInput = (className?: string) => (
    <div className={`relative ${className ?? ""}`}>
      <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
      <Input
        value={query}
        onChange={(event) => {
          setQuery(event.target.value);
          setVisibleLimit(CHAPTER_BATCH_SIZE);
        }}
        placeholder="Szukaj rozdziału"
        aria-label="Szukaj rozdziału"
        className="pl-9"
      />
    </div>
  );

  return (
    <>
      <AppHeaderActions>
        {onSummarize && (
          <Button
            type="button"
            size="sm"
            variant="outline"
            aria-label="Streszcz zakres z AI"
            onClick={onSummarize}
          >
            <Sparkles />
            <span className="hidden sm:inline">Streszcz z AI</span>
          </Button>
        )}
        <Button
          type="button"
          size="sm"
          variant="outline"
          aria-label="Importuj dokument Word"
          onClick={onImport}
        >
          <FileUp />
          <span className="hidden sm:inline">Importuj</span>
        </Button>
      </AppHeaderActions>
      <main
        ref={mainRef}
        className={workspacePageClass}
        onScroll={(event) => {
          scrollTop.current = event.currentTarget.scrollTop;
          onViewStateChange?.({
            query,
            sortMode,
            visibleLimit,
            scrollTop: scrollTop.current,
          });
        }}
      >
        <div className={workspaceContentClass}>
          <div>
            <h1 className={workspaceTitleClass}>{moduleName ?? "Moduł"}</h1>
            <p className={workspaceDescriptionClass}>
              {summary?.totalChapters ?? chapters.length}{" "}
              {(summary?.totalChapters ?? chapters.length) === 1
                ? "rozdział"
                : "rozdziałów"}{" "}
              w ustalonej kolejności.
            </p>
          </div>

          {description}
          <section className="mt-6 rounded-xl border bg-muted/20 p-5">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-4">
                  <div className="min-w-0">
                    <p className="truncate font-semibold">Postęp modułu</p>
                    <p className="mt-1 text-sm text-muted-foreground">
                      {totalTopics
                        ? `${completedTopics} z ${totalTopics} tematów ukończonych`
                        : "Dodaj pierwszy temat, aby rozpocząć naukę."}
                    </p>
                  </div>
                  <span className="shrink-0 text-lg font-semibold text-primary">
                    {moduleProgress}%
                  </span>
                </div>
                <Progress
                  className="mt-3"
                  value={moduleProgress}
                  aria-label="Postęp modułu"
                />
              </div>
              {nextTopic ? (
                <Button
                  className="shrink-0"
                  data-prefetch-to={topicPath(nextTopic.id)}
                  onClick={() =>
                    onOpenChapter(nextTopic.chapterId, nextTopic.id)
                  }
                >
                  {completedTopics === 0
                    ? "Rozpocznij naukę"
                    : "Kontynuuj naukę"}{" "}
                  <ArrowRight />
                </Button>
              ) : totalTopics ? (
                <div className="space-y-3">
                  <p className="flex items-center gap-2 text-sm font-medium text-primary">
                    <CheckCircle2 className="size-5" /> Moduł ukończony
                  </p>
                  <Button
                    loading={reviewing}
                    loadingText="Otwieranie…"
                    variant="outline"
                    disabled={reviewing}
                    onClick={onReview}
                  >
                    Przejrzyj materiał
                  </Button>
                </div>
              ) : null}
            </div>
          </section>

          <nav aria-label="Widoki modułu" className="mt-6 flex flex-wrap gap-2">
            {[
              ["questions", "Baza pytań"],
              ["gallery", "Galeria"],
              ["statistics", "Statystyki"],
              ["exams", "Plany egzaminów"],
            ].map(([view, label]) => (
              <Link
                key={view}
                to={modulePath(moduleId, view)}
                className={buttonVariants({ variant: "outline" })}
              >
                {label}
              </Link>
            ))}
          </nav>
          <section className="mt-8" aria-labelledby="module-chapters-heading">
            <h2 id="module-chapters-heading" className="text-xl font-semibold">
              Rozdziały
            </h2>
            <div className="mt-4 flex flex-col gap-3 sm:flex-row">
              {searchInput("min-w-0 flex-1")}
              <Select
                value={sortMode}
                onValueChange={(value) => {
                  if (!value) return;
                  setSortMode(value as OverviewSortMode);
                  setVisibleLimit(CHAPTER_BATCH_SIZE);
                }}
              >
                <SelectTrigger
                  className="w-full sm:w-56"
                  aria-label="Sortowanie rozdziałów"
                >
                  <ArrowUpDown />
                  <SelectValue>{SORT_LABELS[sortMode]}</SelectValue>
                </SelectTrigger>
                <SelectContent align="end">
                  {Object.entries(SORT_LABELS).map(([value, label]) => (
                    <SelectItem key={value} value={value}>
                      {label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <p
              role="status"
              aria-live="polite"
              className="mt-3 text-xs text-muted-foreground"
            >
              Pokazano {visibleChapters.length} z{" "}
              {repository ? pages.total : filteredChapters.length} rozdziałów
            </p>
            {repository && (pages.isPending || pages.isDebouncing) ? (
              <div className="mt-4 grid gap-4 md:grid-cols-2">
                <Skeleton className="h-44" />
                <Skeleton className="h-44" />
              </div>
            ) : visibleChapters.length ? (
              <div className="mt-4 grid gap-4 md:grid-cols-2">
                {visibleChapters.map((chapter) => {
                  const next = selectNextLearningTopic([chapter]);
                  const progress = getProgress(
                    chapter.completedTopicsCount,
                    chapter.topicsCount,
                  );
                  return (
                    <article
                      key={chapter.id}
                      className="relative rounded-xl border bg-background p-5 transition-colors hover:border-primary/40"
                    >
                      <div className="mb-5 flex items-start justify-between gap-4">
                        <div className="min-w-0">
                          <h3 className="font-semibold">
                            <Link
                              to={chapterPath(chapter.id)}
                              className="text-left after:absolute after:inset-0 after:rounded-xl focus-visible:outline-none focus-visible:after:ring-2 focus-visible:after:ring-ring"
                              data-prefetch-to={chapterPath(chapter.id)}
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
                                onOpenChapter(chapter.id, "");
                              }}
                            >
                              {chapter.title}
                            </Link>
                          </h3>
                          <p className="mt-1 text-sm text-muted-foreground">
                            {chapter.completedTopicsCount} z{" "}
                            {chapter.topicsCount} tematów
                          </p>
                        </div>
                        <span className="text-sm font-semibold text-primary">
                          {progress}%
                        </span>
                      </div>
                      <Progress
                        value={progress}
                        aria-label={`Postęp rozdziału ${chapter.title}`}
                      />
                      <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
                        <span className="text-xs text-muted-foreground">
                          Otwórz rozdział
                        </span>
                        {next && (
                          <Button
                            className="relative z-10"
                            size="sm"
                            variant="outline"
                            data-prefetch-to={topicPath(next.id)}
                            onClick={() => onOpenChapter(chapter.id, next.id)}
                            aria-label={`${chapter.completedTopicsCount ? "Kontynuuj" : "Rozpocznij"}: ${chapter.title}`}
                          >
                            {chapter.completedTopicsCount
                              ? "Kontynuuj"
                              : "Rozpocznij"}
                            <ArrowRight />
                          </Button>
                        )}
                      </div>
                    </article>
                  );
                })}
              </div>
            ) : repository && pages.isError ? null : (
              <div className="mt-8 rounded-xl border border-dashed px-5 py-12 text-center text-sm text-muted-foreground">
                <p>
                  {chapters.length
                    ? `Nie znaleziono rozdziału pasującego do „${query.trim()}”.`
                    : "Dodaj pierwszy rozdział, aby rozpocząć naukę."}
                </p>
                {query && chapters.length > 0 && (
                  <Button
                    type="button"
                    variant="outline"
                    className="mt-4"
                    onClick={() => {
                      setQuery("");
                      setVisibleLimit(CHAPTER_BATCH_SIZE);
                    }}
                  >
                    Wyczyść wyszukiwanie
                  </Button>
                )}
                {!chapters.length && onAddContent && (
                  <Button
                    className="mt-5"
                    data-onboarding="add-content"
                    onClick={onAddContent}
                  >
                    Dodaj rozdział i tematy
                  </Button>
                )}
              </div>
            )}

            {repository && pages.isError && (
              <div role="alert" className="mt-4 text-sm text-destructive">
                Nie udało się pobrać rozdziałów.{" "}
                <Button
                  variant="outline"
                  disabled={pages.isFetching}
                  onClick={() =>
                    void (pages.isFetchNextPageError
                      ? pages.fetchNextPage({ cancelRefetch: false })
                      : pages.refetch())
                  }
                >
                  Spróbuj ponownie
                </Button>
              </div>
            )}
            {hasMore && !pages.isError && (
              <div className="mt-6 flex justify-center">
                <Button
                  type="button"
                  variant="outline"
                  loading={repository ? pages.isFetchingNextPage : false}
                  loadingText="Ładowanie rozdziałów…"
                  disabled={Boolean(repository && pages.isFetching)}
                  onClick={() =>
                    repository
                      ? void pages.fetchNextPage({ cancelRefetch: false })
                      : setVisibleLimit((limit) =>
                          Math.min(
                            filteredChapters.length,
                            limit + CHAPTER_BATCH_SIZE,
                          ),
                        )
                  }
                >
                  Pokaż więcej
                </Button>
              </div>
            )}
          </section>
        </div>
      </main>
    </>
  );
}
