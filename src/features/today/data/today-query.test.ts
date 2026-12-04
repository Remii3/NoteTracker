import { expect, it, vi } from "vitest";
import { createQueryClient } from "@/lib/query-client";
import { todayKeys, todayQueryOptions } from "./today-query";
import type { TodayRepository } from "./today-repository";

it("separates users and timezones and refreshes the dashboard after a write", async () => {
  const client = createQueryClient();
  const repository = {
    get: vi.fn().mockResolvedValue({ date: "2026-11-25" }),
  } as unknown as TodayRepository;
  const options = todayQueryOptions("user", "Europe/Warsaw", repository);
  try {
    await client.fetchQuery(options);
    expect(repository.get).toHaveBeenCalledWith("Europe/Warsaw");
    expect(
      client.getQueryData(
        todayQueryOptions("other", "Europe/Warsaw", repository).queryKey,
      ),
    ).toBeUndefined();
    expect(
      client.getQueryData(
        todayQueryOptions("user", "UTC", repository).queryKey,
      ),
    ).toBeUndefined();
    repository.get = vi.fn().mockResolvedValue({ date: "2026-11-26" });
    await client.invalidateQueries({ queryKey: todayKeys.all("user") });
    const updated = await client.fetchQuery(
      todayQueryOptions("user", "Europe/Warsaw", repository),
    );
    expect(updated.date).toBe("2026-11-26");
  } finally {
    client.clear();
  }
});

it("prefetches Today without rebuilding plans and performs the rebuild on actual entry", async () => {
  const client = createQueryClient();
  const repository = {
    get: vi.fn().mockResolvedValue({ date: "2026-12-04" }),
  } as unknown as TodayRepository;
  try {
    await client.prefetchQuery(
      todayQueryOptions("user", "UTC", repository, true),
    );
    expect(repository.get).toHaveBeenCalledWith("UTC", { rebuild: false });
    await client.fetchQuery(todayQueryOptions("user", "UTC", repository));
    expect(repository.get).toHaveBeenLastCalledWith("UTC");
    expect(repository.get).toHaveBeenCalledTimes(2);
  } finally {
    client.clear();
  }
});
