import { z } from "zod";
import type { LearningActivityStatistics } from "../model/types";

const count = z.number().int().nonnegative();
const interval = z.object({
  date: z.iso.date(),
  start: z.iso.date().optional(),
  end: z.iso.date().optional(),
  partial: z.boolean().optional(),
});
const granularity = z.enum(["day", "week", "month", "year"]);
const totals = z.object({
  topics: count,
  flashcards: count,
  tests: count,
  flashcardSessions: count,
  testSessions: count,
  activeDays: count,
});
const payload = z.object({
  modules: z.array(z.object({
    id: z.string(),
    name: z.string(),
    topics: count,
    completedTopics: count,
  })).optional(),
  moduleResults: z.array(z.object({
    id: z.string(),
    name: z.string(),
    answered: count,
    correct: count,
    percent: z.number().min(0).max(100),
  })).optional(),
  material: z.object({
    topics: count,
    completedTopics: count,
    chapters: count,
    completedChapters: count,
  }),
  summary: totals,
  chart: z.object({
    granularity,
    start: z.iso.date().optional(),
    end: z.iso.date().optional(),
    points: z.array(
      interval.extend({ topics: count, flashcards: count, tests: count }),
    ),
  }),
  testResults: z
    .object({
      completedTests: count.optional(),
      bestPercent: z.number().min(0).max(100).nullable().optional(),
      answered: count,
      correct: count,
      percent: z.number().min(0).max(100).nullable(),
      granularity: granularity.optional(),
      start: z.iso.date().optional(),
      end: z.iso.date().optional(),
      points: z.array(interval.extend({ percent: z.number().min(0).max(100) })),
    })
    .optional(),
  regularity: z.object({
    lastActive: z.iso.date().nullable(),
    days: z.array(z.object({ date: z.iso.date(), active: z.boolean() })),
  }).optional(),
  week: z.object({
    topics: count,
    flashcards: count,
    tests: count,
    activeDays: count,
  }),
  streak: z.object({
    current: count,
    longest: count,
    todayActive: z.boolean(),
  }),
  goal: z.object({
    enabled: z.boolean(),
    target: count,
    completed: count,
    days: z.array(z.object({ date: z.iso.date(), active: z.boolean() })),
  }),
});

// Validate the RPC response before it reaches the query cache or a component.
export function parseStatistics(input: unknown): LearningActivityStatistics {
  const parsed = payload.safeParse(input);
  if (!parsed.success) {
    throw new Error("Nieprawidłowy format statystyk.");
  }
  return parsed.data;
}
