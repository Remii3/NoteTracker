import { useUser } from "@/features/auth";
import { StudyHistoryPage } from "@/features/questions/components/study-history-page";
import { useModuleContext } from "@/features/notes/components/module-context";

export function QuestionHistoryPage() {
  const user = useUser();
  const { moduleId, questionsRepository, navigateStudySession, moduleName } =
    useModuleContext();

  if (!questionsRepository) return null;

  return (
    <StudyHistoryPage
      userId={user.id}
      moduleId={moduleId}
      moduleName={moduleName}
      repository={questionsRepository}
      onOpenSession={navigateStudySession}
    />
  );
}
