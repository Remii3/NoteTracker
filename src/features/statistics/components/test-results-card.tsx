import { Line, LineChart, XAxis, YAxis } from "recharts";
import { ClipboardCheck } from "lucide-react";
import {
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
} from "@/components/ui/chart";
import {
  dateTimestamp,
  formatChartDate,
  formatChartInterval,
} from "../lib/chart-period";
import type { LearningActivityStatistics } from "../model/types";

export function TestResultsCard({
  results,
}: {
  results: LearningActivityStatistics["testResults"];
}) {
  const hasResults = Boolean(
    results && results.answered > 0 && results.percent !== null,
  );
  const points =
    results?.points.map((point) => ({
      ...point,
      time: dateTimestamp(point.date),
    })) ?? [];
  const start = results?.start ?? results?.points[0]?.date;
  const end = results?.end ?? results?.points.at(-1)?.date;
  const domain: [number, number] | undefined =
    start && end ? [dateTimestamp(start), dateTimestamp(end)] : undefined;
  return (
    <section
      className="rounded-xl border p-5 sm:p-6"
      aria-labelledby="test-results-title"
    >
      <h3 id="test-results-title" className="text-xl font-semibold">
        Wyniki testów
      </h3>
      {hasResults ? (
        <>
          <dl className="mt-5 grid grid-cols-2 gap-4 sm:grid-cols-3">
            <div>
              <dt className="text-xs text-muted-foreground">Średnia skuteczność</dt>
              <dd className="mt-1 text-3xl font-semibold">{Math.round(results!.percent!)}%</dd>
            </div>
            <div>
              <dt className="text-xs text-muted-foreground">Najlepszy wynik testu</dt>
              <dd className="mt-1 text-3xl font-semibold">{results?.bestPercent == null ? "—" : `${Math.round(results.bestPercent)}%`}</dd>
            </div>
            <div>
              <dt className="text-xs text-muted-foreground">Ukończone testy</dt>
              <dd className="mt-1 text-3xl font-semibold">{results?.completedTests ?? "—"}</dd>
            </div>
          </dl>
          <p className="mt-1 text-sm text-muted-foreground">
            Poprawne odpowiedzi
          </p>
          <p className="mt-2 text-xs text-muted-foreground">
            {results!.correct} z {results!.answered} odpowiedzi
          </p>
          <ChartContainer
            config={{
              percent: {
                label: "Poprawne odpowiedzi",
                color: "var(--primary)",
              },
            }}
            className="mt-5 h-40 w-full"
            role="img"
            aria-label="Zmiana procentu poprawnych odpowiedzi w testach"
          >
            <LineChart
              data={points}
              accessibilityLayer
              margin={{ top: 8, right: 8, bottom: 8, left: 8 }}
            >
              <XAxis
                dataKey="time"
                type="number"
                scale="time"
                domain={domain}
                allowDataOverflow
                hide
              />
              <YAxis domain={[0, 100]} hide />
              <ChartTooltip
                content={
                  <ChartTooltipContent
                    labelFormatter={(value) => {
                      const point = points.find(
                        (point) => point.time === Number(value),
                      );
                      return point
                        ? formatChartInterval(
                            point,
                            results?.granularity ?? "day",
                          )
                        : "";
                    }}
                    formatter={(value) => (
                      <span className="font-medium">
                        {value}% poprawnych odpowiedzi
                      </span>
                    )}
                  />
                }
              />
              <Line
                dataKey="percent"
                type="linear"
                stroke="var(--color-percent)"
                strokeWidth={3}
                dot={results!.points.length === 1 ? { r: 4 } : false}
                activeDot={{ r: 4 }}
                isAnimationActive={false}
              />
            </LineChart>
          </ChartContainer>
          {start && end && (
            <p
              className="mt-1 flex justify-between gap-3 text-xs text-muted-foreground"
              aria-label="Zakres osi czasu wyników testów"
            >
              <span>{formatChartDate(start)}</span>
              <span>{formatChartDate(end)}</span>
            </p>
          )}
          {points.some((point) => point.partial) && (
            <p className="mt-2 text-xs text-muted-foreground">
              Niepełne przedziały są oznaczone w dymku wykresu.
            </p>
          )}
          <p className="mt-2 text-xs text-muted-foreground">
            Wynik obejmuje wszystkie odpowiedzi z ukończonych testów. Linia
            pokazuje skuteczność w kolejnych przedziałach czasu.
          </p>
        </>
      ) : (
        <div className="flex flex-col items-center gap-3 py-5 text-center sm:py-6">
          <ClipboardCheck
            className="size-8 text-muted-foreground"
            aria-hidden="true"
          />
          <h4 className="text-lg font-semibold">Brak wyników testów</h4>
          <p className="text-sm text-muted-foreground">
            Nie ukończono żadnego testu w wybranym okresie.
          </p>
        </div>
      )}
    </section>
  );
}
