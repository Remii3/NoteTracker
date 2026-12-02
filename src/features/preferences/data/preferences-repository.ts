import type { SupabaseClient } from "@supabase/supabase-js";

import type { Database } from "@/lib/supabase/database.types";
import { throwIfPostgrestError } from "@/features/notes/data/supabase-error";

export type UserPreferences = {
  weeklyGoalEnabled: boolean;
  weeklyTopics: number;
  fsrsDesiredRetention: number;
  fsrsReviewCount: number;
  fsrsOptimizedAt: string | null;
};

export const DEFAULT_USER_PREFERENCES: UserPreferences = {
  weeklyGoalEnabled: true,
  weeklyTopics: 5,
  fsrsDesiredRetention: 0.9,
  fsrsReviewCount: 0,
  fsrsOptimizedAt: null,
};

export class PreferencesRepository {
  private readonly client: SupabaseClient<Database>;
  private readonly userId: string;

  constructor(client: SupabaseClient<Database>, userId: string) {
    this.client = client;
    this.userId = userId;
  }

  async get(): Promise<UserPreferences> {
    const [{ data, error }, profile, logs] = await Promise.all([
      this.client
        .from("study_goals")
        .select("weekly_topics_enabled, weekly_topics")
        .eq("user_id", this.userId)
        .maybeSingle(),
      this.client
        .from("fsrs_profiles")
        .select("desired_retention,optimized_at")
        .eq("user_id", this.userId)
        .maybeSingle(),
      this.client
        .from("question_review_logs")
        .select("id", { count: "exact", head: true })
        .eq("user_id", this.userId),
    ]);
    throwIfPostgrestError(error);
    throwIfPostgrestError(profile.error);
    throwIfPostgrestError(logs.error);

    if (!data)
      return {
        ...DEFAULT_USER_PREFERENCES,
        fsrsDesiredRetention: profile.data?.desired_retention ?? 0.9,
        fsrsReviewCount: logs.count ?? 0,
        fsrsOptimizedAt: profile.data?.optimized_at ?? null,
      };
    return {
      weeklyGoalEnabled: data.weekly_topics_enabled,
      weeklyTopics: data.weekly_topics,
      fsrsDesiredRetention: profile.data?.desired_retention ?? 0.9,
      fsrsReviewCount: logs.count ?? 0,
      fsrsOptimizedAt: profile.data?.optimized_at ?? null,
    };
  }

  async save(preferences: UserPreferences) {
    const { error } = await this.client.rpc("save_user_preferences", {
      weekly_goal_enabled: preferences.weeklyGoalEnabled,
      weekly_topics: preferences.weeklyTopics,
      desired_retention: preferences.fsrsDesiredRetention,
    });
    throwIfPostgrestError(error);
  }

  async optimizeFsrs() {
    const rows: Array<{
      question_id: string;
      reviewed_at: string;
      rating: number;
    }> = [];
    for (let offset = 0; ; offset += 1000) {
      const { data, error } = await this.client
        .from("question_review_logs")
        .select("id,question_id,reviewed_at,rating")
        .eq("user_id", this.userId)
        .order("reviewed_at")
        .order("id")
        .range(offset, offset + 999);
      throwIfPostgrestError(error);
      rows.push(...(data ?? []));
      if ((data?.length ?? 0) < 1000) break;
    }
    if (rows.length < 1000)
      throw new Error("Optymalizacja wymaga co najmniej 1000 powtórek.");
    const { optimizeFsrsParameters } = await import("../lib/fsrs-optimizer");
    const parameters = await optimizeFsrsParameters(rows);
    const profile = await this.client.rpc("save_fsrs_profile", {
      requested_retention: (await this.get()).fsrsDesiredRetention,
      optimized_parameters: parameters,
    });
    throwIfPostgrestError(profile.error);
  }
}
