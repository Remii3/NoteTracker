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
import type { StudyMode, StudySessionSummary } from "../model/types";
import { useEffect, useState } from "react";

import { Button } from "@/components/ui/button";
import type { Chapter } from "@/features/notes/types/model";
import type { QuestionsRepository } from "../data/questions-repository";

export function UnfinishedSessions({
  repository,
  chapters,
  onOpenSession,
  initialData,
}: {
  repository: QuestionsRepository;
  chapters: Chapter[];
  onOpenSession: (mode: StudyMode, id: string) => void;
  initialData: { sessions: StudySessionSummary[]; total: number } | null;
}) {
  const [sessions, setSessions] = useState<StudySessionSummary[]>(
    initialData?.sessions ?? [],
  );
  const [total, setTotal] = useState(initialData?.total ?? 0);
  const [limit, setLimit] = useState(2);
  const [expanded, setExpanded] = useState(false);
  const [revision, setRevision] = useState(0);
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState(initialData === null);
  const [busy, setBusy] = useState<string | null>(null);
  const [abandoning, setAbandoning] = useState<string | null>(null);

  useEffect(() => {
    if (limit === 2 && revision === 0) return;
    let cancelled = false;
    repository
      .listSessions({ status: "in_progress", limit })
      .then((result) => {
        if (cancelled) return;
        setFailed(false);
        setSessions(result.sessions);
        setTotal(result.total);
        setExpanded(limit > 2);
      })
      .catch(() => {
        if (!cancelled) setFailed(true);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [repository, limit, revision]);

  async function abandon(id: string) {
    setBusy(id);
    try {
      await repository.abandonSession(id);
      setSessions((current) => current.filter((session) => session.id !== id));
      setTotal((current) => Math.max(0, current - 1));
      setLoading(true);
      setRevision((current) => current + 1);
    } finally {
      setBusy(null);
    }
  }

  if (failed)
    return (
      <SectionError
        className="mt-6"
        message="Nie udało się pobrać niedokończonych sesji."
        retrying={loading}
        onRetry={() => {
          setLoading(true);
          setRevision((value) => value + 1);
        }}
      />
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
          size="sm"
          variant="ghost"
          disabled={loading}
          onClick={() => {
            if (sessions.length >= total) {
              setExpanded(true);
              return;
            }
            setLoading(true);
            setLimit(total);
            setRevision((value) => value + 1);
          }}
        >
          {loading ? "Ładowanie…" : `Pokaż wszystkie (${total})`}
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
