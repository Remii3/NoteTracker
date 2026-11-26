import type { TrashItem, TrashTreeNode } from "./trash-repository";
import type { OfflineModuleService } from "@/features/notes/offline/offline-module-service";
import type { ModulesRepository } from "@/features/modules/data/modules-repository";

export async function syncTrashOfflineData(
  item: TrashItem,
  offline: Pick<OfflineModuleService, "list" | "sync" | "remove">,
  modules: Pick<ModulesRepository, "get">,
) {
  const ids = new Set<string>();
  function visit(node: TrashTreeNode) {
    ids.add(node.id);
    node.children.forEach(visit);
  }
  visit(item.tree);
  const snapshots = (await offline.list()).filter(
    (snapshot) =>
      ids.has(snapshot.module.id) ||
      snapshot.module.name === item.source_path[0] ||
      snapshot.chapters.some((chapter) => ids.has(chapter.id)) ||
      snapshot.topics.some((topic) => ids.has(topic.id)),
  );
  const results = await Promise.allSettled(
    snapshots.map(async (snapshot) => {
      try {
        const module = await modules.get(snapshot.module.id);
        if (module) await offline.sync(module, snapshot.includesImages, true);
        else await offline.remove(snapshot.module.id);
      } catch (error) {
        // A stale copy must not present deleted content as current offline data.
        await offline.remove(snapshot.module.id);
        throw error;
      }
    }),
  );
  const errors = results.flatMap((result) =>
    result.status === "rejected" ? [result.reason] : [],
  );
  if (errors.length)
    throw new AggregateError(errors, "Nie udało się odświeżyć kopii offline.");
}
