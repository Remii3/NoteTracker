import {
  hasQueryKeyPrefix,
  notesKeys,
  todayKeys,
  statisticsKeys,
  moduleKeys,
  studyKeys,
  examKeys,
  chapterKeys,
  questionKeys,
} from "@/lib/query-keys";
import type { QueryClient } from "@tanstack/react-query";
import type { ExamPlanDetails } from "@/features/exam-plans/model/types";
import type { Chapter } from "../types/model";

export function invalidateNotesQueries(
  client: QueryClient,
  {
    userId,
    moduleId,
    chapters,
  }: { userId: string; moduleId: string; chapters: Chapter[] },
) {
  const chapterIds = new Set(chapters.map((chapter) => chapter.id));
  const topicIds = new Set(
    chapters.flatMap((chapter) => chapter.topics.map((topic) => topic.id)),
  );
  void client.invalidateQueries({
    queryKey: ["chapter-page", `${userId}:${moduleId}`],
    refetchType: "none",
  });
  void client.invalidateQueries({
    queryKey: ["chapter-pages", `${userId}:${moduleId}`],
  });
  return client.invalidateQueries({
    refetchType: "none",
    predicate: ({ queryKey: key, state }) => {
      const matches = (prefix: readonly unknown[]) =>
        hasQueryKeyPrefix(key, prefix);
      if (
        matches(notesKeys.snapshot(userId, moduleId)) &&
        key.length > notesKeys.snapshot(userId, moduleId).length
      )
        return true;
      if (
        matches(["chapter-choices", moduleId]) ||
        matches(["chapter-pages", `${userId}:${moduleId}`]) ||
        matches(["gallery-view", moduleId]) ||
        matches(todayKeys.all(userId)) ||
        matches(statisticsKeys.module(userId, null)) ||
        matches(statisticsKeys.module(userId, moduleId)) ||
        matches(moduleKeys.lists(userId)) ||
        matches(moduleKeys.detail(userId, moduleId)) ||
        matches(studyKeys.all(userId, moduleId)) ||
        matches(moduleKeys.choices) ||
        matches(statisticsKeys.topics(moduleId)) ||
        matches(statisticsKeys.chapters(moduleId)) ||
        matches(statisticsKeys.modules) ||
        matches(examKeys.calendars) ||
        matches(examKeys.list(moduleId)) ||
        matches(examKeys.scope(moduleId)) ||
        matches(examKeys.chapters(moduleId)) ||
        matches(examKeys.topics(moduleId))
      )
        return true;
      if ([...chapterIds].some((id) => matches(chapterKeys.topics(id))))
        return true;
      if ([...topicIds].some((id) => matches(questionKeys.topics(id))))
        return true;
      if (
        matches(questionKeys.availabilities(moduleId)) ||
        matches(questionKeys.lists(moduleId)) ||
        matches(questionKeys.unfinishedLists(moduleId))
      )
        return true;
      const details = state.data as ExamPlanDetails | undefined;
      return (
        details?.plan?.moduleId === moduleId &&
        matches(examKeys.detail(details.plan.id))
      );
    },
  });
}
