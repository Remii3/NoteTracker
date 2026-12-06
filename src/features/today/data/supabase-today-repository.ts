import type { SupabaseClient } from "@supabase/supabase-js";

import type { Database } from "@/lib/supabase/database.types";
import { throwIfPostgrestError } from "@/features/notes/data/supabase-error";
import type { TodayRepository } from "./today-repository";
import type { TodayDashboard } from "../model/types";
import { SupabaseExamPlansRepository } from "@/features/exam-plans/data/supabase-exam-plans-repository";
import type { LearningActivityStatistics } from "@/features/statistics/model/types";

export class SupabaseTodayRepository implements TodayRepository {
  private readonly client: SupabaseClient<Database>;
  private readonly userId: string;

  constructor(client: SupabaseClient<Database>, userId: string) {
    this.client = client;
    this.userId = userId;
  }

  async get(timezone: string, options: { rebuild?: boolean } = {}) {
    const today = new Intl.DateTimeFormat("en-CA", {
      timeZone: timezone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(new Date());
    if (options.rebuild !== false)
      await new SupabaseExamPlansRepository(
        this.client,
        this.userId,
      ).rebuildAdaptivePlans(today);
    const [dashboard, assignments, activity] = await Promise.all([
      this.client.rpc("get_today_dashboard", {
        timezone_name: timezone,
      }),
      this.client.rpc("get_today_scheduled_topics", { scheduled_on: today }),
      this.client.rpc("get_learning_activity_statistics", {
        timezone_name: timezone,
        range_days: 7,
      }),
    ]);
    throwIfPostgrestError(dashboard.error);
    throwIfPostgrestError(assignments.error);
    throwIfPostgrestError(activity.error);
    let result = dashboard.data as unknown as TodayDashboard;
    const learning = activity.data as unknown as LearningActivityStatistics;
    result = {
      ...result,
      weeklyGoal: {
        target: learning.goal.target,
        enabled: learning.goal.enabled,
        completed: learning.goal.completed,
      },
      combo: {
        days: learning.streak.current,
        todayCompleted: learning.streak.todayActive,
      },
    };
    if (result.recentSummary) {
      const session = await this.client
        .from("study_sessions")
        .select("mode")
        .eq("id", result.recentSummary.sessionId)
        .eq("user_id", this.userId)
        .maybeSingle();
      throwIfPostgrestError(session.error);
      result = {
        ...result,
        recentSummary: session.data
          ? { ...result.recentSummary, mode: session.data.mode }
          : null,
      };
    }
    const scheduled = (assignments.data ??
      []) as unknown as TodayDashboard["recommendedTopics"];
    if (!scheduled.length) return result;
    const scheduledIds = new Set(scheduled.map((topic) => topic.id));
    return {
      ...result,
      recommendedTopics: [
        ...scheduled,
        ...result.recommendedTopics.filter(
          (topic) => !scheduledIds.has(topic.id),
        ),
      ].slice(0, 8),
    };
  }

  async deferTask(input: Parameters<TodayRepository["deferTask"]>[0]) {
    const { error } = await this.client.from("study_task_deferrals").upsert(
      {
        user_id: this.userId,
        task_type: input.taskType,
        task_id: input.taskId,
        deferred_until: input.until,
        updated_at: new Date().toISOString(),
      },
      { onConflict: "user_id,task_type,task_id" },
    );
    throwIfPostgrestError(error);
  }

  async setExamDate(moduleId: string, examDate: string | null) {
    const { error } = await this.client
      .from("modules")
      .update({ exam_date: examDate })
      .eq("id", moduleId)
      .eq("user_id", this.userId)
      .is("trash_id", null)
      .select("id")
      .single();
    throwIfPostgrestError(error);
  }

  async createQuickSession(moduleId: string, timezone: string) {
    const { data, error } = await this.client.rpc("create_fsrs_study_session", {
      target_module_id: moduleId,
      requested_question_count: 10,
      timezone_name: timezone,
    });
    throwIfPostgrestError(error);
    if (!data) throw new Error("Nie udało się utworzyć sesji.");
    return data;
  }
}
