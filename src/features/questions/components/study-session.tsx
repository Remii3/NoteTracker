import { questionKeys, userKeys } from "@/lib/query-keys";
import { ratingLabels, studyModeLabel } from "../model/study-labels";
import {
  formatSessionTime,
  useSessionStopwatch,
} from "../hooks/use-session-stopwatch";
import { FlashcardTimer } from "./flashcard-timer";
import { Alert, AlertDescription } from "@/components/ui/alert";

import {
  createAnswerGuard,
  getTestAnswer,
  getTestOptionState,
} from "../model/test-answer";

import { ArrowLeft, Eye } from "lucide-react";
import type {
  FsrsRating,
  StudyResult,
  StudySession as Session,
} from "../model/types";
import { useCallback, useEffect, useRef, useState } from "react";

import { Button } from "@/components/ui/button";
import { AppHeaderActions } from "@/layout/app-header-actions";
import { LoadError } from "@/components/load-error";
import { Progress } from "@/components/ui/progress";
import type { QuestionsRepository } from "../data/questions-repository";
import { toast } from "@/components/ui/toast-manager";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { studyKeys, studySessionQueryOptions } from "../data/study-query";

type Props = {
  userId: string;
  moduleId: string;
  sessionId: string;
  repository: QuestionsRepository;
  onClose: () => void;
  onCloseLabel?: string;
  timeLimitMinutes?: number;
};
export function StudySession({
  userId,
  moduleId,
  sessionId,
  repository,
  onClose,
  onCloseLabel = "Wróć do bazy pytań",
  timeLimitMinutes,
}: Props) {
  const resource = useQuery({
    ...studySessionQueryOptions(userId, moduleId, sessionId, repository),
    refetchOnMount: "always",
    refetchOnReconnect: false,
  });
  if (resource.isError)
    return (
      <LoadError
        message="Nie udało się pobrać sesji."
        onRetry={() => void resource.refetch()}
        onBack={onClose}
      />
    );
  if (resource.isPending || resource.isFetching || !resource.data)
    return (
      <main className="grid flex-1 place-items-center">Ładowanie sesji…</main>
    );
  const data = resource.data;
  if (
    !data.items.length ||
    data.items.some((item) => !item.options.some((option) => option.isCorrect))
  ) {
    return (
      <LoadError
        message="Sesja nie zawiera poprawnych pytań."
        onBack={onClose}
      />
    );
  }
  return (
    <LoadedStudySession
      userId={userId}
      moduleId={moduleId}
      key={sessionId}
      initialSession={data}
      repository={repository}
      onClose={onClose}
      onCloseLabel={onCloseLabel}
      timeLimitMinutes={timeLimitMinutes}
    />
  );
}

function LoadedStudySession({
  userId,
  moduleId,
  initialSession,
  repository,
  onClose,
  onCloseLabel,
  timeLimitMinutes,
}: Omit<Props, "sessionId"> & { initialSession: Session }) {
  const queryClient = useQueryClient();
  const invalidateStudyData = useCallback(() => {
    // Mark queries stale without interrupting the active session.
    void queryClient.invalidateQueries({
      queryKey: userKeys.detail(userId),
      refetchType: "none",
    });
    void queryClient.invalidateQueries({
      queryKey: questionKeys.all,
      refetchType: "none",
    });
  }, [queryClient, userId]);
  const { mutateAsync: persistProgress } = useMutation({
    mutationFn: ([id, progress]: Parameters<
      QuestionsRepository["saveProgress"]
    >) => repository.saveProgress(id, progress),
    networkMode: "always",
  });
  const { mutateAsync: answerItem } = useMutation({
    mutationFn: (args: Parameters<QuestionsRepository["answerItem"]>) =>
      repository.answerItem(...args),
  });
  const { mutateAsync: completeSession } = useMutation({
    mutationFn: (id: string) => repository.completeSession(id),
  });
  const [session, setSession] = useState(initialSession);
  const flashcardTimerSeconds =
    initialSession.configuration.questionTimerSeconds ?? null;
  const configuredTimeLimit =
    typeof initialSession.configuration.timeLimitMinutes === "number"
      ? initialSession.configuration.timeLimitMinutes
      : undefined;
  const hideFlashcardOptions =
    initialSession.configuration.hideFlashcardOptions === true;
  const effectiveTimeLimit = timeLimitMinutes ?? configuredTimeLimit;
  const initialDeadline = effectiveTimeLimit
    ? new Date(initialSession.startedAt).getTime() + effectiveTimeLimit * 60_000
    : null;
  const [index, setIndex] = useState(() =>
    Math.max(
      0,
      initialSession.items.findIndex((item) => !item.result),
    ),
  );
  const [readyToFinish, setReadyToFinish] = useState(() =>
    initialSession.items.every((item) => item.result !== null),
  );
  const [revealed, setRevealed] = useState(
    () =>
      initialSession.mode === "flashcards" &&
      (initialSession.items[index]?.answerRevealed ?? false),
  );
  const [saving, setSaving] = useState(false);
  const answerGuard = useRef(createAnswerGuard());
  const [failedTimeoutId, setFailedTimeoutId] = useState<string | null>(null);
  const [timeExpired, setTimeExpired] = useState(
    () => initialDeadline !== null && initialDeadline <= Date.now(),
  );
  const deadline = useRef<number | null>(initialDeadline);
  const [remainingSeconds, setRemainingSeconds] = useState<number | null>(() =>
    initialDeadline === null
      ? null
      : Math.max(0, Math.ceil((initialDeadline - Date.now()) / 1_000)),
  );
  const currentItemId = session.items[index]?.id ?? "";
  const saveProgress = useCallback(
    (
      id: string,
      progress: Parameters<QuestionsRepository["saveProgress"]>[1],
    ) =>
      persistProgress([id, progress]).then(() => {
        void queryClient.invalidateQueries({
          queryKey: studyKeys.session(userId, moduleId, id),
          refetchType: "none",
        });
      }),
    [persistProgress, queryClient, userId, moduleId],
  );

  useEffect(() => {
    if (!effectiveTimeLimit || session.status !== "in_progress") return;
    const updateRemaining = () => {
      const remaining = Math.max(
        0,
        Math.ceil((deadline.current! - Date.now()) / 1000),
      );
      setRemainingSeconds(remaining);
      if (remaining === 0) {
        setTimeExpired(true);
        setReadyToFinish(true);
      }
    };
    updateRemaining();
    const interval = window.setInterval(updateRemaining, 1_000);
    return () => window.clearInterval(interval);
  }, [effectiveTimeLimit, session.status]);

  const stopwatch = useSessionStopwatch(
    session,
    currentItemId,
    session.status === "in_progress" &&
      !saving &&
      !readyToFinish &&
      !timeExpired &&
      session.items.some((item) => item.result === null),
    saveProgress,
    revealed,
  );
  const activeSeconds = stopwatch.itemSeconds;
  async function closeSession() {
    if (saving) return;
    setSaving(true);
    try {
      await stopwatch.flush();
      onClose();
    } catch {
      toast.add({
        data: { type: "error" },
        description:
          "Nie udało się zapisać czasu. Spróbuj ponownie przed wyjściem.",
      });
    } finally {
      setSaving(false);
    }
  }
  async function finish() {
    if (saving) return;
    setSaving(true);
    try {
      await stopwatch.flush();
      await completeSession(session.id);
      invalidateStudyData();
      setSession((current) => ({ ...current, status: "completed" }));
    } catch {
      toast.add({
        data: { type: "error" },
        description: "Nie udało się zakończyć sesji. Spróbuj ponownie.",
      });
    } finally {
      setSaving(false);
    }
  }
  const record = useCallback(
    async (rating: FsrsRating, selectedOptionId?: string) => {
      if (!session || saving) return;
      const item = session.items[index];
      const duration = activeSeconds();
      setSaving(true);
      try {
        await stopwatch.flush();
        await answerItem([item.id, rating, selectedOptionId, duration]);
        invalidateStudyData();
        const result: StudyResult = rating === 1 ? "forgotten" : "remembered";
        const items = session.items.map((entry) =>
          entry.id === item.id
            ? {
                ...entry,
                result,
                rating,
                selectedOptionId: selectedOptionId ?? null,
                activeDurationSeconds: duration,
              }
            : entry,
        );
        setSession({ ...session, items });
        const next = items.findIndex((entry) => entry.result === null);
        if (next < 0) setReadyToFinish(true);
        else {
          setIndex(next);
          setRevealed(false);
        }
      } catch {
        toast.add({
          data: { type: "error" },
          description: "Nie udało się zapisać odpowiedzi.",
        });
      } finally {
        setSaving(false);
      }
    },
    [
      activeSeconds,
      index,
      answerItem,
      saving,
      session,
      stopwatch,
      invalidateStudyData,
    ],
  );
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (
        event.repeat ||
        event.ctrlKey ||
        event.metaKey ||
        event.altKey ||
        saving ||
        readyToFinish ||
        timeExpired ||
        session.status !== "in_progress"
      )
        return;
      const target = event.target;
      if (
        target instanceof HTMLElement &&
        target.closest(
          "button, input, select, textarea, [contenteditable=true], [role=dialog]",
        )
      )
        return;
      const current = session.items[index];
      if (session.mode === "flashcards") {
        if (event.code === "Space" && !revealed) {
          event.preventDefault();
          setRevealed(true);
        } else if (revealed && /^[1-4]$/.test(event.key)) {
          event.preventDefault();
          void record(Number(event.key) as FsrsRating);
        }
      } else if (!revealed && /^[1-9]$/.test(event.key)) {
        const option = current.options[Number(event.key) - 1];
        if (option) {
          event.preventDefault();
          void choose(option.id);
        }
      } else if (
        revealed &&
        current.result &&
        (event.code === "Space" || event.key === "Enter")
      ) {
        event.preventDefault();
        advanceTest();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  });
  const successful = session.items.filter(
    (item) => item.result === "remembered" || item.result === "correct",
  ).length;
  const failed = session.items.filter(
    (item) => item.result === "forgotten" || item.result === "incorrect",
  ).length;
  const answered = successful + failed;
  const ratingCounts = session.items.reduce<Record<FsrsRating, number>>(
    (counts, item) => {
      if (item.rating) counts[item.rating] += 1;
      return counts;
    },
    { 1: 0, 2: 0, 3: 0, 4: 0 },
  );
  if (session.status === "completed")
    return (
      <main className="grid flex-1 place-items-center p-5">
        <div className="w-full max-w-xl rounded-2xl border p-8 text-center">
          <h1 className="text-3xl font-semibold">Sesja ukończona</h1>
          <p className="mt-3 text-muted-foreground">
            {session.mode === "test"
              ? `Wynik: ${successful} z ${answered}`
              : `Oceniono ${answered} ${flashcardCountLabel(answered)}`}
          </p>
          {session.mode === "test" ? (
            <div className="mt-6 grid grid-cols-2 gap-3">
              <ResultCard value={successful} label="Poprawne" emphasized />
              <ResultCard value={failed} label="Błędne" />
            </div>
          ) : (
            <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
              <ResultCard value={ratingCounts[1]} label={ratingLabels[1]} />
              <ResultCard value={ratingCounts[2]} label={ratingLabels[2]} />
              <ResultCard
                value={ratingCounts[3]}
                label={ratingLabels[3]}
                emphasized
              />
              <ResultCard value={ratingCounts[4]} label={ratingLabels[4]} />
            </div>
          )}
          <p className="mt-4 text-sm text-muted-foreground">
            Aktywna nauka: {formatSessionTime(stopwatch.seconds)}
          </p>
          <Button className="mt-6" onClick={() => void closeSession()}>
            {onCloseLabel}
          </Button>
        </div>
      </main>
    );
  if (session.status === "abandoned")
    return <LoadError message="Ta sesja została przerwana." onBack={onClose} />;
  if (readyToFinish)
    return (
      <main className="grid flex-1 place-items-center p-8">
        <div className="space-y-4 text-center">
          <h1 className="text-2xl font-semibold">
            {timeExpired
              ? "Upłynął limit czasu sesji"
              : "Wszystkie odpowiedzi zapisane"}
          </h1>
          <p>
            {timeExpired
              ? "Zakończ sesję i zobacz krótkie podsumowanie."
              : "Zakończ sesję, aby zobaczyć podsumowanie."}
          </p>
          <p className="text-sm text-muted-foreground">
            Czas sesji: {formatSessionTime(stopwatch.seconds)}
          </p>
          <Button
            loading={saving}
            loadingText="Zapisywanie…"
            disabled={saving}
            onClick={() => void finish()}
          >
            Zakończ sesję
          </Button>
          <Button
            variant="outline"
            disabled={saving}
            onClick={() => void closeSession()}
          >
            Wróć do bazy pytań
          </Button>
        </div>
      </main>
    );
  const item = session.items[index];
  const correct = item.options.find((option) => option.isCorrect)!;
  const showFlashcardOptions =
    session.mode === "flashcards" &&
    !hideFlashcardOptions &&
    item.options.length >= 2;
  async function choose(optionId?: string, retry = false) {
    if (saving || (revealed && !retry) || !answerGuard.current.claim(item.id))
      return;
    const { result, rating, selectedOptionId } = getTestAnswer(
      item.options,
      optionId,
    );
    setFailedTimeoutId(null);
    const duration = activeSeconds();

    setRevealed(true);
    setSaving(true);
    setSession((current) =>
      current
        ? {
            ...current,
            items: current.items.map((entry) =>
              entry.id === item.id
                ? {
                    ...entry,
                    selectedOptionId,
                    result,
                    rating,
                    activeDurationSeconds: duration,
                  }
                : entry,
            ),
          }
        : current,
    );

    try {
      await stopwatch.flush();
      await answerItem([item.id, rating, optionId, duration]);
      invalidateStudyData();
    } catch {
      answerGuard.current.release(item.id);
      if (optionId === undefined) setFailedTimeoutId(item.id);
      else setRevealed(false);
      setSession((current) =>
        current
          ? {
              ...current,
              items: current.items.map((entry) =>
                entry.id === item.id
                  ? {
                      ...entry,
                      selectedOptionId: null,
                      result: null,
                      rating: null,
                      activeDurationSeconds: item.activeDurationSeconds,
                    }
                  : entry,
              ),
            }
          : current,
      );
      toast.add({
        data: { type: "error" },
        description: "Nie udało się zapisać odpowiedzi.",
      });
    } finally {
      setSaving(false);
    }
  }

  function advanceTest() {
    if (!item.result || saving) return;
    const next = session.items.findIndex((entry) => entry.result === null);
    if (next < 0) setReadyToFinish(true);
    else {
      setIndex(next);
      setRevealed(false);
    }
  }

  return (
    <main className="min-h-0 flex-1 overflow-y-auto p-5 sm:p-8">
      <AppHeaderActions>
        <Button
          type="button"
          size="sm"
          variant="outline"
          aria-label={onCloseLabel}
          disabled={saving}
          onClick={() => void closeSession()}
        >
          <ArrowLeft />
          <span className="hidden sm:inline">Wyjdź</span>
        </Button>
      </AppHeaderActions>
      <div className="mx-auto max-w-3xl">
        {stopwatch.syncFailed && (
          <Alert variant="destructive" className="mb-4">
            <AlertDescription>
              <p>
                Nie udało się zapisać czasu sesji. Zapisz postęp przed zmianą
                urządzenia.
              </p>
              <Button
                className="mt-2"
                size="sm"
                variant="outline"
                onClick={() => void stopwatch.flush().catch(() => {})}
              >
                Ponów zapis
              </Button>
            </AlertDescription>
          </Alert>
        )}
        <div className="mb-4 flex flex-wrap justify-between gap-2 text-sm text-muted-foreground">
          <span>
            Pytanie {index + 1} z {session.items.length}
          </span>
          <span>Czas sesji: {formatSessionTime(stopwatch.seconds)}</span>
          <span>
            {remainingSeconds === null
              ? studyModeLabel(session.mode)
              : `Pozostało ${formatCountdown(remainingSeconds)}`}
          </span>
        </div>
        <Progress value={((index + 1) / session.items.length) * 100} />
        <p className="mt-2 hidden text-xs text-muted-foreground sm:block">
          {session.mode === "flashcards"
            ? "Skróty: spacja — pokaż odpowiedź, 1–4 — ocena"
            : "Skróty: 1–9 — odpowiedź, spacja lub Enter — następne pytanie"}
        </p>
        {flashcardTimerSeconds !== null && (
          <FlashcardTimer
            key={item.id}
            seconds={flashcardTimerSeconds}
            elapsedSeconds={stopwatch.questionSeconds}
            revealed={revealed}
            onExpire={session.mode === "test" ? () => void choose() : undefined}
          />
        )}
        <section className="mt-8 rounded-2xl border p-8 text-center">
          <h1 className="text-2xl font-semibold sm:text-3xl">
            {item.question}
          </h1>
          {session.mode === "test" ? (
            <div className="mt-8 space-y-2 text-left">
              {item.options.map((option, optionIndex) => {
                const optionState = getTestOptionState(
                  option,
                  item.selectedOptionId,
                  revealed,
                  item.result,
                );
                const state =
                  optionState === "correct"
                    ? "border-primary bg-primary/10"
                    : optionState === "incorrect"
                      ? "border-destructive bg-destructive/10"
                      : "";
                return (
                  <Button
                    key={option.id}
                    type="button"
                    variant="outline"
                    disabled={revealed || saving}
                    className={`h-auto w-full justify-start whitespace-normal rounded-xl border p-4 text-left ${state}`}
                    onClick={() => void choose(option.id)}
                  >
                    {String.fromCharCode(65 + optionIndex)}. {option.content}
                  </Button>
                );
              })}
            </div>
          ) : (
            <>
              {showFlashcardOptions && (
                <ol className="mt-8 space-y-2 text-left">
                  {item.options.map((option, optionIndex) => (
                    <li
                      key={option.id}
                      className={`rounded-xl border p-4 ${
                        revealed && option.isCorrect
                          ? "border-primary bg-primary/10 font-medium text-primary"
                          : ""
                      }`}
                    >
                      {String.fromCharCode(65 + optionIndex)}. {option.content}
                      {revealed && option.isCorrect ? " ✓" : ""}
                    </li>
                  ))}
                </ol>
              )}
              {revealed ? (
                showFlashcardOptions ? (
                  <p className="mt-5 text-sm text-muted-foreground">
                    Prawidłowa odpowiedź została oznaczona powyżej.
                  </p>
                ) : (
                  <div className="mt-10 border-t pt-8">
                    <p className="text-sm text-muted-foreground">
                      Poprawna odpowiedź
                    </p>
                    <p className="mt-2 text-lg">{correct.content}</p>
                  </div>
                )
              ) : (
                <Button
                  className="mt-10"
                  variant="outline"
                  onClick={() => setRevealed(true)}
                >
                  <Eye /> Pokaż prawidłową odpowiedź
                </Button>
              )}
            </>
          )}
          {revealed && item.explanation && (
            <div className="mt-6 rounded-xl bg-muted p-4 text-left">
              <p className="text-sm font-medium">Wyjaśnienie</p>
              <p className="mt-2 whitespace-pre-wrap text-sm">
                {item.explanation}
              </p>
            </div>
          )}
        </section>
        {failedTimeoutId === item.id && (
          <Button
            className="mt-4 w-full"
            variant="outline"
            disabled={saving}
            onClick={() => void choose(undefined, true)}
          >
            Ponów zapis błędnej odpowiedzi
          </Button>
        )}
        {revealed &&
          (session.mode === "flashcards" ? (
            <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
              <Button
                size="lg"
                variant="destructive"
                disabled={saving}
                onClick={() => void record(1)}
              >
                {ratingLabels[1]}
              </Button>
              <Button
                size="lg"
                variant="outline"
                disabled={saving}
                onClick={() => void record(2)}
              >
                {ratingLabels[2]}
              </Button>
              <Button
                size="lg"
                disabled={saving}
                onClick={() => void record(3)}
              >
                {ratingLabels[3]}
              </Button>
              <Button
                size="lg"
                variant="secondary"
                disabled={saving}
                onClick={() => void record(4)}
              >
                {ratingLabels[4]}
              </Button>
            </div>
          ) : (
            <Button
              className="mt-4 w-full"
              size="lg"
              disabled={!item.result}
              loading={saving}
              loadingText="Zapisywanie…"
              onClick={() => void advanceTest()}
            >
              Następne pytanie
            </Button>
          ))}
      </div>
    </main>
  );
}

function ResultCard({
  value,
  label,
  emphasized = false,
}: {
  value: number;
  label: string;
  emphasized?: boolean;
}) {
  return (
    <div
      className={`rounded-xl p-4 ${emphasized ? "bg-primary/10" : "bg-muted"}`}
    >
      <p className="text-2xl font-semibold">{value}</p>
      <p className="text-sm">{label}</p>
    </div>
  );
}

function flashcardCountLabel(count: number) {
  if (count === 1) return "fiszkę";
  const lastTwo = count % 100;
  const last = count % 10;
  if (lastTwo < 12 || lastTwo > 14) {
    if (last >= 2 && last <= 4) return "fiszki";
  }
  return "fiszek";
}

function formatCountdown(seconds: number) {
  const minutes = Math.floor(seconds / 60);
  return `${minutes}:${String(seconds % 60).padStart(2, "0")}`;
}
