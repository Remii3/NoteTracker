import { StatisticsPage } from "@/features/statistics/components/statistics-page";
import { useModuleContext } from "@/features/notes/components/module-context";

export function ModuleStatisticsPage() {
  const { moduleId, moduleName, statisticsCacheScope, statisticsRepository } =
    useModuleContext();

  if (!statisticsRepository) return null;

  return (
    <StatisticsPage
      repository={statisticsRepository}
      moduleId={moduleId}
      moduleName={moduleName}
      cacheScope={statisticsCacheScope}
    />
  );
}
