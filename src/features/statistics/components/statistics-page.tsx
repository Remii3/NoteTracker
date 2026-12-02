import {
  workspacePageClass,
  workspaceContentClass,
  workspaceTitleClass,
  workspaceDescriptionClass,
  workspaceSectionTitleClass,
} from "@/features/notes/components/workspace-page-styles";
import { WorkspaceBreadcrumb } from "@/features/notes/components/workspace-breadcrumb";
import { modulePath } from "@/features/navigation/paths";
import { useWorkspaceModuleId } from "@/features/navigation/resource-route";
import { statisticsOptions } from "@/features/navigation/page-query";
import {
  BarChart3,
  CalendarDays,
  Flame,
  History,
  ListFilter,
  Medal,
  MoreHorizontal,
  Target,
  TrendingUp,
} from "lucide-react";
import { useState, type ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { SectionError } from "@/features/questions/components/section-error";
import { AppHeaderActions } from "@/layout/app-header-actions";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { StatisticsSkeleton } from "@/features/notes/components/workspace-loading-skeleton";
import {
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
  type ChartConfig,
} from "@/components/ui/chart";
import type { StatisticsRepository } from "../data/statistics-repository";
import { MaterialProgressDashboard } from "./material-progress-dashboard";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  areaStatus,
  type DailyStatistics,
  type StatisticsMode,
  type StatisticsRange,
  type StudyStatistics,
} from "../model/types";
import { calculateMovingAverage } from "../lib/moving-average";
import {
  Bar,
  CartesianGrid,
  ComposedChart,
  Line,
  XAxis,
  YAxis,
} from "recharts";

type Metric = "completed" | "answers" | "sessions";

type Props = {
  repository: StatisticsRepository;
  moduleId: string | null;
  moduleName?: string;
  onBack?: () => void;
  onOpenHistory?: () => void;
  cacheScope?: string;
};

const RANGE_LABELS: Record<StatisticsRange, string> = {
  0: "Cały okres",
  7: "7 dni",
  30: "30 dni",
  90: "90 dni",
};

export function StatisticsPage({
  repository,
  moduleId,
  moduleName,
  onOpenHistory,
  cacheScope,
}: Props) {
  const moduleSlug = useWorkspaceModuleId();
  const [range, setRange] = useState<StatisticsRange>(30);
  const [mode, setMode] = useState<StatisticsMode>("all");
  const timezone = Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
  const resource = useQuery(
    statisticsOptions(
      cacheScope ?? "",
      { moduleId, range, mode, timezone },
      repository,
    ),
  );
  const data = resource.data;
  const [metric, setMetric] = useState<Metric>("completed");
  const [showActivityTrend, setShowActivityTrend] = useState(false);

  const controls = (
    <div className="flex flex-wrap items-center gap-2">
      <Select
        value={String(range)}
        onValueChange={(value) => setRange(Number(value) as StatisticsRange)}
      >
        <SelectTrigger size="sm" aria-label="Zakres statystyk">
          <CalendarDays />
          <SelectValue className="hidden sm:flex">
            {RANGE_LABELS[range]}
          </SelectValue>
        </SelectTrigger>
        <SelectContent align="end">
          {([7, 30, 90, 0] as const).map((value) => (
            <SelectItem key={value} value={String(value)}>
              {RANGE_LABELS[value]}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      <Select
        value={mode}
        onValueChange={(value) => setMode(value as StatisticsMode)}
      >
        <SelectTrigger
          size="sm"
          className="max-[360px]:hidden"
          aria-label="Rodzaj powtórek"
        >
          <ListFilter />
          <SelectValue className="hidden sm:flex">
            {mode === "all"
              ? "Wszystkie powtórki"
              : mode === "test"
                ? "Testy"
                : "Fiszki"}
          </SelectValue>
        </SelectTrigger>
        <SelectContent align="end">
          <SelectItem value="all">Wszystkie powtórki</SelectItem>
          <SelectItem value="test">Testy</SelectItem>
          <SelectItem value="flashcards">Fiszki</SelectItem>
        </SelectContent>
      </Select>
      {onOpenHistory && (
        <Button
          size="sm"
          variant="outline"
          className="max-[360px]:hidden"
          aria-label="Historia nauki"
          data-prefetch-to={
            moduleSlug
              ? `${modulePath(moduleSlug)}/questions/history`
              : undefined
          }
          onClick={onOpenHistory}
        >
          <History />
          <span className="hidden sm:inline">Historia</span>
        </Button>
      )}
      <DropdownMenu>
        <DropdownMenuTrigger
          render={
            <Button
              type="button"
              size="icon-sm"
              variant="outline"
              className="min-[361px]:hidden"
              aria-label="Więcej filtrów statystyk"
            />
          }
        >
          <MoreHorizontal />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-56">
          <DropdownMenuLabel>Rodzaj powtórek</DropdownMenuLabel>
          <DropdownMenuRadioGroup
            value={mode}
            onValueChange={(value) => setMode(value as StatisticsMode)}
          >
            <DropdownMenuRadioItem value="all">
              Wszystkie powtórki
            </DropdownMenuRadioItem>
            <DropdownMenuRadioItem value="test">Testy</DropdownMenuRadioItem>
            <DropdownMenuRadioItem value="flashcards">
              Fiszki
            </DropdownMenuRadioItem>
          </DropdownMenuRadioGroup>
          {onOpenHistory && (
            <>
              <DropdownMenuSeparator />
              <DropdownMenuItem
                data-prefetch-to={
                  moduleSlug
                    ? `${modulePath(moduleSlug)}/questions/history`
                    : undefined
                }
                onClick={onOpenHistory}
              >
                <History /> Historia nauki
              </DropdownMenuItem>
            </>
          )}
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );

  return (
    <>
      <AppHeaderActions>{controls}</AppHeaderActions>
      <main className={workspacePageClass}>
        <div className={`${workspaceContentClass} space-y-8`}>
          <header>
            <div>
              {moduleId ? (
                <WorkspaceBreadcrumb
                  moduleId={moduleId}
                  moduleName={moduleName}
                  pages={[{ label: "Statystyki" }]}
                />
              ) : (
                <p className="mb-2 text-sm font-medium text-primary">
                  Wszystkie moduły
                </p>
              )}
              <h1 className={workspaceTitleClass}>Statystyki</h1>
              <p className={workspaceDescriptionClass}>
                {moduleId
                  ? "Dokładne dane o module"
                  : "Dokładne ogólne dane o modułach"}
              </p>
              {!moduleId && (
                <p className="mt-1 text-sm text-muted-foreground">
                  {data
                    ? `${data.progress.summary.completedTopics}/${data.progress.summary.totalTopics} ukończonych tematów`
                    : "Ładowanie podsumowania…"}
                </p>
              )}
            </div>
          </header>

          {resource.isError && !data ? (
            <SectionError
              message="Nie udało się pobrać statystyk."
              onRetry={() => void resource.refetch()}
            />
          ) : !data ? (
            <LoadingState />
          ) : (
            <>
              <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
                <SummaryCard
                  icon={<Target />}
                  label="Ukończone tematy"
                  value={`${data.progress.summary.completedTopics}/${data.progress.summary.totalTopics}`}
                  note={`${data.progress.summary.remainingTopics} tematów pozostało`}
                />
                <SummaryCard
                  icon={<BarChart3 />}
                  label="Ukończone rozdziały"
                  value={`${data.progress.summary.completedChapters}/${data.progress.summary.totalChapters}`}
                  note="Rozdział zalicza się po ukończeniu wszystkich tematów"
                />
                {moduleId ? (
                  <SummaryCard
                    icon={<Medal />}
                    label="Postęp modułu"
                    value={`${getPercent(data.progress.summary.completedTopics, data.progress.summary.totalTopics)}%`}
                    note={`${data.progress.summary.remainingTopics} tematów pozostało do ukończenia`}
                  />
                ) : (
                  <SummaryCard
                    icon={<Medal />}
                    label="Ukończone moduły"
                    value={`${data.progress.summary.completedModules}/${data.progress.summary.totalModules}`}
                    note="Moduł zalicza się po ukończeniu całego materiału"
                  />
                )}
                <SummaryCard
                  icon={<Flame />}
                  label="Seria zaliczeń"
                  value={`${data.progress.summary.currentStreak} dni`}
                  note={`Rekord: ${data.progress.summary.longestStreak} dni`}
                />
              </section>

              <MaterialProgressDashboard
                data={data}
                moduleId={moduleId}
                repository={repository}
              />

              <section className="grid gap-4 lg:grid-cols-[2fr_1fr]">
                <div className="rounded-xl border p-5">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <h2 className={workspaceSectionTitleClass}>Aktywność</h2>
                      <p className="text-sm text-muted-foreground">
                        Dzień po dniu w wybranym okresie
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <div className="flex rounded-lg bg-muted p-1">
                        {(["completed", "answers", "sessions"] as const).map(
                          (value) => (
                            <Button
                              key={value}
                              size="sm"
                              variant={metric === value ? "secondary" : "ghost"}
                              onClick={() => setMetric(value)}
                            >
                              {value === "completed"
                                ? "Zaliczenia"
                                : value === "answers"
                                  ? "Odpowiedzi"
                                  : "Powtórki"}
                            </Button>
                          ),
                        )}
                      </div>
                      <Button
                        size="sm"
                        variant={showActivityTrend ? "secondary" : "outline"}
                        className={showActivityTrend ? "shadow-sm" : undefined}
                        aria-pressed={showActivityTrend}
                        aria-label={
                          showActivityTrend
                            ? "Ukryj linię trendu"
                            : "Pokaż linię trendu"
                        }
                        onClick={() =>
                          setShowActivityTrend((current) => !current)
                        }
                      >
                        <TrendingUp />
                        Trend
                      </Button>
                    </div>
                  </div>
                  <ActivityChart
                    daily={data.daily}
                    progressDaily={data.progress.daily}
                    metric={metric}
                    showTrend={showActivityTrend}
                  />
                </div>
                <WeeklyGoal data={data} />
              </section>

              <section className="grid gap-4 lg:grid-cols-2">
                <div className="rounded-xl border p-5">
                  <div className="flex items-center gap-2">
                    <TrendingUp className="size-5 text-primary" />
                    <h2 className={workspaceSectionTitleClass}>
                      Trend wyników powtórek
                    </h2>
                  </div>
                  <SessionTrendChart sessions={data.sessionTrend} mode={mode} />
                </div>
                <div className="rounded-xl border p-5">
                  <div className="flex items-center gap-2">
                    <Medal className="size-5 text-primary" />
                    <h2 className={workspaceSectionTitleClass}>
                      Jakość powtórek
                    </h2>
                  </div>
                  <ReviewQualityChart data={data} mode={mode} />
                  <div className="mt-5 grid gap-3 sm:grid-cols-3 lg:grid-cols-1 xl:grid-cols-3">
                    <Record
                      value={
                        mode === "test" ? `${data.records.bestAccuracy}%` : "—"
                      }
                      label={
                        mode === "test"
                          ? "Najlepszy test"
                          : "Wynik tylko w filtrze Testy"
                      }
                    />
                    <Record
                      value={data.records.mostAnswersInDay}
                      label="Odpowiedzi w dzień"
                    />
                    <Record
                      value={
                        data.records.mostActiveDate
                          ? formatShortDate(data.records.mostActiveDate)
                          : "—"
                      }
                      label="Najaktywniejszy dzień"
                    />
                  </div>
                </div>
              </section>

              {moduleId ? (
                <AreasTable data={data} mode={mode} />
              ) : (
                <ModulesTable data={data} mode={mode} />
              )}

              <section className="rounded-xl border p-5">
                <h2 className={workspaceSectionTitleClass}>
                  Ostatnie sesje powtórek
                </h2>
                <div className="mt-4 divide-y">
                  {data.recentSessions.length ? (
                    data.recentSessions.map((session) => (
                      <div
                        key={session.id}
                        className="flex flex-wrap items-center justify-between gap-3 py-3 first:pt-0 last:pb-0"
                      >
                        <div>
                          <p className="font-medium">
                            {session.mode === "test" ? "Test" : "Fiszki"}
                          </p>
                          <p className="text-sm text-muted-foreground">
                            {!moduleId && `${session.moduleName} · `}
                            {formatDateTime(session.startedAt)}
                          </p>
                        </div>
                        <div className="text-right">
                          <p className="font-semibold">
                            {session.mode === "test"
                              ? `${session.accuracy}%`
                              : `${session.answers} fiszek`}
                          </p>
                          <p className="text-xs text-muted-foreground">
                            {session.mode === "test"
                              ? `${session.answers} odpowiedzi`
                              : "dokładne oceny w historii"}
                          </p>
                        </div>
                      </div>
                    ))
                  ) : (
                    <EmptyState />
                  )}
                </div>
              </section>
            </>
          )}
        </div>
      </main>
    </>
  );
}

function SummaryCard({
  icon,
  label,
  value,
  note,
}: {
  icon: ReactNode;
  label: string;
  value: ReactNode;
  note: string;
}) {
  return (
    <div className="rounded-xl border p-5">
      <div className="flex items-center gap-2 text-sm text-muted-foreground">
        <span className="text-primary [&_svg]:size-4">{icon}</span>
        {label}
      </div>
      <p className="mt-3 text-3xl font-semibold">{value}</p>
      <p className="mt-1 text-xs text-muted-foreground">{note}</p>
    </div>
  );
}

function ActivityChart({
  daily,
  progressDaily,
  metric,
  showTrend,
}: {
  daily: DailyStatistics[];
  progressDaily: StudyStatistics["progress"]["daily"];
  metric: Metric;
  showTrend: boolean;
}) {
  const studyByDate = new Map(daily.map((item) => [item.date, item]));
  const progressByDate = new Map(
    progressDaily.map((item) => [item.date, item.completedTopics]),
  );
  const rows = [...new Set([...studyByDate.keys(), ...progressByDate.keys()])]
    .sort()
    .map((date) => ({
      date,
      study: studyByDate.get(date),
      completedTopics: progressByDate.get(date) ?? 0,
    }));
  const getValue = (item: (typeof rows)[number]) =>
    metric === "completed"
      ? item.completedTopics
      : metric === "answers"
        ? (item.study?.answers ?? 0)
        : (item.study?.sessions ?? 0);
  const values = rows.map(getValue);
  const movingAverage = calculateMovingAverage(values, 7);
  const allChartData = rows.map((item, index) => ({
    date: item.date,
    value: values[index],
    trend: movingAverage[index],
  }));
  const chartData =
    allChartData.length > 45
      ? allChartData.filter(
          (_, index) =>
            index % Math.ceil(allChartData.length / 45) === 0 ||
            index === allChartData.length - 1,
        )
      : allChartData;
  const metricLabel =
    metric === "completed"
      ? "Zaliczenia"
      : metric === "answers"
        ? "Odpowiedzi"
        : "Powtórki";
  const chartConfig = {
    value: { label: metricLabel, color: "var(--primary)" },
    trend: {
      label: "Trend · średnia z 7 dni",
      color: "var(--chart-4)",
    },
  } satisfies ChartConfig;
  return (
    <div>
      <ChartContainer
        config={chartConfig}
        className="mt-6 h-48 w-full aspect-auto"
        role="img"
        aria-label={
          showTrend ? "Wykres aktywności z linią trendu" : "Wykres aktywności"
        }
      >
        <ComposedChart
          accessibilityLayer
          data={chartData}
          margin={{ top: 8, right: 8, left: -24, bottom: 0 }}
        >
          <CartesianGrid vertical={false} />
          <XAxis
            dataKey="date"
            axisLine={false}
            tickLine={false}
            minTickGap={28}
            tickFormatter={formatShortDate}
          />
          <YAxis
            yAxisId="activity"
            allowDecimals={false}
            axisLine={false}
            tickLine={false}
          />
          {showTrend && (
            <YAxis
              yAxisId="trend"
              orientation="right"
              allowDecimals
              axisLine={false}
              tickLine={false}
              tickFormatter={formatTrendValue}
              width={38}
            />
          )}
          <ChartTooltip
            cursor={false}
            isAnimationActive={false}
            content={
              <ChartTooltipContent
                indicator="line"
                labelFormatter={(label) => formatShortDate(String(label))}
                formatter={(value, name) => (
                  <>
                    <span className="text-muted-foreground">
                      {name === "trend"
                        ? "Trend · średnia z 7 dni"
                        : metricLabel}
                    </span>
                    <span className="ml-auto font-mono font-medium text-foreground tabular-nums">
                      {name === "trend"
                        ? `${formatTrendValue(Number(value))} ${trendUnit(metric)}`
                        : Number(value).toLocaleString("pl-PL")}
                    </span>
                  </>
                )}
              />
            }
          />
          <Bar
            dataKey="value"
            yAxisId="activity"
            fill="var(--color-value)"
            fillOpacity={showTrend ? 0.28 : 0.72}
            radius={[4, 4, 0, 0]}
            tooltipType={showTrend ? "none" : undefined}
            isAnimationActive={false}
          />
          {showTrend && (
            <Line
              dataKey="trend"
              yAxisId="trend"
              type="monotone"
              stroke="var(--color-trend)"
              strokeWidth={2.5}
              dot={false}
              activeDot={{ r: 4, strokeWidth: 2, fill: "var(--background)" }}
              isAnimationActive={false}
            />
          )}
        </ComposedChart>
      </ChartContainer>
    </div>
  );
}

function formatTrendValue(value: number) {
  return value.toLocaleString("pl-PL", {
    maximumFractionDigits: 1,
  });
}

function trendUnit(metric: Metric) {
  if (metric === "completed") return "tematów / dzień";
  if (metric === "answers") return "odpowiedzi / dzień";
  return "powtórek / dzień";
}

function WeeklyGoal({ data }: { data: StudyStatistics }) {
  const completedTopics = data.progress.weeklyGoal.completedTopics;
  const progress = Math.min(
    100,
    (completedTopics * 100) / data.progress.weeklyGoal.topics,
  );
  return (
    <div className="rounded-xl border p-5">
      <div className="flex items-center gap-2">
        <Target className="size-5 text-primary" />
        <h2 className={workspaceSectionTitleClass}>Cel tygodniowy</h2>
      </div>
      {!data.progress.weeklyGoal.enabled ? (
        <p className="mt-5 text-sm text-muted-foreground">
          Cel jest wyłączony. Możesz go włączyć i ustawić w preferencjach konta.
        </p>
      ) : (
        <>
          <p className="mt-5 text-3xl font-semibold">
            {completedTopics}{" "}
            <span className="text-base font-normal text-muted-foreground">
              / {data.progress.weeklyGoal.topics} tematów
            </span>
          </p>
          <Progress className="mt-3" value={progress} />
          <p className="mt-3 text-sm text-muted-foreground">
            Najlepszy tydzień: {data.progress.weeklyGoal.bestCompletedTopics}{" "}
            ukończonych tematów
          </p>
        </>
      )}
    </div>
  );
}

function SessionTrendChart({
  sessions,
  mode,
}: {
  sessions: StudyStatistics["sessionTrend"];
  mode: StatisticsMode;
}) {
  if (!sessions.length) return <EmptyState />;
  const visible = sessions.slice(-20);
  const points = visible.map((session, index) => ({
    ...session,
    x: visible.length === 1 ? 300 : 16 + (index / (visible.length - 1)) * 568,
    y: 148 - session.accuracy * 1.35,
  }));
  return (
    <div className="mt-5">
      <div className="flex items-center gap-4 text-xs text-muted-foreground">
        {mode !== "flashcards" && (
          <ChartLegend color="bg-primary" label="Testy" />
        )}
        {mode !== "test" && <ChartLegend color="bg-amber-500" label="Fiszki" />}
      </div>
      <svg
        viewBox="0 0 600 160"
        className="mt-4 h-40 w-full overflow-visible"
        role="img"
        aria-label="Wykres skuteczności ostatnich sesji"
      >
        {[25, 50, 75].map((value) => (
          <line
            key={value}
            x1="16"
            x2="584"
            y1={148 - value * 1.35}
            y2={148 - value * 1.35}
            className="stroke-border"
            strokeWidth="0.5"
            vectorEffect="non-scaling-stroke"
          />
        ))}
        {points.length > 1 && (
          <polyline
            fill="none"
            points={points.map((point) => `${point.x},${point.y}`).join(" ")}
            className="stroke-muted-foreground/40"
            strokeWidth="2"
            vectorEffect="non-scaling-stroke"
          />
        )}
        {points.map((point) => (
          <circle
            key={point.id}
            cx={point.x}
            cy={point.y}
            r="5"
            className={
              point.mode === "test" ? "fill-primary" : "fill-amber-500"
            }
            vectorEffect="non-scaling-stroke"
          >
            <title>
              {point.mode === "test" ? "Test" : "Fiszki"} ·{" "}
              {formatShortDate(point.date)} · {point.accuracy}%
            </title>
          </circle>
        ))}
      </svg>
      <div className="mt-2 flex justify-between text-xs text-muted-foreground">
        <span>{formatShortDate(visible[0].date)}</span>
        <span>{formatShortDate(visible.at(-1)!.date)}</span>
      </div>
    </div>
  );
}

function ReviewQualityChart({
  data,
  mode,
}: {
  data: StudyStatistics;
  mode: StatisticsMode;
}) {
  const tests = data.assessment.tests;
  const flashcards = data.assessment.flashcards;
  if (mode === "flashcards") return <FlashcardRatings ratings={flashcards} />;

  return (
    <div className={mode === "all" ? "mt-5 space-y-6" : "mt-5"}>
      <TestAccuracy tests={tests} />
      {mode === "all" && (
        <div className="border-t pt-5">
          <p className="mb-3 text-sm font-medium">Samoocena fiszek</p>
          <FlashcardRatings ratings={flashcards} compact />
        </div>
      )}
    </div>
  );
}

function TestAccuracy({
  tests,
}: {
  tests: StudyStatistics["assessment"]["tests"];
}) {
  const incorrect = Math.max(0, tests.answers - tests.correct);
  return (
    <div className="grid items-center gap-5 sm:grid-cols-[8rem_1fr] lg:grid-cols-1 xl:grid-cols-[8rem_1fr]">
      <div
        className="relative mx-auto grid size-28 place-items-center rounded-full"
        style={{
          background: `conic-gradient(var(--primary) ${tests.accuracy}%, color-mix(in oklch, var(--destructive) 55%, transparent) 0)`,
        }}
        role="img"
        aria-label={`Poprawność testów ${tests.accuracy}%`}
      >
        <div className="grid size-20 place-items-center rounded-full bg-background text-center">
          <div>
            <p className="text-xl font-semibold">{tests.accuracy}%</p>
            <p className="text-[10px] text-muted-foreground">testy</p>
          </div>
        </div>
      </div>
      <div className="space-y-3 text-sm">
        <QualityRow color="bg-primary" label="Poprawne" value={tests.correct} />
        <QualityRow
          color="bg-destructive/60"
          label="Błędne"
          value={incorrect}
        />
      </div>
    </div>
  );
}

function FlashcardRatings({
  ratings,
  compact = false,
}: {
  ratings: StudyStatistics["assessment"]["flashcards"];
  compact?: boolean;
}) {
  return (
    <div className={`${compact ? "" : "mt-5"} grid gap-2 sm:grid-cols-2`}>
      <QualityRow
        color="bg-destructive/60"
        label="Nie pamiętam"
        value={ratings.again}
      />
      <QualityRow color="bg-amber-500" label="Trudne" value={ratings.hard} />
      <QualityRow color="bg-primary" label="Pamiętam" value={ratings.good} />
      <QualityRow color="bg-chart-2" label="Łatwe" value={ratings.easy} />
      {ratings.unrated > 0 && (
        <QualityRow
          color="bg-muted"
          label="Starsze bez oceny"
          value={ratings.unrated}
        />
      )}
    </div>
  );
}

function QualityRow({
  color,
  label,
  value,
}: {
  color: string;
  label: string;
  value: number;
}) {
  return (
    <div className="flex items-center gap-2">
      <span className={`size-2.5 rounded-full ${color}`} />
      <span className="min-w-0 flex-1 text-muted-foreground">{label}</span>
      <strong>{value}</strong>
    </div>
  );
}

function ChartLegend({ color, label }: { color: string; label: string }) {
  return (
    <span className="flex items-center gap-1.5">
      <span className={`size-2 rounded-full ${color}`} /> {label}
    </span>
  );
}

function AreasTable({
  data,
  mode,
}: {
  data: StudyStatistics;
  mode: StatisticsMode;
}) {
  return (
    <section className="overflow-hidden rounded-xl border">
      <div className="p-5 sm:p-6">
        <h2 className={workspaceSectionTitleClass}>
          Wyniki powtórek według tematu
        </h2>
        <p className="text-sm text-muted-foreground">
          Najpierw pokazujemy materiał wymagający uwagi.
        </p>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="border-y bg-muted/40 text-left text-muted-foreground">
            <tr>
              <th className="px-5 py-3 font-medium">Obszar</th>
              <th className="px-5 py-3 font-medium">Odpowiedzi</th>
              <th className="px-5 py-3 font-medium">{qualityLabel(mode)}</th>
              <th className="px-5 py-3 font-medium">Ostatnia nauka</th>
              <th className="px-5 py-3 font-medium">Status</th>
            </tr>
          </thead>
          <tbody>
            {data.areas.length ? (
              data.areas.map((area, index) => (
                <tr
                  key={`${area.chapterId}:${area.topicId ?? index}`}
                  className="border-b last:border-0"
                >
                  <td className="px-5 py-3">
                    <p className="font-medium">
                      {area.topicTitle ?? area.chapterTitle}
                    </p>
                    {area.topicTitle && (
                      <p className="text-xs text-muted-foreground">
                        {area.chapterTitle}
                      </p>
                    )}
                  </td>
                  <td className="px-5 py-3">{area.answers}</td>
                  <td className="px-5 py-3 font-medium">{area.accuracy}%</td>
                  <td className="px-5 py-3 text-muted-foreground">
                    {area.lastStudiedAt
                      ? formatShortDate(area.lastStudiedAt)
                      : "—"}
                  </td>
                  <td className="px-5 py-3">
                    <span className="rounded-full bg-muted px-2 py-1 text-xs">
                      {mode === "test"
                        ? areaStatus(area.answers, area.accuracy)
                        : "Dane aktywności"}
                    </span>
                  </td>
                </tr>
              ))
            ) : (
              <tr>
                <td colSpan={5}>
                  <EmptyState />
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </section>
  );
}

function ModulesTable({
  data,
  mode,
}: {
  data: StudyStatistics;
  mode: StatisticsMode;
}) {
  return (
    <section className="overflow-hidden rounded-xl border">
      <div className="p-5 sm:p-6">
        <h2 className={workspaceSectionTitleClass}>
          Wyniki powtórek według modułu
        </h2>
        <p className="text-sm text-muted-foreground">
          Porównanie wszystkich obszarów nauki.
        </p>
      </div>
      <div className="divide-y">
        {data.modules.map((module) => (
          <div
            key={module.id}
            className="grid grid-cols-[1fr_auto_auto] items-center gap-5 px-5 py-4"
          >
            <div>
              <p className="font-medium">{module.name}</p>
              <p className="text-xs text-muted-foreground">
                {module.lastStudiedAt
                  ? `Ostatnio ${formatShortDate(module.lastStudiedAt)}`
                  : "Brak aktywności"}
              </p>
            </div>
            <span className="text-sm text-muted-foreground">
              {module.answers} odp.
            </span>
            <span
              className="w-12 text-right font-semibold"
              title={qualityLabel(mode)}
            >
              {module.accuracy}%
            </span>
          </div>
        ))}
      </div>
    </section>
  );
}

function qualityLabel(mode: StatisticsMode) {
  if (mode === "test") return "Poprawność";
  if (mode === "flashcards") return "Pozytywna samoocena";
  return "Pozytywne wyniki";
}

function Record({ value, label }: { value: ReactNode; label: string }) {
  return (
    <div className="rounded-xl bg-muted/50 p-4">
      <p className="text-2xl font-semibold">{value}</p>
      <p className="mt-1 text-xs text-muted-foreground">{label}</p>
    </div>
  );
}
function EmptyState() {
  return (
    <p className="py-10 text-center text-sm text-muted-foreground">
      Brak danych dla wybranych filtrów.
    </p>
  );
}
function LoadingState() {
  return (
    <div role="status" aria-busy="true" aria-label="Ładowanie statystyk">
      <div aria-hidden="true">
        <StatisticsSkeleton />
      </div>
    </div>
  );
}
function formatShortDate(value: string) {
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return "—";
  return new Intl.DateTimeFormat("pl-PL", {
    day: "numeric",
    month: "short",
  }).format(date);
}
function formatDateTime(value: string) {
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return "Nieznana data";
  return new Intl.DateTimeFormat("pl-PL", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(date);
}

function getPercent(completed: number, total: number) {
  return total ? Math.round((completed * 100) / total) : 0;
}
