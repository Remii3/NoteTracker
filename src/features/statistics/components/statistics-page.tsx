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
import { MaterialProgressDashboard } from "./material-progress-dashboard";
import { LearningHistory } from "./learning-history";
import { WorkspaceBreadcrumb } from "@/features/notes/components/workspace-breadcrumb";
type Props = {
  repository: StatisticsRepository;
  moduleId: string;
  moduleName?: string;
  cacheScope?: string;
};
export function StatisticsPage({
  repository,
  moduleId,
  moduleName,
  cacheScope,
}: Props) {
  const {
    resource,
    data,
    today,
    range,
    displayedRange,
    loading,
    setRange,
    saveGoal,
  } = useStatistics(repository, moduleId, cacheScope);
  return (
    <>
      <WorkspacePage>
        <div className={`${workspaceContentClass} space-y-6`}>
          <header>
            <WorkspaceBreadcrumb
              moduleId={moduleId}
              moduleName={moduleName}
              pages={[{ label: "Statystyki" }]}
            />
            <h1 className={workspaceTitleClass}>Statystyki</h1>
            <p className={workspaceDescriptionClass}>
              Twój postęp i regularność nauki w module.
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
                <MaterialProgressDashboard data={data} />
                <WeeklyGoalCard
                  goal={data.goal}
                  today={today}
                  onSave={saveGoal}
                />
              </div>
              <LearningHistory
                data={data}
                range={range}
                setRange={setRange}
                loading={loading}
                displayedRange={displayedRange}
              />
            </>
          )}
        </div>
      </WorkspacePage>
    </>
  );
}
