import { WorkspacePage } from "@/layout/workspace-page";
import {
  workspaceContentClass,
  workspaceTitleClass,
} from "@/layout/workspace-page-styles";
import { useListView } from "@/hooks/use-list-view";
import { FileUp, Plus, Search, X } from "lucide-react";
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { useInfiniteQuery, useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ModuleCardsSkeleton } from "@/features/notes/components/workspace-loading-skeleton";
import { toast } from "@/components/ui/toast-manager";
import { AppHeaderActions } from "@/layout/app-header-actions";
import { useModuleMutations } from "./hooks/use-module-mutations";
import { useModuleExport } from "./hooks/use-module-export";
import { moduleKeys, moduleListQueryOptions } from "./data/module-query";
import type { Module, ModulesRepository } from "./data/modules-repository";
import type { ModuleImportDraft } from "./import/import-model";
import { ModuleImportDialog } from "./import/module-import-dialog";
import type { TopicImagesService } from "@/features/notes/data/topic-images-service";
import type { OfflineModuleService } from "@/features/notes/offline/offline-module-service";
import type { OfflineModuleSnapshot } from "@/features/notes/offline/offline-types";
import { ModuleCard } from "./components/module-card";
import { CreateModuleDialog } from "./components/create-module-dialog";
import { RenameModuleDialog } from "./components/rename-module-dialog";
import { DeleteModuleDialog } from "./components/delete-module-dialog";
import { OfflineModuleDialog } from "./components/offline-module-dialog";

type Props = {
  repository: ModulesRepository;
  imagesService?: TopicImagesService;
  onSelect: (module: Module) => void;
  userId: string;
  onDeleted?: (module: Module) => void;
  onLoaded?: (modules: Module[]) => void;
  offlineService?: OfflineModuleService;
  onOnboardingFinished?: (module: Module) => void;
};

export function ModulePicker({
  repository,
  imagesService,
  onSelect,
  userId,
  onDeleted,
  onLoaded,
  offlineService,
  onOnboardingFinished,
}: Props) {
  const mainRef = useRef<HTMLElement>(null);
  const viewState = useListView(`modules:${userId}`, { search: "" }, mainRef);
  const { search } = viewState.filters;
  const setSearch = (search: string) => viewState.setFilters({ search });
  const [query, setQuery] = useState(search.trim());
  const [createOpen, setCreateOpen] = useState(false);
  const [actionError, setError] = useState<string | null>(null);
  const [renamedModule, setRenamedModule] = useState<Module | null>(null);
  const [deletedModule, setDeletedModule] = useState<Module | null>(null);
  const [offlineModule, setOfflineModule] = useState<Module | null>(null);
  const [offlineSnapshots, setOfflineSnapshots] = useState<
    OfflineModuleSnapshot[]
  >([]);
  const [importOpen, setImportOpen] = useState(false);
  const loadMoreRef = useRef<HTMLDivElement>(null);
  const refreshOfflineSnapshots = useCallback(async () => {
    if (!offlineService) return [];
    try {
      const snapshots = await offlineService.list();
      setOfflineSnapshots(snapshots);
      return snapshots;
    } catch {
      setOfflineSnapshots([]);
      return [];
    }
  }, [offlineService]);

  useEffect(() => {
    queueMicrotask(() => void refreshOfflineSnapshots());
  }, [refreshOfflineSnapshots]);
  const queryClient = useQueryClient();
  const { exportModule, exportingModuleId } = useModuleExport(
    repository,
    imagesService,
  );
  const offlineModuleIds = new Set(
    offlineSnapshots.map((snapshot) => snapshot.module.id),
  );
  const mutations = useModuleMutations(userId, repository);
  const pinningModuleId = mutations.pin.isPending
    ? (mutations.pin.variables?.[0] ?? null)
    : null;
  const list = useInfiniteQuery(
    moduleListQueryOptions({ userId, query, repository, offlineService }),
  );
  const pinnedModules = list.data?.pages.flatMap((page) => page.pinned) ?? [];
  const modules = list.data?.pages.flatMap((page) => page.modules) ?? [];
  const hasMore = list.hasNextPage;
  const isLoading = list.isPending;
  const isLoadingMore = list.isFetchingNextPage;
  useLayoutEffect(() => {
    if (!isLoading) viewState.restoreScroll();
    // Restore after the cached list (or its initial request) supplies its height.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isLoading]);
  const { hasNextPage, isFetching, fetchNextPage } = list;
  const error =
    actionError ?? (list.isError ? "Nie udało się pobrać modułów." : null);
  const sortedModules = [
    ...new Map(
      [...pinnedModules, ...modules].map((module) => [module.id, module]),
    ).values(),
  ];
  const loadMore = useCallback(async () => {
    if (!hasNextPage || isFetching) return;
    await fetchNextPage({ cancelRefetch: false });
  }, [hasNextPage, isFetching, fetchNextPage]);

  useEffect(() => {
    if (
      !query &&
      list.data &&
      !list.hasNextPage &&
      !list.data.pages.some((page) => page.fromOffline)
    )
      onLoaded?.([
        ...list.data.pages.flatMap((page) => page.pinned),
        ...list.data.pages.flatMap((page) => page.modules),
      ]);
  }, [query, list.data, list.hasNextPage, onLoaded]);

  async function getNextPosition() {
    const loadedModules = [...pinnedModules, ...modules];
    const allModules =
      query || hasMore || !list.data
        ? await queryClient.fetchQuery({
            queryKey: moduleKeys.positions(userId),
            queryFn: () => repository.list(),
            staleTime: 0,
          })
        : loadedModules;
    return Math.max(0, ...allModules.map((module) => module.position)) + 1000;
  }

  useEffect(() => {
    const timeout = window.setTimeout(() => setQuery(search.trim()), 250);
    return () => window.clearTimeout(timeout);
  }, [search]);

  useEffect(() => {
    const sentinel = loadMoreRef.current;
    if (
      !sentinel ||
      !hasMore ||
      isLoading ||
      isFetching ||
      list.isError ||
      typeof IntersectionObserver === "undefined"
    )
      return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) void loadMore();
      },
      { root: mainRef.current, rootMargin: "300px 0px" },
    );
    observer.observe(sentinel);
    return () => observer.disconnect();
  }, [hasMore, isLoading, isFetching, list.isError, loadMore]);

  async function createModule(name: string) {
    setError(null);
    try {
      const created = await mutations.create.mutateAsync([
        name,
        await getNextPosition(),
      ]);
      setCreateOpen(false);
      onOnboardingFinished?.(created);
    } catch {
      throw new Error("create-module-failed");
    }
  }

  async function importModule(draft: ModuleImportDraft) {
    const position = await getNextPosition();
    const imported =
      draft.kind === "content"
        ? await mutations.importContent.mutateAsync([draft, position])
        : await mutations.importQuestions.mutateAsync([draft, position]);
    setImportOpen(false);
    toast.add({
      data: { type: "success" },
      description: `Zaimportowano moduł „${imported.name}”.`,
    });
    onOnboardingFinished?.(imported);
  }

  async function togglePinned(module: Module) {
    if (pinningModuleId) return;
    setError(null);
    try {
      await mutations.pin.mutateAsync([module.id, !module.isPinned]);
    } catch {
      setError("Nie udało się zmienić przypięcia modułu.");
    }
  }

  const searchInput = (
    <div className="relative mt-6 w-full sm:max-w-sm">
      <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
      <Input
        value={search}
        onChange={(event) => setSearch(event.target.value)}
        placeholder="Szukaj modułów"
        aria-label="Szukaj modułów"
        className="px-9"
      />
      {search && (
        <Button
          type="button"
          variant="ghost"
          size="icon-xs"
          aria-label="Wyczyść wyszukiwanie"
          className="absolute top-1/2 right-1 -translate-y-1/2 active:not-aria-[haspopup]:-translate-y-1/2!"
          onClick={() => setSearch("")}
        >
          <X />
        </Button>
      )}
    </div>
  );

  return (
    <>
      <AppHeaderActions>
        <Button
          size="sm"
          variant="outline"
          aria-label="Importuj materiały"
          data-onboarding="import-module"
          onClick={() => setImportOpen(true)}
        >
          <FileUp />
          <span className="hidden lg:inline">Importuj</span>
        </Button>
        <Button
          size="sm"
          aria-label="Nowy moduł"
          data-onboarding="create-module"
          onClick={() => setCreateOpen(true)}
        >
          <Plus />
          <span className="hidden lg:inline">Nowy moduł</span>
        </Button>
      </AppHeaderActions>
      <WorkspacePage
        ref={mainRef}
        onScroll={viewState.onScroll}
>
        <div className={workspaceContentClass}>
          <header>
            <div>
              <p className="text-sm font-medium text-primary">
                Twoja przestrzeń
              </p>
              <h1 className={workspaceTitleClass}>Moduły</h1>
              <p className="mt-2 text-muted-foreground">
                Moduł grupuje rozdziały należące do jednego obszaru nauki.
              </p>
            </div>
          </header>
          {searchInput}
          {error && (
            <div className="mt-8 flex items-center gap-3 text-sm text-destructive">
              <span>{error}</span>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => {
                  setError(null);
                  void (list.isFetchNextPageError
                    ? list.fetchNextPage()
                    : list.refetch());
                }}
              >
                Spróbuj ponownie
              </Button>
            </div>
          )}
          {isLoading && !sortedModules.length ? (
            <div
              className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3"
              role="status"
              aria-busy="true"
              aria-label="Ładowanie modułów"
            >
              <ModuleCardsSkeleton />
            </div>
          ) : sortedModules.length ? (
            <>
              <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {sortedModules.map((module) => (
                  <ModuleCard
                    key={module.id}
                    module={module}
                    isOffline={offlineModuleIds.has(module.id)}
                    pinDisabled={Boolean(pinningModuleId)}
                    pinning={pinningModuleId === module.id}
                    exportDisabled={Boolean(exportingModuleId)}
                    exporting={exportingModuleId === module.id}
                    onSelect={() => onSelect(module)}
                    onTogglePin={() => void togglePinned(module)}
                    onManageOffline={
                      offlineService
                        ? () => setOfflineModule(module)
                        : undefined
                    }
                    onRename={() => setRenamedModule(module)}
                    onExport={() => exportModule(module)}
                    onDelete={() => setDeletedModule(module)}
                  />
                ))}
              </div>
              {hasMore && !list.isError && (
                <div
                  ref={loadMoreRef}
                  className="flex min-h-24 items-center justify-center"
                  role="status"
                  aria-label="Ładowanie kolejnych modułów"
                >
                  <Button
                    type="button"
                    variant="outline"
                    loading={isLoadingMore}
                    loadingText="Ładowanie modułów…"
                    disabled={isFetching}
                    onClick={() => void loadMore()}
                  >
                    Pokaż więcej
                  </Button>
                </div>
              )}
            </>
          ) : !list.isError ? (
            <div className="mt-8 rounded-xl border border-dashed py-12 text-center text-sm text-muted-foreground">
              {query
                ? `Brak przypiętych modułów ani wyników dla „${query}”.`
                : "Utwórz pierwszy moduł, aby rozpocząć."}
            </div>
          ) : null}
        </div>
        {renamedModule && (
          <RenameModuleDialog
            module={renamedModule}
            modules={sortedModules}
            onClose={() => setRenamedModule(null)}
            onRename={async (nextName) => {
              await mutations.rename.mutateAsync([renamedModule.id, nextName]);
            }}
          />
        )}
        {deletedModule && (
          <DeleteModuleDialog
            module={deletedModule}
            onClose={() => setDeletedModule(null)}
            onDelete={async () => {
              await mutations.remove.mutateAsync(deletedModule.id);
              await offlineService
                ?.remove(deletedModule.id)
                .catch(() => undefined);
              await refreshOfflineSnapshots();
              await queryClient.invalidateQueries({
                queryKey: moduleKeys.lists(userId),
              });
              onDeleted?.(deletedModule);
            }}
          />
        )}
        {offlineModule && offlineService && (
          <OfflineModuleDialog
            module={offlineModule}
            snapshot={offlineSnapshots.find(
              (item) => item.module.id === offlineModule.id,
            )}
            service={offlineService}
            onClose={() => setOfflineModule(null)}
            onChanged={refreshOfflineSnapshots}
          />
        )}
        {createOpen && (
          <CreateModuleDialog
            modules={sortedModules}
            onClose={() => setCreateOpen(false)}
            onCreate={createModule}
          />
        )}
        {importOpen && (
          <ModuleImportDialog
            existingModuleNames={sortedModules.map((module) => module.name)}
            onClose={() => setImportOpen(false)}
            onImport={importModule}
          />
        )}
      </WorkspacePage>
    </>
  );
}
