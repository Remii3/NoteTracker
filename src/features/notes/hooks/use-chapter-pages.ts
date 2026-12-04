import { useInfiniteQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { chapterPageOptions } from "../data/chapter-page";
import type { NotesRepository } from "../data/notes-repository";
export function useChapterPages(
  repository: NotesRepository | undefined,
  scope: string,
  search: string,
  sort: string,
  searchTopics = false,
) {
  const [query, setQuery] = useState(search.trim());
  useEffect(() => {
    const timer = setTimeout(() => setQuery(search.trim()), 250);
    return () => clearTimeout(timer);
  }, [search]);
  const resource = useInfiniteQuery({
    queryKey: ["chapter-pages", scope, query, sort, searchTopics],
    initialPageParam: 0,
    enabled: Boolean(repository),
    queryFn: ({ pageParam, client }) =>
      client.fetchQuery(
        chapterPageOptions(repository!, scope, {
          offset: pageParam,
          limit: 20,
          query,
          sort,
          searchTopics,
        }),
      ),
    getNextPageParam: (page, _pages, offset) =>
      page.hasMore ? offset + 20 : undefined,
  });
  return {
    ...resource,
    items: resource.data?.pages.flatMap((page) => page.items) ?? [],
    total: resource.data?.pages[0]?.total ?? 0,
    isDebouncing: query !== search.trim(),
  };
}
