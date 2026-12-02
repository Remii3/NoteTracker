import {
  workspacePageClass,
  workspaceLoadingPageClass,
  workspaceContentClass,
  workspaceTitleClass,
  workspaceDescriptionClass,
} from "@/features/notes/components/workspace-page-styles";
import { WorkspaceBreadcrumb } from "./workspace-breadcrumb";
import { ArrowRight, CheckCircle2, Circle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { Skeleton } from "@/components/ui/skeleton";
import { topicPath } from "@/features/navigation/paths";
import { Link } from "react-router";
import type { Chapter } from "../types/model";
import type { ReactNode } from "react";
import { getProgress, selectNextLearningTopic } from "../lib/chapter-selectors";

export function ChapterOverview({
  description,
  chapter,
  moduleId,
  moduleName,
  onOpenTopic,
  onRetry,
  onAddContent,
}: {
  description?: ReactNode;
  chapter?: Chapter;
  moduleId: string;
  moduleName?: string;
  onOpenTopic: (chapterId: string, topicId: string) => void;
  onRetry: () => void;
  onAddContent: () => void;
}) {
  if (!chapter) return <ChapterOverviewSkeleton />;
  const topics = [...chapter.topics].sort(
    (a, b) => a.position - b.position || a.id.localeCompare(b.id),
  );
  const loaded = chapter.topicsStatus === "loaded";
  const next = selectNextLearningTopic([chapter]);
  const progress = getProgress(
    chapter.completedTopicsCount,
    chapter.topicsCount,
  );
  return (
    <main className={workspacePageClass}>
      <div className={workspaceContentClass}>
        <WorkspaceBreadcrumb
          moduleId={moduleId}
          moduleName={moduleName}
          chapter={chapter}
        />
        <h1 className={workspaceTitleClass}>{chapter.title}</h1>
        <p className={workspaceDescriptionClass}>
          {chapter.completedTopicsCount} z {chapter.topicsCount} tematów
          ukończonych
        </p>
        {description}
        <section
          className="mt-6 rounded-xl border bg-muted/20 p-5"
          aria-label="Postęp rozdziału"
        >
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
            <div className="min-w-0 flex-1">
              <div className="flex items-center justify-between gap-4">
                <h2 className="font-semibold">Postęp rozdziału</h2>
                <span className="text-lg font-semibold text-primary">
                  {progress}%
                </span>
              </div>
              <Progress
                className="mt-3"
                value={progress}
                aria-label={`Postęp rozdziału ${chapter.title}`}
              />
            </div>
            {next ? (
              <Button
                data-prefetch-to={topicPath(next.id)}
                onClick={() => onOpenTopic(chapter.id, next.id)}
              >
                {chapter.completedTopicsCount
                  ? "Kontynuuj naukę"
                  : "Rozpocznij naukę"}
                <ArrowRight />
              </Button>
            ) : loaded && topics.length ? (
              <div className="space-y-3">
                <p className="flex items-center gap-2 text-sm font-medium text-primary">
                  <CheckCircle2 className="size-4" />
                  Rozdział ukończony
                </p>
                <Button
                  variant="outline"
                  data-prefetch-to={topicPath(topics[0].id)}
                  onClick={() => onOpenTopic(chapter.id, topics[0].id)}
                >
                  Przejrzyj materiał
                </Button>
              </div>
            ) : null}
          </div>
        </section>
        <h2 className="mt-8 text-xl font-semibold">Tematy</h2>
        {chapter.topicsStatus === "error" ? (
          <div role="alert" className="mt-4 space-y-3 rounded-xl border p-5">
            <p>Nie udało się pobrać tematów rozdziału.</p>
            <Button variant="outline" onClick={onRetry}>
              Spróbuj ponownie
            </Button>
          </div>
        ) : !loaded ? (
          <ChapterTopicsSkeleton />
        ) : topics.length ? (
          <ol className="mt-4 divide-y overflow-hidden rounded-xl border">
            {topics.map((topic, index) => (
              <li key={topic.id}>
                <Link
                  to={topicPath(topic.id)}
                  className="flex min-w-0 items-center gap-3 p-4 transition-colors hover:bg-muted/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
                >
                  {topic.completed ? (
                    <CheckCircle2
                      className="size-5 shrink-0 text-primary"
                      aria-label="Ukończony"
                    />
                  ) : (
                    <Circle
                      className="size-5 shrink-0 text-muted-foreground"
                      aria-label="Nieukończony"
                    />
                  )}
                  <span className="text-sm tabular-nums text-muted-foreground">
                    {index + 1}.
                  </span>
                  <span className="min-w-0 flex-1 break-words font-medium">
                    {topic.title}
                  </span>
                  <ArrowRight className="size-4 shrink-0 text-muted-foreground" />
                </Link>
              </li>
            ))}
          </ol>
        ) : (
          <div className="mt-4 rounded-xl border border-dashed p-8 text-center">
            <p className="text-sm text-muted-foreground">
              Ten rozdział nie ma jeszcze tematów.
            </p>
            <Button className="mt-4" onClick={onAddContent}>
              Dodaj tematy
            </Button>
          </div>
        )}
      </div>
    </main>
  );
}
function ChapterTopicsSkeleton() {
  return (
    <div
      role="status"
      aria-label="Ładowanie tematów rozdziału"
      className="mt-4 divide-y overflow-hidden rounded-xl border"
    >
      {[0, 1, 2, 3].map((index) => (
        <div
          key={index}
          aria-hidden="true"
          className="flex items-center gap-3 p-4"
        >
          <Skeleton className="size-5 shrink-0 rounded-full" />
          <Skeleton className="h-5 w-4" />
          <Skeleton className="h-6 w-1/2" />
          <Skeleton className="ml-auto size-4" />
        </div>
      ))}
    </div>
  );
}
export function ChapterOverviewSkeleton() {
  return (
    <main
      role="status"
      aria-label="Ładowanie przeglądu rozdziału"
      className={workspaceLoadingPageClass}
    >
      <div className={workspaceContentClass} aria-hidden="true">
        <Skeleton className="mb-2 h-5 w-36" />
        <Skeleton className="h-9 w-72 max-w-full" />
        <Skeleton className="mt-2 h-6 w-56" />
        <section className="mt-6 rounded-xl border p-5">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
            <div className="flex-1">
              <div className="flex justify-between">
                <Skeleton className="h-6 w-36" />
                <Skeleton className="h-7 w-12" />
              </div>
              <Skeleton className="mt-3 h-2 w-full" />
            </div>
            <Skeleton className="h-9 w-44" />
          </div>
        </section>
        <Skeleton className="mt-8 h-7 w-24" />
        <ChapterTopicsSkeleton />
      </div>
    </main>
  );
}
