import {
  infiniteQueryOptions,
  queryOptions,
  type QueryClient,
} from "@tanstack/react-query";
import type { Module, ModulesRepository } from "./modules-repository";
import type { OfflineModuleService } from "@/features/notes/offline/offline-module-service";

import { moduleKeys } from "@/lib/query-keys";
export { moduleKeys } from "@/lib/query-keys";

const PAGE_SIZE = 12;

export function moduleListQueryOptions({
  userId,
  query,
  repository,
  offlineService,
}: {
  userId: string;
  query: string;
  repository: Pick<ModulesRepository, "listPinned" | "listPage">;
  offlineService?: Pick<OfflineModuleService, "list">;
}) {
  return infiniteQueryOptions({
    queryKey: moduleKeys.list(userId, query),
    initialPageParam: 0,
    networkMode: "always",
    refetchOnReconnect: "always",
    queryFn: async ({ pageParam }) => {
      const readOffline = async () => {
        const snapshots = await offlineService?.list();
        if (!snapshots?.length) return null;
        const modules = snapshots.map((item) => item.module);
        const normalizedQuery = query.toLocaleLowerCase("pl");
        return {
          pinned: modules.filter((module) => module.isPinned),
          modules: modules.filter(
            (module) =>
              !module.isPinned &&
              module.name.toLocaleLowerCase("pl").includes(normalizedQuery),
          ),
          hasMore: false,
          fromOffline: true,
        };
      };
      if (!navigator.onLine && pageParam === 0) {
        const offline = await readOffline();
        if (offline) return offline;
      }
      try {
        const [pinned, page] = await Promise.all([
          pageParam === 0
            ? repository.listPinned()
            : Promise.resolve([] as Module[]),
          repository.listPage(query, pageParam, PAGE_SIZE),
        ]);
        return { ...page, pinned, fromOffline: false };
      } catch (error) {
        if (pageParam === 0) {
          const offline = await readOffline();
          if (offline) return offline;
        }
        throw error;
      }
    },
    getNextPageParam: (lastPage, pages) =>
      lastPage.hasMore
        ? pages.reduce((total, page) => total + page.modules.length, 0)
        : undefined,
  });
}

type FindOfflineModule = (
  identifier: string,
) => Promise<{ module: Module } | null | undefined>;

async function loadModule(
  identifier: string,
  load: () => Promise<Module | null>,
  findOffline: FindOfflineModule,
) {
  if (!navigator.onLine) {
    const offline = await findOffline(identifier);
    if (offline) return offline.module;
  }
  try {
    return await load();
  } catch (error) {
    const offline = await findOffline(identifier);
    if (offline) return offline.module;
    throw error;
  }
}

export function moduleQueryOptions({
  userId,
  moduleId,
  repository,
  findOffline,
}: {
  userId: string;
  moduleId: string;
  repository: Pick<ModulesRepository, "get">;
  findOffline: FindOfflineModule;
}) {
  return queryOptions({
    queryKey: moduleKeys.detail(userId, moduleId),
    networkMode: "always",
    refetchOnReconnect: "always",
    queryFn: () =>
      loadModule(moduleId, () => repository.get(moduleId), findOffline),
  });
}

export function moduleSlugQueryOptions(
  {
    userId,
    moduleSlug,
    repository,
    findOffline,
  }: {
    userId: string;
    moduleSlug: string;
    repository: Pick<ModulesRepository, "getBySlug">;
    findOffline: FindOfflineModule;
  },
  client: QueryClient,
) {
  return queryOptions({
    queryKey: moduleKeys.resolve(userId, moduleSlug),
    networkMode: "always",
    refetchOnReconnect: "always",
    queryFn: async () => {
      const module = await loadModule(
        moduleSlug,
        () => repository.getBySlug(moduleSlug),
        findOffline,
      );
      if (!module) return null;
      client.setQueryData(moduleKeys.detail(userId, module.id), module);
      return module.id;
    },
  });
}
