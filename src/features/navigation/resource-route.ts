import { createContext, useContext } from "react";
import { useParams } from "react-router";
import { queryOptions } from "@tanstack/react-query";
import { supabase } from "@/lib/supabase/client";
import { listOfflineModules } from "@/features/notes/offline/offline-storage";
import { throwIfPostgrestError } from "@/features/notes/data/supabase-error";
export type ResourceKind = "c" | "t" | "s";
export type ResourceRoute = {
  moduleId: string;
  chapterId?: string;
  topicId?: string;
};
export const ResourceRouteContext = createContext<ResourceRoute | null>(null);
export function useWorkspaceModuleId() {
  const context = useContext(ResourceRouteContext);
  const params = useParams();
  return context?.moduleId ?? params.moduleSlug ?? "";
}
export const resourceRouteKey = (
  userId: string,
  kind: ResourceKind,
  id: string,
) => ["resource-route", userId, kind, id] as const;
export function resourceRouteOptions(
  userId: string,
  kind: ResourceKind,
  id: string,
) {
  return queryOptions({
    queryKey: resourceRouteKey(userId, kind, id),
    staleTime: 30_000,
    networkMode: "always",
    queryFn: async (): Promise<ResourceRoute | null> => {
      async function offline(): Promise<ResourceRoute | null> {
        if (kind === "s") return null;
        for (const snapshot of await listOfflineModules(userId)) {
          if (kind === "c" && snapshot.chapters.some((c) => c.id === id))
            return { moduleId: snapshot.module.id, chapterId: id };
          const topic =
            kind === "t" ? snapshot.topics.find((t) => t.id === id) : undefined;
          if (topic)
            return {
              moduleId: snapshot.module.id,
              chapterId: topic.chapterId,
              topicId: id,
            };
        }
        return null;
      }
      if (!navigator.onLine) {
        const result = await offline();
        if (result) return result;
      }
      try {
        if (kind === "s") {
          const { data, error } = await supabase
            .from("study_sessions")
            .select("module_id")
            .eq("id", id)
            .eq("user_id", userId)
            .maybeSingle();
          throwIfPostgrestError(error);
          return data ? { moduleId: data.module_id } : null;
        }
        if (kind === "c") {
          const { data, error } = await supabase
            .from("chapters")
            .select("module_id,modules!inner(id)")
            .eq("id", id)
            .eq("user_id", userId)
            .is("trash_id", null)
            .is("modules.trash_id", null)
            .maybeSingle();
          throwIfPostgrestError(error);
          return data ? { moduleId: data.module_id, chapterId: id } : null;
        }
        const { data, error } = await supabase
          .from("topics")
          .select("chapter_id,chapters!inner(module_id,modules!inner(id))")
          .eq("id", id)
          .eq("user_id", userId)
          .is("trash_id", null)
          .is("chapters.trash_id", null)
          .is("chapters.modules.trash_id", null)
          .maybeSingle();
        throwIfPostgrestError(error);
        return data
          ? {
              moduleId: data.chapters.module_id,
              chapterId: data.chapter_id,
              topicId: id,
            }
          : null;
      } catch (error) {
        const result = await offline();
        if (result) return result;
        throw error;
      }
    },
  });
}
