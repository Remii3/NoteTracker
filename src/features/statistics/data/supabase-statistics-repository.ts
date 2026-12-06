import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/supabase/database.types";
import { throwIfPostgrestError } from "@/features/notes/data/supabase-error";
import type { StatisticsRepository } from "./statistics-repository";
import { parseStatistics } from "./parse-statistics";

export class SupabaseStatisticsRepository implements StatisticsRepository {
  private readonly client: SupabaseClient<Database>;

  constructor(client: SupabaseClient<Database>) {
    this.client = client;
  }

  async saveGoal(goal: { target: number; enabled: boolean }) {
    const { error } = await this.client.rpc("save_learning_preferences", {
      weekly_days: goal.target,
      weekly_goal_enabled: goal.enabled,
    });
    throwIfPostgrestError(error);
  }

  async get(options: Parameters<StatisticsRepository["get"]>[0]) {
    const { data, error } = await this.client.rpc(
      "get_learning_activity_statistics",
      {
        target_module_id: options.moduleId,
        range_days: options.range,
        timezone_name: options.timezone,
      },
    );
    throwIfPostgrestError(error);
    return parseStatistics(data);
  }
}
