import { useEffect, useId, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useBeforeUnload, type Blocker } from "react-router";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { AppHeaderActions } from "@/layout/app-header-actions";
import { WorkspaceHeader } from "./workspace-header";
import { UnsavedChangesDialog } from "@/components/unsaved-changes-dialog";
import { useUnsavedChanges } from "@/hooks/use-unsaved-changes";
import { overviewKeys } from "@/lib/query-keys";
import {
  DESCRIPTION_MAX_LENGTH,
  type DescriptionScope,
  type OverviewDescriptions,
} from "../data/overview-descriptions";

export function OverviewDescription({
  userId,
  scope,
  resourceId,
  repository,
  editing,
  onEditingChange,
  navigationBlocker: blocker,
  onNavigationGuardChange,
}: {
  userId: string;
  scope: DescriptionScope;
  resourceId: string;
  repository: OverviewDescriptions;
  editing: boolean;
  onEditingChange: (editing: boolean) => void;
  navigationBlocker?: Blocker;
  onNavigationGuardChange?: (blocked: boolean) => void;
}) {
  const queryClient = useQueryClient();
  const queryKey = overviewKeys.description(userId, scope, resourceId);
  const query = useQuery({
    queryKey,
    queryFn: ({ signal }) => repository.read(scope, resourceId, signal),
  });
  const [editSession, setEditSession] = useState<{
    draft: string;
    original: string;
  } | null>(null);
  const original = editSession?.original ?? query.data ?? "";
  const draft = editSession?.draft ?? query.data ?? "";
  const [expanded, setExpanded] = useState(false);
  const [overflowing, setOverflowing] = useState(false);
  const preview = useRef<HTMLParagraphElement>(null);
  const editor = useRef<HTMLTextAreaElement>(null);
  const fieldId = useId();
  const previewId = useId();
  const dirty = editing && draft.trim() !== original;
  const mutation = useMutation({
    mutationFn: (description: string) =>
      repository.save(scope, resourceId, description),
    onSuccess: (description) => {
      queryClient.setQueryData(queryKey, description);
      setEditSession(null);
      setExpanded(false);
      if (blocker?.state === "blocked") blocker.proceed();
    },
  });
  useEffect(() => {
    onNavigationGuardChange?.(dirty || mutation.isPending);
    return () => onNavigationGuardChange?.(false);
  }, [dirty, mutation.isPending, onNavigationGuardChange]);
  useBeforeUnload((event) => {
    if (dirty || mutation.isPending) {
      event.preventDefault();
      event.returnValue = "";
    }
  });
  const unsaved = useUnsavedChanges({
    dirty,
    busy: () => mutation.isPending,
    onClose: () => {
      setEditSession(null);
      onEditingChange(false);
    },
  });

  useEffect(() => {
    const element = preview.current;
    if (!element || expanded) return;
    const measure = () =>
      setOverflowing(element.scrollHeight > element.clientHeight + 1);
    measure();
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, [query.data, expanded, editing]);

  const label = scope === "module" ? "Opis modułu" : "Opis rozdziału";
  const description = query.data ?? "";
  return (
    <section
      className={
        description || editing || query.data === undefined ? "mt-4" : undefined
      }
      aria-label={label}
    >
      <AppHeaderActions>
        <WorkspaceHeader
          showEditingMode
          isEditing={editing}
          isSaving={mutation.isPending}
          hasUnsavedChanges={dirty}
          onPreloadEditor={() => undefined}
          onChangeEditingMode={(next) => {
            if (next === editing || mutation.isPending) return;
            if (!next) {
              unsaved.requestClose();
              return;
            }
            setEditSession(null);
            mutation.reset();
            onEditingChange(true);
          }}
        />
      </AppHeaderActions>
      {query.data === undefined ? (
        query.isError || query.fetchStatus === "paused" ? (
          <div className="flex items-center gap-2 text-sm text-muted-foreground">
            <p role="status">
              {query.fetchStatus === "paused"
                ? "Opis niedostępny bez połączenia."
                : "Nie udało się wczytać opisu."}
            </p>
            {query.isError && (
              <Button
                variant="link"
                size="sm"
                onClick={() => void query.refetch()}
              >
                Spróbuj ponownie
              </Button>
            )}
          </div>
        ) : (
          <Skeleton className="h-5 w-36" />
        )
      ) : !editing ? (
        <>
          {description && (
            <p
              id={previewId}
              ref={preview}
              className={`break-words whitespace-pre-wrap text-sm leading-relaxed text-muted-foreground ${expanded ? "" : "line-clamp-3"}`}
            >
              {description}
            </p>
          )}
          {description && (overflowing || expanded) && (
            <Button
              variant="link"
              size="sm"
              className="mt-1 h-auto px-0 py-1"
              aria-controls={previewId}
              aria-expanded={expanded}
              onClick={() => setExpanded(!expanded)}
            >
              {expanded ? "Zwiń" : "Rozwiń"}
            </Button>
          )}
        </>
      ) : (
        <form
          onSubmit={(event) => {
            event.preventDefault();
            if (
              dirty &&
              !mutation.isPending &&
              draft.length <= DESCRIPTION_MAX_LENGTH
            )
              mutation.mutate(draft);
          }}
        >
          <Label htmlFor={fieldId}>{label}</Label>
          <Textarea
            ref={editor}
            id={fieldId}
            value={draft}
            onChange={(event) =>
              setEditSession({ draft: event.target.value, original })
            }
            maxLength={DESCRIPTION_MAX_LENGTH}
            disabled={mutation.isPending}
            className="mt-2 min-h-32"
            aria-describedby={`${fieldId}-count`}
          />
          <p
            id={`${fieldId}-count`}
            className="mt-2 text-right text-xs text-muted-foreground"
          >
            {draft.length} / {DESCRIPTION_MAX_LENGTH}
          </p>
          {mutation.isError && (
            <p role="alert" className="mt-2 text-sm text-destructive">
              {mutation.error.message}
            </p>
          )}
          <div className="mt-4 flex justify-end">
            <Button
              type="submit"
              loading={mutation.isPending}
              loadingText="Zapisywanie opisu…"
              disabled={!dirty}
            >
              Zapisz opis
            </Button>
          </div>
        </form>
      )}
      <UnsavedChangesDialog {...unsaved.dialogProps} />
      <UnsavedChangesDialog
        open={blocker?.state === "blocked" && !mutation.isPending}
        onOpenChange={(open) => {
          if (!open && blocker?.state === "blocked") blocker.reset();
        }}
        onDiscard={() => {
          if (blocker?.state === "blocked") {
            setEditSession(null);
            blocker.proceed();
          }
        }}
        returnTarget={editor}
      />
    </section>
  );
}
