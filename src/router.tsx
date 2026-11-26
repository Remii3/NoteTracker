import { AuthPage } from "@/pages/auth/auth-page";
import { PasswordRecoveryPage } from "@/pages/auth/password-recovery-page";
import { useAuth } from "@/features/auth";
import {
  Navigate,
  Outlet,
  RouterProvider,
  createBrowserRouter,
  useLocation,
  useNavigate,
} from "react-router";
import type { AuthMode } from "@/pages/auth/auth-page";

import { AppLoading } from "@/components/app-loading";
import { AppLayoutHost } from "@/layout/app-layout";
import { WorkspaceLoadingSkeleton } from "@/features/notes/components/workspace-loading-skeleton";
import { GlobalWorkspace } from "@/pages/global-workspace";

const router = createBrowserRouter([
  {
    path: "/login",
    element: <PublicAuthRoute mode="sign-in" />,
  },
  {
    path: "/register",
    element: <PublicAuthRoute mode="sign-up" />,
  },
  {
    path: "/reset-password",
    element: <PublicAuthRoute mode="reset" />,
  },
  {
    path: "/update-password",
    element: <PasswordRecoveryRoute />,
  },
  {
    element: <RequireAuthentication />,
    children: [
      {
        element: <AppLayoutHost />,
        children: [
          {
            element: <GlobalWorkspace />,
            children: [
              {
                index: true,
                lazy: () =>
                  import("@/pages/onboarding/start-page").then(
                    ({ StartPage }) => ({
                      Component: StartPage,
                    }),
                  ),
                HydrateFallback: WorkspaceLoading,
              },
              {
                path: "welcome",
                lazy: () =>
                  import("@/pages/onboarding/welcome-page").then(
                    ({ WelcomePage }) => ({ Component: WelcomePage }),
                  ),
                HydrateFallback: WorkspaceLoading,
              },
              {
                path: "modules",
                lazy: () =>
                  import("@/pages/modules/modules-page").then(
                    ({ ModulesPage }) => ({ Component: ModulesPage }),
                  ),
                HydrateFallback: WorkspaceLoading,
              },
              {
                path: "calendar",
                lazy: () =>
                  import("@/pages/exam-plans/exam-calendar-page").then(
                    ({ ExamCalendarPage }) => ({ Component: ExamCalendarPage }),
                  ),
                HydrateFallback: WorkspaceLoading,
              },
              {
                path: "statistics",
                lazy: () =>
                  import("@/pages/statistics/statistics-page").then(
                    ({ StatisticsPage }) => ({ Component: StatisticsPage }),
                  ),
                HydrateFallback: WorkspaceLoading,
              },
              {
                path: "trash",
                lazy: () =>
                  import("@/pages/trash/trash-page").then(({ TrashPage }) => ({
                    Component: TrashPage,
                  })),
                HydrateFallback: WorkspaceLoading,
              },
            ],
          },
          {
            path: "/:moduleSlug",
            lazy: () =>
              import("@/pages/module/module-page").then(({ ModulePage }) => ({
                Component: ModulePage,
              })),
            HydrateFallback: WorkspaceLoading,
            children: [
              {
                index: true,
                lazy: () =>
                  import("@/pages/module/chapters-page").then(
                    ({ ChaptersPage }) => ({ Component: ChaptersPage }),
                  ),
              },
              {
                path: "chapters/:chapterSlug/:topicSlug?",
                lazy: () =>
                  import("@/pages/module/chapter-page").then(
                    ({ ChapterPage }) => ({
                      Component: ChapterPage,
                    }),
                  ),
                handle: { activeView: "notes" },
              },
              {
                path: "gallery",
                lazy: () =>
                  import("@/pages/module/gallery-page").then(
                    ({ GalleryPage }) => ({
                      Component: GalleryPage,
                    }),
                  ),
                handle: { activeView: "gallery" },
              },
              {
                path: "statistics",
                lazy: () =>
                  import("@/pages/module/module-statistics-page").then(
                    ({ ModuleStatisticsPage }) => ({
                      Component: ModuleStatisticsPage,
                    }),
                  ),
                handle: { activeView: "statistics" },
              },
              {
                path: "exams/:examPlanId?",
                lazy: () =>
                  import("@/pages/exam-plans/exam-plans-page").then(
                    ({ ExamPlansPage }) => ({ Component: ExamPlansPage }),
                  ),
                handle: { activeView: "exams", moduleView: "exams" },
              },
              {
                path: "questions",
                lazy: () =>
                  import("@/pages/module/questions-page").then(
                    ({ QuestionsPage }) => ({ Component: QuestionsPage }),
                  ),
                handle: { activeView: "questions" },
                children: [
                  { index: true, element: null },
                  {
                    path: "history",
                    lazy: () =>
                      import("@/pages/module/question-history-page").then(
                        ({ QuestionHistoryPage }) => ({
                          Component: QuestionHistoryPage,
                        }),
                      ),
                    handle: {
                      moduleView: "question-history",
                      activeView: "questions",
                    },
                  },
                ],
              },
              {
                path: "study/:studyMode/:sessionId",
                lazy: () =>
                  import("@/pages/module/study-session-page").then(
                    ({ StudySessionPage }) => ({ Component: StudySessionPage }),
                  ),
                handle: { activeView: "questions" },
              },
            ],
          },
        ],
      },
    ],
  },
  { path: "*", element: <Navigate to="/" replace /> },
]);

export function AuthenticatedApp() {
  return <RouterProvider router={router} />;
}

function WorkspaceLoading() {
  return <WorkspaceLoadingSkeleton />;
}

function PublicAuthRoute({ mode }: { mode: AuthMode }) {
  const { isLoading, user } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();

  if (isLoading) return <AppLoading />;
  if (user) return <Navigate to={getReturnPath(location.state)} replace />;

  return (
    <AuthPage
      key={mode}
      initialMode={mode}
      onModeChange={(nextMode) => navigate(getAuthPath(nextMode))}
    />
  );
}

function PasswordRecoveryRoute() {
  const { isLoading, isPasswordRecovery } = useAuth();
  if (isLoading) return <AppLoading />;
  if (!isPasswordRecovery) return <Navigate to="/login" replace />;
  return <PasswordRecoveryPage />;
}

function RequireAuthentication() {
  const { isLoading, user } = useAuth();
  const location = useLocation();
  if (isLoading) return <AppLoading />;
  if (!user) return <Navigate to="/login" state={{ from: location }} replace />;
  return <Outlet />;
}

function getAuthPath(mode: AuthMode) {
  if (mode === "sign-up") return "/register";
  if (mode === "reset") return "/reset-password";
  return "/login";
}

function getReturnPath(state: unknown) {
  if (!state || typeof state !== "object" || !("from" in state)) return "/";
  const from = state.from;
  if (!from || typeof from !== "object" || !("pathname" in from)) return "/";
  const pathname = typeof from.pathname === "string" ? from.pathname : "/";
  const search =
    "search" in from && typeof from.search === "string" ? from.search : "";
  const hash = "hash" in from && typeof from.hash === "string" ? from.hash : "";
  return `${pathname}${search}${hash}`;
}
