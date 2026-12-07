import { WorkspacePage } from "@/layout/workspace-page";
import {
  workspaceContentClass,
  workspaceTitleClass,
} from "@/layout/workspace-page-styles";
import { useSearchParams } from "react-router";
import { TrashItemsSkeleton } from "@/features/notes/components/workspace-loading-skeleton";
import { trashPageOptions } from "@/features/navigation/page-query";
import {
  trashKeys,
  notesKeys,
  moduleKeys,
  questionKeys,
  examKeys,
  todayKeys,
  statisticsKeys,
  hasQueryKeyPrefix,
} from "@/lib/query-keys";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { SectionError } from "@/features/questions/components/section-error";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useUser } from "@/features/auth";
import { OfflineModuleService } from "@/features/notes/offline/offline-module-service";
import { SupabaseNotesRepository } from "@/features/notes/data/supabase-notes-repository";
import { SupabaseModulesRepository } from "@/features/modules/data/supabase-modules-repository";
import { R2TopicImagesService } from "@/features/notes/data/r2-topic-images-service";
import { syncTrashOfflineData } from "@/features/trash/trash-offline";
import { ChevronLeft, ChevronRight, RotateCcw, Trash2 } from "lucide-react";
import { toast } from "@/components/ui/toast-manager";

import { Button } from "@/components/ui/button";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { supabase } from "@/lib/supabase/client";
import {
  TrashRepository,
  type TrashItem,
  type TrashItemType,
  type TrashTreeNode,
} from "@/features/trash/trash-repository";

const repository = new TrashRepository(
  supabase,
  import.meta.env.VITE_R2_IMAGES_API_URL as string | undefined,
);

const labels: Record<TrashItemType, string> = {
  module: "Moduł",
  chapter: "Rozdział",
  topic: "Temat",
  image: "Zdjęcie",
  question: "Pytanie",
  study_session: "Sesja nauki",
};

const deletionDateFormatter = new Intl.DateTimeFormat("pl-PL", {
  dateStyle: "medium",
  timeStyle: "short",
});

export function TrashPage() {
  const user = useUser();
  const operationPending = useRef(false);
  const modules = useMemo(
    () => new SupabaseModulesRepository(supabase, user.id),
    [user.id],
  );
  const offline = useMemo(() => {
    const url = import.meta.env.VITE_R2_IMAGES_API_URL as string | undefined;
    return new OfflineModuleService(
      user.id,
      (moduleId) => new SupabaseNotesRepository(supabase, user.id, moduleId),
      url
        ? new R2TopicImagesService(supabase, url.replace(/\/$/, ""))
        : undefined,
    );
  }, [user.id]);
  const [params, setParams] = useSearchParams();
  const pageValue = Number(params.get("page") ?? 1);
  const pageIndex =
    Number.isSafeInteger(pageValue) && pageValue >= 1 && pageValue <= 2147483647
      ? pageValue - 1
      : 0;
  const setPageIndex = useCallback(
    (update: number | ((value: number) => number), replace = false) => {
      const index = typeof update === "function" ? update(pageIndex) : update;
      setParams(
        (current) => {
          const next = new URLSearchParams(current);
          if (index <= 0) next.delete("page");
          else next.set("page", String(index + 1));
          return next;
        },
        { replace },
      );
    },
    [pageIndex, setParams],
  );
  const [pending, setPending] = useState<string | null>(null);
  const [purgedItem, setPurgedItem] = useState<TrashItem | null>(null);

  const client = useQueryClient();
  const resource = useQuery(trashPageOptions(pageIndex, repository));
  const items = resource.data?.items ?? [];
  const totalCount = resource.data?.totalCount ?? 0;
  const nextCursor = resource.data?.nextCursor ?? null;
  const loading = resource.isPending;
  useEffect(() => {
    if (resource.data?.items.length !== 0 || pageIndex === 0) return;
    let cancelled = false;
    void client
      .fetchQuery(trashPageOptions(0, repository))
      .then((first) => {
        if (!cancelled)
          setPageIndex(Math.max(0, Math.ceil(first.totalCount / 20) - 1), true);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [resource.data, pageIndex, setPageIndex, client]);
  const invalidate = async (item: TrashItem) => {
    client.removeQueries({ queryKey: notesKeys.user(user.id) });
    void client.invalidateQueries({
      predicate: ({ queryKey }) =>
        [
          moduleKeys.all(user.id),
          moduleKeys.choices,
          questionKeys.all,
          examKeys.all,
          todayKeys.all(user.id),
          statisticsKeys.all(user.id),
          ["chapters"],
          ["statistics-topics"],
          ["statistics-chapters"],
          statisticsKeys.modules,
          ["chapter-page"],
          ["chapter-pages"],
          ["gallery-view"],
          ["image-blob"],
          ["users", user.id, "recent-modules"],
        ].some((prefix) => hasQueryKeyPrefix(queryKey, prefix)),
      refetchType: "active",
    });
    await client.invalidateQueries({ queryKey: trashKeys.all });
    try {
      await syncTrashOfflineData(item, offline, modules);
    } catch {
      toast.add({
        data: { type: "error" },
        description:
          "Operacja w koszu została wykonana, ale kopii offline nie udało się odświeżyć. Pobierz moduł ponownie przed pracą offline.",
      });
    }
  };
  const restoreMutation = useMutation({
    mutationFn: ({ item, node }: { item: TrashItem; node: TrashTreeNode }) =>
      repository.restoreNode(item.id, node),
    onSuccess: (_, { item }) => invalidate(item),
  });
  const purgeMutation = useMutation({
    mutationFn: (item: TrashItem) => repository.purge(item.id),
    onSuccess: (_, item) => invalidate(item),
  });

  async function restore(item: TrashItem, node: TrashTreeNode) {
    if (operationPending.current) return;
    operationPending.current = true;
    setPending(node.id);
    try {
      await restoreMutation.mutateAsync({ item, node });
      toast.add({
        data: { type: "success" },
        description:
          node.type === "chapter"
            ? "Przywrócono rozdział, jego moduł i należące do niego tematy."
            : node.type === "topic"
              ? "Przywrócono temat wraz z jego rozdziałem i modułem."
              : "Element został przywrócony.",
      });
    } catch (error) {
      toast.add({
        data: { type: "error" },
        description:
          error instanceof Error
            ? error.message
            : "Nie udało się przywrócić elementu. Spróbuj ponownie.",
      });
    } finally {
      operationPending.current = false;
      setPending(null);
    }
  }

  async function purge(item: TrashItem) {
    if (operationPending.current) return;
    operationPending.current = true;
    setPending(item.id);
    try {
      await purgeMutation.mutateAsync(item);
      setPurgedItem(null);
      toast.add({
        data: { type: "success" },
        description: "Element został trwale usunięty.",
      });
    } catch (error) {
      toast.add({
        data: { type: "error" },
        description:
          error instanceof Error
            ? error.message
            : "Nie udało się trwale usunąć elementu.",
      });
    } finally {
      operationPending.current = false;
      setPending(null);
    }
  }

  function openNextPage() {
    if (!nextCursor) return;
    setPageIndex((current) => current + 1);
  }

  return (
    <WorkspacePage>
      {resource.isError && (
        <SectionError
          message="Nie udało się pobrać usuniętych elementów."
          onRetry={() => void resource.refetch()}
        />
      )}
      <div className={workspaceContentClass}>
        <header>
          <p className="text-sm font-medium text-primary">Kosz</p>
          <h1 className={workspaceTitleClass}>Usunięte elementy</h1>
          <p className="mt-2 text-muted-foreground">
            Każda operacja usunięcia jest osobnym drzewem. Elementy są
            automatycznie trwale usuwane podczas cyklicznego czyszczenia po
            upływie 24 godzin.
          </p>
          <p className="mt-1 text-sm text-muted-foreground">
            {loading
              ? "Ładowanie kosza…"
              : resource.data
                ? `${totalCount} ${totalCount === 1 ? "element" : "elementów"}`
                : "Nie udało się odczytać liczby elementów."}
            {resource.isFetching && !loading && " · Odświeżanie…"}
          </p>
        </header>
        {loading ? (
          <div role="status" aria-busy="true" aria-label="Ładowanie kosza">
            <div aria-hidden="true">
              <TrashItemsSkeleton />
            </div>
          </div>
        ) : resource.isError && !resource.data ? null : items.length === 0 ? (
          <div className="mt-10 rounded-xl border border-dashed py-16 text-center text-muted-foreground">
            Nie masz żadnych usuniętych elementów.
          </div>
        ) : (
          <div className="mt-8 space-y-4">
            {items.map((item) => (
              <article
                key={item.id}
                className="min-w-0 rounded-xl border bg-background p-5 [overflow-wrap:anywhere]"
              >
                <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-medium uppercase tracking-wide text-primary">
                      {labels[item.item_type]}
                    </p>
                    <h2 className="mt-1 truncate font-semibold">
                      {item.title}
                    </h2>
                    {item.source_path.length > 0 && (
                      <p className="mt-1 text-sm text-muted-foreground">
                        Pochodzi z: {item.source_path.join(" / ")}
                      </p>
                    )}
                    <p className="mt-1 text-sm text-muted-foreground">
                      Trwałe usunięcie:{" "}
                      {deletionDateFormatter.format(new Date(item.purge_after))}
                    </p>
                  </div>
                  <div className="flex shrink-0 flex-wrap gap-2">
                    <Button
                      variant="outline"
                      disabled={pending !== null}
                      onClick={() => void restore(item, item.tree)}
                    >
                      <RotateCcw />
                      {item.tree.children.length > 0
                        ? "Przywróć wszystko"
                        : "Przywróć"}
                    </Button>
                    <Button
                      variant="destructive"
                      disabled={pending !== null}
                      onClick={() => setPurgedItem(item)}
                    >
                      <Trash2 /> Usuń teraz
                    </Button>
                  </div>
                </div>

                {(item.tree.children.length > 0 || !item.tree.is_deleted) && (
                  <div className="mt-4 rounded-lg border bg-muted/15 px-3 py-2">
                    <TrashNode
                      item={item}
                      node={item.tree}
                      root
                      pending={pending}
                      onRestore={restore}
                    />
                  </div>
                )}
              </article>
            ))}
          </div>
        )}

        {!loading && (pageIndex > 0 || nextCursor) && (
          <nav
            className="mt-6 flex items-center justify-between gap-4"
            aria-label="Paginacja kosza"
          >
            <p className="text-sm text-muted-foreground">
              Strona {pageIndex + 1}
            </p>
            <div className="flex gap-2">
              <Button
                variant="outline"
                disabled={pageIndex === 0}
                onClick={() => {
                  setPageIndex((current) => current - 1);
                }}
              >
                <ChevronLeft /> Poprzednia
              </Button>
              <Button
                variant="outline"
                disabled={!nextCursor}
                onClick={openNextPage}
              >
                Następna <ChevronRight />
              </Button>
            </div>
          </nav>
        )}
      </div>
      {purgedItem && (
        <AlertDialog
          open
          onOpenChange={(open) => !open && !pending && setPurgedItem(null)}
        >
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>
                Trwale usunąć „{purgedItem.title}”?
              </AlertDialogTitle>
              <AlertDialogDescription>
                To drzewo i cała nadal należąca do niego zawartość zostaną
                usunięte bez możliwości przywrócenia.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel disabled={Boolean(pending)}>
                Anuluj
              </AlertDialogCancel>
              <Button
                loading={Boolean(pending)}
                loadingText="Usuwanie…"
                variant="destructive"
                disabled={Boolean(pending)}
                onClick={() => void purge(purgedItem)}
              >
                Usuń trwale
              </Button>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      )}
    </WorkspacePage>
  );
}

function TrashNode({
  item,
  node,
  root = false,
  pending,
  onRestore,
}: {
  item: TrashItem;
  node: TrashTreeNode;
  root?: boolean;
  pending: string | null;
  onRestore: (item: TrashItem, node: TrashTreeNode) => Promise<void>;
}) {
  return (
    <div>
      <div className="flex min-w-0 items-center gap-2 py-1.5">
        <span className="shrink-0 rounded bg-primary/10 px-1.5 py-0.5 text-[0.65rem] font-medium uppercase tracking-wide text-primary">
          {labels[node.type]}
        </span>
        <span className="min-w-0 flex-1 truncate text-sm font-medium">
          {node.title}
        </span>
        {!node.is_deleted && (
          <span className="shrink-0 text-xs text-muted-foreground">
            aktywny rodzic
          </span>
        )}
        {!root && node.is_deleted && (
          <Button
            loading={pending === node.id}
            loadingText="Przywracanie…"
            variant="ghost"
            size="xs"
            disabled={pending !== null}
            aria-label={`Przywróć ${labels[node.type].toLocaleLowerCase("pl")} ${node.title}`}
            onClick={() => void onRestore(item, node)}
          >
            <RotateCcw />
            Przywróć
          </Button>
        )}
      </div>
      {node.children.length > 0 && (
        <div className="ml-3 border-l pl-3">
          {node.children.map((child) => (
            <TrashNode
              key={child.id}
              item={item}
              node={child}
              pending={pending}
              onRestore={onRestore}
            />
          ))}
        </div>
      )}
    </div>
  );
}
