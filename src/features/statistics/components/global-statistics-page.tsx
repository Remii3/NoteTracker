import { WorkspacePage } from "@/layout/workspace-page";
import {
  workspaceContentClass,
  workspaceTitleClass,
  workspaceDescriptionClass,
} from "@/layout/workspace-page-styles";
import { StatisticsSkeleton } from "@/features/notes/components/workspace-loading-skeleton";
import { SectionError } from "@/features/questions/components/section-error";
import type { StatisticsRepository } from "../data/statistics-repository";
import { useStatistics } from "../lib/use-statistics";
import { WeeklyGoalCard } from "./weekly-goal-card";
import { GlobalMaterialSummary, ModuleProgressList } from "./global-material-summary";
import { LearningHistory } from "./learning-history";
import { StudyDayStreaks } from "./study-day-streaks";
export function GlobalStatisticsPage({
  repository,
  cacheScope,
}: {
  repository: StatisticsRepository;
  cacheScope?: string;
}) {
  const {
    resource,
    data,
    today,
    range,
    displayedRange,
    loading,
    setRange,
    saveGoal,
  } = useStatistics(repository, null, cacheScope);
  return (
    <>
      <WorkspacePage>
        <div className={`${workspaceContentClass} space-y-6`}>
          <header>
            <h1 className={workspaceTitleClass}>Statystyki</h1>
            <p className={workspaceDescriptionClass}>
              Twój postęp i regularność nauki we wszystkich modułach.
            </p>
          </header>
          {(resource.isPending || resource.isPlaceholderData) && !data ? (
            <StatisticsSkeleton />
          ) : !data ? (
            <SectionError
              message="Nie udało się pobrać statystyk."
              onRetry={() => void resource.refetch()}
            />
          ) : (
            <>
              {resource.isError && (
                <SectionError
                  message="Nie udało się odświeżyć statystyk. Pokazujemy ostatnio pobrane dane."
                  onRetry={() => void resource.refetch()}
                />
              )}
              <div className="grid items-start gap-6 lg:grid-cols-2">
                <GlobalMaterialSummary data={data} />
                <WeeklyGoalCard
                  goal={data.goal}
                  today={today}
                  onSave={saveGoal}
                >
                  <StudyDayStreaks data={data} />
                </WeeklyGoalCard>
              </div>
              <ModuleProgressList modules={data.modules} />
              <LearningHistory
                data={data}
                range={range}
                setRange={setRange}
                loading={loading}
                displayedRange={displayedRange}
                global
              />
            </>
          )}
        </div>
      </WorkspacePage>
    </>
  );
}
