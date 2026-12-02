import {
  ResourceRouteContext,
  useWorkspaceModuleId,
} from "@/features/navigation/resource-route";
import {
  modulePath,
  chapterPath,
  topicPath,
  sessionPath,
} from "@/features/navigation/paths";
import { useLocation } from "react-router";
import { useCallback, useEffect, useContext } from "react";
import { useBlocker, useMatches, useNavigate, useParams } from "react-router";

import type { Chapter } from "../types/model";
import type { ModuleRouteHandle } from "../types/workspace-types";

type Options = {
  chapters: Chapter[];
  isTopicDirty: (topicId: string) => boolean;
  isLoading?: boolean;
  loadFailed?: boolean;
  resolveChapterTopics: (chapterId: string) => Promise<unknown>;
  blockDirtyNavigation?: boolean;
  additionalNavigationBlocked?: boolean;
};

export function useWorkspaceRoute({
  chapters,
  isTopicDirty,
  isLoading = false,
  loadFailed = false,
  resolveChapterTopics,
  blockDirtyNavigation = true,
  additionalNavigationBlocked = false,
}: Options) {
  const matches = useMatches();
  const navigate = useNavigate();
  const resource = useContext(ResourceRouteContext);
  const moduleId = useWorkspaceModuleId();
  const {
    chapterId: routeChapterId,
    topicId: routeTopicId,
    studyMode: routeStudyMode,
  } = useParams();
  const location = useLocation();
  const basePath = modulePath(moduleId);
  const leafMatch = matches.at(-1);
  // Index routes can have no handle; inherit their parent's view metadata.
  const routeHandle = matches.reduce<Partial<ModuleRouteHandle>>(
    (inherited, match) => ({
      ...inherited,
      ...(match.handle as Partial<ModuleRouteHandle> | undefined),
    }),
    {},
  );
  const activeView = routeHandle?.activeView ?? "chapters";
  const chapterSlug =
    resource?.chapterId ??
    routeChapterId ??
    leafMatch?.params.chapterSlug ??
    "";
  const topicSlug = routeTopicId ?? leafMatch?.params.topicSlug ?? "";
  // Optimistic moves update the hierarchy before the route metadata is refreshed.
  // A topic's stable URL follows its ID, even while its parent changes.
  const chapter =
    (routeTopicId
      ? chapters.find((item) =>
          item.topics.some((topic) => topic.id === routeTopicId),
        )
      : undefined) ??
    chapters.find(
      (item) => item.slug === chapterSlug || item.id === chapterSlug,
    );
  const topic = chapter?.topics.find(
    (item) => item.slug === topicSlug || item.id === topicSlug,
  );
  const chapterId = chapter?.id ?? "";
  const topicId = topic?.id ?? "";
  const editorDirty = Boolean(topic && isTopicDirty(topic.id));
  const studyMode: "flashcards" | "test" | undefined =
    routeStudyMode === "test" || routeStudyMode === "flashcards"
      ? routeStudyMode
      : undefined;

  const navigateToChapter = useCallback(
    (nextChapterId: string, nextTopicId = "", replace = false) => {
      const nextChapter = chapters.find((item) => item.id === nextChapterId);
      if (!nextChapter) return;
      const path = nextTopicId
        ? topicPath(nextTopicId)
        : chapterPath(nextChapter.id);
      navigate(path, { replace });
    },
    [chapters, navigate],
  );
  const navigateHome = useCallback(
    () => navigate(basePath),
    [basePath, navigate],
  );
  const navigateChapters = useCallback(
    () => navigate(basePath),
    [basePath, navigate],
  );
  const navigateGallery = useCallback(
    () => navigate(`${basePath}/gallery`),
    [basePath, navigate],
  );
  const navigateQuestions = useCallback(
    () => navigate(`${basePath}/questions`),
    [basePath, navigate],
  );
  const navigateStatistics = useCallback(
    () => navigate(`${basePath}/statistics`),
    [basePath, navigate],
  );
  const navigateExams = useCallback(
    () => navigate(`${basePath}/exams`),
    [basePath, navigate],
  );
  const navigateQuestionHistory = useCallback(
    () => navigate(`${basePath}/questions/history`),
    [basePath, navigate],
  );
  const navigateStudySession = useCallback(
    (_mode: string, id: string) =>
      navigate(sessionPath(id), { state: { moduleId } }),
    [navigate, moduleId],
  );

  const navigationBlocker = useBlocker(
    ({ currentLocation, nextLocation }) =>
      additionalNavigationBlocked ||
      (blockDirtyNavigation &&
        editorDirty &&
        currentLocation.pathname !== nextLocation.pathname),
  );

  useEffect(() => {
    if (isLoading || loadFailed) return;
    if (activeView !== "notes") return;
    if (!chapter) {
      navigate(basePath, { replace: true });
      return;
    }
    if (chapter.topicsStatus === "idle") {
      void resolveChapterTopics(chapter.id);
      return;
    }
    if (chapter.topicsStatus !== "loaded") return;
    const destination = topic
      ? topicPath(topic.id)
      : topicSlug && chapter.topics[0]
        ? topicPath(chapter.topics[0].id)
        : chapterPath(chapter.id);
    // Canonicalize legacy hierarchy links once the resource has been loaded.
    if (location.pathname !== destination)
      navigate(
        { pathname: destination, search: location.search, hash: location.hash },
        { replace: true },
      );
  }, [
    activeView,
    location.pathname,
    location.search,
    location.hash,
    basePath,
    chapter,
    chapterSlug,
    isLoading,
    loadFailed,
    navigate,
    resolveChapterTopics,
    topic,
    topicSlug,
  ]);

  return {
    activeView,
    chapter,
    chapterId,
    editorDirty,
    navigateHome,
    navigateChapters,
    navigateGallery,
    navigateQuestions,
    navigateStatistics,
    navigateExams,
    navigateQuestionHistory,
    navigateStudySession,
    navigateToChapter,
    navigationBlocker,
    topic,
    topicId,
    isQuestionHistory: routeHandle?.moduleView === "question-history",
    showHeader: routeHandle?.showHeader ?? true,
    studyMode,
  };
}
