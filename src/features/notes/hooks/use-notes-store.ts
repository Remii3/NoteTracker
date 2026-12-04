import { readChapterPage } from "../data/chapter-page";
import {
  notesSnapshotOptions,
  chapterReadOptions,
  topicReadOptions,
  type NotesCacheSnapshot,
} from "../data/notes-read-query";
import {
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
} from "react";
import { skipToken, useQuery, useQueryClient } from "@tanstack/react-query";

import { memoryNotesRepository } from "../data/memory-notes-repository";
import type { NotesRepository } from "../data/notes-repository";
import {
  addChaptersToCollection,
  addTopicsToChapter,
  deleteManagedItem,
  deleteManagedItems,
  renameManagedItem,
  saveTopicContent,
  toggleChapterTopics,
  updateTopic,
} from "../domain/chapter-operations";
import {
  materializeChapters,
  normalizeChapters,
  type NotesState,
} from "../model/notes-state";
import type {
  Chapter,
  LearningSummary,
  NoteContent,
  Topic,
  TopicNavigation,
} from "../types/model";
import type { ManagedItem } from "../types/workspace-types";
import type { ContentModuleImportDraft } from "@/features/modules/import/import-model";

type Options = {
  repository?: NotesRepository;
  initialChapters?: Chapter[];
  loadOnMount?: boolean;
  cacheKey?: readonly unknown[];
  onWrite?: (affectedChapters: Chapter[]) => void;
};

const CHAPTER_TOPICS_CACHE_LIMIT = 20;
type ChapterLoadOptions = { prefetch?: boolean };

function getErrorMessage(error: unknown, fallback: string) {
  return error instanceof Error && error.message ? error.message : fallback;
}

export function useNotesStore({
  repository = memoryNotesRepository,
  initialChapters = memoryNotesRepository.getSnapshot(),
  loadOnMount = false,
  cacheKey,
  onWrite,
}: Options = {}) {
  const queryClient = useQueryClient();
  const instanceId = useId();
  // Keep the snapshot observed while the workspace is mounted so GC starts
  // only after leaving it. Loading and optimistic edits remain in this store.
  const snapshot = useQuery<NotesCacheSnapshot>({
    queryKey: cacheKey ?? ["uncached-notes", instanceId],
    queryFn: skipToken,
  });
  const [cachedSnapshot] = useState(() =>
    cacheKey ? snapshot.data : undefined,
  );
  const initialState = useMemo(
    () => normalizeChapters(cachedSnapshot?.chapters ?? initialChapters),
    [cachedSnapshot, initialChapters],
  );
  const [state, setState] = useState<NotesState>(initialState);
  const stateRef = useRef(state);
  const cacheReadyRef = useRef(Boolean(cachedSnapshot));
  const operationLockRef = useRef(false);
  const chapterRequestsRef = useRef(new Map<string, Promise<Topic[] | null>>());
  const chapterCacheOrderRef = useRef(new Map<string, number>());
  const activeChapterIdRef = useRef<string | null>(null);
  const cacheSequenceRef = useRef(0);
  const searchRequestRef = useRef(0);
  const navigationRequestRef = useRef(0);
  const navigationTopicRef = useRef<string | null>(null);
  const [isLoading, setIsLoading] = useState(loadOnMount && !cachedSnapshot);
  const [searchResults, setSearchResults] = useState<Chapter[] | null>(null);
  const [isSearching, setIsSearching] = useState(false);
  const [learningSummary, setLearningSummary] =
    useState<LearningSummary | null>(cachedSnapshot?.learningSummary ?? null);
  const [topicNavigation, setTopicNavigation] =
    useState<TopicNavigation | null>(null);
  const [topicNavigationLoading, setTopicNavigationLoading] = useState(false);
  const [pendingOperations, setPendingOperations] = useState(0);
  const [loadFailed, setLoadFailed] = useState(false);
  const [contentErrors, setContentErrors] = useState<Record<string, string>>(
    {},
  );
  const contentRequests = useRef(new Map<string, Promise<boolean>>());
  const [error, setError] = useState<string | null>(null);
  const chapters = useMemo(() => materializeChapters(state), [state]);
  const clearError = useCallback(() => setError(null), []);

  const lastCachedState = useRef({ chapters, learningSummary });
  useEffect(() => {
    if (!cacheKey || !cacheReadyRef.current) return;
    if (
      lastCachedState.current.chapters === chapters &&
      lastCachedState.current.learningSummary === learningSummary
    )
      return;
    lastCachedState.current = { chapters, learningSummary };
    queryClient.setQueryData<NotesCacheSnapshot>(cacheKey, {
      chapters: chapters.map((chapter) =>
        chapter.topicsStatus === "loading" || chapter.topicsStatus === "error"
          ? { ...chapter, topicsStatus: "idle" }
          : chapter,
      ),
      learningSummary,
    });
  }, [cacheKey, chapters, learningSummary, queryClient]);

  const applyState = useCallback((next: NotesState) => {
    stateRef.current = next;
    setState(next);
  }, []);

  const applyChapters = useCallback(
    (next: Chapter[]) => applyState(normalizeChapters(next)),
    [applyState],
  );

  const mergeChapters = useCallback(
    (incoming: Chapter[]) => {
      const current = materializeChapters(stateRef.current);
      const byId = new Map(current.map((c) => [c.id, c]));
      for (const chapter of incoming) {
        const existing = byId.get(chapter.id);
        byId.set(
          chapter.id,
          existing?.topicsStatus === "loaded"
            ? { ...chapter, topics: existing.topics, topicsStatus: "loaded" }
            : chapter,
        );
      }
      applyChapters(
        [...byId.values()].sort(
          (a, b) => a.position - b.position || a.id.localeCompare(b.id),
        ),
      );
    },
    [applyChapters],
  );
  const ensureChapter = useCallback(
    async (id: string) => {
      if (stateRef.current.chapterIds.includes(id)) return;
      const page = await readChapterPage(repository, { chapterId: id });
      if (!page.items.length) throw new Error("Nie znaleziono rozdziału.");
      mergeChapters(page.items);
    },
    [repository, mergeChapters],
  );

  const refreshSummaries = useCallback(async () => {
    const [summaries, summary] = await Promise.all([
      (async () => {
        if (!repository.listChaptersPage) return repository.listChapters();
        const ids = stateRef.current.chapterIds;
        if (!ids.length) return (await readChapterPage(repository, {})).items;
        const results: Chapter[] = [];
        for (let offset = 0; offset < ids.length; offset += 100)
          results.push(
            ...(
              await readChapterPage(repository, {
                chapterIds: ids.slice(offset, offset + 100),
                limit: 100,
              })
            ).items,
          );
        return results.sort(
          (a, b) => a.position - b.position || a.id.localeCompare(b.id),
        );
      })(),
      repository.getLearningSummary(),
    ]);
    const currentById = new Map(
      materializeChapters(stateRef.current).map((chapter) => [
        chapter.id,
        chapter,
      ]),
    );
    applyChapters(
      summaries.map((chapter) => {
        const current = currentById.get(chapter.id);
        return current?.topicsStatus === "loaded"
          ? {
              ...chapter,
              topics: current.topics,
              topicsStatus: "loaded",
            }
          : chapter;
      }),
    );
    setLearningSummary(summary);
  }, [applyChapters, repository]);

  const refreshAfterWrite = useCallback(async () => {
    try {
      await refreshSummaries();
    } catch {
      setError(
        "Zmiana została zapisana, ale nie udało się odświeżyć podsumowania. Odśwież stronę.",
      );
    }
  }, [refreshSummaries]);

  const runOptimistic = useCallback(
    async (
      updater: (chapters: Chapter[]) => Chapter[],
      persist: (next: Chapter[]) => Promise<void>,
      errorMessage: string,
      refreshChapterData = false,
      onError?: (error: unknown) => void,
    ) => {
      if (operationLockRef.current) return false;
      operationLockRef.current = true;
      const previous = materializeChapters(stateRef.current);
      const next = updater(previous);
      applyChapters(next);
      setError(null);
      setPendingOperations((count) => count + 1);
      try {
        await persist(next);
        onWrite?.([...previous, ...next]);
        if (refreshChapterData) await refreshAfterWrite();
        return true;
      } catch (caughtError) {
        applyChapters(previous);
        setError(getErrorMessage(caughtError, errorMessage));
        onError?.(caughtError);
        return false;
      } finally {
        operationLockRef.current = false;
        setPendingOperations((count) => Math.max(0, count - 1));
      }
    },
    [applyChapters, refreshAfterWrite, onWrite],
  );

  const load = useCallback(
    async (force = true) => {
      setIsLoading(!cacheReadyRef.current);
      setLoadFailed(false);
      setError(null);
      try {
        if (force && cacheReadyRef.current) {
          await refreshSummaries();
          return true;
        }
        const { chapters: page, learningSummary: summary } = cacheKey
          ? await queryClient.fetchQuery({
              ...notesSnapshotOptions(cacheKey, repository),
              ...(force ? { staleTime: 0 } : {}),
            })
          : await Promise.all([
              readChapterPage(repository, {}).then((page) => page.items),
              repository.getLearningSummary(),
            ]).then(([chapters, learningSummary]) => ({
              chapters,
              learningSummary,
            }));
        const currentById = new Map(
          materializeChapters(stateRef.current).map((chapter) => [
            chapter.id,
            chapter,
          ]),
        );
        applyChapters(
          page.map((chapter) => {
            const current = currentById.get(chapter.id);
            return current?.topicsStatus === "loaded"
              ? {
                  ...chapter,
                  topics: current.topics,
                  topicsStatus: "loaded",
                }
              : chapter;
          }),
        );
        setLearningSummary(summary);
        cacheReadyRef.current = true;
        return true;
      } catch (caughtError) {
        setError(
          getErrorMessage(
            caughtError,
            "Nie udało się pobrać danych aplikacji.",
          ),
        );
        setLoadFailed(!cacheReadyRef.current);
        return false;
      } finally {
        setIsLoading(false);
      }
    },
    [applyChapters, repository, cacheKey, queryClient, refreshSummaries],
  );

  const loadChapterTopics = useCallback(
    (chapterId: string, options: ChapterLoadOptions = {}) => {
      if (!options.prefetch) activeChapterIdRef.current = chapterId;
      chapterCacheOrderRef.current.delete(chapterId);
      chapterCacheOrderRef.current.set(chapterId, ++cacheSequenceRef.current);

      const chapter = materializeChapters(stateRef.current).find(
        (item) => item.id === chapterId,
      );
      if (!chapter) return Promise.resolve(null);
      if (chapter.topicsStatus === "loaded")
        return Promise.resolve(chapter.topics);
      const pending = chapterRequestsRef.current.get(chapterId);
      if (pending) return pending;

      applyChapters(
        materializeChapters(stateRef.current).map((item) =>
          item.id === chapterId ? { ...item, topicsStatus: "loading" } : item,
        ),
      );
      const request = (
        cacheKey
          ? queryClient.fetchQuery(
              chapterReadOptions(cacheKey, repository, chapterId),
            )
          : repository.listChapterTopics(chapterId)
      )
        .then((topics) => {
          const latest = materializeChapters(stateRef.current);
          const loadedChapterIds = latest
            .filter(
              (item) => item.id !== chapterId && item.topicsStatus === "loaded",
            )
            .map((item) => item.id);
          const excess = Math.max(
            0,
            loadedChapterIds.length + 1 - CHAPTER_TOPICS_CACHE_LIMIT,
          );
          const evictedIds = new Set(
            loadedChapterIds
              .filter((id) => id !== activeChapterIdRef.current)
              .sort(
                (first, second) =>
                  (chapterCacheOrderRef.current.get(first) ?? 0) -
                  (chapterCacheOrderRef.current.get(second) ?? 0),
              )
              .slice(0, excess),
          );
          for (const id of evictedIds) chapterCacheOrderRef.current.delete(id);
          applyChapters(
            latest.map((item) =>
              item.id === chapterId
                ? { ...item, topics, topicsStatus: "loaded" }
                : evictedIds.has(item.id)
                  ? { ...item, topics: [], topicsStatus: "idle" }
                  : item,
            ),
          );
          return topics;
        })
        .catch((caughtError) => {
          const latest = materializeChapters(stateRef.current);
          applyChapters(
            latest.map((item) =>
              item.id === chapterId ? { ...item, topicsStatus: "error" } : item,
            ),
          );
          setError(
            getErrorMessage(caughtError, "Nie udało się pobrać tematów."),
          );
          return null;
        })
        .finally(() => chapterRequestsRef.current.delete(chapterId));
      chapterRequestsRef.current.set(chapterId, request);
      return request;
    },
    [applyChapters, repository, cacheKey, queryClient],
  );

  const loadTopicNavigation = useCallback(
    async (topicId: string) => {
      const requestId = ++navigationRequestRef.current;
      navigationTopicRef.current = topicId;
      setTopicNavigationLoading(true);
      setTopicNavigation(null);
      try {
        const navigation = await repository.getTopicNavigation(topicId);
        if (requestId === navigationRequestRef.current)
          setTopicNavigation(navigation);
        return navigation;
      } catch (caughtError) {
        setError(
          getErrorMessage(caughtError, "Nie udało się pobrać nawigacji."),
        );
        return null;
      } finally {
        if (requestId === navigationRequestRef.current)
          setTopicNavigationLoading(false);
      }
    },
    [repository],
  );

  const loadTopicContent = useCallback(
    (chapterId: string, topicId: string): Promise<boolean> => {
      const pending = contentRequests.current.get(topicId);
      if (pending) return pending;
      const request = (async () => {
        const current = materializeChapters(stateRef.current);
        const currentTopic = current
          .find((chapter) => chapter.id === chapterId)
          ?.topics.find((topic) => topic.id === topicId);
        if (!currentTopic || currentTopic.contentLoaded) return true;
        setContentErrors((current) => {
          const next = { ...current };
          delete next[topicId];
          return next;
        });
        try {
          const content = await (cacheKey
            ? queryClient.fetchQuery(
                topicReadOptions(cacheKey, repository, chapterId, topicId),
              )
            : repository.getTopicContent(chapterId, topicId));
          const latest = materializeChapters(stateRef.current);
          applyChapters(
            updateTopic(latest, chapterId, topicId, (topic) => ({
              ...topic,
              content,
              contentLoaded: true,
            })),
          );
          return true;
        } catch (caughtError) {
          setContentErrors((current) => ({
            ...current,
            [topicId]: getErrorMessage(
              caughtError,
              "Nie udało się pobrać notatki.",
            ),
          }));
          return false;
        }
      })().finally(() => contentRequests.current.delete(topicId));
      contentRequests.current.set(topicId, request);
      return request;
    },
    [applyChapters, repository, cacheKey, queryClient],
  );

  const searchChapters = useCallback(
    async (query: string) => {
      const requestId = ++searchRequestRef.current;
      const phrase = query.trim();
      if (!phrase) {
        setSearchResults(null);
        setIsSearching(false);
        return;
      }
      setIsSearching(true);
      try {
        const results = await repository.searchChapters(phrase);
        if (requestId === searchRequestRef.current) setSearchResults(results);
      } catch (caughtError) {
        setError(
          getErrorMessage(caughtError, "Nie udało się wyszukać notatek."),
        );
      } finally {
        if (requestId === searchRequestRef.current) setIsSearching(false);
      }
    },
    [repository],
  );

  useEffect(() => {
    if (!loadOnMount) return;
    let cancelled = false;
    queueMicrotask(() => {
      if (!cancelled) void load(false);
    });
    return () => {
      cancelled = true;
    };
  }, [load, loadOnMount]);

  const previewChapters = useCallback(
    (updater: (chapters: Chapter[]) => Chapter[]) => {
      ++navigationRequestRef.current;
      setTopicNavigationLoading(true);
      setTopicNavigation(null);
      applyChapters(updater(materializeChapters(stateRef.current)));
    },
    [applyChapters],
  );

  const restoreChapters = useCallback(
    (snapshot: Chapter[]) => {
      applyChapters(snapshot);
      if (navigationTopicRef.current)
        void loadTopicNavigation(navigationTopicRef.current);
    },
    [applyChapters, loadTopicNavigation],
  );

  const commitDrag = useCallback(
    async (
      previous: Chapter[],
      next: Chapter[],
      activeType: "chapter" | "topic",
      activeId: string,
    ) => {
      if (operationLockRef.current) return false;
      operationLockRef.current = true;
      setError(null);
      setPendingOperations((count) => count + 1);
      try {
        if (activeType === "chapter") {
          const index = next.findIndex((c) => c.id === activeId);
          const before = index < previous.findIndex((c) => c.id === activeId);
          const anchor = before ? next[index + 1] : next[index - 1];
          if (repository.moveChapterRelative && anchor) {
            await repository.moveChapterRelative(activeId, anchor.id, before);
          } else
            await repository.reorderChapters(next.map((chapter) => chapter.id));
        } else {
          const source = previous.find((chapter) =>
            chapter.topics.some((topic) => topic.id === activeId),
          );
          const target = next.find((chapter) =>
            chapter.topics.some((topic) => topic.id === activeId),
          );
          if (!source || !target) throw new Error("Nie znaleziono tematu.");
          if (source.id === target.id) {
            await repository.reorderTopics(
              target.id,
              target.topics.map((topic) => topic.id),
            );
          } else {
            await repository.moveTopic(
              activeId,
              source.id,
              target.id,
              target.topics.find((topic) => topic.id === activeId)?.slug ?? "",
              next
                .find((chapter) => chapter.id === source.id)
                ?.topics.map((topic) => topic.id) ?? [],
              target.topics.map((topic) => topic.id),
            );
          }
        }
        onWrite?.([...previous, ...next]);
        await refreshAfterWrite();
        return true;
      } catch (caughtError) {
        applyChapters(previous);
        setError(
          getErrorMessage(
            caughtError,
            "Nie udało się zapisać nowej kolejności.",
          ),
        );
        return false;
      } finally {
        if (navigationTopicRef.current)
          await loadTopicNavigation(navigationTopicRef.current);
        operationLockRef.current = false;
        setPendingOperations((count) => Math.max(0, count - 1));
      }
    },
    [
      applyChapters,
      refreshAfterWrite,
      repository,
      onWrite,
      loadTopicNavigation,
    ],
  );

  const addChapterWithTopics = useCallback(
    (chapter: Chapter, topics: Topic[]) =>
      runOptimistic(
        (current) => addChaptersToCollection(current, [chapter]),
        () => repository.createChapterWithTopics(chapter, topics),
        "Nie udało się dodać rozdziału.",
        true,
      ),
    [repository, runOptimistic],
  );
  const addTopics = useCallback(
    (chapterId: string, topics: Topic[]) =>
      runOptimistic(
        (current) => addTopicsToChapter(current, chapterId, topics),
        () => repository.createTopics(chapterId, topics),
        "Nie udało się dodać tematów.",
        true,
      ),
    [repository, runOptimistic],
  );
  const removeItem = useCallback(
    (item: ManagedItem) =>
      runOptimistic(
        (current) => deleteManagedItem(current, item),
        () =>
          item.kind === "chapter"
            ? repository.deleteChapter(item.id)
            : repository.deleteTopic(item.chapterId, item.id),
        "Nie udało się usunąć elementu.",
        true,
      ),
    [repository, runOptimistic],
  );
  const removeItems = useCallback(
    (chapterIds: string[], topicIds: string[]) =>
      runOptimistic(
        (current) => deleteManagedItems(current, chapterIds, topicIds),
        () => repository.deleteItems(chapterIds, topicIds),
        "Nie udało się usunąć wybranych elementów.",
        true,
      ),
    [repository, runOptimistic],
  );
  const renameItem = useCallback(
    (item: ManagedItem, title: string) =>
      runOptimistic(
        (current) => renameManagedItem(current, item, title),
        () =>
          item.kind === "chapter"
            ? repository.updateChapter(item.id, { title })
            : repository.updateTopic(item.chapterId, item.id, { title }),
        "Nie udało się zmienić nazwy.",
      ),
    [repository, runOptimistic],
  );
  const saveContent = useCallback(
    (
      chapterId: string,
      topicId: string,
      content: NoteContent,
      expectedContent: NoteContent,
      onError?: (error: unknown) => void,
    ) =>
      runOptimistic(
        (current) => current,
        async () => {
          await repository.updateTopicContent(
            chapterId,
            topicId,
            content,
            expectedContent,
          );
          applyChapters(
            saveTopicContent(
              materializeChapters(stateRef.current),
              chapterId,
              topicId,
              content,
            ),
          );
        },
        "Nie udało się zapisać notatki.",
        false,
        onError,
      ),
    [applyChapters, repository, runOptimistic],
  );
  const replaceTopicContent = useCallback(
    (chapterId: string, topicId: string, content: NoteContent) =>
      applyChapters(
        saveTopicContent(
          materializeChapters(stateRef.current),
          chapterId,
          topicId,
          content,
        ),
      ),
    [applyChapters],
  );
  const toggleChapter = useCallback(
    (chapterId: string, completed: boolean) =>
      runOptimistic(
        (current) => toggleChapterTopics(current, chapterId, completed),
        () => repository.setChapterCompleted(chapterId, completed),
        "Nie udało się zmienić statusu rozdziału.",
        true,
      ),
    [repository, runOptimistic],
  );
  const toggleTopic = useCallback(
    (chapterId: string, topicId: string, completed: boolean) =>
      runOptimistic(
        (current) =>
          updateTopic(current, chapterId, topicId, (topic) => ({
            ...topic,
            completed,
          })),
        () => repository.updateTopic(chapterId, topicId, { completed }),
        "Nie udało się zmienić statusu tematu.",
        true,
      ),
    [repository, runOptimistic],
  );
  const importDocx = useCallback(
    async (draft: ContentModuleImportDraft) => {
      setError(null);
      setPendingOperations((count) => count + 1);
      try {
        const imported = await repository.importDocx(draft);
        onWrite?.(materializeChapters(stateRef.current));
        await refreshSummaries();
        return imported;
      } catch (caughtError) {
        setError(
          getErrorMessage(caughtError, "Nie udało się zaimportować dokumentu."),
        );
        throw caughtError;
      } finally {
        setPendingOperations((count) => Math.max(0, count - 1));
      }
    },
    [refreshSummaries, repository, onWrite],
  );

  return {
    mergeChapters,
    ensureChapter,
    addChapterWithTopics,
    addTopics,
    chapters,
    clearError,
    commitDrag,
    error,
    isLoading,
    loadFailed,
    contentErrors,
    isSearching,
    isSaving: pendingOperations > 0,
    importDocx,
    load,
    loadChapterTopics,
    loadTopicNavigation,
    loadTopicContent,
    searchChapters,
    searchResults,
    learningSummary,
    topicNavigation,
    topicNavigationLoading,
    previewChapters,
    removeItem,
    removeItems,
    renameItem,
    restoreChapters,
    replaceTopicContent,
    saveContent,
    toggleChapter,
    toggleTopic,
  };
}
