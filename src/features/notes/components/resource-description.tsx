import { useMemo } from "react";
import { useUser } from "@/features/auth";
import { supabase } from "@/lib/supabase/client";
import {
  SupabaseOverviewDescriptions,
  type DescriptionScope,
} from "../data/overview-descriptions";
import { OverviewDescription } from "./overview-description";
import { useModuleContext } from "./module-context";

export function ResourceDescription({
  scope,
  resourceId,
}: {
  scope: DescriptionScope;
  resourceId: string;
}) {
  const user = useUser();
  const {
    descriptionNavigationBlocker,
    setDescriptionNavigationBlocked,
    isEditing,
    onChangeEditingMode,
  } = useModuleContext();
  const repository = useMemo(
    () => new SupabaseOverviewDescriptions(supabase, user.id),
    [user.id],
  );
  return (
    <OverviewDescription
      key={`${user.id}:${scope}:${resourceId}`}
      userId={user.id}
      scope={scope}
      resourceId={resourceId}
      repository={repository}
      editing={isEditing}
      onEditingChange={onChangeEditingMode}
      navigationBlocker={descriptionNavigationBlocker}
      onNavigationGuardChange={setDescriptionNavigationBlocked}
    />
  );
}
