import { useCallback } from "react";
import { useAsyncResource } from "@/hooks/use-async-resource";
import type { Topic } from "@/features/notes/types/model";

export function useChapterTopics(
  chapterId: string,
  loadTopics: (id: string) => Promise<Topic[] | null>,
) {
  const load = useCallback(async () => {
    if (!chapterId) return [];
    const topics = await loadTopics(chapterId);
    if (topics === null) throw new Error("Nie udało się pobrać tematów.");
    return topics;
  }, [chapterId, loadTopics]);
  const resource = useAsyncResource(load);
  return {
    topics: resource.value ?? [],
    loading: Boolean(chapterId) && resource.loading,
    failed: resource.failed,
    retry: resource.retry,
  };
}
