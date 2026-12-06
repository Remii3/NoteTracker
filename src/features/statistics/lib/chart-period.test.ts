import { expect, it } from "vitest";
import { dateTimestamp, formatChartInterval } from "./chart-period";
import { calculateChartMovingAverage } from "./moving-average";

it("uses elapsed time rather than equal spacing for irregular test dates", () => {
  const first = dateTimestamp("2026-01-01");
  const next = dateTimestamp("2026-01-02");
  const last = dateTimestamp("2026-01-31");
  expect(last - first).toBe(30 * (next - first));
});
it("labels whole months and years instead of showing the bucket's first day", () => {
  expect(
    formatChartInterval(
      { date: "2026-12-01", start: "2026-12-01", end: "2026-12-31" },
      "month",
    ),
  ).toBe("grudzień 2026");
  expect(
    formatChartInterval(
      { date: "2026-01-01", start: "2026-01-01", end: "2026-12-31" },
      "year",
    ),
  ).toBe("2026");
});
it("shows both ends of a week and marks clipped periods", () => {
  const label = formatChartInterval(
    {
      date: "2026-12-01",
      start: "2026-12-01",
      end: "2026-12-06",
      partial: true,
    },
    "week",
  );
  expect(label).toContain("1 gru 2026");
  expect(label).toContain("6 gru 2026");
  expect(label).toContain("okres niepełny");
});
it("excludes a short boundary period from moving averages", () => {
  expect(
    calculateChartMovingAverage(
      [{ value: 1 }, { value: 99, partial: true }, { value: 3 }, { value: 5 }],
      2,
    ),
  ).toEqual([1, null, 2, 4]);
});
