import { expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/supabase/database.types";
import { SupabaseOverviewDescriptions } from "./overview-descriptions";

function setup(data: { description: string } | null, error: unknown = null) {
  const query = {
    select: vi.fn(),
    eq: vi.fn(),
    is: vi.fn(),
    update: vi.fn(),
    single: vi.fn().mockResolvedValue({ data, error }),
  };
  for (const method of [query.select, query.eq, query.is, query.update])
    method.mockReturnValue(query);
  const client = { from: vi.fn().mockReturnValue(query) };
  return {
    client,
    query,
    repository: new SupabaseOverviewDescriptions(
      client as unknown as SupabaseClient<Database>,
      "user",
    ),
  };
}

it("reads active records owned by the current user", async () => {
  const { repository, client, query } = setup({ description: "Zakres" });
  expect(await repository.read("chapter", "chapter")).toBe("Zakres");
  expect(client.from).toHaveBeenCalledWith("chapters");
  expect(query.eq).toHaveBeenCalledWith("user_id", "user");
  expect(query.is).toHaveBeenCalledWith("trash_id", null);
});

it("trims saved descriptions and rejects overlong text before sending it", async () => {
  const { repository, query } = setup({ description: "Opis" });
  await repository.save("module", "module", " Opis ");
  expect(query.update).toHaveBeenCalledWith({ description: "Opis" });
  query.update.mockClear();
  await expect(
    repository.save("module", "module", "a".repeat(1001)),
  ).rejects.toThrow("1000");
  expect(query.update).not.toHaveBeenCalled();
});

it("does not report success when the record is unavailable", async () => {
  const { repository } = setup(null, { code: "PGRST116" });
  await expect(repository.save("module", "missing", "Opis")).rejects.toThrow(
    "Nie udało się zapisać",
  );
});
