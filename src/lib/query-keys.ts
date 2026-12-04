import type { QuestionsRepository } from "@/features/questions/data/questions-repository";

export const overviewKeys = {
  chapterView: (userId: string, moduleId: string) =>
    ["users", userId, "module-overview-view", moduleId] as const,
  description: (userId: string, scope: "module" | "chapter", id: string) =>
    ["users", userId, "overview-description", scope, id] as const,
};

export const notesKeys = {
  all: ["notes"] as const,
  user: (userId: string) => [...notesKeys.all, userId] as const,
  snapshot: (userId: string, moduleId: string) =>
    [...notesKeys.user(userId), moduleId] as const,
};

export const moduleKeys = {
  lists: (userId: string) => [...moduleKeys.all(userId), "list"] as const,
  resolutions: (userId: string) =>
    [...moduleKeys.all(userId), "resolve"] as const,
  positions: (userId: string) =>
    [...moduleKeys.all(userId), "positions"] as const,
  onboarding: (userId: string) =>
    [...moduleKeys.all(userId), "onboarding"] as const,
  choices: ["module-choices"] as const,
  all: (userId: string) => ["users", userId, "modules"] as const,
  list: (userId: string, query: string) =>
    [...moduleKeys.all(userId), "list", query] as const,
  resolve: (userId: string, slug: string) =>
    [...moduleKeys.all(userId), "resolve", slug] as const,
  detail: (userId: string, moduleId: string) =>
    [...moduleKeys.all(userId), "detail", moduleId] as const,
};

export const questionKeys = {
  topics: (topicId: string) => ["questions", "topic", topicId] as const,
  lists: (moduleId: string) => ["questions", "list", moduleId] as const,
  availabilities: (moduleId: string) =>
    ["questions", "availability", moduleId] as const,
  unfinishedLists: (moduleId: string) =>
    ["questions", "unfinished", moduleId] as const,
  all: ["questions"] as const,
  availability: (
    moduleId: string,
    filters: Parameters<QuestionsRepository["getAvailability"]>[0],
  ) => ["questions", "availability", moduleId, filters] as const,
  topic: (topicId: string, page: number) =>
    [...questionKeys.topics(topicId), page] as const,
  list: (moduleId: string, filters: QuestionFilters) =>
    ["questions", "list", moduleId, filters] as const,
  unfinished: (moduleId: string, limit: number) =>
    ["questions", "unfinished", moduleId, limit] as const,
};

export type QuestionFilters = Omit<
  NonNullable<Parameters<QuestionsRepository["list"]>[0]>,
  "offset" | "limit"
>;

export const studyKeys = {
  all: (userId: string, moduleId: string) =>
    ["users", userId, "modules", "study", moduleId] as const,
  history: (userId: string, moduleId: string, page: number) =>
    [...studyKeys.all(userId, moduleId), "history", page] as const,
  session: (userId: string, moduleId: string, sessionId: string) =>
    [...studyKeys.all(userId, moduleId), "session", sessionId] as const,
};

export const todayKeys = {
  detail: (userId: string, timezone: string) =>
    [...todayKeys.all(userId), timezone] as const,
  all: (userId: string) => ["users", userId, "today"] as const,
};

export const userKeys = {
  all: ["users"] as const,
  detail: (userId: string) => ["users", userId] as const,
  preferences: (userId: string) =>
    [...userKeys.detail(userId), "preferences"] as const,
};
export const aiKeys = { config: ["ai", "config"] as const };
export const chapterKeys = {
  topics: (chapterId: string) => ["chapters", chapterId, "topics"] as const,
};
export const examKeys = {
  all: ["exams"] as const,
  calendars: ["exams", "calendar"] as const,
  list: (moduleId: string | null) => ["exams", "list", moduleId] as const,
  detail: (planId: string) => ["exams", "detail", planId] as const,
  calendar: (userId: string, today: string) =>
    [...examKeys.calendars, userId, today] as const,
  scope: (moduleId: string) => ["exams", "scope", moduleId] as const,
  chapters: <T extends readonly unknown[]>(...args: T) =>
    ["exams", "chapters", ...args] as const,
  topics: <T extends readonly unknown[]>(...args: T) =>
    ["exams", "topics", ...args] as const,
};
export const statisticsKeys = {
  modules: ["statistics-modules"] as const,
  all: (userId: string) => [...userKeys.detail(userId), "statistics"] as const,
  module: (userId: string, moduleId: string | null) =>
    [...statisticsKeys.all(userId), moduleId] as const,
  detail: <T extends readonly unknown[]>(
    userId: string,
    moduleId: string | null,
    ...args: T
  ) => [...statisticsKeys.module(userId, moduleId), ...args] as const,
  chapters: (moduleId: string) => ["statistics-chapters", moduleId] as const,
  topics: <T extends readonly unknown[]>(moduleId: string, ...args: T) =>
    ["statistics-topics", moduleId, ...args] as const,
};
export const trashKeys = {
  all: ["trash"] as const,
  page: <T>(cursor: T) => [...trashKeys.all, cursor] as const,
};
// Scope prefixes contain primitive identifiers, not filter objects.
export function hasQueryKeyPrefix(
  key: readonly unknown[],
  prefix: readonly unknown[],
) {
  return (
    prefix.length <= key.length &&
    prefix.every((part, index) => Object.is(part, key[index]))
  );
}
