import { resourceRouteKey } from "@/features/navigation/resource-route";
import { useExpandedChapterTopics } from "../hooks/use-expanded-chapter-topics";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { notesKeys } from "@/lib/query-keys";
import { Outlet, useNavigate, useLocation, useParams } from "react-router";
import { LoadError } from "@/components/load-error";
import {
  WorkspaceLoadingSkeleton,
  WorkspaceActionsSkeleton,
} from "./workspace-loading-skeleton";
import { toast } from "@/components/ui/toast-manager";
import { AccountMenu, useUser } from "@/features/auth";
import { invalidateNotesQueries } from "../data/notes-query";
import { AppLayout } from "@/layout/app-layout";
import { useWorkspaceActions } from "../hooks/use-workspace-actions";
import { useNoteDrafts } from "../hooks/use-note-drafts";
import { useNoteSync } from "../hooks/use-note-sync";
import { useNotesStore } from "../hooks/use-notes-store";
import { useRichTextModule } from "../hooks/use-rich-text-module";
import { useWorkspaceDnd } from "../hooks/use-workspace-dnd";
import { useWorkspaceRoute } from "../hooks/use-workspace-route";
import { useWorkspaceUiState } from "../hooks/use-workspace-ui-state";
import { selectVisibleChapters } from "../lib/chapter-selectors";
import type { Chapter } from "../types/model";
import type { NotesRepository } from "../data/notes-repository";
import type { TopicImagesService } from "../data/topic-images-service";
import type { QuestionsRepository } from "@/features/questions/data/questions-repository";
import type { QuestionGenerationService } from "@/features/questions/data/question-generation-service";
import type { SummaryGenerationService } from "@/features/summaries/data/summary-generation-service";
import type { ModulesRepository } from "@/features/modules/data/modules-repository";
import type { StatisticsRepository } from "@/features/statistics/data/statistics-repository";
import { ModuleContext, type ModuleContextValue } from "./module-context";
import {
  WorkspaceDialogs,
  type WorkspaceDialogsProps,
} from "./workspace-dialogs";
import { WorkspaceHeader } from "./workspace-header";
import { WorkspaceSidebar } from "./workspace-sidebar";
import { usePwa } from "@/features/pwa";
type Props = {
  moduleId: string;
  draftScope?: string;
  repository?: NotesRepository;
  imagesService?: TopicImagesService;
  questionsRepository?: QuestionsRepository;
  questionGenerationService?: QuestionGenerationService;
  summaryGenerationService?: SummaryGenerationService;
  modulesRepository?: ModulesRepository;
  statisticsRepository?: StatisticsRepository;
  statisticsCacheScope?: string;
  initialChapters?: Chapter[];
  loadOnMount?: boolean;
  userName?: string;
  userEmail?: string;
  moduleName?: string;
  moduleNameLoading?: boolean;
  onOpenModules?: () => void;
  onModuleProgressChange?: (progress: {
    completedTopicsCount: number;
    topicsCount: number;
  }) => void;
};

export function ModuleWorkspace({
  moduleId,
  draftScope,
  repository,
  imagesService,
  questionsRepository,
  questionGenerationService,
  summaryGenerationService,
  modulesRepository,
  statisticsRepository,
  statisticsCacheScope,
  initialChapters,
  loadOnMount,
  userName,
  userEmail,
  moduleName,
  onOpenModules,
  onModuleProgressChange,
}: Props) {
  const appNavigate = useNavigate();
  const { pathname } = useLocation();
  const { topicId: requestedTopicId, topicSlug: legacyTopicSlug } = useParams();
  const isTopicRoute = Boolean(requestedTopicId || legacyTopicSlug);
  const queryClient = useQueryClient();
  const [descriptionNavigationBlocked, setDescriptionNavigationBlocked] =
    useState(false);
  const user = useUser();
  const onNotesWrite = useCallback(
    (affectedChapters: Chapter[]) => {
      void invalidateNotesQueries(queryClient, {
        userId: user.id,
        moduleId,
        chapters: affectedChapters,
      });
    },
    [queryClient, user.id, moduleId],
  );
  const { isOnline } = usePwa();
  const [isSearchPending, setIsSearchPending] = useState(false);
  const [bulkDeleteOpen, setBulkDeleteOpen] = useState(false);
  const [dismissedSyncConflictId, setDismissedSyncConflictId] = useState<
    string | null
  >(null);
  const [movedChapter, setMovedChapter] = useState<Chapter | null>(null);
  const notesCacheKey = useMemo(
    () => notesKeys.snapshot(user.id, moduleId),
    [user.id, moduleId],
  );
  const notesStore = useNotesStore({
    onWrite: onNotesWrite,
    repository,
    initialChapters,
    loadOnMount,
    cacheKey: notesCacheKey,
  });
  const loadNotes = notesStore.load;
  const notesLoadFailed = notesStore.loadFailed;
  const {
    chapters,
    clearError: clearNotesError,
    error: notesError,
  } = notesStore;
  const moduleProgress = useMemo(
    () => ({
      completedTopicsCount: chapters.reduce(
        (sum, chapter) => sum + chapter.completedTopicsCount,
        0,
      ),
      topicsCount: chapters.reduce(
        (sum, chapter) => sum + chapter.topicsCount,
        0,
      ),
    }),
    [chapters],
  );
  useEffect(() => {
    if (!notesStore.isLoading && !notesStore.loadFailed)
      onModuleProgressChange?.(moduleProgress);
  }, [
    moduleProgress,
    notesStore.isLoading,
    notesStore.loadFailed,
    onModuleProgressChange,
  ]);
  const {
    loadChapterTopics,
    importDocx,
    loadTopicContent,
    loadTopicNavigation,
    searchChapters,
    searchResults,
  } = notesStore;
  const {
    acknowledgeSave,
    clearDraft,
    flushDrafts,
    getBaseContent: getDraftBase,
    getPendingDrafts,
    storageError,
    getContent: getDraftContent,
    reconcileDraft,
    hasDirtyDrafts,
    pendingDraftCount,
    isReady: draftsReady,
    isTopicDirty,
    updateDraft,
  } = useNoteDrafts(draftScope);
  const {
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
    isQuestionHistory,
    showHeader,
    studyMode,
  } = useWorkspaceRoute({
    chapters,
    isTopicDirty,
    isLoading: notesStore.isLoading,
    loadFailed: notesStore.loadFailed,
    resolveChapterTopics: loadChapterTopics,
    blockDirtyNavigation: isOnline,
    additionalNavigationBlocked: descriptionNavigationBlocked,
  });

  useEffect(() => {
    for (const chapter of chapters) {
      queryClient.setQueryData(resourceRouteKey(user.id, "c", chapter.id), {
        moduleId,
        chapterId: chapter.id,
      });
      for (const topic of chapter.topics)
        queryClient.setQueryData(resourceRouteKey(user.id, "t", topic.id), {
          moduleId,
          chapterId: chapter.id,
          topicId: topic.id,
        });
    }
  }, [chapters, moduleId, queryClient, user.id]);

  const noteSync = useNoteSync({
    scope: draftScope,
    repository,
    chapters,
    draftsReady,
    isOnline,
    getPendingDrafts,
    acknowledgeSave,
    clearDraft,
    clearStoreError: notesStore.clearError,
    replaceTopicContent: notesStore.replaceTopicContent,
    saveContent: notesStore.saveContent,
  });
  const currentSyncConflict = noteSync.conflicts[0];
  const syncConflictOpen = Boolean(
    currentSyncConflict &&
    currentSyncConflict.topicId !== dismissedSyncConflictId,
  );
  const { richTextModule, preloadRichTextEditor } = useRichTextModule(
    activeView === "notes" && Boolean(topicId),
  );
  const {
    addDialogOpen,
    closeEditingUi,
    deleteItem,
    expandChapter,
    expandedChapters,
    isEditing,
    previewPending,
    renameItem,
    search,
    setAddDialogOpen,
    setDeleteItem,
    setIsEditing,
    setPreviewPending,
    setRenameItem,
    setSearch,
    setSidebarError,
    setSortMode,
    sidebarError,
    sortMode,
    toggleExpanded,
  } = useWorkspaceUiState({
    firstChapterId: chapters[0]?.id,
    initialChapterId: chapterId,
  });
  useExpandedChapterTopics(chapters, expandedChapters, loadChapterTopics);
  const showsRichTextEditor = activeView === "notes" && Boolean(topicId);
  const {
    sensors,
    handleDragCancel: handleSidebarDragCancel,
    handleDragEnd: handleSidebarDragEnd,
    handleDragOver: handleSidebarDragOver,
    handleDragStart: handleSidebarDragStart,
  } = useWorkspaceDnd({
    chapters,
    isSaving: notesStore.isSaving,
    sortMode,
    previewChapters: notesStore.previewChapters,
    restoreChapters: notesStore.restoreChapters,
    commitDrag: notesStore.commitDrag,
    expandChapter,
    setError: setSidebarError,
    loadChapterTopics,
  });
  const {
    addChapter,
    addTopics,
    deleteItem: deleteManagedItem,
    deleteItems: deleteManagedItems,
    renameItem: renameManagedItem,
    saveContent,
    toggleChapter,
    toggleTopic,
  } = useWorkspaceActions({
    chapters,
    chapterId,
    topicId,
    topic,
    isSaving: notesStore.isSaving,
    editorDirty,
    commands: notesStore,
    expandChapter,
    clearDraft,
    acknowledgeSave,
    getDraftContent,
    getDraftBase,
    onContentSaveError: noteSync.handleSaveFailure,
    onContentSaved: noteSync.recordSuccessfulSync,
    navigateToChapter,
    navigateHome,
  });
  useEffect(() => {
    if (!hasDirtyDrafts) return;
    const warnBeforeUnload = (event: BeforeUnloadEvent) => {
      flushDrafts();
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", warnBeforeUnload);
    return () => window.removeEventListener("beforeunload", warnBeforeUnload);
  }, [flushDrafts, hasDirtyDrafts]);

  useEffect(() => {
    if (!notesError) return;
    toast.add({
      data: { type: "error" },
      description: notesError,
    });
    clearNotesError();
  }, [clearNotesError, notesError]);

  useEffect(() => {
    if (!notesLoadFailed) return;
    const retryWhenOnline = () => void loadNotes();
    window.addEventListener("online", retryWhenOnline, { once: true });
    return () => window.removeEventListener("online", retryWhenOnline);
  }, [loadNotes, notesLoadFailed]);

  function changeSearch(value: string) {
    setSearch(value);
    setIsSearchPending(Boolean(value.trim()));
  }

  useEffect(() => {
    if (!search.trim()) {
      void searchChapters("");
      return;
    }
    let cancelled = false;
    const timeout = window.setTimeout(() => {
      void searchChapters(search).finally(() => {
        if (!cancelled) setIsSearchPending(false);
      });
    }, 250);
    return () => {
      cancelled = true;
      window.clearTimeout(timeout);
    };
  }, [search, searchChapters]);
  const visibleChapters = useMemo(
    () =>
      selectVisibleChapters(
        search.trim() ? (searchResults ?? []) : chapters,
        search,
        sortMode,
      ),
    [chapters, search, searchResults, sortMode],
  );
  const orderedChapters = useMemo(
    () => selectVisibleChapters(chapters, "", sortMode),
    [chapters, sortMode],
  );

  function selectChapter(item: Chapter) {
    navigateToChapter(item.id);
    expandChapter(item.id);
  }

  function requestTopicSelection(nextChapterId: string, nextTopicId: string) {
    if (nextChapterId === chapterId && nextTopicId === topicId) return;
    navigateToChapter(nextChapterId, nextTopicId);
  }

  function discardDraftAndContinueNavigation() {
    if (topic) clearDraft(topic.id);
    if (navigationBlocker.state === "blocked") navigationBlocker.proceed();
  }

  async function saveDraftAndContinueNavigation() {
    const saved = await saveContent();
    if (saved && navigationBlocker.state === "blocked") {
      navigationBlocker.proceed();
    }
    return saved;
  }

  function discardDraftAndOpenPreview() {
    if (topic) clearDraft(topic.id);
    setPreviewPending(false);
    setIsEditing(false);
  }

  function openChapters() {
    if (activeView === "chapters") return;
    navigateChapters();
  }

  function openQuestions() {
    navigateQuestions();
  }

  function openGallery() {
    if (activeView === "gallery") return;
    navigateGallery();
  }

  function openStatistics() {
    if (activeView === "statistics") return;
    navigateStatistics();
  }

  function openExams() {
    if (activeView === "exams") return;
    navigateExams();
  }

  async function openChapter(nextChapterId: string, nextTopicId: string) {
    navigateToChapter(nextChapterId, nextTopicId);
    expandChapter(nextChapterId);
  }

  function changeEditingMode(nextIsEditing: boolean) {
    if (!nextIsEditing && editorDirty) {
      setPreviewPending(true);
      return;
    }
    if (!nextIsEditing) setBulkDeleteOpen(false);
    setIsEditing(nextIsEditing);
    closeEditingUi();
  }

  const contextValue: ModuleContextValue = {
    descriptionNavigationBlocker: navigationBlocker,
    setDescriptionNavigationBlocked,
    moduleId,
    chapters,
    orderedChapters,
    learningSummary: notesStore.learningSummary,
    userName,
    moduleName,
    sortMode,
    imagesService,
    questionsRepository,
    questionGenerationService,
    summaryGenerationService,
    statisticsRepository,
    statisticsCacheScope,
    loadChapterTopics,
    refreshNotes: async () => {
      await notesStore.load();
    },
    importDocx,
    openChapter,
    openChapters,
    navigateHome,
    navigateQuestions,
    navigateQuestionHistory,
    navigateStudySession,
    chapterWorkspaceProps: {
      chapter,
      topic,
      chapterId,
      chapters: orderedChapters,
      contentErrors: notesStore.contentErrors,
      editorDirty,
      imagesService,
      isEditing,
      isSaving: notesStore.isSaving,
      questionsRepository,
      richTextModule,
      storageError,
      topicNavigation: notesStore.topicNavigation,
      topicNavigationLoading: notesStore.topicNavigationLoading,
      expandChapter,
      getDraftContent,
      loadChapterTopics,
      loadTopicContent,
      loadTopicNavigation,
      navigateHome,
      navigateToChapter,
      onAddContent: () => setAddDialogOpen(true),
      onContinueEditing: () => changeEditingMode(true),
      onSaveContent: saveContent,
      onToggleTopic: toggleTopic,
      reconcileDraft,
      updateDraft,
    },
  };

  const sidebar = {
    chapters,
    visibleChapters,
    expandedChapters,
    chapterId,
    topicId,
    isChapters: activeView === "chapters",
    isGallery: activeView === "gallery",
    isQuestions: activeView === "questions",
    isStatistics: activeView === "statistics",
    isExams: activeView === "exams",
    isEditing: true,
    search,
    sortMode,
    error: sidebarError,
    sensors,
    onSearchChange: changeSearch,
    onSortModeChange: setSortMode,
    onOpenChapters: openChapters,
    onOpenGallery: openGallery,
    onOpenQuestions: openQuestions,
    onOpenStatistics: openStatistics,
    onOpenExams: openExams,
    onOpenAddDialog: () => setAddDialogOpen(true),
    onOpenBulkDelete: () => setBulkDeleteOpen(true),
    onSelectChapter: selectChapter,
    onSelectTopic: requestTopicSelection,
    onToggleExpanded: (nextChapterId: string, open: boolean) => {
      toggleExpanded(nextChapterId, open);
      if (open) void loadChapterTopics(nextChapterId, { prefetch: true });
    },
    onToggleChapter: toggleChapter,
    onToggleTopic: toggleTopic,
    onRenameItem: setRenameItem,
    onDeleteItem: setDeleteItem,
    onMoveChapter: modulesRepository ? setMovedChapter : undefined,
    onDragStart: handleSidebarDragStart,
    onDragOver: handleSidebarDragOver,
    onDragCancel: handleSidebarDragCancel,
    onDragEnd: handleSidebarDragEnd,
    isLoading: notesStore.isLoading,
    isSearching: isSearchPending || notesStore.isSearching,
  };

  const header = !showHeader
    ? null
    : {
        moduleName,
        isChapters: activeView === "chapters",
        isGallery: activeView === "gallery",
        isQuestions: activeView === "questions",
        isStatistics: activeView === "statistics",
        isQuestionHistory,
        studyMode,
        chapterTitle: chapter?.title,
        topicTitle: topic?.title,
        showEditingMode: showsRichTextEditor,
        isEditing,
        isSaving: notesStore.isSaving,
        hasUnsavedChanges: editorDirty,
        onChangeEditingMode: changeEditingMode,
        onPreloadEditor: preloadRichTextEditor,
        syncStatus: {
          isOnline,
          pendingCount: pendingDraftCount,
          conflictCount: noteSync.conflicts.length,
          isSyncing: noteSync.isSyncing,
          error: noteSync.error,
          lastSyncedAt: noteSync.lastSyncedAt,
          onRetry: () => void noteSync.retry(),
          onOpenConflicts: () => setDismissedSyncConflictId(null),
        },
      };

  const dialogs: WorkspaceDialogsProps = {
    add: addDialogOpen
      ? {
          open: true,
          chapters: orderedChapters,
          initialChapterId: chapterId || undefined,
          onOpenChange: setAddDialogOpen,
          onAddChapter: addChapter,
          onAddTopics: addTopics,
        }
      : null,
    rename: renameItem
      ? {
          item: renameItem,
          onClose: () => setRenameItem(null),
          onRename: (title: string) => renameManagedItem(renameItem, title),
        }
      : null,
    deleteItem: deleteItem
      ? {
          item: deleteItem,
          onClose: () => setDeleteItem(null),
          onDelete: () => deleteManagedItem(deleteItem),
        }
      : null,
    bulkDelete: bulkDeleteOpen
      ? {
          chapters: orderedChapters,
          onClose: () => setBulkDeleteOpen(false),
          onLoadTopics: loadChapterTopics,
          onDelete: deleteManagedItems,
        }
      : null,
    navigation:
      navigationBlocker.state === "blocked" && !descriptionNavigationBlocked
        ? {
            onCancel: navigationBlocker.reset,
            onDiscard: discardDraftAndContinueNavigation,
            onSave: saveDraftAndContinueNavigation,
          }
        : null,
    preview: previewPending
      ? {
          description:
            "Przejście do trybu podglądu odrzuci niezapisane zmiany w treści tej notatki.",
          discardLabel: "Odrzuć i włącz podgląd",
          onCancel: () => setPreviewPending(false),
          onDiscard: discardDraftAndOpenPreview,
        }
      : null,
    moveChapter:
      movedChapter && modulesRepository
        ? {
            chapter: movedChapter,
            currentModuleId: moduleId,
            repository: modulesRepository,
            onClose: () => setMovedChapter(null),
            onMoved: async () => {
              navigateHome();
              await notesStore.load();
            },
          }
        : null,
    syncConflict:
      syncConflictOpen && currentSyncConflict
        ? {
            conflict: currentSyncConflict,
            conflictCount: noteSync.conflicts.length,
            isWorking: noteSync.isSyncing,
            error: noteSync.error,
            onClose: () =>
              setDismissedSyncConflictId(currentSyncConflict.topicId),
            onKeepLocal: noteSync.keepLocalVersion,
            onUseServer: noteSync.useServerVersion,
          }
        : null,
  };

  return (
    <ModuleContext.Provider value={contextValue}>
      <AppLayout
        accountMenu={(onOpenAccount) => (
          <AccountMenu
            userName={userName}
            userEmail={userEmail}
            onOpenAccount={onOpenAccount}
            onOpenGuide={() => appNavigate("/welcome")}
          />
        )}
        header={
          notesStore.isLoading ||
          (activeView === "notes" &&
            isTopicRoute &&
            !notesStore.loadFailed &&
            chapter &&
            chapter.topicsStatus !== "error" &&
            (!topic ||
              (topic.contentLoaded === false &&
                !notesStore.contentErrors[topic.id])) &&
            chapter?.topicsCount !== 0) ? (
            <WorkspaceActionsSkeleton pathname={pathname} />
          ) : header ? (
            <WorkspaceHeader {...header} />
          ) : undefined
        }
        onOpenHome={onOpenModules ?? navigateHome}
        overlay={<WorkspaceDialogs {...dialogs} />}
        sidebar={<WorkspaceSidebar {...sidebar} />}
      >
        {notesStore.isLoading ? (
          <WorkspaceLoadingSkeleton
            pathname={pathname}
            moduleName={moduleName}
          />
        ) : notesStore.loadFailed ? (
          <LoadError
            message="Nie udało się pobrać notatek."
            onRetry={() => void notesStore.load()}
            onBack={onOpenModules ?? navigateHome}
          />
        ) : (
          <Outlet />
        )}
      </AppLayout>
    </ModuleContext.Provider>
  );
}
