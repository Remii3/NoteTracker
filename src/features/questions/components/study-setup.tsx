import { ChapterPicker } from "@/features/notes/components/chapter-picker";
import { userKeys } from "@/lib/query-keys";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { ModalStatus } from "@/components/modal-status";
import { QuestionLocationSelect } from "./question-location-select";
import { ratingLabels } from "../model/study-labels";
import { useId, useRef, useState } from "react";
import type { Chapter, Topic } from "@/features/notes/types/model";
import type { StudyMode, StudyScope } from "../model/types";
import type { QuestionsRepository } from "../data/questions-repository";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { parseTimerSeconds } from "../model/flashcard-timer";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { questionAvailabilityQueryOptions } from "../data/question-query";
import { useChapterTopics } from "../hooks/use-chapter-topics";
import { SectionError } from "./section-error";

const SCOPE_LABELS: Record<StudyScope, string> = {
  all: "Wszystkie rozdziały",
  chapter: "Wybrany rozdział",
  topic: "Wybrany temat",
  random_chapters: "Losowe rozdziały",
  unassigned: "Nieprzypisane",
};

export function RatingFilter({
  value,
  onChange,
}: {
  value: number[];
  onChange: (value: number[]) => void;
}) {
  return (
    <fieldset className="rounded-xl border p-4">
      <legend className="px-1 text-sm font-medium">
        Ostatnia ocena fiszkowa
      </legend>
      <div className="flex flex-wrap gap-x-4 gap-y-3 pt-1">
        {[
          [1, ratingLabels[1]],
          [2, ratingLabels[2]],
          [3, ratingLabels[3]],
          [4, ratingLabels[4]],
          [0, "Jeszcze nie ocenione"],
        ].map(([rating, label]) => (
          <label key={rating} className="flex items-center gap-2 text-sm">
            <Checkbox
              checked={value.includes(Number(rating))}
              onCheckedChange={(checked) =>
                onChange(
                  checked
                    ? [...value, Number(rating)]
                    : value.filter((entry) => entry !== Number(rating)),
                )
              }
            />
            {label}
          </label>
        ))}
      </div>
      <p className="mt-2 text-xs text-muted-foreground">
        Brak zaznaczenia oznacza wszystkie oceny. Uwzględniamy wyłącznie
        odpowiedzi z fiszek.
      </p>
    </fieldset>
  );
}

export function StudySetup({
  moduleId,
  questionIds,
  mode,
  chapters,
  repository,
  loadTopics,
  onClose,
  onOpenSession,
}: {
  moduleId: string;
  questionIds?: string[];
  mode: StudyMode;
  chapters: Chapter[];
  repository: QuestionsRepository;
  loadTopics: (id: string) => Promise<Topic[] | null>;
  onClose: () => void;
  onOpenSession: (mode: StudyMode, id: string) => void;
}) {
  const titleRef = useRef<HTMLHeadingElement>(null);
  const formId = useId();
  const [scope, setScope] = useState<StudyScope>("all");
  const [chapterId, setChapterId] = useState("");
  const [topicId, setTopicId] = useState("");
  const topicResource = useChapterTopics(chapterId, loadTopics);
  const topics = topicResource.topics;
  const [count, setCount] = useState(questionIds ? "all" : "20");
  const [ratings, setRatings] = useState<number[]>([]);
  const [hideFlashcardOptions, setHideFlashcardOptions] = useState(false);
  const [timerEnabled, setTimerEnabled] = useState(false);
  const [timerSeconds, setTimerSeconds] = useState("30");
  const validTimerSeconds = parseTimerSeconds(timerSeconds);
  const [creating, setCreating] = useState(false);
  const pending = useRef(false);
  const [error, setError] = useState<string | null>(null);
  function requestClose() {
    if (!pending.current) onClose();
  }
  const queryClient = useQueryClient();
  const createSession = useMutation({
    mutationFn: (input: Parameters<QuestionsRepository["createSession"]>[0]) =>
      repository.createSession(input),
  });
  const availability = useQuery(
    questionAvailabilityQueryOptions(
      moduleId,
      {
        chapterId:
          scope === "chapter" || scope === "topic"
            ? chapterId || undefined
            : undefined,
        topicId: scope === "topic" ? topicId || undefined : undefined,
        onlyUnassigned: scope === "unassigned",
        ratings: mode === "flashcards" ? ratings : undefined,
        questionIds,
      },
      repository,
    ),
  );
  const scopeAvailability = availability.data;
  const availabilityError = availability.isError;
  const availableCount =
    mode === "test"
      ? scopeAvailability?.testQuestionsCount
      : scopeAvailability?.flashcardsCount;
  const cannotStart =
    availability.isPending ||
    availabilityError ||
    (scope === "topic" && (topicResource.loading || topicResource.failed)) ||
    (timerEnabled && validTimerSeconds === null) ||
    !scopeAvailability ||
    !availableCount ||
    (scope === "chapter" && !chapterId) ||
    (scope === "topic" && !topicId);
  async function start() {
    if (pending.current || cannotStart) return;
    pending.current = true;
    setCreating(true);
    setError(null);
    try {
      const id = await createSession.mutateAsync({
        mode,
        ratings: mode === "flashcards" ? ratings : undefined,
        questionIds,
        scope,
        chapterId:
          scope === "chapter" || scope === "topic"
            ? chapterId || undefined
            : undefined,
        topicId: scope === "topic" ? topicId || undefined : undefined,
        randomChapterCount: 3,
        questionCount: count === "all" ? null : Number(count),
        hideFlashcardOptions: mode === "flashcards" && hideFlashcardOptions,
        questionTimerSeconds: timerEnabled ? validTimerSeconds : null,
      });
      void queryClient.invalidateQueries({
        queryKey: userKeys.all,
        refetchType: "none",
      });
      onOpenSession(mode, id);
    } catch (caught) {
      setError(
        caught instanceof Error
          ? caught.message
          : "Nie udało się rozpocząć sesji.",
      );
      setCreating(false);
      pending.current = false;
    }
  }
  return (
    <Dialog open onOpenChange={(open) => !open && requestClose()}>
      <DialogContent
        initialFocus={titleRef}
        showCloseButton={!creating}
        className="flex max-h-[calc(100dvh-2rem)] flex-col overflow-hidden sm:max-w-xl"
      >
        <ModalStatus
          message={
            creating
              ? "Tworzenie sesji…"
              : availability.isPending
                ? "Sprawdzanie dostępnych pytań…"
                : undefined
          }
        />
        <form
          noValidate
          className="flex min-h-0 flex-1 flex-col gap-6"
          onSubmit={(event) => {
            event.preventDefault();
            void start();
          }}
        >
          <DialogHeader className="shrink-0">
            <DialogTitle ref={titleRef} tabIndex={-1}>
              {mode === "test" ? "Rozpocznij test" : "Rozpocznij fiszki"}
            </DialogTitle>
            <DialogDescription>
              Wybierz zakres pytań do sesji.
            </DialogDescription>
          </DialogHeader>
          <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain pr-1 pb-1">
            <fieldset
              aria-label="Konfiguracja sesji"
              aria-busy={creating}
              disabled={creating}
              className="flex min-w-0 flex-col gap-5"
            >
              {questionIds ? (
                <p>Zaznaczone pytania: {questionIds.length}</p>
              ) : (
                <div className="grid gap-2">
                  <label htmlFor={`${formId}-scope`} className="font-medium">
                    Zakres
                  </label>
                  <Select
                    name="scope"
                    value={scope}
                    disabled={creating}
                    onValueChange={(value) => {
                      if (value) setScope(value as StudyScope);
                    }}
                  >
                    <SelectTrigger id={`${formId}-scope`} className="w-full">
                      <SelectValue>{SCOPE_LABELS[scope]}</SelectValue>
                    </SelectTrigger>
                    <SelectContent>
                      {Object.entries(SCOPE_LABELS).map(([value, label]) => (
                        <SelectItem key={value} value={value}>
                          {label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              )}
              {mode === "flashcards" && !questionIds && (
                <RatingFilter
                  value={ratings}
                  onChange={(value) => {
                    setRatings(value);
                  }}
                />
              )}
              {(scope === "chapter" || scope === "topic") && (
                <div className="grid gap-2">
                  <label htmlFor={`${formId}-chapter`} className="font-medium">
                    Rozdział
                  </label>
                  <ChapterPicker
                    chapters={chapters}
                    value={chapterId}
                    id={`${formId}-chapter`}
                    required
                    disabled={creating}
                    onValueChange={(id) => {
                      setChapterId(id);
                      setTopicId("");
                    }}
                  />
                </div>
              )}
              {scope === "topic" && (
                <QuestionLocationSelect
                  label="Temat"
                  required
                  description={
                    !chapterId
                      ? "Najpierw wybierz rozdział."
                      : topicResource.loading
                        ? "Ładowanie tematów…"
                        : topicResource.failed
                          ? "Nie udało się pobrać tematów. Użyj przycisku Ponów."
                          : undefined
                  }
                  value={topicId}
                  items={topics}
                  disabled={
                    creating ||
                    !chapterId ||
                    topicResource.loading ||
                    topicResource.failed
                  }
                  placeholder={
                    topicResource.loading
                      ? "Ładowanie tematów…"
                      : "Wyszukaj temat…"
                  }
                  onChange={setTopicId}
                />
              )}
              <div className="grid gap-2">
                <label htmlFor={`${formId}-count`} className="font-medium">
                  Liczba pytań
                </label>
                <Select
                  name="questionCount"
                  value={count}
                  disabled={creating}
                  onValueChange={(value) => {
                    if (value) setCount(value);
                  }}
                >
                  <SelectTrigger id={`${formId}-count`} className="w-full">
                    <SelectValue>
                      {count === "all" ? "Wszystkie" : count}
                    </SelectValue>
                  </SelectTrigger>
                  <SelectContent>
                    {["10", "20", "50", "100", "all"].map((value) => (
                      <SelectItem key={value} value={value}>
                        {value === "all" ? "Wszystkie" : value}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              {mode === "flashcards" && (
                <div className="flex items-center justify-between gap-4 rounded-xl border p-4">
                  <div>
                    <p className="font-medium">Ukryj odpowiedzi</p>
                    <p
                      id={`${formId}-hide-help`}
                      className="mt-1 text-sm text-muted-foreground"
                    >
                      Warianty A, B, C, D nie będą widoczne przed odwróceniem
                      fiszki.
                    </p>
                  </div>
                  <Switch
                    aria-label="Ukryj odpowiedzi"
                    aria-describedby={`${formId}-hide-help`}
                    checked={hideFlashcardOptions}
                    size="lg"
                    onCheckedChange={setHideFlashcardOptions}
                  />
                </div>
              )}
              <div className="space-y-4 rounded-xl border p-4">
                <div className="flex items-center justify-between gap-4">
                  <div>
                    <p className="font-medium">Timer na pytanie</p>
                    <p
                      id={`${formId}-timer-help`}
                      className="mt-1 text-sm text-muted-foreground"
                    >
                      {mode === "test"
                        ? "Po upływie czasu pytanie zostanie oznaczone jako błędne."
                        : "Spokojne przypomnienie o upływie czasu. Uczysz się dalej we własnym tempie."}
                    </p>
                  </div>
                  <Switch
                    aria-label="Timer na pytanie"
                    aria-describedby={`${formId}-timer-help`}
                    checked={timerEnabled}
                    size="lg"
                    onCheckedChange={setTimerEnabled}
                  />
                </div>
                {timerEnabled && (
                  <label className="grid gap-2">
                    <span className="font-medium">
                      Czas na pytanie (sekundy)
                    </span>
                    <Input
                      type="number"
                      required
                      min="0"
                      max="86400"
                      aria-describedby={
                        validTimerSeconds === null
                          ? `${formId}-timer-error`
                          : undefined
                      }
                      step="any"
                      value={timerSeconds}
                      onChange={(event) => setTimerSeconds(event.target.value)}
                      aria-invalid={
                        validTimerSeconds === null || validTimerSeconds > 86400
                      }
                    />
                    {(validTimerSeconds === null ||
                      validTimerSeconds > 86400) && (
                      <span
                        id={`${formId}-timer-error`}
                        className="block text-sm text-destructive"
                      >
                        Podaj liczbę większą od 0 i nie większą niż 86400.
                      </span>
                    )}
                  </label>
                )}
              </div>
              {availability.isPending && (
                <p className="text-sm text-muted-foreground">
                  Sprawdzanie dostępnych pytań…
                </p>
              )}
              <p
                role="status"
                aria-atomic="true"
                className="text-sm text-muted-foreground empty:hidden"
              >
                {scopeAvailability && (
                  <>
                    Dostępnych pytań: {availableCount ?? 0}.
                    {scope !== "random_chapters" && (
                      <>
                        {" "}
                        Sesja obejmie{" "}
                        {count === "all"
                          ? (availableCount ?? 0)
                          : Math.min(Number(count), availableCount ?? 0)}{" "}
                        pytań.
                      </>
                    )}
                  </>
                )}
              </p>
              {scope === "topic" && topicResource.failed && (
                <SectionError
                  message="Nie udało się pobrać tematów."
                  onRetry={topicResource.retry}
                />
              )}
              {availabilityError && (
                <SectionError
                  message="Nie udało się sprawdzić dostępnych pytań."
                  onRetry={() => void availability.refetch()}
                />
              )}
            </fieldset>
          </div>
          {error && <SectionError message={error} focusOnMount />}
          <DialogFooter className="shrink-0 border-t pt-4">
            <Button
              type="button"
              variant="outline"
              disabled={creating}
              onClick={requestClose}
            >
              Anuluj
            </Button>
            <Button
              type="submit"
              disabled={Boolean(cannotStart)}
              loading={creating}
              loadingText="Tworzenie…"
            >
              Rozpocznij
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
