import type { QueryClient } from "@tanstack/react-query";
import { supabase } from "@/lib/supabase/client";
import { examKeys, notesKeys } from "@/lib/query-keys";
import { SupabaseModulesRepository } from "@/features/modules/data/supabase-modules-repository";
import {
  moduleListQueryOptions,
  moduleQueryOptions,
  moduleSlugQueryOptions,
} from "@/features/modules/data/module-query";
import { SupabaseNotesRepository } from "@/features/notes/data/supabase-notes-repository";
import { OfflineNotesRepository } from "@/features/notes/data/offline-notes-repository";
import { OfflineModuleService } from "@/features/notes/offline/offline-module-service";
import {
  notesSnapshotOptions,
  chapterReadOptions,
  topicReadOptions,
} from "@/features/notes/data/notes-read-query";
import { SupabaseTodayRepository } from "@/features/today/data/supabase-today-repository";
import { todayQueryOptions } from "@/features/today/data/today-query";
import { SupabaseExamPlansRepository } from "@/features/exam-plans/data/supabase-exam-plans-repository";
import { SupabaseStatisticsRepository } from "@/features/statistics/data/supabase-statistics-repository";
import { SupabaseQuestionsRepository } from "@/features/questions/data/supabase-questions-repository";
import {
  questionsListQueryOptions,
  unfinishedSessionsQueryOptions,
  questionAvailabilityQueryOptions,
} from "@/features/questions/data/question-query";
import {
  studyHistoryQueryOptions,
  studySessionQueryOptions,
} from "@/features/questions/data/study-query";
import { TrashRepository } from "@/features/trash/trash-repository";
import {
  calendarOptions,
  localDateKey,
  examListOptions,
  onboardingOptions,
  statisticsOptions,
  trashPageOptions,
} from "./page-query";
import { routeLoaders } from "./route-loaders";

const globalLoaders = {
  "": routeLoaders.startPage,
  welcome: routeLoaders.welcomePage,
  modules: routeLoaders.modulesPage,
  calendar: routeLoaders.examCalendarPage,
  statistics: routeLoaders.statisticsPage,
  trash: routeLoaders.trashPage,
};
const moduleLoaders = {
  "": routeLoaders.chaptersPage,
  chapters: routeLoaders.chapterPage,
  gallery: routeLoaders.galleryPage,
  statistics: routeLoaders.moduleStatisticsPage,
  exams: routeLoaders.examPlansPage,
  questions: routeLoaders.questionsPage,
  study: routeLoaders.studySessionPage,
};

// No auth flows, external URLs, downloads, hashes or mutations are prefetched.
export function navigationTarget(value: string, origin: string) {
  const url = new URL(value, origin);
  if (
    url.origin !== new URL(origin).origin ||
    !["http:", "https:"].includes(url.protocol) ||
    url.hash
  )
    return null;
  const segments = url.pathname
    .split("/")
    .filter(Boolean)
    .map(decodeURIComponent);
  if (
    ["login", "register", "reset-password", "update-password"].includes(
      segments[0],
    )
  )
    return null;
  if (segments.length > 1 && Object.hasOwn(globalLoaders, segments[0]))
    return null;
  return segments;
}

export async function prefetchPage(
  client: QueryClient,
  userId: string,
  segments: string[],
) {
  const [slug = "", view = "", chapterSlug, topicSlug] = segments;
  const timezone = Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
  const modules = new SupabaseModulesRepository(supabase, userId);
  const offline = new OfflineModuleService(
    userId,
    (id) => new SupabaseNotesRepository(supabase, userId, id),
  );
  const stats = new SupabaseStatisticsRepository(supabase, userId);
  const exams = new SupabaseExamPlansRepository(supabase, userId);
  const statistics = (moduleId: string | null) =>
    client.prefetchQuery(
      statisticsOptions(
        userId,
        { moduleId, range: 30, mode: "all", timezone },
        stats,
      ),
    );
  if (Object.hasOwn(globalLoaders, slug)) {
    const code = globalLoaders[slug as keyof typeof globalLoaders]();
    let data: Promise<unknown> = Promise.resolve();
    switch (slug) {
      case "":
        data = Promise.all([
          client.prefetchQuery(onboardingOptions(userId, modules)),
          client.prefetchQuery(
            todayQueryOptions(
              userId,
              timezone,
              new SupabaseTodayRepository(supabase, userId),
            ),
          ),
        ]);
        break;
      case "modules":
        data = client.prefetchInfiniteQuery(
          moduleListQueryOptions({
            userId,
            query: "",
            repository: modules,
            offlineService: offline,
          }),
        );
        break;
      case "calendar":
        data = client.prefetchQuery(
          calendarOptions(userId, localDateKey(), exams, true),
        );
        break;
      case "statistics":
        data = statistics(null);
        break;
      case "trash":
        data = client.prefetchQuery(
          trashPageOptions(null, new TrashRepository(supabase)),
        );
        break;
    }
    await Promise.all([code, data]);
    return;
  }
  if (!Object.hasOwn(moduleLoaders, view)) return;
  const code = Promise.all([
    routeLoaders.modulePage(),
    moduleLoaders[view as keyof typeof moduleLoaders](),
    ...(view === "chapters"
      ? [
          import("@/features/notes/hooks/use-rich-text-module").then(
            ({ loadRichTextModule }) => loadRichTextModule(),
          ),
        ]
      : []),
    ...(view === "questions" && chapterSlug === "history"
      ? [routeLoaders.questionHistoryPage()]
      : []),
  ]);
  const data = (async () => {
    const input = {
      userId,
      repository: modules,
      findOffline: (id: string) => offline.find(id),
    };
    const moduleId = await client.fetchQuery(
      moduleSlugQueryOptions({ ...input, moduleSlug: slug }, client),
    );
    if (!moduleId) return;
    await client.fetchQuery(moduleQueryOptions({ ...input, moduleId }));
    const key = notesKeys.snapshot(userId, moduleId);
    const repository = new OfflineNotesRepository(
      new SupabaseNotesRepository(supabase, userId, moduleId),
      moduleId,
      offline,
    );
    // Loaded topics and contents belong to the editable snapshot; never replace
    // it just to warm another destination's cache.
    const snapshot =
      client.getQueryData<
        import("@/features/notes/data/notes-read-query").NotesCacheSnapshot
      >(key) ??
      (await client.fetchQuery(notesSnapshotOptions(key, repository)));
    if (view === "chapters") {
      const chapter = snapshot.chapters.find(
        (item) => item.id === chapterSlug || item.slug === chapterSlug,
      );
      if (!chapter) return;
      const topics =
        chapter.topicsStatus === "loaded"
          ? chapter.topics
          : await client.fetchQuery(
              chapterReadOptions(key, repository, chapter.id),
            );
      const topic =
        topics.find(
          (item) => item.id === topicSlug || item.slug === topicSlug,
        ) ??
        (!topicSlug
          ? (topics.find(
              (item) => item.id === chapter.firstIncompleteTopicId,
            ) ?? topics[0])
          : undefined);
      if (topic && !topic.contentLoaded)
        await client.prefetchQuery(
          topicReadOptions(key, repository, chapter.id, topic.id),
        );
    } else if (view === "statistics") await statistics(moduleId);
    else if (view === "exams") {
      await client.prefetchQuery(examListOptions(moduleId, exams));
      if (chapterSlug)
        await client.prefetchQuery({
          queryKey: examKeys.detail(chapterSlug),
          queryFn: () => exams.get(chapterSlug),
          staleTime: 30_000,
        });
    } else if (view === "questions" || view === "study") {
      const questions = new SupabaseQuestionsRepository(
        supabase,
        userId,
        moduleId,
      );
      if (view === "study" && topicSlug)
        await client.prefetchQuery(
          studySessionQueryOptions(userId, moduleId, topicSlug, questions),
        );
      else
        await Promise.all([
          client.prefetchInfiniteQuery(
            questionsListQueryOptions(
              moduleId,
              {
                query: "",
                ratings: [],
                sort: "newest",
                chapterId: undefined,
                topicId: undefined,
              },
              questions,
            ),
          ),
          client.prefetchQuery(
            questionAvailabilityQueryOptions(moduleId, undefined, questions),
          ),
          chapterSlug === "history"
            ? client.prefetchQuery(
                studyHistoryQueryOptions(userId, moduleId, 1, questions),
              )
            : client.prefetchQuery(
                unfinishedSessionsQueryOptions(moduleId, 2, questions),
              ),
        ]);
    }
  })();
  await Promise.all([code, data]);
}
