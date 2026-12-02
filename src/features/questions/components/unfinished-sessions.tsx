import { sessionPath } from "@/features/navigation/paths";
import { questionKeys } from "@/lib/query-keys";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import {
  unfinishedSessionsQueryOptions,
  invalidateQuestionReads,
} from "../data/question-query";
import { SectionError } from "./section-error";
import { AbandonSessionDialog } from "./abandon-session-dialog";
import { studyModeLabel, studyScopeLabel } from "../model/study-labels";
import { MoreHorizontal } from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import type { StudyMode } from "../model/types";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import type { Chapter } from "@/features/notes/types/model";
import type { QuestionsRepository } from "../data/questions-repository";

export function UnfinishedSessions({
  repository,
  chapters,
  onOpenSession,
  moduleId,
}: {
  repository: QuestionsRepository;
  chapters: Chapter[];
  onOpenSession: (mode: StudyMode, id: string) => void;
  moduleId: string;
}) {
  const [limit, setLimit] = useState(2);
  const [expanded, setExpanded] = useState(false);
  const [abandoning, setAbandoning] = useState<string | null>(null);
  const client = useQueryClient();
  const resource = useQuery({
    ...unfinishedSessionsQueryOptions(moduleId, limit, repository),
    refetchOnMount: false,
  });
  const abandonMutation = useMutation({
    mutationFn: (id: string) => repository.abandonSession(id),
    onSuccess: async () => {
      invalidateQuestionReads(client);
      await client.invalidateQueries({
        queryKey: questionKeys.unfinishedLists(moduleId),
      });
    },
  });
  const sessions = resource.data?.sessions ?? [];
  const total = resource.data?.total ?? 0;
  const loading = resource.isFetching;
  const failed = resource.isError && !resource.data;
  const busy = abandonMutation.isPending ? abandonMutation.variables : null;
  const abandon = (id: string) => abandonMutation.mutateAsync(id);
  if (failed)
    return (
      <SectionError
        className="mt-6"
        message="Nie udało się pobrać niedokończonych sesji."
        retrying={loading}
        onRetry={() => {
          void resource.refetch();
        }}
      />
    );
  if (resource.isPending)
    return (
      <section
        aria-label="Kontynuuj naukę"
        className="mt-6 rounded-xl border p-4"
      >
        <h2 className="font-semibold">Kontynuuj naukę</h2>
        <div
          role="status"
          aria-label="Ładowanie niedokończonych sesji"
          className="mt-3 space-y-2"
        >
          <Skeleton className="h-12 w-full" />
          <Skeleton className="h-12 w-full" />
        </div>
      </section>
    );
  if (!sessions.length) return null;

  return (
    <section
      aria-label="Kontynuuj naukę"
      className="mt-6 rounded-xl border p-4"
    >
      {abandoning && (
        <AbandonSessionDialog
          onClose={() => setAbandoning(null)}
          onAbandon={() => abandon(abandoning)}
        />
      )}
      <h2 className="font-semibold">Kontynuuj naukę</h2>
      <ul className="mt-2 divide-y">
        {(expanded ? sessions : sessions.slice(0, 2)).map((session) => {
          const config = session.configuration;
          const chapter = chapters.find(
            (entry) => entry.id === config.chapterId,
          );
          const topic = chapters
            .flatMap((entry) => entry.topics)
            .find((entry) => entry.id === config.topicId);
          const scope =
            (config.scope === "chapter"
              ? chapter?.title
              : config.scope === "topic"
                ? topic?.title
                : undefined) ?? studyScopeLabel(config);
          return (
            <li
              key={session.id}
              className="flex flex-wrap items-center justify-between gap-3 py-3"
            >
              <div className="min-w-0">
                <p className="wrap-break-word text-sm font-medium">
                  {studyModeLabel(session.mode)} · {scope}
                </p>
                <p className="mt-1 text-xs text-muted-foreground">
                  {session.answeredCount} z {session.totalCount} odpowiedzi ·
                  Rozpoczęto{" "}
                  {new Intl.DateTimeFormat("pl-PL", {
                    dateStyle: "short",
                    timeStyle: "short",
                  }).format(new Date(session.startedAt))}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <Button
                  size="sm"
                  disabled={busy !== null}
                  data-prefetch-to={sessionPath(session.id)}
                  onClick={() => onOpenSession(session.mode, session.id)}
                >
                  Kontynuuj
                </Button>
                <DropdownMenu>
                  <DropdownMenuTrigger
                    render={
                      <Button
                        size="sm"
                        variant="ghost"
                        disabled={busy !== null}
                        aria-label="Opcje sesji"
                      />
                    }
                  >
                    <MoreHorizontal />
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end">
                    <DropdownMenuItem onClick={() => setAbandoning(session.id)}>
                      Porzuć sesję
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              </div>
            </li>
          );
        })}
      </ul>
      {!expanded && total > 2 && (
        <Button
          loading={loading}
          loadingText="Ładowanie…"
          size="sm"
          variant="ghost"
          disabled={loading}
          onClick={() => {
            if (sessions.length >= total) {
              setExpanded(true);
              return;
            }
            setExpanded(true);
            setLimit(total);
          }}
        >
          {`Pokaż wszystkie (${total})`}
        </Button>
      )}
      {expanded && (
        <Button
          size="sm"
          variant="ghost"
          disabled={loading}
          onClick={() => {
            setExpanded(false);
            setLimit(2);
          }}
        >
          Pokaż mniej
        </Button>
      )}
    </section>
  );
}
