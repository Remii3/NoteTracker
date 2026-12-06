import { useState } from "react";
import {
  keepPreviousData,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { statisticsOptions } from "@/features/navigation/page-query";
import { userKeys } from "@/lib/query-keys";
import type { StatisticsRepository } from "../data/statistics-repository";
import type {
  LearningActivityStatistics,
  StatisticsRange,
} from "../model/types";
export function useStatistics(
  repository: StatisticsRepository,
  moduleId: string | null,
  cacheScope = "",
) {
  const queryClient = useQueryClient();
  const [range, setRange] = useState<StatisticsRange>(90);
  const timezone = Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
  const resource = useQuery({
    ...statisticsOptions(
      cacheScope,
      { moduleId, range, mode: "all", timezone },
      repository,
    ),
    placeholderData: keepPreviousData,
  });
  const scope = JSON.stringify([cacheScope, moduleId, timezone]);
  const [lastSuccess, setLastSuccess] = useState<{
    scope: string;
    range: StatisticsRange;
    data: LearningActivityStatistics;
  }>();
  // Retain the last successful response together with its scope and period.
  // The identity guard also handles successful responses read directly from cache.
  if (
    resource.data &&
    !resource.isPlaceholderData &&
    (lastSuccess?.data !== resource.data ||
      lastSuccess.scope !== scope ||
      lastSuccess.range !== range)
  ) {
    setLastSuccess({ scope, range, data: resource.data });
  }
  const previous = lastSuccess?.scope === scope ? lastSuccess : undefined;
  const data = resource.isPlaceholderData
    ? previous?.data
    : (resource.data ?? previous?.data);
  const displayedRange =
    resource.data && !resource.isPlaceholderData
      ? range
      : (previous?.range ?? range);
  const loading = Boolean(
    data &&
    (resource.isPlaceholderData || (resource.isFetching && !resource.data)),
  );
  const today = new Intl.DateTimeFormat("en-CA", {
    timeZone: timezone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
  async function saveGoal(goal: { target: number; enabled: boolean }) {
    await repository.saveGoal(goal);
    await queryClient.invalidateQueries({
      queryKey: userKeys.detail(cacheScope),
    });
  }
  return {
    resource,
    data,
    today,
    range,
    displayedRange,
    loading,
    setRange,
    saveGoal,
  };
}
