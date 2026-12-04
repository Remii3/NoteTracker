import { statisticsKeys } from "@/lib/query-keys";
import { useInfiniteQuery } from "@tanstack/react-query";
import { ArrowUpDown, Award, BookOpenCheck, Brain } from "lucide-react";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "cn";
import type { StatisticsRepository } from "../data/statistics-repository";
import type {
  ProgressTopicCursor,
  ProgressTopicFilter,
  ProgressTopicSort,
  StudyStatistics,
} from "../model/types";

const TOPIC_SORT_LABELS: Record<ProgressTopicSort, string> = {
  chapter: "Kolejność rozdziałów",
  completed: "Ukończone najpierw",
  incomplete: "Nieukończone najpierw",
};

const PROGRESS_PAGE_SIZE = 8;

export function MaterialProgressDashboard({
  data,
  moduleId,
  repository,
}: {
  data: StudyStatistics;
  moduleId: string | null;
  repository: StatisticsRepository;
}) {
  return (
    <div className="space-y-4">
      <CompletionOverview data={data} moduleId={moduleId} />
      {moduleId ? (
        <>
          <ChapterProgress moduleId={moduleId} repository={repository} />
          <TopicProgress moduleId={moduleId} repository={repository} />
        </>
      ) : (
        <ModuleProgress repository={repository} />
      )}
    </div>
  );
}

function CompletionOverview({
  data,
  moduleId,
}: {
  data: StudyStatistics;
  moduleId: string | null;
}) {
  const summary = data.progress.summary;
  const progress = getPercent(summary.completedTopics, summary.totalTopics);
  const details: [string, React.ReactNode][] = moduleId
    ? [
        ["Tematy", `${summary.completedTopics}/${summary.totalTopics}`],
        ["Rozdziały", `${summary.completedChapters}/${summary.totalChapters}`],
        ["Pozostało", summary.remainingTopics],
      ]
    : [
        ["Tematy", `${summary.completedTopics}/${summary.totalTopics}`],
        ["Rozdziały", `${summary.completedChapters}/${summary.totalChapters}`],
        ["Moduły", `${summary.completedModules}/${summary.totalModules}`],
      ];
  return (
    <section className="rounded-2xl border p-5 sm:p-6">
      <div>
        <h2 className="text-lg font-semibold">Domknięcie materiału</h2>
        <p className="text-sm text-muted-foreground">
          Jeden widok pokazujący, ile materiału jest już za Tobą.
        </p>
      </div>
      <div className="mt-5 grid items-center gap-6 sm:grid-cols-[11rem_1fr]">
        <div
          className="relative mx-auto grid size-40 place-items-center rounded-full"
          style={{
            background: `conic-gradient(var(--primary) ${progress}%, color-mix(in oklch, var(--primary) 12%, transparent) 0)`,
          }}
          role="img"
          aria-label={`Ukończono ${progress}% materiału`}
        >
          <div className="grid size-28 place-items-center rounded-full bg-background text-center shadow-sm">
            <div>
              <p className="text-3xl font-semibold">{progress}%</p>
              <p className="text-xs text-muted-foreground">ukończono</p>
            </div>
          </div>
        </div>
        <div className="grid gap-3 sm:grid-cols-3">
          {details.map(([label, value]) => (
            <div key={label} className="rounded-xl bg-muted/35 p-4">
              <p className="text-2xl font-semibold">{value}</p>
              <p className="mt-1 text-xs text-muted-foreground">{label}</p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

function ModuleProgress({ repository }: { repository: StatisticsRepository }) {
  const resource = useInfiniteQuery({
    queryKey: statisticsKeys.modules,
    initialPageParam: 0,
    queryFn: ({ pageParam }) =>
      repository.getModulesPage({ offset: pageParam, pageSize: 20 }),
    getNextPageParam: (page) => page.nextOffset ?? undefined,
    staleTime: 0,
  });
  const modules = resource.data?.pages.flatMap((page) => page.items) ?? [];
  return (
    <ProgressSection
      icon={<Award className="size-5 text-primary" />}
      title="Postęp modułów"
      description="Zaliczaj tematy, aby domykać rozdziały i całe moduły."
    >
      <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
        {modules.map((module) => {
          const progress = getPercent(module.completedTopics, module.topics);
          return (
            <ProgressCard
              key={module.id}
              title={module.name}
              value={`${progress}%`}
              note={`${module.completedTopics}/${module.topics} tematów · ${module.completedChapters}/${module.chapters} rozdziałów`}
              progress={progress}
            />
          );
        })}
        {resource.isPending && <Skeleton className="h-28 md:col-span-2" />}
        {!resource.isPending && !resource.isError && !modules.length && (
          <EmptyProgress />
        )}
      </div>
      {resource.isError && (
        <p role="alert" className="mt-4 text-sm text-destructive">
          Nie udało się pobrać modułów.{" "}
          <Button
            variant="outline"
            disabled={resource.isFetching}
            onClick={() =>
              void (resource.isFetchNextPageError
                ? resource.fetchNextPage({ cancelRefetch: false })
                : resource.refetch())
            }
          >
            Spróbuj ponownie
          </Button>
        </p>
      )}
      {resource.hasNextPage && !resource.isError && (
        <div className="mt-4 text-center">
          <Button
            variant="outline"
            loading={resource.isFetchingNextPage}
            loadingText="Ładowanie modułów…"
            disabled={resource.isFetching}
            onClick={() =>
              void resource.fetchNextPage({ cancelRefetch: false })
            }
          >
            Pokaż więcej
          </Button>
        </div>
      )}
    </ProgressSection>
  );
}

function ChapterProgress({
  moduleId,
  repository,
}: {
  moduleId: string;
  repository: StatisticsRepository;
}) {
  const resource = useInfiniteQuery({
    queryKey: statisticsKeys.chapters(moduleId),
    initialPageParam: 0,
    queryFn: ({ pageParam }) =>
      repository.getChaptersPage({ moduleId, offset: pageParam, pageSize: 20 }),
    getNextPageParam: (page) => page.nextOffset ?? undefined,
    staleTime: 0,
  });
  const chapters = resource.data?.pages.flatMap((page) => page.items) ?? [];
  return (
    <ProgressSection
      icon={<BookOpenCheck className="size-5 text-primary" />}
      title="Postęp rozdziałów"
      description="Każdy ukończony temat przybliża rozdział do zaliczenia."
    >
      <div className="grid gap-3 md:grid-cols-2">
        {chapters.map((chapter) => {
          const progress = getPercent(chapter.completedTopics, chapter.topics);
          return (
            <ProgressCard
              key={chapter.id}
              title={chapter.title}
              value={`${progress}%`}
              note={`${chapter.completedTopics} z ${chapter.topics} tematów ukończonych`}
              progress={progress}
            />
          );
        })}
        {resource.isPending && <Skeleton className="h-28 md:col-span-2" />}
        {!resource.isPending && !resource.isError && !chapters.length && (
          <EmptyProgress />
        )}
      </div>
      {resource.isError && (
        <div role="alert" className="mt-4 text-sm text-destructive">
          Nie udało się pobrać rozdziałów.
          <Button
            variant="outline"
            disabled={resource.isFetching}
            onClick={() =>
              void (resource.isFetchNextPageError
                ? resource.fetchNextPage({ cancelRefetch: false })
                : resource.refetch())
            }
          >
            Spróbuj ponownie
          </Button>
        </div>
      )}
      {resource.hasNextPage && !resource.isError && (
        <div className="mt-4 text-center">
          <Button
            variant="outline"
            loading={resource.isFetchingNextPage}
            loadingText="Ładowanie rozdziałów…"
            disabled={resource.isFetching}
            onClick={() =>
              void resource.fetchNextPage({ cancelRefetch: false })
            }
          >
            Pokaż więcej
          </Button>
        </div>
      )}
    </ProgressSection>
  );
}

function TopicProgress({
  moduleId,
  repository,
}: {
  moduleId: string;
  repository: StatisticsRepository;
}) {
  const [sort, setSort] = useState<ProgressTopicSort>("chapter");
  const [filter, setFilter] = useState<ProgressTopicFilter>("all");
  const resource = useInfiniteQuery({
    queryKey: statisticsKeys.topics(moduleId, sort, filter),
    initialPageParam: null as ProgressTopicCursor | null,
    queryFn: ({ pageParam }) =>
      repository.getTopicsPage({
        moduleId,
        sort,
        filter,
        cursor: pageParam,
        pageSize: PROGRESS_PAGE_SIZE,
      }),
    getNextPageParam: (page) => page.nextCursor ?? undefined,
    staleTime: 0,
  });
  const topics = resource.data?.pages.flatMap((page) => page.items) ?? [];
  const cursor = resource.hasNextPage;
  const loading = resource.isPending;
  const loadingMore = resource.isFetchingNextPage;
  const error = resource.isError;
  const loadMore = () => resource.fetchNextPage({ cancelRefetch: false });
  return (
    <section className="overflow-hidden rounded-2xl border">
      <div className="flex flex-col justify-between gap-4 p-5 sm:flex-row sm:items-end sm:p-6">
        <div>
          <div className="flex items-center gap-2">
            <Brain className="size-5 text-primary" />
            <h2 className="text-lg font-semibold">Lista tematów</h2>
          </div>
          <p className="mt-1 text-sm text-muted-foreground">
            Tematy są pobierane partiami, bez ładowania całej listy naraz.
          </p>
        </div>
        <div className="flex w-full flex-col gap-2 sm:w-auto sm:items-end">
          <div
            className="flex w-full rounded-lg bg-muted p-1 sm:w-auto"
            aria-label="Filtr statusu tematów"
          >
            {(
              [
                ["all", "Wszystkie"],
                ["completed", "Tylko ukończone"],
                ["incomplete", "Tylko nieukończone"],
              ] as const
            ).map(([value, label]) => (
              <Button
                key={value}
                type="button"
                size="sm"
                variant={filter === value ? "secondary" : "ghost"}
                className={cn(
                  filter === value &&
                    "shadow-sm ring-1 ring-border/60 dark:ring-border",
                )}
                aria-pressed={filter === value}
                onClick={() => {
                  if (value === filter) return;
                  if (value !== "all") setSort("chapter");
                  setFilter(value);
                }}
              >
                {label}
              </Button>
            ))}
          </div>
          {filter === "all" && (
            <Select
              value={sort}
              onValueChange={(value) => {
                const nextSort = value as ProgressTopicSort;
                if (nextSort === sort) return;
                setSort(nextSort);
              }}
            >
              <SelectTrigger
                className="w-full sm:w-60"
                aria-label="Sortowanie tematów"
              >
                <ArrowUpDown />
                <SelectValue>{TOPIC_SORT_LABELS[sort]}</SelectValue>
              </SelectTrigger>
              <SelectContent align="end">
                {(
                  Object.entries(TOPIC_SORT_LABELS) as [
                    ProgressTopicSort,
                    string,
                  ][]
                ).map(([value, label]) => (
                  <SelectItem key={value} value={value}>
                    {label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}
        </div>
      </div>
      <div className="divide-y">
        {loading ? (
          <TopicListSkeleton />
        ) : topics.length ? (
          topics.map((topic) => (
            <div
              key={topic.id}
              className="flex items-center justify-between gap-4 px-5 py-4"
            >
              <div className="min-w-0">
                <p className="truncate font-medium">{topic.title}</p>
                <p className="text-xs text-muted-foreground">
                  {topic.chapterTitle}
                </p>
              </div>
              <span
                className={cn(
                  "rounded-full px-2.5 py-1 text-xs font-medium",
                  topic.completed
                    ? "bg-primary/10 text-primary"
                    : "bg-muted text-muted-foreground",
                )}
              >
                {topic.completed ? "Ukończony" : "Do zrobienia"}
              </span>
            </div>
          ))
        ) : !error ? (
          <p className="py-8 text-center text-sm text-muted-foreground">
            {filter === "completed"
              ? "Brak ukończonych tematów."
              : filter === "incomplete"
                ? "Brak nieukończonych tematów."
                : "Dodaj tematy, aby zacząć budować postęp."}
          </p>
        ) : null}
      </div>
      {error && (
        <div
          role="alert"
          className="flex items-center justify-between gap-3 px-5 py-3 text-sm text-destructive"
        >
          <span>Nie udało się pobrać tematów.</span>
          <Button
            size="sm"
            variant="outline"
            loading={resource.isFetching}
            loadingText="Ładowanie tematów…"
            disabled={resource.isFetching}
            onClick={() => {
              void (resource.isFetchNextPageError
                ? resource.fetchNextPage({ cancelRefetch: false })
                : resource.refetch());
            }}
          >
            Spróbuj ponownie
          </Button>
        </div>
      )}
      {cursor && !loading && !error && (
        <div className="border-t p-4 text-center">
          <Button
            loading={loadingMore}
            loadingText="Ładowanie…"
            variant="outline"
            disabled={resource.isFetching}
            onClick={() => void loadMore()}
          >
            Pokaż więcej
          </Button>
        </div>
      )}
    </section>
  );
}

function TopicListSkeleton() {
  return (
    <div aria-label="Ładowanie tematów" className="divide-y">
      {Array.from({ length: 6 }, (_, index) => (
        <div key={index} className="flex justify-between gap-4 px-5 py-4">
          <div className="space-y-2">
            <Skeleton className="h-4 w-40" />
            <Skeleton className="h-3 w-24" />
          </div>
          <Skeleton className="h-6 w-20 rounded-full" />
        </div>
      ))}
    </div>
  );
}

function ProgressSection({
  icon,
  title,
  description,
  children,
}: {
  icon: React.ReactNode;
  title: string;
  description: string;
  children: React.ReactNode;
}) {
  return (
    <section className="rounded-2xl border p-5 sm:p-6">
      <div className="flex items-center gap-2">
        {icon}
        <div>
          <h2 className="text-lg font-semibold">{title}</h2>
          <p className="text-sm text-muted-foreground">{description}</p>
        </div>
      </div>
      <div className="mt-5">{children}</div>
    </section>
  );
}

function ProgressCard({
  title,
  value,
  note,
  progress,
}: {
  title: string;
  value: string;
  note: string;
  progress: number;
}) {
  return (
    <div className="rounded-xl bg-muted/35 p-4">
      <div className="flex items-start justify-between gap-4">
        <p className="truncate font-medium">{title}</p>
        <p className="shrink-0 font-semibold">{value}</p>
      </div>
      <Progress className="mt-4 h-2" value={progress} />
      <p className="mt-2 text-xs text-muted-foreground">{note}</p>
    </div>
  );
}

function EmptyProgress() {
  return (
    <p className="py-8 text-center text-sm text-muted-foreground md:col-span-2">
      Dodaj tematy, aby zacząć budować postęp.
    </p>
  );
}

function getPercent(completed: number, total: number) {
  return total ? Math.round((completed * 100) / total) : 0;
}
