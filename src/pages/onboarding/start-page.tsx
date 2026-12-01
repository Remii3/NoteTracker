import { Navigate } from "react-router";
import { useMemo } from "react";

import { WorkspaceLoadingSkeleton } from "@/features/notes/components/workspace-loading-skeleton";
import { useUser } from "@/features/auth";
import { SupabaseModulesRepository } from "@/features/modules/data/supabase-modules-repository";
import { TodayPage } from "@/pages/today/today-page";
import { useQuery } from "@tanstack/react-query";
import { onboardingOptions } from "@/features/navigation/page-query";
import { supabase } from "@/lib/supabase/client";
import { isOnboardingDismissed } from "@/features/onboarding/lib/onboarding-storage";

export function StartPage() {
  const user = useUser();
  const repository = useMemo(
    () => new SupabaseModulesRepository(supabase, user.id),
    [user.id],
  );
  const modules = useQuery(onboardingOptions(user.id, repository));

  if (modules.isPending) return <WorkspaceLoadingSkeleton pathname="/" />;
  if (
    modules.data &&
    modules.data.modules.length === 0 &&
    !isOnboardingDismissed(user.id)
  ) {
    return <Navigate to="/welcome" replace />;
  }
  return <TodayPage />;
}
