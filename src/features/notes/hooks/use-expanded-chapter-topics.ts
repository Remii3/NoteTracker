import { useEffect, useRef } from "react";
import type { Chapter, Topic } from "../types/model";

// Expansion can come from initial UI state or navigation, not only a click.
export function useExpandedChapterTopics(
  chapters: Chapter[],
  expandedChapters: ReadonlySet<string>,
  loadChapterTopics: (
    chapterId: string,
    options: { prefetch: boolean },
  ) => Promise<Topic[] | null>,
) {
  const requested = useRef(new Set<string>());
  useEffect(() => {
    for (const id of requested.current) {
      if (!expandedChapters.has(id)) requested.current.delete(id);
    }
    for (const chapter of chapters) {
      if (
        !expandedChapters.has(chapter.id) ||
        requested.current.has(chapter.id)
      )
        continue;
      // Only react to a new expansion. Reloading evicted topics automatically
      // would fight the workspace's bounded topic cache.
      requested.current.add(chapter.id);
      if (chapter.topicsStatus === "idle") {
        void loadChapterTopics(chapter.id, { prefetch: true });
      }
    }
  }, [chapters, expandedChapters, loadChapterTopics]);
}
