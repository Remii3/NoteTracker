import { queryOptions } from "@tanstack/react-query";
import { userKeys } from "@/lib/query-keys";
import type { PreferencesRepository } from "./preferences-repository";
export function preferencesOptions(
  userId: string,
  repository: Pick<PreferencesRepository, "get">,
) {
  return queryOptions({
    queryKey: userKeys.preferences(userId),
    queryFn: () => repository.get(),
    staleTime: 30_000,
  });
}
