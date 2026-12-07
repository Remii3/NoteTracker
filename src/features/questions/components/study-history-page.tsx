import { WorkspacePage } from "@/layout/workspace-page";
import {
  workspaceContentClass,
  workspaceTitleClass,
  workspaceDescriptionClass,
} from "@/layout/workspace-page-styles";
import { modulePath } from "@/features/navigation/paths";
import { useSearchParams } from "react-router";
import { WorkspaceBreadcrumb } from "@/features/notes/components/workspace-breadcrumb";
import {
  BookOpenCheck,
  CheckCircle2,
  Clock3,
  Layers3,
  Play,
  XCircle,
} from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import type {
  StudyMode,
  StudySession,
  StudySessionSummary,
} from "../model/types";
import { useCallback, useEffect, useRef, useState } from "react";

import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import type { QuestionsRepository } from "../data/questions-repository";
import { Skeleton } from "@/components/ui/skeleton";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  studyKeys,
  studyHistoryQueryOptions,
  studySessionQueryOptions,
} from "../data/study-query";
import { SectionError } from "./section-error";
import { AbandonSessionDialog } from "./abandon-session-dialog";
import {
  formatSessionTime,
  ratingLabels,
  studyModeLabel,
  studyScopeLabel,
} from "../model/study-labels";

const PAGE_SIZE = 20;

type Props = {
  userId: string;
  moduleId: string;
  moduleName?: string;
  repository: QuestionsRepository;
  onOpenSession: (mode: StudyMode, id: string) => void;
};

export function StudyHistoryPage({
  userId,
  moduleId,
  moduleName,
  repository,
  onOpenSession,
}: Props) {
  const headingRef = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    headingRef.current?.focus({ preventScroll: true });
  }, []);
  const [searchParams, setSearchParams] = useSearchParams();
  const requestedPage = searchParams.get("page");
  const page =
    requestedPage &&
    /^[1-9]\d*$/.test(requestedPage) &&
    Number.isSafeInteger(Number(requestedPage))
      ? Number(requestedPage)
      : 1;
  const setPage = (update: (current: number) => number) => {
    const nextPage = update(page);
    setSearchParams((previous) => {
      const next = new URLSearchParams(previous);
      if (nextPage === 1) next.delete("page");
      else next.set("page", String(nextPage));
      return next;
    });
  };
  const [detailsId, setDetailsId] = useState<string | null>(null);
  const [abandoning, setAbandoning] = useState<StudySessionSummary | null>(
    null,
  );

  const queryClient = useQueryClient();
  const abandonSession = useMutation({
    mutationFn: (id: string) => repository.abandonSession(id),
  });
  const resource = useQuery(
    studyHistoryQueryOptions(userId, moduleId, page, repository),
  );
  const sessions = resource.data?.sessions ?? [];
  const total = resource.data?.total ?? 0;
  const loading = resource.isPending;
  const closeDetails = useCallback(() => setDetailsId(null), []);

  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  return (
    <WorkspacePage>
      <div className={workspaceContentClass}>
        <div>
          <WorkspaceBreadcrumb
            moduleId={moduleId}
            moduleName={moduleName}
            pages={[
              { label: "Baza pytań", to: modulePath(moduleId, "questions") },
              { label: "Historia nauki" },
            ]}
          />
          <h1 ref={headingRef} tabIndex={-1} className={workspaceTitleClass}>
            Historia nauki
          </h1>
          <p className={workspaceDescriptionClass}>
            Wyniki testów i sesji z fiszkami.
          </p>
        </div>

        <div className="mt-8 space-y-3">
          {loading ? (
            Array.from({ length: 4 }, (_, index) => (
              <Skeleton key={index} className="h-32 rounded-xl" />
            ))
          ) : resource.isError && !resource.data ? (
            <SectionError
              message="Nie udało się pobrać historii nauki."
              onRetry={() => void resource.refetch()}
            />
          ) : sessions.length ? (
            sessions.map((session) => (
              <SessionCard
                key={session.id}
                session={session}
                onDetails={() => setDetailsId(session.id)}
                onResume={() => onOpenSession(session.mode, session.id)}
                onAbandon={() => setAbandoning(session)}
              />
            ))
          ) : (
            <div className="rounded-xl border border-dashed py-16 text-center">
              <p className="font-medium">Brak historii nauki</p>
              <p className="mt-1 text-sm text-muted-foreground">
                Ukończ test lub sesję z fiszkami, aby zobaczyć tutaj wynik.
              </p>
            </div>
          )}
        </div>

        {pages > 1 && (
          <div className="mt-6 flex items-center justify-center gap-3">
            <Button
              variant="outline"
              disabled={loading || page === 1}
              onClick={() => setPage((value) => value - 1)}
            >
              Poprzednia
            </Button>
            <span className="text-sm text-muted-foreground">
              {page} / {pages}
            </span>
            <Button
              variant="outline"
              disabled={loading || page >= pages}
              onClick={() => setPage((value) => value + 1)}
            >
              Następna
            </Button>
          </div>
        )}
      </div>

      {detailsId && (
        <SessionDetails
          userId={userId}
          moduleId={moduleId}
          key={detailsId}
          sessionId={detailsId}
          repository={repository}
          onClose={closeDetails}
        />
      )}

      {abandoning && (
        <AbandonSessionDialog
          onClose={() => setAbandoning(null)}
          onAbandon={async () => {
            await abandonSession.mutateAsync(abandoning.id);
            await queryClient.invalidateQueries({
              queryKey: studyKeys.all(userId, moduleId),
            });
          }}
        />
      )}
    </WorkspacePage>
  );
}

function SessionCard({
  session,
  onDetails,
  onResume,
  onAbandon,
}: {
  session: StudySessionSummary;
  onDetails: () => void;
  onResume: () => void;
  onAbandon: () => void;
}) {
  const percentage = session.answeredCount
    ? Math.round((session.successfulCount / session.answeredCount) * 100)
    : 0;
  const inProgress = session.status === "in_progress";

  return (
    <article className="rounded-xl border p-5">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-start">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            {session.mode === "test" ? (
              <BookOpenCheck className="size-5 text-primary" />
            ) : (
              <Layers3 className="size-5 text-primary" />
            )}
            <h2 className="font-semibold">{studyModeLabel(session.mode)}</h2>
            <StatusBadge status={session.status} />
          </div>
          <p className="mt-2 text-sm text-muted-foreground">
            {formatDate(session.startedAt)} ·{" "}
            {studyScopeLabel(session.configuration)}
          </p>
          <p className="mt-2 text-sm text-muted-foreground">
            Czas nauki: {formatSessionTime(session.activeDurationSeconds ?? 0)}
          </p>
          <div className="mt-4 flex flex-wrap items-center gap-3">
            <Progress
              className="max-w-sm"
              value={
                (session.answeredCount / Math.max(1, session.totalCount)) * 100
              }
            />
            <span className="shrink-0 text-sm font-medium">
              {inProgress
                ? `${session.answeredCount}/${session.totalCount}`
                : session.mode === "test"
                  ? `${session.successfulCount}/${session.answeredCount} (${percentage}%) · odpowiedziano ${session.answeredCount}/${session.totalCount}`
                  : `${session.answeredCount}/${session.totalCount} ocenionych`}
            </span>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          {inProgress && (
            <Button size="sm" onClick={onResume}>
              <Play /> Wznów
            </Button>
          )}
          <Button variant="outline" size="sm" onClick={onDetails}>
            Szczegóły
          </Button>
          {inProgress && (
            <Button variant="ghost" size="sm" onClick={onAbandon}>
              Porzuć
            </Button>
          )}
        </div>
      </div>
    </article>
  );
}

function SessionDetails({
  userId,
  moduleId,
  sessionId,
  repository,
  onClose,
}: {
  userId: string;
  moduleId: string;
  sessionId: string;
  repository: QuestionsRepository;
  onClose: () => void;
}) {
  const resource = useQuery(
    studySessionQueryOptions(userId, moduleId, sessionId, repository),
  );
  const session: StudySession | undefined = resource.data;

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-h-[min(90dvh,56rem)] overflow-y-auto sm:max-w-3xl">
        <DialogHeader>
          <DialogTitle>Szczegóły sesji</DialogTitle>
          <DialogDescription>
            {session
              ? `${studyModeLabel(session.mode)} · ${formatDate(session.startedAt)}`
              : "Ładowanie odpowiedzi…"}
          </DialogDescription>
        </DialogHeader>
        {resource.isError && !resource.data ? (
          <SectionError
            message="Nie udało się pobrać szczegółów sesji."
            onRetry={() => void resource.refetch()}
          />
        ) : !session ? (
          <div className="space-y-3 py-4">
            <Skeleton className="h-28 rounded-xl" />
            <Skeleton className="h-28 rounded-xl" />
          </div>
        ) : (
          <div className="space-y-3 py-2">
            {session.items.map((item, index) => {
              const successful =
                item.result === "correct" || item.result === "remembered";
              const selected = item.options.find(
                (option) => option.id === item.selectedOptionId,
              );
              const correct = item.options.find((option) => option.isCorrect);
              return (
                <article key={item.id} className="rounded-xl border p-4">
                  <div className="flex gap-3">
                    {item.result ? (
                      successful ? (
                        <CheckCircle2 className="mt-0.5 size-5 shrink-0 text-primary" />
                      ) : (
                        <XCircle className="mt-0.5 size-5 shrink-0 text-destructive" />
                      )
                    ) : (
                      <Clock3 className="mt-0.5 size-5 shrink-0 text-muted-foreground" />
                    )}
                    <div className="min-w-0">
                      <p className="font-medium">
                        {index + 1}. {item.question}
                      </p>
                      {item.result ? (
                        <div className="mt-2 space-y-1 text-sm">
                          {session.mode === "test" && selected && (
                            <p>
                              Twoja odpowiedź:{" "}
                              <strong>{selected.content}</strong>
                            </p>
                          )}
                          {correct && (
                            <p className="text-muted-foreground">
                              Poprawna odpowiedź: {correct.content}
                            </p>
                          )}
                          {session.mode === "flashcards" && (
                            <p>
                              Ocena:{" "}
                              {item.rating
                                ? ratingLabels[item.rating]
                                : "Brak oceny"}
                            </p>
                          )}
                        </div>
                      ) : (
                        <p className="mt-2 text-sm text-muted-foreground">
                          Bez odpowiedzi
                        </p>
                      )}
                      {item.explanation && (
                        <p className="mt-3 whitespace-pre-wrap text-sm text-muted-foreground">
                          {item.explanation}
                        </p>
                      )}
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}

function StatusBadge({ status }: { status: StudySessionSummary["status"] }) {
  const label =
    status === "completed"
      ? "Ukończona"
      : status === "in_progress"
        ? "W toku"
        : "Porzucona";
  return (
    <span className="rounded-full bg-muted px-2 py-0.5 text-xs text-muted-foreground">
      {label}
    </span>
  );
}

function formatDate(value: string) {
  return new Intl.DateTimeFormat("pl-PL", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date(value));
}
