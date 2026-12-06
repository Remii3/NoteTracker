import { GlobalStatisticsPage } from "@/features/statistics/components/global-statistics-page";
import { SupabaseStatisticsRepository } from "@/features/statistics/data/supabase-statistics-repository";
import { supabase } from "@/lib/supabase/client";
import { useMemo } from "react";
import { useUser } from "@/features/auth";

export function StatisticsPage() {
  const user = useUser();
  const repository = useMemo(
    () => new SupabaseStatisticsRepository(supabase),
    [],
  );

  return <GlobalStatisticsPage repository={repository} cacheScope={user.id} />;
}
