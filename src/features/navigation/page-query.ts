import { queryOptions, infiniteQueryOptions } from "@tanstack/react-query";
import {
  moduleKeys,
  examKeys,
  statisticsKeys,
  trashKeys,
} from "@/lib/query-keys";
import type { ModulesRepository } from "@/features/modules/data/modules-repository";
import type { ExamPlansRepository } from "@/features/exam-plans/data/exam-plans-repository";
import type { StatisticsRepository } from "@/features/statistics/data/statistics-repository";
import type {
  TrashRepository,
  TrashCursor,
} from "@/features/trash/trash-repository";

export const navigationStaleTime = 30_000;
export const localDateKey = () => {
  const date = new Date();
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
};
export function onboardingOptions(
  userId: string,
  repository: ModulesRepository,
) {
  return queryOptions({
    queryKey: moduleKeys.onboarding(userId),
    queryFn: () => repository.listPage("", 0, 1),
    staleTime: navigationStaleTime,
  });
}
export function calendarOptions(
  userId: string,
  today: string,
  repository: ExamPlansRepository,
  readOnly = false,
) {
  return queryOptions({
    queryKey: examKeys.calendar(userId, today),
    queryFn: () => repository.getCalendar(today, { rebuild: !readOnly }),
    // Actual entry still rebuilds adaptive plans; prefetch is read-only.
    staleTime: readOnly ? navigationStaleTime : 0,
  });
}
export function examListOptions(
  moduleId: string | null,
  repository: ExamPlansRepository,
  status?: import("@/features/exam-plans/model/types").ExamPlanStatus,
) {
  return infiniteQueryOptions({
    queryKey: [...examKeys.list(moduleId), status ?? "all"],
    initialPageParam: 0,
    queryFn: ({ pageParam }) =>
      repository.listPage(moduleId ?? undefined, pageParam, 20, status),
    getNextPageParam: (page, _pages, offset) =>
      page.hasMore ? offset + 20 : undefined,
    staleTime: navigationStaleTime,
  });
}
export function statisticsOptions(
  userId: string,
  input: Parameters<StatisticsRepository["get"]>[0],
  repository: StatisticsRepository,
) {
  return queryOptions({
    queryKey: [
      ...statisticsKeys.detail(
        userId,
        input.moduleId,
        input.range,
        input.mode,
        input.timezone,
      ),
      "learning-activity-v3",
    ],
    queryFn: () => repository.get(input),
    staleTime: navigationStaleTime,
  });
}
export function trashPageOptions(
  cursor: TrashCursor | null | number,
  repository: TrashRepository,
) {
  return queryOptions({
    queryKey: trashKeys.page(cursor),
    queryFn: () =>
      typeof cursor === "number"
        ? repository.listNumberedPage(cursor, 20)
        : repository.listPage(cursor, 20),
    staleTime: navigationStaleTime,
  });
}
