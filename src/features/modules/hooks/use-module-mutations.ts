import {
  hasQueryKeyPrefix,
  todayKeys,
  statisticsKeys,
  examKeys,
} from "@/lib/query-keys";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import type { Module, ModulesRepository } from "../data/modules-repository";
import { moduleKeys } from "../data/module-query";
import { recentModulesKey } from "./use-recent-modules";

export function useModuleMutations(
  userId: string,
  repository: ModulesRepository,
) {
  const client = useQueryClient();
  const refreshLists = () =>
    client.invalidateQueries({ queryKey: moduleKeys.lists(userId) });
  const invalidateSummaries = (moduleId: string, membershipChanged = false) => {
    void client.invalidateQueries({
      refetchType: "none",
      predicate: ({ queryKey: key }) => {
        const matches = (prefix: readonly unknown[]) =>
          hasQueryKeyPrefix(key, prefix);
        return (
          matches(moduleKeys.choices) ||
          matches(todayKeys.all(userId)) ||
          matches(statisticsKeys.module(userId, null)) ||
          matches(statisticsKeys.module(userId, moduleId)) ||
          matches(examKeys.calendars) ||
          (membershipChanged &&
            (matches(moduleKeys.onboarding(userId)) ||
              matches(moduleKeys.positions(userId))))
        );
      },
    });
  };
  const onCreated = async (module: Module) => {
    client.setQueryData(moduleKeys.detail(userId, module.id), module);
    invalidateSummaries(module.id, true);
    await refreshLists();
  };
  const create = useMutation({
    mutationFn: (args: Parameters<ModulesRepository["create"]>) =>
      repository.create(...args),
    onSuccess: onCreated,
  });
  const importContent = useMutation({
    mutationFn: (args: Parameters<ModulesRepository["importDocx"]>) =>
      repository.importDocx(...args),
    onSuccess: onCreated,
  });
  const importQuestions = useMutation({
    mutationFn: (args: Parameters<ModulesRepository["importQuestions"]>) =>
      repository.importQuestions(...args),
    onSuccess: onCreated,
  });
  const rename = useMutation({
    mutationFn: (args: Parameters<ModulesRepository["rename"]>) =>
      repository.rename(...args),
    onSuccess: async (_, [moduleId]) => {
      void client.invalidateQueries({ queryKey: recentModulesKey(userId) });
      void client.invalidateQueries({
        queryKey: moduleKeys.detail(userId, moduleId),
        refetchType: "none",
      });
      void client.invalidateQueries({
        queryKey: moduleKeys.resolutions(userId),
        predicate: (query) => query.state.data === moduleId,
        refetchType: "none",
      });
      invalidateSummaries(moduleId);
      await refreshLists();
    },
  });
  const pin = useMutation({
    mutationFn: (args: Parameters<ModulesRepository["setPinned"]>) =>
      repository.setPinned(...args),
    onSuccess: async (_, [moduleId, isPinned]) => {
      const key = moduleKeys.detail(userId, moduleId);
      const previousState = client.getQueryState(key);
      client.setQueryData<Module | null>(
        key,
        (module) => (module ? { ...module, isPinned } : module),
        { updatedAt: previousState?.dataUpdatedAt },
      );
      if (previousState?.isInvalidated) {
        void client.invalidateQueries({ queryKey: key, refetchType: "none" });
      }
      await refreshLists();
    },
  });
  const remove = useMutation({
    mutationFn: (id: string) => repository.remove(id),
    onSuccess: (_, moduleId) => {
      void client.invalidateQueries({ queryKey: recentModulesKey(userId) });
      client.removeQueries({ queryKey: moduleKeys.detail(userId, moduleId) });
      client.removeQueries({
        queryKey: moduleKeys.resolutions(userId),
        predicate: (query) => query.state.data === moduleId,
      });
      invalidateSummaries(moduleId, true);
      // Refresh after the caller removes the local offline snapshot.
      void client.invalidateQueries({
        queryKey: moduleKeys.lists(userId),
        refetchType: "none",
      });
    },
  });
  return { create, importContent, importQuestions, rename, pin, remove };
}
