import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";
import { workspaceContentClass, workspacePageClass } from "./workspace-page-styles";

export function WorkspacePage({ children, className, ...props }: ComponentProps<"main">) {
  return (
    <main className={cn(workspacePageClass, className)} {...props}>
      <div className={workspaceContentClass}>{children}</div>
    </main>
  );
}
