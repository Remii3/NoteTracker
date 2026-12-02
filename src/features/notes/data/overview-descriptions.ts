import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/supabase/database.types";

export const DESCRIPTION_MAX_LENGTH = 1000;
export type DescriptionScope = "module" | "chapter";

export interface OverviewDescriptions {
  read(
    scope: DescriptionScope,
    id: string,
    signal?: AbortSignal,
  ): Promise<string>;
  save(
    scope: DescriptionScope,
    id: string,
    description: string,
  ): Promise<string>;
}

export class SupabaseOverviewDescriptions implements OverviewDescriptions {
  private readonly client: SupabaseClient<Database>;
  private readonly userId: string;

  constructor(client: SupabaseClient<Database>, userId: string) {
    this.client = client;
    this.userId = userId;
  }

  async read(scope: DescriptionScope, id: string, signal?: AbortSignal) {
    let query = this.client
      .from(scope === "module" ? "modules" : "chapters")
      .select("description")
      .eq("id", id)
      .eq("user_id", this.userId)
      .is("trash_id", null);
    if (signal) query = query.abortSignal(signal);
    const { data, error } = await query.single();
    if (error) throw new Error("Nie udało się wczytać opisu.");
    return data.description;
  }

  async save(scope: DescriptionScope, id: string, description: string) {
    const normalized = description.trim();
    if (normalized.length > DESCRIPTION_MAX_LENGTH)
      throw new Error("Opis może mieć maksymalnie 1000 znaków.");
    const { data, error } = await this.client
      .from(scope === "module" ? "modules" : "chapters")
      .update({ description: normalized })
      .eq("id", id)
      .eq("user_id", this.userId)
      .is("trash_id", null)
      .select("description")
      .single();
    if (error)
      throw new Error("Nie udało się zapisać opisu. Spróbuj ponownie.");
    return data.description;
  }
}
