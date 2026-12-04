import type {
  ProgressTopicCursor,
  ProgressTopicFilter,
  ProgressTopicsPage,
  ProgressTopicSort,
  StatisticsMode,
  StatisticsRange,
  StudyStatistics,
} from "../model/types";

export interface StatisticsRepository {
  get(options: {
    moduleId: string | null;
    range: StatisticsRange;
    mode: StatisticsMode;
    timezone: string;
  }): Promise<StudyStatistics>;
  getModulesPage(options: {
    offset: number;
    pageSize: number;
  }): Promise<{
    items: StudyStatistics["progress"]["modules"];
    nextOffset: number | null;
  }>;
  getChaptersPage(options: {
    moduleId: string;
    offset: number;
    pageSize: number;
  }): Promise<{
    items: StudyStatistics["progress"]["chapters"];
    nextOffset: number | null;
  }>;
  getTopicsPage(options: {
    moduleId: string;
    sort: ProgressTopicSort;
    filter: ProgressTopicFilter;
    cursor: ProgressTopicCursor | null;
    pageSize?: number;
  }): Promise<ProgressTopicsPage>;
}
