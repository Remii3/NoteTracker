import { userKeys } from "@/lib/query-keys";
import {
  infiniteQueryOptions,
  queryOptions,
  type QueryClient,
} from "@tanstack/react-query";
import type { QuestionsRepository } from "./questions-repository";

import { questionKeys } from "@/lib/query-keys";
export { questionKeys } from "@/lib/query-keys";

import type { QuestionFilters } from "@/lib/query-keys";

export function questionsListQueryOptions(
  moduleId: string,
  filters: QuestionFilters,
  repository: QuestionsRepository,
) {
  return infiniteQueryOptions({
    queryKey: questionKeys.list(moduleId, filters),
    initialPageParam: 0,
    queryFn: ({ pageParam }) =>
      repository.list({ ...filters, offset: pageParam, limit: 20 }),
    getNextPageParam: (lastPage, pages) => {
      const loaded = pages.reduce(
        (count, page) => count + page.questions.length,
        0,
      );
      return lastPage.questions.length && loaded < lastPage.total
        ? loaded
        : undefined;
    },
  });
}

export function unfinishedSessionsQueryOptions(
  moduleId: string,
  limit: number,
  repository: QuestionsRepository,
) {
  return queryOptions({
    queryKey: questionKeys.unfinished(moduleId, limit),
    queryFn: () => repository.listSessions({ status: "in_progress", limit }),
    staleTime: 30_000,
  });
}

export function invalidateQuestionReads(client: QueryClient) {
  // Each signed-in user has a separate QueryClient.
  void client.invalidateQueries({
    queryKey: questionKeys.all,
    refetchType: "none",
  });
  void client.invalidateQueries({
    queryKey: userKeys.all,
    refetchType: "none",
  });
}

export function questionAvailabilityQueryOptions(
  moduleId: string,
  filters: Parameters<QuestionsRepository["getAvailability"]>[0],
  repository: QuestionsRepository,
) {
  return queryOptions({
    queryKey: questionKeys.availability(moduleId, filters),
    queryFn: () => repository.getAvailability(filters),
    staleTime: 30_000,
  });
}

export function topicQuestionsQueryOptions(
  topicId: string,
  page: number,
  repository?: QuestionsRepository,
) {
  return queryOptions({
    queryKey: questionKeys.topic(topicId, page),
    queryFn: () =>
      repository
        ? repository.list({ topicId, offset: page * 100, limit: 100 })
        : Promise.resolve({ questions: [], total: 0 }),
    enabled: Boolean(repository),
    staleTime: 30_000,
  });
}

export function topicQuestionsInfiniteQueryOptions(
  topicId: string,
  repository?: QuestionsRepository,
) {
  return infiniteQueryOptions({
    queryKey: [...questionKeys.topics(topicId), "infinite", 8],
    initialPageParam: 0,
    queryFn: ({ pageParam }) =>
      repository!.list({ topicId, offset: pageParam, limit: 8 }),
    getNextPageParam: (lastPage, pages) => {
      const loaded = pages.reduce(
        (count, page) => count + page.questions.length,
        0,
      );
      return lastPage.questions.length && loaded < lastPage.total
        ? loaded
        : undefined;
    },
    enabled: Boolean(repository),
    staleTime: 30_000,
  });
}
