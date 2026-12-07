import { StatisticsInfo } from "./statistics-info";
import { pluralizePl } from "@/lib/pluralize-pl";
import type { LearningActivityStatistics } from "../model/types";
export function StudyDayStreaks({
  data,
}: {
  data: LearningActivityStatistics;
}) {
  return (
    <section className="mt-5 border-t pt-4" aria-label="Serie dni">
      <dl className="grid grid-cols-2 gap-3">
        <div>
          <dt className="flex items-center gap-1 text-xs text-muted-foreground">
            Aktualna seria dni
            <StatisticsInfo label="Jak liczymy serie dni">
              Serie dni obejmują całą historię nauki we wszystkich modułach i nie zależą od wybranego okresu.
            </StatisticsInfo>
          </dt>
          <dd className="mt-1 text-lg font-semibold">
            {data.streak.current} {dayWord(data.streak.current)}
          </dd>
        </div>
        <div>
          <dt className="text-xs text-muted-foreground">
            Najdłuższa seria dni
          </dt>
          <dd className="mt-1 text-lg font-semibold">
            {data.streak.longest} {dayWord(data.streak.longest)}
          </dd>
        </div>
      </dl>
    </section>
  );
}
function dayWord(count: number) {
  return pluralizePl(count, {
    one: "dzień",
    few: "dni",
    many: "dni",
    other: "dnia",
  });
}
