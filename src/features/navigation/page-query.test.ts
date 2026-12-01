import { expect, it, vi } from "vitest";
import { createQueryClient } from "@/lib/query-client";
import { calendarOptions } from "./page-query";
import { SupabaseExamPlansRepository } from "@/features/exam-plans/data/supabase-exam-plans-repository";

it("calendar prefetch never rebuilds plans, but entering the page still does", async () => {
  const repository = new SupabaseExamPlansRepository({} as never, "user");
  vi.spyOn(repository, "list").mockResolvedValue([]);
  const rebuild = vi
    .spyOn(repository, "rebuildAdaptivePlans")
    .mockResolvedValue(undefined);
  const client = createQueryClient();
  try {
    await client.prefetchQuery(
      calendarOptions("user", "2026-11-26", repository, true),
    );
    expect(rebuild).not.toHaveBeenCalled();
    await client.fetchQuery(calendarOptions("user", "2026-11-26", repository));
    expect(rebuild).toHaveBeenCalledTimes(1);
  } finally {
    client.clear();
  }
});
