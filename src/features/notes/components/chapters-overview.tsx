import { useParams } from "react-router";
import {
  ArrowLeft,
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
} from "../lib/chapter-selectors";
import { useMemo, useState } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { Progress } from "@/components/ui/progress";
import { AppHeaderActions } from "@/layout/app-header-actions";

const CHAPTERS_PER_PAGE = 20;
type OverviewSortMode =
  "manual" | "az" | "za" | "progress-desc" | "progress-asc";

const SORT_LABELS: Record<OverviewSortMode, string> = {
  manual: "Ustalona kolejność",
  az: "Alfabetycznie A–Z",
  za: "Alfabetycznie Z–A",
  "progress-desc": "Największy postęp",
  "progress-asc": "Najmniejszy postęp",
};

type Props = {
  chapters: Chapter[];
  moduleName?: string;
  summary?: LearningSummary | null;
  onOpenChapter: (chapterId: string, topicId: string) => void;
  onImport: () => void;
  onSummarize?: () => void;
  onAddContent?: () => void;
};

export function ChaptersOverview({
  chapters,
  moduleName,
  summary,
  onOpenChapter,
  onImport,
  onSummarize,
  onAddContent,
}: Props) {
  const { moduleSlug } = useParams();
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(1);
  const [sortMode, setSortMode] = useState<OverviewSortMode>("manual");
  const localSummary = selectDashboardSummary(chapters);
  const completedTopics =
    summary?.completedTopics ?? localSummary.completedTopics;
  const totalTopics = summary?.totalTopics ?? localSummary.totalTopics;
  const nextTopic = summary ? summary.nextTopic : localSummary.nextTopic;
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
  const totalPages = Math.max(
    1,
    Math.ceil(filteredChapters.length / CHAPTERS_PER_PAGE),
  );
  const currentPage = Math.min(page, totalPages);
  const visibleChapters = filteredChapters.slice(
    (currentPage - 1) * CHAPTERS_PER_PAGE,
    currentPage * CHAPTERS_PER_PAGE,
  );

  const searchInput = (className?: string) => (
    <div className={`relative ${className ?? ""}`}>
      <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
      <Input
        value={query}
        onChange={(event) => {
          setQuery(event.target.value);
          setPage(1);
        }}
        placeholder="Szukaj rozdziału"
        aria-label="Szukaj rozdziału"
        className="h-8 pl-9"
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
        {searchInput("hidden w-56 sm:block lg:w-72")}
        <Popover>
          <PopoverTrigger
            render={
              <Button
                type="button"
                size="icon-sm"
                variant={query ? "secondary" : "outline"}
                className="sm:hidden"
                aria-label="Szukaj rozdziału"
              />
            }
          >
            <Search />
          </PopoverTrigger>
          <PopoverContent align="end" className="w-72 p-3 sm:hidden">
            {searchInput()}
          </PopoverContent>
        </Popover>
        <Select
          value={sortMode}
          onValueChange={(value) => {
            if (!value) return;
            setSortMode(value as OverviewSortMode);
            setPage(1);
          }}
        >
          <SelectTrigger
            size="sm"
            className="sm:w-56"
            aria-label="Sortowanie rozdziałów"
          >
            <ArrowUpDown />
            <SelectValue className="hidden sm:flex">
              {SORT_LABELS[sortMode]}
            </SelectValue>
          </SelectTrigger>
          <SelectContent align="end">
            {Object.entries(SORT_LABELS).map(([value, label]) => (
              <SelectItem key={value} value={value}>
                {label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </AppHeaderActions>
      <main className="min-h-0 flex-1 overflow-y-auto px-5 py-8 sm:px-8 lg:px-12 lg:py-12">
        <div className="mx-auto max-w-6xl">
          <div>
            <p className="mb-2 text-sm font-medium text-primary">
              {moduleName}
            </p>
            <h1 className="text-3xl font-semibold tracking-tight">
              Wszystkie rozdziały
            </h1>
            <p className="mt-2 text-muted-foreground">
              {chapters.length}{" "}
              {chapters.length === 1 ? "rozdział" : "rozdziałów"} w ustalonej
              kolejności.
            </p>
          </div>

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
                  data-prefetch-to={`/${moduleSlug}/chapters/${nextTopic.chapterId}/${nextTopic.id}`}
                  onClick={() =>
                    onOpenChapter(nextTopic.chapterId, nextTopic.id)
                  }
                >
                  Kontynuuj naukę <ArrowRight />
                </Button>
              ) : totalTopics ? (
                <div className="flex shrink-0 items-center gap-2 text-sm font-medium text-primary">
                  <CheckCircle2 className="size-5" /> Moduł ukończony
                </div>
              ) : null}
            </div>
          </section>

          {visibleChapters.length ? (
            <div className="mt-8 grid gap-4 md:grid-cols-2">
              {visibleChapters.map((chapter) => {
                const progress = getProgress(
                  chapter.completedTopicsCount,
                  chapter.topicsCount,
                );
                return (
                  <button
                    key={chapter.id}
                    data-prefetch-to={`/${moduleSlug}/chapters/${chapter.slug}${chapter.firstIncompleteTopicId ? `/${chapter.firstIncompleteTopicId}` : ""}`}
                    type="button"
                    className="group rounded-xl border bg-background p-5 text-left transition-colors hover:border-primary/40 hover:bg-muted/20 focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
                    onClick={() =>
                      onOpenChapter(
                        chapter.id,
                        chapter.firstIncompleteTopicId ??
                          chapter.topics[0]?.id ??
                          "",
                      )
                    }
                  >
                    <div className="mb-5 flex items-start justify-between gap-4">
                      <div className="min-w-0">
                        <h2 className="truncate font-semibold">
                          {chapter.title}
                        </h2>
                        <p className="mt-1 text-sm text-muted-foreground">
                          {chapter.completedTopicsCount} z {chapter.topicsCount}{" "}
                          tematów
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
                    <div className="mt-4 flex items-center justify-end gap-1 text-xs font-medium text-muted-foreground transition-colors group-hover:text-primary">
                      Otwórz rozdział <ArrowRight className="size-3.5" />
                    </div>
                  </button>
                );
              })}
            </div>
          ) : (
            <div className="mt-8 rounded-xl border border-dashed px-5 py-12 text-center text-sm text-muted-foreground">
              <p>
                {chapters.length
                  ? `Nie znaleziono rozdziału pasującego do „${query.trim()}”.`
                  : "Dodaj pierwszy rozdział, aby rozpocząć naukę."}
              </p>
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

          {filteredChapters.length > CHAPTERS_PER_PAGE && (
            <nav
              aria-label="Strony rozdziałów"
              className="mt-6 flex items-center justify-center gap-3"
            >
              <Button
                type="button"
                variant="outline"
                disabled={currentPage === 1}
                onClick={() => setPage((value) => Math.max(1, value - 1))}
              >
                <ArrowLeft /> Poprzednia
              </Button>
              <span className="text-sm tabular-nums text-muted-foreground">
                {currentPage} / {totalPages}
              </span>
              <Button
                type="button"
                variant="outline"
                disabled={currentPage === totalPages}
                onClick={() =>
                  setPage((value) => Math.min(totalPages, value + 1))
                }
              >
                Następna <ArrowRight />
              </Button>
            </nav>
          )}
        </div>
      </main>
    </>
  );
}
