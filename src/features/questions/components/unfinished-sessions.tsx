import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { MoreHorizontal } from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
} from "@/components/ui/dropdown-menu";
import { toast } from "@/components/ui/toast";
import type { QuestionsRepository } from "../data/questions-repository";
import type { StudyMode, StudySessionSummary } from "../model/types";
import type { Chapter } from "@/features/notes/types/model";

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
      setRevision((current) => current + 1);
    } catch {
      toast.add({
        data: { type: "error" },
        description: "Nie udało się porzucić sesji. Spróbuj ponownie.",
      });
    } finally {
      setBusy(null);
    }
  }

  if (failed)
    return (
      <div className="mt-6 flex flex-wrap items-center gap-3 text-sm">
        <p>Nie udało się pobrać niedokończonych sesji.</p>
        <Button
          size="sm"
          variant="outline"
          onClick={() => setRevision((value) => value + 1)}
        >
          Ponów
        </Button>
      </div>
    );
  if (!sessions.length) return null;

  return (
    <section
      aria-label="Kontynuuj naukę"
      className="mt-6 rounded-xl border p-4"
    >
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
            config.scope === "selected"
              ? "Zaznaczone pytania"
              : config.scope === "chapter"
                ? (chapter?.title ?? "Wybrany rozdział")
                : config.scope === "topic"
                  ? (topic?.title ?? "Wybrany temat")
                  : config.scope === "random_chapters"
                    ? "Losowe rozdziały"
                    : config.scope === "unassigned"
                      ? "Nieprzypisane pytania"
                      : "Cały moduł";
          return (
            <li
              key={session.id}
              className="flex flex-wrap items-center justify-between gap-3 py-3"
            >
              <div className="min-w-0">
                <p className="break-words text-sm font-medium">
                  {session.mode === "test" ? "Test" : "Fiszki"} · {scope}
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
                    <DropdownMenuItem onClick={() => void abandon(session.id)}>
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
