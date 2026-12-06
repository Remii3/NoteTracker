import { useMemo, useState, type ReactNode } from "react";
import {
  Bar,
  CartesianGrid,
  ComposedChart,
  Line,
  XAxis,
  YAxis,
} from "recharts";
import { Skeleton } from "@/components/ui/skeleton";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
  type ChartConfig,
} from "@/components/ui/chart";
import { pluralizePl } from "@/lib/pluralize-pl";
import type {
  LearningActivityStatistics,
  StatisticsRange,
} from "../model/types";
import {
  statisticsRangeLabels as rangeLabels,
  formatChartInterval,
} from "../lib/chart-period";
import { calculateChartMovingAverage } from "../lib/moving-average";
import { TestResultsCard } from "./test-results-card";
const series = [
  { key: "topics", label: "Ukończone tematy", color: "#0d9488" },
  { key: "flashcards", label: "Sesje fiszek", color: "#3b82f6" },
  { key: "tests", label: "Ukończone testy", color: "#a855f7" },
] as const;
const chartConfig: ChartConfig = Object.fromEntries(
  series.flatMap(({ key, label, color }) => [
    [key, { label, color }],
    [`${key}Trend`, { label: `${label} — trend`, color }],
  ]),
);
const formatDate = (date: string) =>
  new Date(date + "T12:00:00Z").toLocaleDateString("pl-PL", {
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  });

export function StatisticsPeriodSelect({
  range,
  setRange,
}: {
  range: StatisticsRange;
  setRange: (range: StatisticsRange) => void;
}) {
  return (
    <Select
      value={String(range)}
      onValueChange={(value) => setRange(Number(value) as StatisticsRange)}
    >
      <SelectTrigger size="sm" aria-label="Okres aktywności">
        <SelectValue>{rangeLabels[range]}</SelectValue>
      </SelectTrigger>
      <SelectContent align="end">
        {([7, 30, 90, 365, 0] as const).map((value) => (
          <SelectItem key={value} value={String(value)}>
            {rangeLabels[value]}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
export function LearningHistory({
  data,
  range,
  setRange,
  loading,
  summaryFooter,
  displayedRange = range,
}: {
  data: LearningActivityStatistics;
  range: StatisticsRange;
  setRange: (range: StatisticsRange) => void;
  loading: boolean;
  summaryFooter?: ReactNode;
  displayedRange?: StatisticsRange;
}) {
  return (
    <section className="space-y-6" aria-labelledby="learning-history-title">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="learning-history-title" className="text-xl font-semibold">
          Historia nauki
        </h2>
        <StatisticsPeriodSelect range={range} setRange={setRange} />
      </div>
      {!loading && displayedRange !== range && (
        <p role="status" className="text-sm text-muted-foreground">
          Wyświetlane dane: {rangeLabels[displayedRange]}. Nie udało się jeszcze
          pobrać wybranego okresu.
        </p>
      )}
      <PendingCard loading={loading} label="Ładowanie podsumowania aktywności">
        <PeriodActivity data={data} footer={summaryFooter} />
      </PendingCard>
      <PendingCard loading={loading} label="Ładowanie wykresu aktywności">
        <ActivityChart
          daily={data.chart.points}
          granularity={data.chart.granularity}
        />
      </PendingCard>
      <PendingCard loading={loading} label="Ładowanie wyników testów">
        <TestResultsCard results={data.testResults} />
      </PendingCard>
    </section>
  );
}
function PeriodActivity({
  data,
  footer,
}: {
  data: LearningActivityStatistics;
  footer?: ReactNode;
}) {
  const totals = data.summary;
  const items = [
    ["Ukończone tematy", totals.topics, undefined],
    [
      "Przerobione fiszki",
      totals.flashcards,
      `${totals.flashcardSessions} ${pluralizePl(totals.flashcardSessions, { one: "ukończona sesja", few: "ukończone sesje", many: "ukończonych sesji", other: "ukończonej sesji" })}`,
    ],
    [
      "Rozwiązane pytania testowe",
      totals.tests,
      `${totals.testSessions} ${pluralizePl(totals.testSessions, { one: "ukończony test", few: "ukończone testy", many: "ukończonych testów", other: "ukończonego testu" })}`,
    ],
    ["Aktywne dni", totals.activeDays] as const,
  ] as const;
  return (
    <section
      className="rounded-xl border p-5 sm:p-6"
      aria-labelledby="activity-summary-title"
    >
      <h3 id="activity-summary-title" className="text-xl font-semibold">
        Aktywność
      </h3>

      <dl className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
        {items.map(([label, count, detail]) => (
          <div key={label}>
            <dt className="text-xs text-muted-foreground">{label}</dt>
            <dd className="mt-1 text-2xl font-semibold">{count}</dd>
            {detail && (
              <dd className="mt-3 text-xs text-muted-foreground">{detail}</dd>
            )}
          </div>
        ))}
      </dl>
      {footer}
    </section>
  );
}
function ActivityChart({
  daily,
  granularity,
}: {
  daily: LearningActivityStatistics["chart"]["points"];
  granularity: "day" | "week" | "month" | "year";
}) {
  const [showTrend, setShowTrend] = useState(false);
  const unit =
    granularity === "day"
      ? "dni"
      : granularity === "week"
        ? "tygodni"
        : granularity === "month"
          ? "miesięcy"
          : "lat";
  const tickDate = (date: string) =>
    granularity === "year"
      ? date.slice(0, 4)
      : granularity === "month"
        ? new Date(date + "T12:00:00Z").toLocaleDateString("pl-PL", {
            month: "short",
            year: "numeric",
            timeZone: "UTC",
          })
        : formatDate(date);
  const points = useMemo(() => {
    const trends = Object.fromEntries(
      series.map(({ key }) => [
        key,
        calculateChartMovingAverage(
          daily.map((point) => ({ value: point[key], partial: point.partial })),
          7,
        ),
      ]),
    );
    return daily.map((day, index) => ({
      ...day,
      topicsTrend: trends.topics[index],
      flashcardsTrend: trends.flashcards[index],
      testsTrend: trends.tests[index],
    }));
  }, [daily]);
  const hasActivity = daily.some(
    (day) => day.topics || day.flashcards || day.tests,
  );
  return (
    <section
      className="rounded-xl border p-5 sm:p-6"
      aria-labelledby="activity-title"
    >
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h3 id="activity-title" className="text-xl font-semibold">
            Aktywność w czasie
          </h3>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            size="sm"
            variant={showTrend ? "secondary" : "outline"}
            aria-pressed={showTrend}
            onClick={() => setShowTrend((value) => !value)}
          >
            Trend
          </Button>
        </div>
      </div>

      {daily.some((point) => point.partial) && (
        <p className="mt-2 text-xs text-muted-foreground">
          Pierwszy lub ostatni przedział jest niepełny. Dokładne daty znajdziesz
          po wskazaniu słupka.
        </p>
      )}
      <ul
        className="mt-4 flex flex-wrap gap-4 text-xs text-muted-foreground"
        aria-label="Legenda aktywności"
      >
        {series.map(({ key, label, color }) => (
          <li key={key} className="flex items-center gap-2">
            <span
              className="size-2.5 rounded-full"
              style={{ backgroundColor: color }}
              aria-hidden="true"
            />
            {label}
          </li>
        ))}
      </ul>
      {!hasActivity ? (
        <p className="py-12 text-center text-sm text-muted-foreground">
          Brak aktywności w tym okresie. Ukończ temat, sesję fiszek lub test,
          aby zobaczyć ją na wykresie.
        </p>
      ) : (
        <ChartContainer
          config={chartConfig}
          className="mt-5 h-72 w-full"
          role="img"
          aria-label={
            showTrend
              ? "Aktywność: tematy, ukończone sesje fiszek i testy, z trzema liniami trendu"
              : "Aktywność: tematy, ukończone sesje fiszek i testy"
          }
        >
          <ComposedChart data={points} accessibilityLayer>
            <CartesianGrid vertical={false} />
            <XAxis
              dataKey="date"
              tickFormatter={tickDate}
              tickLine={false}
              axisLine={false}
              minTickGap={30}
            />
            <YAxis
              allowDecimals={false}
              tickLine={false}
              axisLine={false}
              width={30}
            />
            <ChartTooltip
              content={
                <ChartTooltipContent
                  className="min-w-72 gap-3 p-4 text-sm [&>div:last-child]:gap-3 [&_.justify-between]:gap-6 [&_.leading-none]:leading-normal"
                  labelFormatter={(value) => {
                    const point = daily.find(
                      (point) => point.date === String(value),
                    );
                    return point
                      ? formatChartInterval(point, granularity)
                      : tickDate(String(value));
                  }}
                />
              }
            />
            {series.map(({ key }) => (
              <Bar
                key={key}
                dataKey={key}
                stackId="activity"
                fill={`var(--color-${key})`}
                radius={[0, 0, 0, 0]}
                maxBarSize={24}
                isAnimationActive={false}
              />
            ))}
            {showTrend &&
              series.map(({ key }) => (
                <Line
                  key={key}
                  type="monotone"
                  dataKey={`${key}Trend`}
                  stroke={`var(--color-${key})`}
                  strokeWidth={2}
                  strokeDasharray="5 3"
                  dot={false}
                  isAnimationActive={false}
                />
              ))}
          </ComposedChart>
        </ChartContainer>
      )}
      {showTrend && (
        <p className="mt-2 text-xs text-muted-foreground">
          Linie przerywane pokazują średnią kroczącą z maksymalnie 7 {unit}.
          Niepełne okresy nie są uwzględniane w średniej.
        </p>
      )}
    </section>
  );
}

// Keep each card mounted and in the layout while its replacement data loads.
// Collapsing the history to a single skeleton shortens the scroll container.
function PendingCard({
  loading,
  label,
  children,
}: {
  loading: boolean;
  label: string;
  children: ReactNode;
}) {
  return (
    <div className="relative" aria-busy={loading}>
      <div
        className={loading ? "invisible" : undefined}
        aria-hidden={loading || undefined}
        inert={loading || undefined}
      >
        {children}
      </div>
      {loading && (
        <div
          className="absolute inset-0 rounded-xl border bg-background p-5 sm:p-6"
          role="status"
          aria-label={label}
        >
          <Skeleton className="h-7 w-40" />
          <Skeleton className="mt-3 h-4 w-56 max-w-full" />
          <Skeleton className="absolute inset-x-5 top-24 bottom-6 sm:inset-x-6" />
        </div>
      )}
    </div>
  );
}
