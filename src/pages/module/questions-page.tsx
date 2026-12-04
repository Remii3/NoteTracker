import { QuestionsPage as Questions } from "@/features/questions/components/questions-page";
import { useModuleContext } from "@/features/notes/components/module-context";
import { Outlet, useMatch, useSearchParams } from "react-router";
import { useUser } from "@/features/auth";
import { dismissOnboarding } from "@/features/onboarding/lib/onboarding-storage";

export function QuestionsPage() {
  const user = useUser();
  const history = Boolean(useMatch("/m/:moduleSlug/questions/history"));
  const [searchParams, setSearchParams] = useSearchParams();
  const onboarding = searchParams.get("onboarding") === "questions";
  const {
    moduleId,
    orderedChapters,
    questionsRepository,
    questionGenerationService,
    loadChapterTopics,
    navigateStudySession,
    navigateQuestionHistory,
    navigateQuestions,
    moduleName,
  } = useModuleContext();

  if (!questionsRepository) return null;

  return (
    <Questions
      key={`${moduleId}:${searchParams.get("chapter") ?? ""}:${searchParams.get("topic") ?? ""}`}
      initialChapterFilter={searchParams.get("chapter") ?? ""}
      initialTopicFilter={searchParams.get("topic") ?? ""}
      moduleId={moduleId}
      chapters={orderedChapters}
      moduleName={moduleName}
      repository={questionsRepository}
      loadTopics={loadChapterTopics}
      onOpenSession={navigateStudySession}
      onOpenHistory={navigateQuestionHistory}
      onBackToQuestions={navigateQuestions}
      view={history ? "history" : "questions"}
      historyContent={<Outlet />}
      generationService={questionGenerationService}
      onboarding={onboarding}
      onFinishOnboarding={() => {
        dismissOnboarding(user.id);
        const next = new URLSearchParams(searchParams);
        next.delete("onboarding");
        setSearchParams(next, { replace: true });
      }}
    />
  );
}
