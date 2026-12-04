import { queryOptions } from "@tanstack/react-query";
import type { TodayRepository } from "./today-repository";

import { todayKeys } from "@/lib/query-keys";
export { todayKeys } from "@/lib/query-keys";

export function todayQueryOptions(
  userId: string,
  timezone: string,
  repository: TodayRepository,
  readOnly = false,
) {
  return queryOptions({
    queryKey: todayKeys.detail(userId, timezone),
    queryFn: () =>
      readOnly
        ? repository.get(timezone, { rebuild: false })
        : repository.get(timezone),
    // Answers and study progress can change on other screens.
    staleTime: readOnly ? 30_000 : 0,
  });
}
