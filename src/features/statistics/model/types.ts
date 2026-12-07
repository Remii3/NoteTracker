export type StatisticsGranularity = "day" | "week" | "month" | "year";
export type StatisticsInterval = {
  date: string;
  start?: string;
  end?: string;
  partial?: boolean;
};
import type { StudyMode } from "@/features/questions/model/types";

export type LearningActivityStatistics = {
  modules?: Array<{
    id: string;
    name: string;
    topics: number;
    completedTopics: number;
  }>;
  moduleResults?: Array<{
    id: string;
    name: string;
    answered: number;
    correct: number;
    percent: number;
  }>;
  material: {
    topics: number;
    completedTopics: number;
    chapters: number;
    completedChapters: number;
  };
  summary: {
    topics: number;
    flashcards: number;
    tests: number;
    flashcardSessions: number;
    testSessions: number;
    activeDays: number;
  };
  chart: {
    granularity: StatisticsGranularity;
    start?: string;
    end?: string;
    points: Array<
      StatisticsInterval & { topics: number; flashcards: number; tests: number }
    >;
  };
  testResults?: {
    completedTests?: number;
    bestPercent?: number | null;
    answered: number;
    correct: number;
    percent: number | null;
    granularity?: StatisticsGranularity;
    start?: string;
    end?: string;
    points: Array<StatisticsInterval & { percent: number }>;
  };
  regularity?: {
    lastActive: string | null;
    days: Array<{ date: string; active: boolean }>;
  };
  week: {
    topics: number;
    flashcards: number;
    tests: number;
    activeDays: number;
  };
  streak: { current: number; longest: number; todayActive: boolean };
  goal: {
    enabled: boolean;
    target: number;
    completed: number;
    days: Array<{ date: string; active: boolean }>;
  };
};

export type StatisticsRange = 0 | 7 | 30 | 90 | 365;
export type StatisticsMode = "all" | StudyMode;
export type ProgressTopicSort = "chapter" | "completed" | "incomplete";
export type ProgressTopicFilter = "all" | "completed" | "incomplete";

export type ProgressTopic = {
  id: string;
  chapterId: string;
  chapterTitle: string;
  title: string;
  completed: boolean;
  firstCompletedAt: string | null;
};

export type ProgressTopicCursor = {
  sortRank: number;
  chapterPosition: number;
  topicPosition: number;
  topicId: string;
};

export type ProgressTopicsPage = {
  items: ProgressTopic[];
  nextCursor: ProgressTopicCursor | null;
};

export type StatisticsSummary = {
  completedSessions: number;
  answers: number;
  successful: number;
  accuracy: number;
  previousAccuracy: number | null;
  durationSeconds: number;
  activeDays: number;
  currentStreak: number;
  longestStreak: number;
};

export type DailyStatistics = {
  date: string;
  sessions: number;
  answers: number;
  successful: number;
  durationSeconds: number;
};

export type AreaStatistics = {
  chapterId: string;
  chapterTitle: string;
  topicId: string | null;
  topicTitle: string | null;
  answers: number;
  accuracy: number;
  lastStudiedAt: string | null;
};

export type ModuleStatistics = {
  id: string;
  name: string;
  answers: number;
  accuracy: number;
  lastStudiedAt: string | null;
};

export type SessionTrend = {
  id: string;
  date: string;
  mode: StudyMode;
  answers: number;
  accuracy: number;
};

export type RecentSessionStatistics = {
  id: string;
  moduleId: string;
  moduleName: string;
  mode: StudyMode;
  status: "in_progress" | "completed" | "abandoned";
  startedAt: string;
  completedAt: string | null;
  answers: number;
  accuracy: number;
  durationSeconds: number;
};

export type ProgressStatistics = {
  summary: {
    totalModules: number;
    completedModules: number;
    totalTopics: number;
    completedTopics: number;
    remainingTopics: number;
    totalChapters: number;
    completedChapters: number;
    currentStreak: number;
    longestStreak: number;
  };
  daily: Array<{
    date: string;
    completedTopics: number;
  }>;
  modules: Array<{
    id: string;
    name: string;
    chapters: number;
    completedChapters: number;
    topics: number;
    completedTopics: number;
  }>;
  chapters: Array<{
    id: string;
    moduleId: string;
    title: string;
    topics: number;
    completedTopics: number;
  }>;
  weeklyGoal: {
    enabled: boolean;
    topics: number;
    completedTopics: number;
    bestCompletedTopics: number;
  };
};

export type StudyStatistics = {
  assessment: {
    tests: { answers: number; correct: number; accuracy: number };
    flashcards: {
      answers: number;
      again: number;
      hard: number;
      good: number;
      easy: number;
      unrated: number;
    };
  };
  progress: ProgressStatistics;
  summary: StatisticsSummary;
  daily: DailyStatistics[];
  sessionTrend: SessionTrend[];
  areas: AreaStatistics[];
  modules: ModuleStatistics[];
  recentSessions: RecentSessionStatistics[];
  records: {
    bestAccuracy: number;
    mostAnswersInDay: number;
    mostActiveDate: string | null;
  };
  weeklyGoal: { minutes: number; completedSeconds: number };
};

export function areaStatus(answers: number, accuracy: number) {
  if (answers < 5) return "Za mało danych";
  if (accuracy < 60) return "Do powtórki";
  if (accuracy < 80) return "W trakcie";
  return "Mocny";
}
