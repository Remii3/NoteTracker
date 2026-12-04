import { useContext } from "react";
import { ModuleContext } from "@/features/notes/components/module-context";
import { chapterKeys } from "@/lib/query-keys";
import { useQuery } from "@tanstack/react-query";
import type { Topic } from "@/features/notes/types/model";

export function useChapterTopics(
  chapterId: string,
  loadTopics: (id: string) => Promise<Topic[] | null>,
) {
  const context = useContext(ModuleContext);
  const resource = useQuery({
    queryKey: chapterKeys.topics(chapterId),
    enabled: Boolean(chapterId),
    staleTime: 0,
    networkMode: "always",
    queryFn: async () => {
      await context?.ensureChapter?.(chapterId);
      const topics = await loadTopics(chapterId);
      if (topics === null) throw new Error("Nie udało się pobrać tematów.");
      return topics;
    },
  });
  return {
    topics: resource.data ?? [],
    loading: Boolean(chapterId) && resource.isPending,
    failed: resource.isError && !resource.data,
    retry: () => {
      void resource.refetch();
    },
  };
}
