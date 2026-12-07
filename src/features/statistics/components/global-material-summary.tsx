import { useState } from "react";
import { Link } from "react-router";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { modulePath } from "@/features/navigation/paths";
import type { LearningActivityStatistics } from "../model/types";
import { StatisticsInfo } from "./statistics-info";

export function GlobalMaterialSummary({ data }: { data: LearningActivityStatistics }) {
  const { material, modules } = data;
  const items = [
    { label: "Ukończone tematy", value: material.completedTopics, total: material.topics },
    { label: "Ukończone rozdziały", value: material.completedChapters, total: material.chapters },
    { label: "Rozpoczęte moduły", value: modules?.filter((module) => module.completedTopics > 0).length },
    { label: "Ukończone moduły", value: modules?.filter((module) => module.topics > 0 && module.completedTopics === module.topics).length },
  ];
  return (
    <section className="rounded-xl border p-5 sm:p-6" aria-labelledby="global-material-title">
      <div className="flex items-center gap-2">
        <h2 id="global-material-title" className="text-xl font-semibold">Postęp materiału</h2>
        <StatisticsInfo label="Jak liczymy postęp materiału">
          Rozpoczęty moduł ma przynajmniej jeden ukończony temat. Ukończony ma wszystkie tematy ukończone. Puste moduły nie są ukończone.
        </StatisticsInfo>
      </div>
      <p className="mt-2 text-sm text-muted-foreground">Twój aktualny postęp we wszystkich modułach.</p>
      <dl className="mt-5 grid grid-cols-2 gap-5">
        {items.map(({ label, value, total }) => (
          <div key={label}>
            <dt className="text-xs text-muted-foreground">{label}</dt>
            <dd className="mt-1 text-3xl font-semibold">
              {value ?? "—"}
              {total !== undefined && <span className="ml-1 text-sm font-normal text-muted-foreground">/ {total}</span>}
            </dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

export function ModuleProgressList({ modules }: { modules: LearningActivityStatistics["modules"] }) {
  const [expanded, setExpanded] = useState(false);
  return (
    <section className="rounded-xl border p-5 sm:p-6" aria-labelledby="module-progress-title">
      <h2 id="module-progress-title" className="text-xl font-semibold">Postęp według modułów</h2>
      {!modules ? (
        <p className="mt-4 text-sm text-muted-foreground">Dane postępu modułów są niedostępne.</p>
      ) : modules.length === 0 ? (
        <p className="mt-4 text-sm text-muted-foreground">Nie masz jeszcze żadnych modułów.</p>
      ) : (
        <>
          <ul id="module-progress-list" className="mt-3 divide-y">
            {(expanded ? modules : modules.slice(0, 5)).map((module) => {
              const percent = module.topics ? Math.round(module.completedTopics * 100 / module.topics) : 0;
              return (
                <li key={module.id}>
                  <Link to={modulePath(module.id, "statistics")} state={{ moduleId: module.id }}
                    className="block rounded-md py-4 focus-visible:outline-2 focus-visible:outline-ring hover:bg-muted/40">
                    <div className="flex min-w-0 items-center justify-between gap-3">
                      <span className="truncate font-medium">{module.name}</span>
                      <span className="shrink-0 text-sm font-semibold">{percent}%</span>
                    </div>
                    <p className="mt-1 text-xs text-muted-foreground">{module.completedTopics} z {module.topics} tematów</p>
                    <Progress value={percent} className="mt-2 h-2" aria-label={`Postęp: ${module.name}`} />
                  </Link>
                </li>
              );
            })}
          </ul>
          {modules.length > 5 && (
            <Button className="mt-3" variant="outline" size="sm" aria-expanded={expanded} aria-controls="module-progress-list" onClick={() => setExpanded((value) => !value)}>
              {expanded ? "Pokaż mniej" : "Zobacz wszystkie"}
            </Button>
          )}
        </>
      )}
    </section>
  );
}
