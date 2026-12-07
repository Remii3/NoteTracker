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
import { StatisticsInfo } from "./statistics-info";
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
  global = false,
  displayedRange = range,
}: {
  data: LearningActivityStatistics;
  range: StatisticsRange;
  setRange: (range: StatisticsRange) => void;
  loading: boolean;
  summaryFooter?: ReactNode;
  global?: boolean;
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
        <PeriodActivity data={data} footer={summaryFooter} compact={global} />
      </PendingCard>
      <PendingCard loading={loading} label="Ładowanie wykresu aktywności">
        <ActivityChart
          lines={global}
          daily={data.chart.points}
          granularity={data.chart.granularity}
        />
      </PendingCard>
      <PendingCard loading={loading} label="Ładowanie wyników testów">
        <TestResultsCard results={data.testResults} global={global} moduleResults={global ? data.moduleResults : undefined} />
      </PendingCard>
    </section>
  );
}
function PeriodActivity({
  data,
  footer,
  compact,
}: {
  data: LearningActivityStatistics;
  footer?: ReactNode;
  compact: boolean;
}) {
  const totals = data.summary;
  const items = [
    ["Tematy", totals.topics, undefined],
    [
      "Fiszki",
      totals.flashcards,
      `${totals.flashcardSessions} ${pluralizePl(totals.flashcardSessions, compact ? { one: "sesja", few: "sesje", many: "sesji", other: "sesji" } : { one: "ukończona sesja", few: "ukończone sesje", many: "ukończonych sesji", other: "ukończonej sesji" })}`,
    ],
    [
      "Pytania",
      totals.tests,
      `${totals.testSessions} ${pluralizePl(totals.testSessions, compact ? { one: "test", few: "testy", many: "testów", other: "testu" } : { one: "ukończony test", few: "ukończone testy", many: "ukończonych testów", other: "ukończonego testu" })}`,
    ],
    ["Dni nauki", totals.activeDays] as const,
  ] as const;
  return (
    <section
      className="rounded-xl border p-5 sm:p-6"
      aria-labelledby="activity-summary-title"
    >
      <div className="flex items-center gap-2">
        <h3 id="activity-summary-title" className="text-xl font-semibold">Aktywność</h3>
        {compact && <StatisticsInfo label="Jak liczymy aktywność">
          Historia liczy pierwsze ukończenia tematów, także po późniejszym cofnięciu postępu.
          Fiszki i pytania to liczba odpowiedzi z ukończonych sesji i testów.
          Dni nauki obejmują dni z co najmniej jedną aktywnością w wybranym okresie.
        </StatisticsInfo>}
      </div>

      <dl className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
        {items.map(([label, count, detail]) => (
          <div key={label}>
            <dt className="text-xs text-muted-foreground">{label}</dt>
            <dd className="mt-1 text-3xl font-semibold">{count}</dd>
            {detail && (
              <dd className="mt-1 text-xs text-muted-foreground">{detail}</dd>
            )}
          </div>
        ))}
      </dl>
      {!compact && <p className="mt-4 text-xs text-muted-foreground">
        Historia liczy pierwsze ukończenia tematów w wybranym okresie, także po późniejszym cofnięciu postępu.
        Postęp materiału pokazuje tematy obecnie oznaczone jako ukończone.
      </p>}
      {footer}
    </section>
  );
}
function ActivityChart({
  lines = false,
  daily,
  granularity,
}: {
  lines?: boolean;
  daily: LearningActivityStatistics["chart"]["points"];
  granularity: "day" | "week" | "month" | "year";
}) {
  const [showTrend, setShowTrend] = useState(false);
  const [hidden, setHidden] = useState<string[]>([]);
  const visibleSeries = series.filter(({ key }) => !hidden.includes(key));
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
        <div className="flex items-center gap-1" role="group" aria-label="Rodzaj wykresu">
          {([{ trend: false, label: "Słupki" }, { trend: true, label: lines ? "Linie" : "Trend" }] as const).map(({ trend, label }) => (
            <Button key={label} type="button" size="sm"
              variant={showTrend === trend ? "secondary" : "ghost"}
              aria-pressed={showTrend === trend}
              onClick={() => setShowTrend(trend)}>
              {label}
            </Button>
          ))}
        </div>
      </div>

      <p className="mt-2 text-sm text-muted-foreground">
        Aktywność w podziale na {unit}.
      </p>
      {lines && daily.some((point) => point.partial) ? (
        <div className="mt-1">
          <StatisticsInfo label="Informacje o przedziałach czasu">
            Pierwszy lub ostatni przedział może być niepełny. Dokładne daty znajdziesz po wskazaniu punktu wykresu.
          </StatisticsInfo>
        </div>
      ) : daily.some((point) => point.partial) && (
        <p className="mt-2 text-xs text-muted-foreground">
          Pierwszy lub ostatni przedział jest niepełny. Dokładne daty znajdziesz
          po wskazaniu punktu wykresu.
        </p>
      )}
      <ul
        className="mt-4 flex flex-wrap gap-4 text-xs text-muted-foreground"
        aria-label="Legenda aktywności"
      >
        {series.map(({ key, label, color }) => (
          <li key={key}>
            <button type="button"
              className="flex items-center gap-2 rounded-sm py-1 focus-visible:outline-2 focus-visible:outline-ring"
              aria-pressed={!hidden.includes(key)}
              onClick={() => setHidden((current) => current.includes(key) ? current.filter((value) => value !== key) : [...current, key])}>
            <span
              className="size-2.5 rounded-full"
              style={{ backgroundColor: color }}
              aria-hidden="true"
            />
            <span className={hidden.includes(key) ? "line-through opacity-50" : undefined}>{label}</span>
            </button>
          </li>
        ))}
      </ul>
      {hasActivity && visibleSeries.length === 0 ? (
        <p className="py-8 text-center text-sm text-muted-foreground">Wybierz serię w legendzie, aby zobaczyć wykres.</p>
      ) : !hasActivity ? (
        <p className="py-12 text-center text-sm text-muted-foreground">
          Brak aktywności w tym okresie. Ukończ temat, sesję fiszek lub test,
          aby zobaczyć ją na wykresie.
        </p>
      ) : (
        <ChartContainer
          config={chartConfig}
          className="mt-5 h-[260px] w-full"
          role="img"
          aria-label={
            showTrend
              ? lines ? "Aktywność liniowa: tematy, ukończone sesje fiszek i testy" : "Trend aktywności: tematy, ukończone sesje fiszek i testy"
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
            {!showTrend && visibleSeries.map(({ key }) => (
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
              visibleSeries.map(({ key }) => (
                <Line
                  key={key}
                  type={lines ? "linear" : "monotone"}
                  dataKey={lines ? key : `${key}Trend`}
                  stroke={`var(--color-${key})`}
                  strokeWidth={2}
                  strokeDasharray={lines ? undefined : "5 3"}
                  dot={false}
                  isAnimationActive={false}
                />
              ))}
          </ComposedChart>
        </ChartContainer>
      )}
      {showTrend && !lines && (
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
