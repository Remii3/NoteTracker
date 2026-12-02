import { Skeleton } from "@/components/ui/skeleton";
import { topicPath } from "@/features/navigation/paths";
import { ChevronLeft, ChevronRight } from "lucide-react";

import { Button } from "@/components/ui/button";
import type { TopicNavigationItem } from "../types/model";

type Props = {
  loading?: boolean;
  previousTopic: TopicNavigationItem | null;
  nextTopic: TopicNavigationItem | null;
  currentIndex: number;
  total: number;
  onOpenTopic: (topic: TopicNavigationItem) => void;
};

export function StudyNavigation({
  loading = false,
  previousTopic,
  nextTopic,
  currentIndex,
  total,
  onOpenTopic,
}: Props) {
  return (
    <nav
      aria-label="Nawigacja między tematami"
      aria-busy={loading}
      className="flex h-[var(--workspace-footer-height,auto)] shrink-0 items-center gap-3 border-t px-2 py-1.5 sm:px-6"
    >
      {loading ? (
        <>
          <div
            role="status"
            aria-label="Ładowanie nawigacji między tematami"
            className="flex h-10 min-w-0 flex-1 items-center gap-1.5 border border-transparent p-1 sm:max-w-80"
          >
            <Skeleton className="size-5 shrink-0" />
            <div className="min-w-0 flex-1">
              <Skeleton className="h-3 w-2/3" />
              <Skeleton className="h-4 w-full" />
            </div>
          </div>
          <Skeleton className="h-4 w-10 shrink-0 sm:mx-auto" />
          <div
            aria-hidden="true"
            className="flex h-10 min-w-0 flex-1 items-center gap-1.5 border border-transparent p-1 sm:max-w-80"
          >
            <div className="min-w-0 flex-1">
              <Skeleton className="ml-auto h-3 w-2/3" />
              <Skeleton className="h-4 w-full" />
            </div>
            <Skeleton className="size-5 shrink-0" />
          </div>
        </>
      ) : (
        <>
          <Button
            type="button"
            variant="ghost"
            className="h-10 min-w-0 flex-1 justify-start p-1 sm:max-w-80"
            disabled={!previousTopic}
            data-prefetch-to={
              previousTopic ? topicPath(previousTopic.topicId) : undefined
            }
            onClick={() => previousTopic && onOpenTopic(previousTopic)}
          >
            <ChevronLeft className="size-5" />
            <span className="min-w-0 flex-1 text-left">
              <span className="block truncate text-xs font-normal leading-[1] text-muted-foreground">
                {previousTopic?.chapterTitle}
              </span>
              <span className="block truncate leading-4">
                {previousTopic?.topicTitle}
              </span>
            </span>
          </Button>

          <span className="shrink-0 text-xs tabular-nums text-muted-foreground sm:mx-auto">
            {total ? `${currentIndex + 1} / ${total}` : "—"}
          </span>

          <Button
            type="button"
            variant="ghost"
            className="h-10 min-w-0 flex-1 justify-end p-1 sm:max-w-80"
            disabled={!nextTopic}
            data-prefetch-to={
              nextTopic ? topicPath(nextTopic.topicId) : undefined
            }
            onClick={() => nextTopic && onOpenTopic(nextTopic)}
          >
            <span className="min-w-0 flex-1 text-right">
              <span className="block truncate text-xs font-normal leading-[1] text-muted-foreground">
                {nextTopic?.chapterTitle}
              </span>
              <span className="block truncate leading-4">
                {nextTopic?.topicTitle}
              </span>
            </span>
            <ChevronRight className="size-5" />
          </Button>
        </>
      )}
    </nav>
  );
}
