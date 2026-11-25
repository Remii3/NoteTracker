import { useMemo } from "react";
import { useNavigate } from "react-router";

import { getUserDisplayName, useUser } from "@/features/auth";
import { supabase } from "@/lib/supabase/client";
import { SupabaseTodayRepository } from "@/features/today/data/supabase-today-repository";
import { TodayDashboardPage } from "@/features/today/components/today-dashboard-page";

export function TodayPage() {
  const user = useUser();
  const navigate = useNavigate();
  const repository = useMemo(
    () => new SupabaseTodayRepository(supabase, user.id),
    [user.id],
  );

  return (
    <TodayDashboardPage
      userId={user.id}
      repository={repository}
      userName={getUserDisplayName(user)}
      onNavigate={navigate}
    />
  );
}
