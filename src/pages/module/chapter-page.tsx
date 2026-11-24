import { ChapterWorkspace } from "@/features/notes/components/chapter-workspace";
import { useModuleContext } from "@/features/notes/components/module-context";

export function ChapterPage() {
  const { chapterWorkspaceProps, moduleName } = useModuleContext();
  return (
    <ChapterWorkspace {...chapterWorkspaceProps} moduleName={moduleName} />
  );
}
