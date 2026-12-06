import type {
  LearningActivityStatistics,
  StatisticsMode,
  StatisticsRange,
} from "../model/types";
export interface StatisticsRepository {
  saveGoal(goal: { target: number; enabled: boolean }): Promise<void>;
  get(options: {
    moduleId: string | null;
    range: StatisticsRange;
    mode: StatisticsMode;
    timezone: string;
  }): Promise<LearningActivityStatistics>;
}
