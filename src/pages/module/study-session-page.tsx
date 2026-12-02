import { sessionPath } from "@/features/navigation/paths";
import { Navigate, useLocation } from "react-router";
import { useNavigate, useParams, useSearchParams } from "react-router";
import { useUser } from "@/features/auth";

import { StudySession } from "@/features/questions/components/study-session";
import { useModuleContext } from "@/features/notes/components/module-context";

export function StudySessionPage() {
  const user = useUser();
  const location = useLocation();
  const { sessionId = "" } = useParams<{ sessionId: string }>();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { moduleId, questionsRepository, navigateQuestions } =
    useModuleContext();

  if (!questionsRepository || !sessionId) return null;
  if (location.pathname !== sessionPath(sessionId))
    return (
      <Navigate
        to={`${sessionPath(sessionId)}${location.search}${location.hash}`}
        replace
        state={location.state}
      />
    );

  return (
    <StudySession
      userId={user.id}
      moduleId={moduleId}
      key={sessionId}
      sessionId={sessionId}
      repository={questionsRepository}
      timeLimitMinutes={searchParams.get("from") === "today" ? 10 : undefined}
      onCloseLabel={
        searchParams.get("from") === "today"
          ? "Wróć do planu na dziś"
          : undefined
      }
      onClose={
        searchParams.get("from") === "today"
          ? () => navigate("/")
          : navigateQuestions
      }
    />
  );
}
