import type {
  StatisticsGranularity,
  StatisticsInterval,
  StatisticsRange,
} from "../model/types";

export const statisticsRangeLabels: Record<StatisticsRange, string> = {
  7: "7 dni",
  30: "30 dni",
  90: "3 miesiące",
  365: "Rok",
  0: "Cały okres",
};
export const dateTimestamp = (date: string) => Date.parse(`${date}T00:00:00Z`);
export function formatChartDate(date: string) {
  return new Date(dateTimestamp(date)).toLocaleDateString("pl-PL", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
}
export function formatChartInterval(
  point: StatisticsInterval,
  granularity: StatisticsGranularity,
) {
  const start = point.start ?? point.date;
  const end = point.end ?? point.date;
  const date = new Date(dateTimestamp(start));
  let label =
    start !== end
      ? `${formatChartDate(start)} – ${formatChartDate(end)}`
      : formatChartDate(start);
  if (!point.partial && granularity === "month")
    label = date.toLocaleDateString("pl-PL", {
      month: "long",
      year: "numeric",
      timeZone: "UTC",
    });
  if (!point.partial && granularity === "year")
    label = String(date.getUTCFullYear());
  return point.partial ? `${label} (okres niepełny)` : label;
}
