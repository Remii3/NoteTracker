import { useParams } from "react-router";
import { ChevronLeft, ChevronRight } from "lucide-react";

import { Button } from "@/components/ui/button";
import type { TopicNavigationItem } from "../types/model";

type Props = {
  previousTopic: TopicNavigationItem | null;
  nextTopic: TopicNavigationItem | null;
  currentIndex: number;
  total: number;
  onOpenTopic: (topic: TopicNavigationItem) => void;
};

export function StudyNavigation({
  previousTopic,
  nextTopic,
  currentIndex,
  total,
  onOpenTopic,
}: Props) {
  const { moduleSlug } = useParams();
  return (
    <nav
      aria-label="Nawigacja między tematami"
      className="flex shrink-0 items-center gap-3 border-t p-2 sm:px-6"
    >
      <Button
        type="button"
        variant="ghost"
        className="h-auto min-w-0 flex-1 justify-start p-2 sm:max-w-80"
        disabled={!previousTopic}
        data-prefetch-to={
          previousTopic
            ? `/${moduleSlug}/chapters/${previousTopic.chapterId}/${previousTopic.topicId}`
            : undefined
        }
        onClick={() => previousTopic && onOpenTopic(previousTopic)}
      >
        <ChevronLeft className="size-5" />
        <span className="min-w-0 flex-1 text-left">
          <span className="block truncate text-xs font-normal leading-[1] text-muted-foreground">
            {previousTopic?.chapterTitle}
          </span>
          <span className="block truncate">{previousTopic?.topicTitle}</span>
        </span>
      </Button>

      <span className="shrink-0 text-xs tabular-nums text-muted-foreground sm:mx-auto">
        {currentIndex + 1} / {total}
      </span>

      <Button
        type="button"
        variant="ghost"
        className="h-auto min-w-0 flex-1 justify-end p-2 sm:max-w-80"
        disabled={!nextTopic}
        data-prefetch-to={
          nextTopic
            ? `/${moduleSlug}/chapters/${nextTopic.chapterId}/${nextTopic.topicId}`
            : undefined
        }
        onClick={() => nextTopic && onOpenTopic(nextTopic)}
      >
        <span className="min-w-0 flex-1 text-right">
          <span className="block truncate text-xs font-normal leading-[1] text-muted-foreground">
            {nextTopic?.chapterTitle}
          </span>
          <span className="block truncate">{nextTopic?.topicTitle}</span>
        </span>
        <ChevronRight className="size-5" />
      </Button>
    </nav>
  );
}
