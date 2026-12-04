import { createClient } from "@supabase/supabase-js";
import { expect, it, vi } from "vitest";
import type { Database } from "@/lib/supabase/database.types";
import { SupabaseExamPlansRepository } from "./supabase-exam-plans-repository";
function setup(body: unknown) {
  const fetch = vi.fn().mockImplementation(async () => Response.json(body));
  const client = createClient<Database>(
    "https://example.supabase.co",
    "test-key",
    {
      global: { fetch },
      auth: { persistSession: false, autoRefreshToken: false },
    },
  );
  return { repository: new SupabaseExamPlansRepository(client, "user"), fetch };
}
it("filters plan status on the server and requests 20 cards plus a sentinel", async () => {
  const { repository, fetch } = setup([]);
  await repository.listPage("module", 20, 20, "active");
  const url = new URL(fetch.mock.calls[0][0]);
  expect(url.searchParams.get("status")).toBe("eq.active");
  expect(url.searchParams.get("module_id")).toBe("eq.module");
  expect(url.searchParams.get("offset")).toBe("20");
  expect(url.searchParams.get("limit")).toBe("21");
  expect(url.searchParams.get("order")).toBe("exam_date.asc,id.asc");
});
it("requests only selected topic IDs through the scoped planning RPC", async () => {
  const { repository, fetch } = setup({
    topics: [],
    hasMore: false,
    nextCursor: null,
  });
  await repository.getPlanningTopics("module", undefined, undefined, [
    "one",
    "two",
  ]);
  expect(String(fetch.mock.calls[0][0])).toContain(
    "/rpc/get_exam_plan_topics_page",
  );
  expect(JSON.parse(fetch.mock.calls[0][1].body)).toEqual(
    expect.objectContaining({
      selected_topic_ids: ["one", "two"],
      target_module_id: "module",
      result_limit: 100,
    }),
  );
});
it("loads only the plan's scope and assignment topics when opening its details", async () => {
  const plan = {
    id: "plan",
    module_id: "module",
    user_id: "user",
    name: "Plan",
    exam_date: "2027-01-01",
    status: "active",
    target_retention: 0.9,
  };
  const fetch = vi.fn().mockImplementation(async (input: string) => {
    const path = new URL(input).pathname;
    if (path.endsWith("/exam_plans")) return Response.json(plan);
    if (path.endsWith("/exam_plan_topics"))
      return Response.json([
        { topic_id: "scope", workload_points: 2, workload_source: "manual" },
      ]);
    if (path.endsWith("/exam_plan_assignments"))
      return Response.json([
        { topic_id: "assignment", scheduled_for: "2026-12-05", position: 1 },
      ]);
    return Response.json([]);
  });
  const client = createClient<Database>(
    "https://example.supabase.co",
    "test-key",
    {
      global: { fetch },
      auth: { persistSession: false, autoRefreshToken: false },
    },
  );
  const repository = new SupabaseExamPlansRepository(client, "user");
  vi.spyOn(repository, "getPlanningScope").mockResolvedValue({
    chapterCount: 10,
    topicCount: 1000,
    unfinishedTopicCount: 1000,
    unassignedQuestionCount: 0,
    unassignedDueReviewCount: 0,
    unassignedReviewDueDateCounts: [],
    reviewSecondsPerQuestion: 30,
    paceSampleSize: 0,
  });
  const all = vi
    .spyOn(repository, "getPlanningMaterial")
    .mockRejectedValue(new Error("Must not fetch all material"));
  const topics = vi
    .spyOn(repository, "getPlanningTopics")
    .mockResolvedValue([]);
  await repository.get("plan");
  expect(topics).toHaveBeenCalledWith("module", undefined, undefined, [
    "scope",
    "assignment",
  ]);
  expect(all).not.toHaveBeenCalled();
});

it("reads every missed assignment page and batches completion checks", async () => {
  const { repository, fetch } = setup([]);
  const today = "2026-12-04";
  vi.spyOn(repository, "list").mockResolvedValue([
    {
      id: "plan",
      examDate: "2027-01-01",
      needsRebuild: false,
      lastRebuiltOn: today,
    },
  ] as Awaited<ReturnType<typeof repository.list>>);
  fetch.mockImplementation(async (input: string) => {
    const url = new URL(input);
    if (url.pathname.endsWith("/exam_plan_assignments")) {
      const offset = Number(url.searchParams.get("offset") ?? 0);
      return Response.json(
        Array.from({ length: offset === 0 ? 1000 : 1 }, (_, i) => ({
          exam_plan_id: "plan",
          topic_id: `topic-${offset + i}`,
        })),
      );
    }
    if (url.pathname.endsWith("/topics")) {
      const ids = (url.searchParams.get("id") ?? "").slice(4, -1).split(",");
      return Response.json(ids.map((id) => ({ id, completed: true })));
    }
    throw new Error(`Unexpected request: ${url.pathname}`);
  });
  await repository.rebuildAdaptivePlans(today);
  const urls = fetch.mock.calls.map((call) => new URL(call[0]));
  expect(
    urls
      .filter((url) => url.pathname.endsWith("/exam_plan_assignments"))
      .map((url) => url.searchParams.get("offset")),
  ).toEqual(["0", "1000"]);
  const topicRequests = urls.filter((url) => url.pathname.endsWith("/topics"));
  expect(topicRequests).toHaveLength(6);
  expect(topicRequests.at(-1)?.searchParams.get("id")).toContain("topic-1000");
});
