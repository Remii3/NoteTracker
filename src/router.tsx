import { LegacyModuleRedirect } from "@/features/navigation/legacy-module-redirect";
import { NavigationPrefetch } from "@/features/navigation/navigation-prefetch";
import { routeLoaders } from "@/features/navigation/route-loaders";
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
                lazy: routeLoaders.startPage,
                HydrateFallback: WorkspaceLoading,
              },
              {
                path: "welcome",
                lazy: routeLoaders.welcomePage,
                HydrateFallback: WorkspaceLoading,
              },
              {
                path: "modules",
                lazy: routeLoaders.modulesPage,
                HydrateFallback: WorkspaceLoading,
              },
              {
                path: "calendar",
                lazy: routeLoaders.examCalendarPage,
                HydrateFallback: WorkspaceLoading,
              },
              {
                path: "statistics",
                lazy: routeLoaders.statisticsPage,
                HydrateFallback: WorkspaceLoading,
              },
              {
                path: "settings",
                lazy: routeLoaders.settingsPage,
                HydrateFallback: WorkspaceLoading,
              },
              {
                path: "trash",
                lazy: routeLoaders.trashPage,
                HydrateFallback: WorkspaceLoading,
              },
            ],
          },
          {
            path: "/:legacyModuleSlug/*",
            element: <LegacyModuleRedirect />,
          },
          {
            lazy: routeLoaders.modulePage,
            HydrateFallback: WorkspaceLoading,
            children: [
              {
                path: "/c/:chapterId",
                lazy: routeLoaders.chapterPage,
                handle: { activeView: "notes" },
              },
              {
                path: "/t/:topicId",
                lazy: routeLoaders.chapterPage,
                handle: { activeView: "notes" },
              },
              {
                path: "/s/:sessionId",
                lazy: routeLoaders.studySessionPage,
                handle: { activeView: "questions" },
              },
              {
                path: "/m/:moduleSlug",
                children: [
                  { index: true, lazy: routeLoaders.chaptersPage },
                  {
                    path: "chapters/:chapterSlug/:topicSlug?",
                    lazy: routeLoaders.chapterPage,
                    handle: { activeView: "notes" },
                  },
                  {
                    path: "gallery",
                    lazy: routeLoaders.galleryPage,
                    handle: { activeView: "gallery" },
                  },
                  {
                    path: "statistics",
                    lazy: routeLoaders.moduleStatisticsPage,
                    handle: { activeView: "statistics" },
                  },
                  {
                    path: "exams/:examPlanId?",
                    lazy: routeLoaders.examPlansPage,
                    handle: { activeView: "exams", moduleView: "exams" },
                  },
                  {
                    path: "questions",
                    lazy: routeLoaders.questionsPage,
                    handle: { activeView: "questions" },
                    children: [
                      { index: true, element: null },
                      {
                        path: "history",
                        lazy: routeLoaders.questionHistoryPage,
                        handle: {
                          moduleView: "question-history",
                          activeView: "questions",
                        },
                      },
                    ],
                  },
                  {
                    path: "study/:studyMode/:sessionId",
                    lazy: routeLoaders.studySessionPage,
                    handle: { activeView: "questions" },
                  },
                ],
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
  return (
    <>
      <NavigationPrefetch />
      <RouterProvider router={router} />
    </>
  );
}

function WorkspaceLoading() {
  const location = useLocation();
  return <WorkspaceLoadingSkeleton pathname={location.pathname} />;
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
