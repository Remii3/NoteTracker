import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/lib/supabase/client";
import { throwIfPostgrestError } from "@/features/notes/data/supabase-error";
import { captureException } from "@/lib/monitoring/sentry";

export type RecentModule = {
  id: string;
  slug: string;
  name: string;
  progress: number;
};
export const recentModulesKey = (userId: string) =>
  ["users", userId, "recent-modules"] as const;

export function useRecentModules(userId: string) {
  return useQuery({
    queryKey: recentModulesKey(userId),
    queryFn: async (): Promise<RecentModule[]> => {
      const { data, error } = await supabase.rpc("get_recent_modules");
      throwIfPostgrestError(error);
      return data ?? [];
    },
    staleTime: 0,
    refetchOnWindowFocus: true,
    refetchInterval: 60_000,
    networkMode: "online",
  });
}

export function useRecordModuleVisit(userId: string) {
  const client = useQueryClient();
  return useMutation({
    mutationKey: [...recentModulesKey(userId), "visit"],
    scope: { id: `module-visits:${userId}` },
    networkMode: "online",
    mutationFn: async (moduleId: string) => {
      const { error } = await supabase.rpc("record_module_visit", {
        target_module_id: moduleId,
      });
      throwIfPostgrestError(error);
    },
    onSuccess: () =>
      client.invalidateQueries({ queryKey: recentModulesKey(userId) }),
    onError: (error) => captureException(error, "record-module-visit"),
  });
}
