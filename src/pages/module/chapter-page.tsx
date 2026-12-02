import { useParams } from "react-router";
import { ChapterOverview } from "@/features/notes/components/chapter-overview";
import { ChapterWorkspace } from "@/features/notes/components/chapter-workspace";
import { useModuleContext } from "@/features/notes/components/module-context";

export function ChapterPage() {
  const { topicId, topicSlug } = useParams();
  const {
    chapterWorkspaceProps,
    moduleName,
    moduleId,
    openChapter,
    loadChapterTopics,
  } = useModuleContext();
  if (!topicId && !topicSlug)
    return (
      <ChapterOverview
        chapter={chapterWorkspaceProps.chapter}
        moduleId={moduleId}
        moduleName={moduleName}
        onOpenTopic={(chapterId, topicId) =>
          void openChapter(chapterId, topicId)
        }
        onRetry={() => void loadChapterTopics(chapterWorkspaceProps.chapterId)}
        onAddContent={chapterWorkspaceProps.onAddContent}
      />
    );
  return (
    <ChapterWorkspace {...chapterWorkspaceProps} moduleName={moduleName} />
  );
}
