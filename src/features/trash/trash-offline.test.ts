import { expect, it, vi } from "vitest";
import { syncTrashOfflineData } from "./trash-offline";
import type { TrashItem } from "./trash-repository";
import type { OfflineModuleSnapshot } from "@/features/notes/offline/offline-types";

const item = {
  item_type: "chapter",
  source_path: ["Anatomia"],
  tree: { id: "chapter", type: "chapter", children: [] },
} as unknown as TrashItem;
const snapshot = {
  module: { id: "module", name: "Anatomia" },
  chapters: [],
  topics: [],
  includesImages: true,
} as unknown as OfflineModuleSnapshot;

function setup() {
  const offline = {
    list: vi.fn().mockResolvedValue([snapshot]),
    sync: vi.fn().mockResolvedValue(undefined),
    remove: vi.fn().mockResolvedValue(undefined),
  };
  const modules = { get: vi.fn().mockResolvedValue(snapshot.module) };
  return { offline, modules };
}
it("fully refreshes only affected offline modules, including restored content and images", async () => {
  const { offline, modules } = setup();
  offline.list.mockResolvedValue([
    snapshot,
    { ...snapshot, module: { ...snapshot.module, id: "other", name: "Other" } },
  ]);
  await syncTrashOfflineData(item, offline, modules);
  expect(modules.get).toHaveBeenCalledExactlyOnceWith("module");
  expect(offline.sync).toHaveBeenCalledWith(snapshot.module, true, true);
});
it("removes the offline copy when its module was permanently deleted", async () => {
  const { offline, modules } = setup();
  modules.get.mockResolvedValue(null);
  await syncTrashOfflineData(item, offline, modules);
  expect(offline.remove).toHaveBeenCalledWith("module");
  expect(offline.sync).not.toHaveBeenCalled();
});
it("removes stale data and reports a failed refresh", async () => {
  const { offline, modules } = setup();
  offline.sync.mockRejectedValue(new Error("Network error"));
  await expect(
    syncTrashOfflineData(item, offline, modules),
  ).rejects.toBeInstanceOf(AggregateError);
  expect(offline.remove).toHaveBeenCalledWith("module");
});
