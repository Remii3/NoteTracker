import { useContext, useEffect, useState } from "react";
import { useInfiniteQuery, useQuery } from "@tanstack/react-query";
import { ModuleContext } from "../components/module-context";
import { readChapterPage } from "../data/chapter-page";
import type { Chapter } from "../types/model";

/** Form choices are independent of pages already loaded by the workspace sidebar. */
export function useChapterChoices(
  fallback: Chapter[],
  query = "",
  selectedId = "",
  enabled = true,
) {
  const context = useContext(ModuleContext);
  const repository = context?.notesRepository;
  const moduleId = context?.moduleId ?? "local";
  const [selectionFailed, setSelectionFailed] = useState(false);
  const [phrase, setPhrase] = useState(query.trim());
  useEffect(() => {
    const timer = setTimeout(() => setPhrase(query.trim()), 250);
    return () => clearTimeout(timer);
  }, [query]);
  const pages = useInfiniteQuery({
    queryKey: ["chapter-choices", moduleId, "pages", phrase],
    enabled: Boolean(repository) && enabled,
    initialPageParam: 0,
    queryFn: ({ pageParam }) =>
      readChapterPage(repository!, {
        query: phrase,
        offset: pageParam,
        limit: 40,
      }),
    getNextPageParam: (page, _pages, offset) =>
      page.hasMore ? offset + 40 : undefined,
    staleTime: 300000,
  });
  const knownSelected =
    fallback.find((chapter) => chapter.id === selectedId) ??
    pages.data?.pages
      .flatMap((page) => page.items)
      .find((chapter) => chapter.id === selectedId);
  const detail = useQuery({
    queryKey: ["chapter-choices", moduleId, "selected", selectedId],
    enabled: Boolean(repository && selectedId && !knownSelected),
    queryFn: async () =>
      (await readChapterPage(repository!, { chapterId: selectedId, limit: 1 }))
        .items[0] ?? null,
    staleTime: 300000,
  });
  const chapters = repository
    ? [
        ...new Map(
          (pages.data?.pages.flatMap((page) => page.items) ?? []).map(
            (chapter) => [chapter.id, chapter],
          ),
        ).values(),
      ]
    : fallback.filter((chapter) =>
        chapter.title
          .toLocaleLowerCase("pl")
          .includes(phrase.toLocaleLowerCase("pl")),
      );
  return {
    chapters,
    ensure: async (id: string) => {
      setSelectionFailed(false);
      try {
        await context?.ensureChapter?.(id);
        return true;
      } catch {
        setSelectionFailed(true);
        return false;
      }
    },
    selected: knownSelected ?? detail.data ?? null,
    hasMore: Boolean(repository && pages.hasNextPage),
    loading:
      Boolean(repository) && (pages.isFetching || query.trim() !== phrase),
    failed:
      selectionFailed ||
      (Boolean(repository) &&
        (pages.isError || (!knownSelected && detail.isError))),
    retry: () => {
      setSelectionFailed(false);
      return detail.isError ? detail.refetch() : pages.refetch();
    },
    loadMore: () => pages.fetchNextPage({ cancelRefetch: false }),
  };
}
