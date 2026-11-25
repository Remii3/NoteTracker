import { expect, it, vi } from "vitest";
import { createQueryClient } from "@/lib/query-client";
import {
  studyHistoryQueryOptions,
  studyKeys,
  studySessionQueryOptions,
} from "./study-query";
import type { QuestionsRepository } from "./questions-repository";

it("separates history pages, modules and session details and invalidates related data", async () => {
  const client = createQueryClient();
  const listSessions = vi.fn().mockResolvedValue({ sessions: [], total: 21 });
  const getSession = vi.fn().mockResolvedValue({ id: "session" });
  const repository = {
    listSessions,
    getSession,
  } as unknown as QuestionsRepository;
  const first = studyHistoryQueryOptions("user", "module", 1, repository);
  const second = studyHistoryQueryOptions("user", "module", 2, repository);
  const details = studySessionQueryOptions(
    "user",
    "module",
    "session",
    repository,
  );
  try {
    await client.fetchQuery(first);
    await client.fetchQuery(second);
    await client.fetchQuery(details);
    expect(listSessions).toHaveBeenNthCalledWith(2, { offset: 20, limit: 20 });
    expect(getSession).toHaveBeenCalledWith("session");
    expect(
      client.getQueryData(studyKeys.history("user", "other", 1)),
    ).toBeUndefined();
    expect(
      client.getQueryData(studyKeys.history("other", "module", 1)),
    ).toBeUndefined();
    await client.invalidateQueries({
      queryKey: studyKeys.all("user", "module"),
    });
    for (const options of [first, second, details])
      expect(client.getQueryState(options.queryKey)?.isInvalidated).toBe(true);
  } finally {
    client.clear();
  }
});
