import type { SupabaseClient } from "@supabase/supabase-js";
import { expect, it, vi } from "vitest";
import type { Database } from "@/lib/supabase/database.types";
import { SupabaseStatisticsRepository } from "./supabase-statistics-repository";

it("updates the weekly goal without overwriting FSRS settings", async () => {
  const rpc = vi.fn().mockResolvedValue({ error: null });
  const repository = new SupabaseStatisticsRepository({
    rpc,
  } as unknown as SupabaseClient<Database>);
  await repository.saveGoal({ target: 7, enabled: true });
  expect(rpc).toHaveBeenCalledExactlyOnceWith("save_learning_preferences", {
    weekly_days: 7,
    weekly_goal_enabled: true,
  });
});

it("loads the shared activity aggregate without obsolete assessments or topic lists", async () => {
  const data = {
    material: {
      topics: 2,
      completedTopics: 1,
      chapters: 1,
      completedChapters: 0,
    },
    summary: {
      topics: 1,
      flashcards: 12,
      tests: 3,
      flashcardSessions: 2,
      testSessions: 1,
      activeDays: 2,
    },
    chart: { granularity: "day", points: [] },
    goal: { enabled: true, target: 3, completed: 2, days: [] },
    week: { topics: 1, flashcards: 12, tests: 3, activeDays: 2 },
    streak: { current: 2, longest: 2, todayActive: true },
  };
  const rpc = vi.fn().mockResolvedValue({ data, error: null });
  const repository = new SupabaseStatisticsRepository({
    rpc,
  } as unknown as SupabaseClient<Database>);
  expect(
    await repository.get({
      moduleId: "module",
      range: 90,
      mode: "all",
      timezone: "Europe/Warsaw",
    }),
  ).toEqual(data);
  expect(rpc).toHaveBeenCalledExactlyOnceWith(
    "get_learning_activity_statistics",
    {
      target_module_id: "module",
      range_days: 90,
      timezone_name: "Europe/Warsaw",
    },
  );
});

it("propagates database failures instead of displaying invented zero statistics", async () => {
  const rpc = vi.fn().mockResolvedValue({
    data: null,
    error: { message: "Offline", code: "500" },
  });
  const repository = new SupabaseStatisticsRepository({
    rpc,
  } as unknown as SupabaseClient<Database>);
  await expect(
    repository.get({ moduleId: null, range: 7, mode: "all", timezone: "UTC" }),
  ).rejects.toThrow();
});
