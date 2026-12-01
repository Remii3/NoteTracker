import { queryOptions } from "@tanstack/react-query";
import type { QuestionsRepository } from "./questions-repository";

import { studyKeys } from "@/lib/query-keys";
export { studyKeys } from "@/lib/query-keys";

export function studyHistoryQueryOptions(
  userId: string,
  moduleId: string,
  page: number,
  repository: QuestionsRepository,
) {
  return queryOptions({
    queryKey: studyKeys.history(userId, moduleId, page),
    queryFn: () =>
      repository.listSessions({ offset: (page - 1) * 20, limit: 20 }),
    staleTime: 30_000,
  });
}

export function studySessionQueryOptions(
  userId: string,
  moduleId: string,
  sessionId: string,
  repository: QuestionsRepository,
) {
  return queryOptions({
    queryKey: studyKeys.session(userId, moduleId, sessionId),
    queryFn: () => repository.getSession(sessionId),
    staleTime: 30_000,
  });
}
