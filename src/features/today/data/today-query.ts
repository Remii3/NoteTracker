import { queryOptions } from "@tanstack/react-query";
import type { TodayRepository } from "./today-repository";

import { todayKeys } from "@/lib/query-keys";
export { todayKeys } from "@/lib/query-keys";

export function todayQueryOptions(
  userId: string,
  timezone: string,
  repository: TodayRepository,
) {
  return queryOptions({
    queryKey: todayKeys.detail(userId, timezone),
    queryFn: () => repository.get(timezone),
    // Answers and study progress can change on other screens.
    staleTime: 30_000,
  });
}
