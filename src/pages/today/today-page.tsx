import { useCallback, useMemo, useState } from "react";
import { useNavigate } from "react-router";

import { getUserDisplayName, useUser } from "@/features/auth";
import { supabase } from "@/lib/supabase/client";
import { SupabaseTodayRepository } from "@/features/today/data/supabase-today-repository";
import { TodayDashboardPage } from "@/features/today/components/today-dashboard-page";

export function TodayPage() {
  const user = useUser();
  const navigate = useNavigate();
  const [refreshKey, setRefreshKey] = useState(0);
  const repository = useMemo(
    () => new SupabaseTodayRepository(supabase, user.id),
    [user.id],
  );
  const refresh = useCallback(() => setRefreshKey((value) => value + 1), []);

  return (
    <TodayDashboardPage
      key={refreshKey}
      repository={repository}
      userName={getUserDisplayName(user)}
      onChanged={refresh}
      onNavigate={navigate}
    />
  );
}
