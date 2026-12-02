import { isResourceId, modulePath } from "@/features/navigation/paths";
import {
  ResourceRouteContext,
  resourceRouteOptions,
  type ResourceKind,
} from "@/features/navigation/resource-route";
import { aiKeys } from "@/lib/query-keys";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { getUserDisplayName, useAuth } from "@/features/auth";
import { supabase } from "@/lib/supabase/client";
import { R2TopicImagesService } from "@/features/notes/data/r2-topic-images-service";
import { SupabaseNotesRepository } from "@/features/notes/data/supabase-notes-repository";
import { SupabaseQuestionsRepository } from "@/features/questions/data/supabase-questions-repository";
import { OpenAiQuestionGenerationService } from "@/features/questions/data/openai-question-generation-service";
import { OpenAiSummaryGenerationService } from "@/features/summaries/data/openai-summary-generation-service";
import { useLocation, useNavigate, useParams } from "react-router";
import type { Module } from "@/features/modules/data/modules-repository";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  moduleKeys,
  moduleQueryOptions,
  moduleSlugQueryOptions,
} from "@/features/modules/data/module-query";
import { LoadError } from "@/components/load-error";
import { SupabaseModulesRepository } from "@/features/modules/data/supabase-modules-repository";
import { SupabaseStatisticsRepository } from "@/features/statistics/data/supabase-statistics-repository";
import { ModuleWorkspace } from "@/features/notes/components/module-workspace";
import { OfflineModuleService } from "@/features/notes/offline/offline-module-service";
import { OfflineNotesRepository } from "@/features/notes/data/offline-notes-repository";
import { OfflineTopicImagesService } from "@/features/notes/data/offline-topic-images-service";
import {
  useRecordModuleVisit,
  recentModulesKey,
} from "@/features/modules/hooks/use-recent-modules";
import { AppLayout } from "@/layout/app-layout";
import { AccountMenu } from "@/features/auth";
import {
  ModuleSidebarSkeleton,
  WorkspaceActionsSkeleton,
  WorkspaceLoadingSkeleton,
} from "@/features/notes/components/workspace-loading-skeleton";

export function ModulePage() {
  const { user } = useAuth();
  const userId = user?.id;
  const navigate = useNavigate();
  const location = useLocation();
  const {
    moduleSlug,
    chapterId: routeChapterId,
    topicId: routeTopicId,
    sessionId: routeSessionId,
  } = useParams();
  const kind: ResourceKind = routeTopicId ? "t" : routeChapterId ? "c" : "s";
  const resourceId =
    routeTopicId ??
    routeChapterId ??
    (!moduleSlug ? routeSessionId : undefined);
  const resource = useQuery({
    ...resourceRouteOptions(userId ?? "", kind, resourceId ?? ""),
    enabled: Boolean(userId && resourceId),
  });
  const navigationState = location.state as { moduleId?: unknown } | null;
  const routedModuleId = resourceId
    ? (resource.data?.moduleId ??
      (routeSessionId && typeof navigationState?.moduleId === "string"
        ? navigationState.moduleId
        : undefined))
    : moduleSlug && isResourceId(moduleSlug)
      ? moduleSlug
      : typeof navigationState?.moduleId === "string"
        ? navigationState.moduleId
        : undefined;
  const modulesRepository = useMemo(
    () => new SupabaseModulesRepository(supabase, userId ?? ""),
    [userId],
  );
  const imagesApiUrl = import.meta.env.VITE_R2_IMAGES_API_URL as
    string | undefined;
  const onlineImagesService = useMemo(
    () =>
      imagesApiUrl
        ? new R2TopicImagesService(supabase, imagesApiUrl.replace(/\/$/, ""))
        : undefined,
    [imagesApiUrl],
  );
  const offlineService = useMemo(
    () =>
      new OfflineModuleService(
        userId ?? "",
        (id) => new SupabaseNotesRepository(supabase, userId ?? "", id),
        onlineImagesService,
      ),
    [onlineImagesService, userId],
  );
  const statisticsRepository = useMemo(
    () => new SupabaseStatisticsRepository(supabase, userId ?? ""),
    [userId],
  );
  const queryClient = useQueryClient();
  const { mutate: recordVisit } = useRecordModuleVisit(userId ?? "");
  const lastVisited = useRef<string | null>(null);
  const queryInput = {
    userId: userId ?? "",
    repository: modulesRepository,
    findOffline: (identifier: string) => offlineService.find(identifier),
  };
  const resolvedModule = useQuery({
    ...moduleSlugQueryOptions(
      { ...queryInput, moduleSlug: moduleSlug ?? "" },
      queryClient,
    ),
    enabled: Boolean(userId && moduleSlug && !routedModuleId && !resourceId),
  });
  const resolvedId = routedModuleId ?? resolvedModule.data;
  const moduleResource = useQuery({
    ...moduleQueryOptions({ ...queryInput, moduleId: resolvedId ?? "" }),
    enabled: Boolean(userId && resolvedId),
  });
  const selectedModule = resolvedId ? moduleResource.data : undefined;
  const moduleId = selectedModule?.id;
  // Preserve slug resolution when child navigation no longer carries route state.
  useEffect(() => {
    if (!userId || !selectedModule || selectedModule.slug !== moduleSlug)
      return;
    queryClient.setQueryData(
      moduleKeys.resolve(userId, moduleSlug),
      selectedModule.id,
    );
  }, [moduleSlug, queryClient, selectedModule, userId]);

  const handleModuleProgressChange = useCallback(
    ({
      completedTopicsCount,
      topicsCount,
    }: {
      completedTopicsCount: number;
      topicsCount: number;
    }) => {
      if (!userId || !moduleId) return;
      queryClient.setQueryData<Module | null>(
        moduleKeys.detail(userId, moduleId),
        (module) =>
          module?.id === moduleId
            ? { ...module, completedTopicsCount, topicsCount }
            : module,
      );
      void queryClient.invalidateQueries({
        queryKey: moduleKeys.lists(userId),
      });
      void queryClient.invalidateQueries({
        queryKey: recentModulesKey(userId),
      });
    },
    [moduleId, queryClient, userId],
  );

  useEffect(() => {
    if (!moduleId || !userId) return;
    const visitKey = `${userId}:${moduleId}`;
    if (lastVisited.current === visitKey) return;
    lastVisited.current = visitKey;
    recordVisit(moduleId);
  }, [moduleId, recordVisit, userId]);

  useEffect(() => {
    if (!moduleSlug || !selectedModule || selectedModule.id === moduleSlug)
      return;
    navigate(
      {
        pathname: location.pathname.replace(
          /^\/m\/[^/]+/,
          modulePath(selectedModule.id),
        ),
        search: location.search,
        hash: location.hash,
      },
      { replace: true, state: { moduleId: selectedModule.id } },
    );
  }, [
    location.hash,
    location.pathname,
    location.search,
    moduleSlug,
    navigate,
    selectedModule,
  ]);

  const repository = useMemo(() => {
    const online = new SupabaseNotesRepository(
      supabase,
      userId ?? "",
      moduleId ?? "",
    );
    return new OfflineNotesRepository(online, moduleId ?? "", offlineService);
  }, [moduleId, offlineService, userId]);
  const imagesService = useMemo(
    () =>
      onlineImagesService && userId
        ? new OfflineTopicImagesService(
            onlineImagesService,
            userId,
            offlineService,
            moduleId ?? "",
          )
        : undefined,
    [moduleId, offlineService, onlineImagesService, userId],
  );
  const questionsRepository = useMemo(
    () =>
      new SupabaseQuestionsRepository(supabase, userId ?? "", moduleId ?? ""),
    [moduleId, userId],
  );
  const questionGeneratorApiUrl = (
    import.meta.env.VITE_QUESTION_GENERATOR_API_URL as string | undefined
  )?.trim();
  const [aiAvailable, setAiAvailable] = useState(false);
  const disableAi = useCallback((reason: string) => {
    setAiAvailable(false);
    console.warn(`[AI] Funkcje AI zostały wyłączone. ${reason}`);
  }, []);
  const configuredQuestionGenerationService = useMemo(
    () =>
      questionGeneratorApiUrl
        ? new OpenAiQuestionGenerationService(
            supabase,
            questionGeneratorApiUrl.replace(/\/$/, ""),
            disableAi,
          )
        : undefined,
    [disableAi, questionGeneratorApiUrl],
  );
  const configuredSummaryGenerationService = useMemo(
    () =>
      questionGeneratorApiUrl
        ? new OpenAiSummaryGenerationService(
            supabase,
            questionGeneratorApiUrl.replace(/\/$/, ""),
            disableAi,
          )
        : undefined,
    [disableAi, questionGeneratorApiUrl],
  );

  useEffect(() => {
    if (!configuredQuestionGenerationService) {
      console.warn(
        "[AI] Funkcje AI zostały wyłączone. Brak VITE_QUESTION_GENERATOR_API_URL.",
      );
      return;
    }
    let active = true;
    void queryClient
      .fetchQuery({
        queryKey: aiKeys.config,
        queryFn: () => configuredQuestionGenerationService.getConfig(),
      })
      .then((config) => {
        if (!active) return;
        if (config.available) setAiAvailable(true);
        else disableAi("Brak klucza lub modelu OpenAI w konfiguracji Workera.");
      })
      .catch((error: unknown) => {
        if (!active) return;
        disableAi(
          error instanceof Error
            ? error.message
            : "Nie udało się sprawdzić konfiguracji Workera.",
        );
      });
    return () => {
      active = false;
    };
  }, [configuredQuestionGenerationService, disableAi, queryClient]);

  const questionGenerationService = aiAvailable
    ? configuredQuestionGenerationService
    : undefined;
  const summaryGenerationService = aiAvailable
    ? configuredSummaryGenerationService
    : undefined;

  useEffect(() => {
    if (!moduleId || !navigator.onLine) return;
    const sync = () =>
      void offlineService.syncStored(moduleId).catch(() => undefined);
    sync();
    window.addEventListener("online", sync);
    return () => window.removeEventListener("online", sync);
  }, [moduleId, offlineService]);

  const resolving = resourceId
    ? !routedModuleId && resource.isPending
    : !routedModuleId && resolvedModule.isPending;
  const loadFailed =
    (resourceId
      ? resource.isError
      : !routedModuleId && resolvedModule.isError) ||
    (moduleResource.isError && !selectedModule);
  const moduleMissing =
    (resourceId
      ? resource.data === null
      : !routedModuleId && resolvedModule.data === null) ||
    (Boolean(resolvedId) && !moduleResource.isPending && !selectedModule);
  const loading =
    resolving || (Boolean(resolvedId) && moduleResource.isPending);
  if (!user) return null;
  if (loading || loadFailed || moduleMissing)
    return (
      <AppLayout
        accountMenu={(onOpenAccount) => (
          <AccountMenu
            userName={getUserDisplayName(user)}
            userEmail={user.email}
            onOpenAccount={onOpenAccount}
            onOpenGuide={() => navigate("/welcome")}
          />
        )}
        onOpenHome={() => navigate("/")}
        sidebar={
          loading && !loadFailed ? (
            <ModuleSidebarSkeleton />
          ) : (
            <p className="p-4 text-sm text-muted-foreground">
              Nawigacja modułu niedostępna.
            </p>
          )
        }
        header={
          loading && !loadFailed ? (
            <WorkspaceActionsSkeleton pathname={location.pathname} />
          ) : undefined
        }
      >
        {loading && !loadFailed ? (
          <WorkspaceLoadingSkeleton
            pathname={location.pathname}
            moduleName={selectedModule?.name}
          />
        ) : (
          <LoadError
            message={
              loadFailed
                ? "Nie udało się pobrać modułu."
                : "Moduł nie istnieje lub jest niedostępny."
            }
            onRetry={() => {
              if (resourceId && (resource.isError || !resource.data))
                void resource.refetch();
              else if (resolvedId) void moduleResource.refetch();
              else void resolvedModule.refetch();
            }}
            onBack={() => navigate("/")}
          />
        )}
      </AppLayout>
    );

  return (
    <ResourceRouteContext.Provider
      value={{ moduleId: moduleId ?? "", ...resource.data }}
    >
      <ModuleWorkspace
        moduleId={moduleId ?? ""}
        key={`${user.id}:${moduleId}`}
        draftScope={`${user.id}:${moduleId}`}
        repository={repository}
        imagesService={imagesService}
        questionsRepository={questionsRepository}
        questionGenerationService={questionGenerationService}
        summaryGenerationService={summaryGenerationService}
        modulesRepository={modulesRepository}
        statisticsRepository={statisticsRepository}
        statisticsCacheScope={user.id}
        initialChapters={[]}
        loadOnMount
        userName={getUserDisplayName(user)}
        userEmail={user.email}
        moduleName={selectedModule?.name}
        moduleNameLoading={loading}
        onOpenModules={() => navigate("/")}
        onModuleProgressChange={handleModuleProgressChange}
      />
    </ResourceRouteContext.Provider>
  );
}
