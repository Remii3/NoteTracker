import { expect, it } from "vitest";
import { parseStatistics } from "./parse-statistics";

const statistics = {
  material: {
    topics: 2,
    completedTopics: 1,
    chapters: 1,
    completedChapters: 0,
  },
  summary: {
    topics: 1,
    flashcards: 17,
    tests: 3,
    flashcardSessions: 3,
    testSessions: 1,
    activeDays: 2,
  },
  chart: {
    granularity: "day",
    points: [{ date: "2026-12-01", topics: 1, flashcards: 2, tests: 1 }],
  },
  goal: { enabled: true, target: 3, completed: 2, days: [] },
  week: { topics: 1, flashcards: 17, tests: 3, activeDays: 2 },
  streak: { current: 2, longest: 2, todayActive: true },
};
it("accepts server totals without confusing answered items and sessions", () => {
  const result = parseStatistics(statistics);
  expect(result.summary).toEqual(statistics.summary);
  expect(result.chart.points[0].flashcards).toBe(2);
  expect(result).not.toHaveProperty("daily");
});
it("accepts a real zero summary for an empty period", () => {
  const summary = {
    topics: 0,
    flashcards: 0,
    tests: 0,
    flashcardSessions: 0,
    testSessions: 0,
    activeDays: 0,
  };
  expect(parseStatistics({ ...statistics, summary }).summary).toEqual(summary);
});
it.each([
  null,
  {},
  { ...statistics, summary: undefined },
  { ...statistics, summary: { topics: 1 } },
  { ...statistics, summary: undefined, daily: [] },
])(
  "rejects malformed or outdated responses before they can crash a component",
  (input) => {
    expect(() => parseStatistics(input)).toThrow(
      "Nieprawidłowy format statystyk",
    );
  },
);
