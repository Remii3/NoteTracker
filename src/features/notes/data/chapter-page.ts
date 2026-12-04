import { queryOptions } from "@tanstack/react-query";
import type { Chapter } from "../types/model";
import type {
  ChapterPageOptions,
  ChaptersPage,
  NotesRepository,
} from "./notes-repository";
export function localChapterPage(
  chapters: Chapter[],
  options: ChapterPageOptions,
): ChaptersPage {
  const phrase = (options.query ?? "").trim().toLocaleLowerCase("pl");
  const items = chapters
    .filter(
      (c) =>
        (!options.chapterId || c.id === options.chapterId) &&
        (!options.chapterIds || options.chapterIds.includes(c.id)) &&
        (!phrase ||
          c.title.toLocaleLowerCase("pl").includes(phrase) ||
          (options.searchTopics &&
            c.topics.some((t) =>
              t.title.toLocaleLowerCase("pl").includes(phrase),
            ))),
    )
    .sort((a, b) => {
      const percent = (c: Chapter) =>
        c.topicsCount
          ? Math.round((100 * c.completedTopicsCount) / c.topicsCount)
          : 0;
      switch (options.sort) {
        case "az":
          return (
            a.title.localeCompare(b.title, "pl") || a.id.localeCompare(b.id)
          );
        case "za":
          return (
            b.title.localeCompare(a.title, "pl") || a.id.localeCompare(b.id)
          );
        case "progress-desc":
          return percent(b) - percent(a) || a.position - b.position;
        case "progress-asc":
          return percent(a) - percent(b) || a.position - b.position;
        case "completed":
          return (
            Number(
              b.topicsCount > 0 && b.completedTopicsCount === b.topicsCount,
            ) -
              Number(
                a.topicsCount > 0 && a.completedTopicsCount === a.topicsCount,
              ) || a.position - b.position
          );
        case "incomplete":
          return (
            Number(
              a.topicsCount > 0 && a.completedTopicsCount === a.topicsCount,
            ) -
              Number(
                b.topicsCount > 0 && b.completedTopicsCount === b.topicsCount,
              ) || a.position - b.position
          );
        default:
          return a.position - b.position || a.id.localeCompare(b.id);
      }
    });
  const offset = options.offset ?? 0,
    limit = options.limit ?? 20;
  return {
    items: items.slice(offset, offset + limit),
    total: items.length,
    hasMore: offset + limit < items.length,
  };
}
export async function readChapterPage(
  repository: NotesRepository,
  options: ChapterPageOptions,
) {
  return repository.listChaptersPage
    ? repository.listChaptersPage(options)
    : localChapterPage(await repository.listChapters(), options);
}

export function chapterPageOptions(
  repository: NotesRepository,
  scope: string,
  options: ChapterPageOptions,
) {
  const normalized = {
    offset: options.offset ?? 0,
    limit: options.limit ?? 20,
    query: (options.query ?? "").trim(),
    sort: options.sort ?? "manual",
    searchTopics: Boolean(options.query?.trim() && options.searchTopics),
    ...(options.chapterId ? { chapterId: options.chapterId } : {}),
  };
  return queryOptions({
    staleTime: 300000,
    queryKey: ["chapter-page", scope, normalized],
    queryFn: () => readChapterPage(repository, normalized),
  });
}
