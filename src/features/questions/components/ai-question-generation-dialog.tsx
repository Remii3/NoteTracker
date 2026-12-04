import { useChapterChoices } from "@/features/notes/hooks/use-chapter-choices";
import { Input } from "@/components/ui/input";
import { aiKeys } from "@/lib/query-keys";
import { SelectControl } from "@/components/ui/select-control";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useApproveQuestions } from "../hooks/use-question-mutations";
import { UnsavedChangesDialog } from "@/components/unsaved-changes-dialog";
import { ModalStatus } from "@/components/modal-status";
import { useUnsavedChanges } from "@/hooks/use-unsaved-changes";
import { SectionError } from "./section-error";
import { useEffect, useId, useMemo, useRef, useState } from "react";
import { ChevronDown, RefreshCw, Sparkles, Trash2 } from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { toast } from "@/components/ui/toast-manager";
import type { Chapter, Topic } from "@/features/notes/types/model";
import type { QuestionGenerationService } from "../data/question-generation-service";
import type { QuestionsRepository } from "../data/questions-repository";
import {
  createQuestionFormValue,
  validateQuestionForm,
  type QuestionFormValue,
} from "../model/question-form";
import type {
  GeneratedQuestionProposal,
  GeneratedTopicQuestions,
} from "../model/types";
import { QuestionFormFields } from "./question-form-fields";

type Props = {
  moduleId: string;
  chapters: Chapter[];
  service: QuestionGenerationService;
  repository: QuestionsRepository;
  loadTopics: (chapterId: string) => Promise<Topic[] | null>;
  onClose: () => void;
  onApproved: () => Promise<void>;
};

export function AiQuestionGenerationDialog({
  moduleId,
  chapters,
  service,
  repository,
  loadTopics,
  onClose,
  onApproved,
}: Props) {
  const [chapterSearch, setChapterSearch] = useState("");
  const chapterChoices = useChapterChoices(chapters, chapterSearch);
  const queryClient = useQueryClient();
  const generateMutation = useMutation({
    mutationFn: (input: Parameters<QuestionGenerationService["generate"]>[0]) =>
      service.generate(input),
  });
  const rerollMutation = useMutation({
    mutationFn: (input: Parameters<QuestionGenerationService["reroll"]>[0]) =>
      service.reroll(input),
  });
  const approveQuestions = useApproveQuestions(repository);
  const titleRef = useRef<HTMLHeadingElement>(null);
  const formId = useId();
  const previewFocus = useRef<string | null>(null);
  const [step, setStep] = useState<"scope" | "preview">("scope");
  const [topicsByChapter, setTopicsByChapter] = useState<
    Record<string, Topic[]>
  >({});
  const [loadingChapterIds, setLoadingChapterIds] = useState<Set<string>>(
    new Set(),
  );
  const [selectedTopicIds, setSelectedTopicIds] = useState<Set<string>>(
    new Set(),
  );
  const [questionCount, setQuestionCount] = useState(1);
  const [maxTopics, setMaxTopics] = useState(5);
  const [generatedTopics, setGeneratedTopics] = useState<
    GeneratedTopicQuestions[]
  >([]);
  const [generating, setGenerating] = useState(false);
  const [approving, setApproving] = useState(false);
  const [rerollingId, setRerollingId] = useState<string | null>(null);
  const pending = useRef(false);
  const [hasDraft, setHasDraft] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [approvedResult, setApprovedResult] = useState<{
    created: number;
    duplicatesSkipped: number;
  } | null>(null);
  const close = useUnsavedChanges({
    dirty: hasDraft && approvedResult === null,
    busy: () => pending.current,
    onClose,
  });
  const questions = useMemo(
    () => generatedTopics.flatMap((topic) => topic.questions),
    [generatedTopics],
  );

  useEffect(() => {
    let cancelled = false;
    void queryClient
      .fetchQuery({
        queryKey: aiKeys.config,
        queryFn: () => service.getConfig(),
      })
      .then((config) => {
        if (!cancelled) setMaxTopics(config.maxTopics);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [service, queryClient]);

  useEffect(() => {
    titleRef.current?.focus();
  }, [step]);
  useEffect(() => {
    if (previewFocus.current) {
      document
        .getElementById(`${formId}-question-${previewFocus.current}`)
        ?.focus();
      previewFocus.current = null;
    }
  }, [formId, generatedTopics]);
  async function ensureTopics(chapterId: string) {
    if (topicsByChapter[chapterId]) return topicsByChapter[chapterId];
    setLoadingChapterIds((current) => new Set(current).add(chapterId));
    try {
      if (!(await chapterChoices.ensure(chapterId)))
        throw new Error("Nie udało się pobrać rozdziału.");
      const topics = await loadTopics(chapterId);
      if (!topics) throw new Error("Nie udało się pobrać tematów.");
      setTopicsByChapter((current) => ({ ...current, [chapterId]: topics }));
      return topics;
    } catch (error) {
      setError(
        error instanceof Error
          ? error.message
          : "Nie udało się pobrać tematów.",
      );
      return null;
    } finally {
      setLoadingChapterIds((current) => {
        const next = new Set(current);
        next.delete(chapterId);
        return next;
      });
    }
  }

  function toggleTopic(topicId: string) {
    if (pending.current || approvedResult) return;
    setSelectedTopicIds((current) => {
      const next = new Set(current);
      if (next.has(topicId)) next.delete(topicId);
      else if (next.size < maxTopics) next.add(topicId);
      else
        toast.add({
          data: { type: "error" },
          description: `Możesz wybrać maksymalnie ${maxTopics} tematów.`,
        });
      return next;
    });
  }

  async function toggleChapter(chapterId: string) {
    if (pending.current || approvedResult) return;
    const topics = await ensureTopics(chapterId);
    if (pending.current || !topics?.length) return;
    const ids = topics.map((topic) => topic.id);
    setSelectedTopicIds((current) => {
      const next = new Set(current);
      const allSelected = ids.every((id) => next.has(id));
      if (allSelected) {
        ids.forEach((id) => next.delete(id));
        return next;
      }
      const missing = ids.filter((id) => !next.has(id));
      if (next.size + missing.length > maxTopics) {
        toast.add({
          data: { type: "error" },
          description: `Cały rozdział przekracza limit ${maxTopics} tematów. Wybierz tematy pojedynczo.`,
        });
        return current;
      }
      missing.forEach((id) => next.add(id));
      return next;
    });
  }

  async function generate() {
    if (pending.current || !selectedTopicIds.size) return;
    pending.current = true;
    setError(null);
    setGenerating(true);
    try {
      const result = await generateMutation.mutateAsync({
        moduleId,
        topicIds: [...selectedTopicIds],
        questionCount,
      });
      setMaxTopics(result.maxTopics);
      setGeneratedTopics(result.topics);
      setHasDraft(true);
      setStep("preview");
      const cachedCount = result.topics.filter((topic) => topic.cached).length;
      if (cachedCount) {
        toast.add({
          data: { type: "success" },
          description: `Wykorzystano zapisane propozycje dla ${cachedCount} ${cachedCount === 1 ? "tematu" : "tematów"}.`,
        });
      }
    } catch (error) {
      setError(
        error instanceof Error
          ? error.message
          : "Nie udało się wygenerować pytań.",
      );
    } finally {
      pending.current = false;
      setGenerating(false);
    }
  }

  function updateQuestion(id: string, form: QuestionFormValue) {
    if (pending.current || approvedResult) return;
    setGeneratedTopics((current) =>
      current.map((topic) => ({
        ...topic,
        questions: topic.questions.map((question) =>
          question.id === id
            ? {
                ...question,
                content: form.content,
                explanation: form.explanation,
                options: form.options,
              }
            : question,
        ),
      })),
    );
  }

  function removeQuestion(id: string) {
    if (pending.current || approvedResult) return;
    const index = questions.findIndex((question) => question.id === id);
    previewFocus.current =
      (questions[index + 1] ?? questions[index - 1])?.id ?? null;
    if (!previewFocus.current) titleRef.current?.focus();
    setGeneratedTopics((current) =>
      current
        .map((topic) => ({
          ...topic,
          questions: topic.questions.filter((question) => question.id !== id),
        }))
        .filter((topic) => topic.questions.length > 0),
    );
  }

  async function reroll(question: GeneratedQuestionProposal) {
    const topic = generatedTopics.find(
      (item) => item.topicId === question.topicId,
    );
    if (pending.current || approvedResult || !topic) return;
    pending.current = true;
    setError(null);
    setRerollingId(question.id);
    try {
      const replacement = await rerollMutation.mutateAsync({
        moduleId,
        topicId: question.topicId,
        replaceId: question.id,
        currentQuestions: topic.questions,
      });
      previewFocus.current = replacement.id;
      setGeneratedTopics((current) =>
        current.map((item) =>
          item.topicId === question.topicId
            ? {
                ...item,
                cached: false,
                questions: item.questions.map((candidate) =>
                  candidate.id === question.id ? replacement : candidate,
                ),
              }
            : item,
        ),
      );
    } catch (error) {
      setError(
        error instanceof Error
          ? error.message
          : "Nie udało się wygenerować pytania ponownie.",
      );
    } finally {
      pending.current = false;
      setRerollingId(null);
    }
  }

  async function approve() {
    if (pending.current || (!approvedResult && !questions.length)) return;
    if (!approvedResult) {
      const invalid = questions
        .map((question) =>
          validateQuestionForm(createQuestionFormValue(question)),
        )
        .find(Boolean);
      if (invalid) {
        setError(invalid);
        return;
      }
    }
    pending.current = true;
    setApproving(true);
    setError(null);
    let written = approvedResult;
    try {
      if (!written) {
        written = await approveQuestions.mutateAsync(
          questions.map((question) => ({
            topicId: question.topicId,
            content: question.content,
            explanation: question.explanation,
            options: question.options,
          })),
        );
        setApprovedResult(written);
      }
      await onApproved();
      toast.add({
        data: { type: "success" },
        description: `Utworzono: ${written.created}. Pominięto duplikaty: ${written.duplicatesSkipped}.`,
      });
      onClose();
    } catch (caught) {
      setError(
        written
          ? "Pytania zostały zapisane, ale nie udało się odświeżyć listy. Ponów odświeżenie."
          : caught instanceof Error
            ? caught.message
            : "Nie udało się zapisać pytań.",
      );
    } finally {
      pending.current = false;
      setApproving(false);
    }
  }

  const busy = generating || approving || rerollingId !== null;
  const locked = busy || approvedResult !== null;
  return (
    <Dialog open onOpenChange={(open) => !open && close.requestClose()}>
      <DialogContent
        initialFocus={titleRef}
        showCloseButton={!busy}
        className="flex h-[min(52rem,calc(100dvh-2rem))] w-[min(70rem,calc(100vw-2rem))] max-w-none flex-col overflow-hidden sm:max-w-fit"
      >
        <UnsavedChangesDialog {...close.dialogProps} />
        <ModalStatus
          message={busy ? "Trwa przygotowywanie pytań…" : undefined}
        />
        <form
          noValidate
          className="flex min-h-0 flex-1 flex-col gap-6"
          onSubmit={(event) => {
            event.preventDefault();
            void (step === "scope" ? generate() : approve());
          }}
        >
          <DialogHeader>
            <DialogTitle ref={titleRef} tabIndex={-1}>
              Generuj pytania z AI
            </DialogTitle>
            <DialogDescription>
              {step === "scope"
                ? `Wybierz maksymalnie ${maxTopics} tematów. AI skorzysta wyłącznie z tekstu notatek.`
                : "Sprawdź i popraw propozycje przed dodaniem ich do bazy pytań."}
            </DialogDescription>
          </DialogHeader>

          <fieldset
            aria-label={
              step === "scope" ? "Zakres generowania" : "Propozycje pytań"
            }
            aria-busy={busy}
            disabled={locked}
            className="flex min-h-0 flex-1 flex-col overflow-hidden"
          >
            {step === "scope" ? (
              <div className="min-h-0 flex-1 overflow-y-auto pr-1">
                <div className="mb-5 flex flex-wrap items-end gap-4 rounded-xl border p-4">
                  <label className="space-y-2">
                    <span className="block font-medium">Pytania na temat</span>
                    <SelectControl
                      aria-label="Pytania na temat"
                      value={String(questionCount)}
                      onValueChange={(value) => setQuestionCount(Number(value))}
                      options={Array.from({ length: 10 }, (_, index) => ({
                        value: index + 1,
                        label: index + 1,
                      }))}
                    />
                  </label>
                  <p
                    role="status"
                    aria-atomic="true"
                    className="text-sm text-muted-foreground"
                  >
                    Wybrano {selectedTopicIds.size} / {maxTopics} tematów
                  </p>
                </div>
                <Input
                  aria-label="Szukaj rozdziału do generowania pytań"
                  placeholder="Szukaj rozdziału…"
                  value={chapterSearch}
                  onChange={(event) => setChapterSearch(event.target.value)}
                  className="mb-4"
                />
                <div className="space-y-3">
                  {chapterChoices.chapters.map((chapter) => {
                    const topics = topicsByChapter[chapter.id];
                    const selectedInChapter = topics?.filter((topic) =>
                      selectedTopicIds.has(topic.id),
                    ).length;
                    return (
                      <Collapsible
                        key={chapter.id}
                        className="group rounded-xl border px-4"
                        onOpenChange={(open) => {
                          if (open) void ensureTopics(chapter.id);
                        }}
                      >
                        <div className="flex items-center gap-3">
                          <CollapsibleTrigger className="group/trigger flex min-w-0 flex-1 items-center gap-3 rounded-md py-4 text-left outline-none focus-visible:ring-3 focus-visible:ring-ring/50">
                            <ChevronDown className="size-4 shrink-0 transition-transform group-data-panel-open/trigger:rotate-180" />
                            <span
                              id={`${formId}-chapter-${chapter.id}`}
                              className="min-w-0 flex-1 font-medium"
                            >
                              {chapter.title}
                            </span>
                            {selectedInChapter ? (
                              <span className="text-xs text-muted-foreground">
                                Wybrano: {selectedInChapter}
                              </span>
                            ) : null}
                          </CollapsibleTrigger>
                          <Button
                            loading={loadingChapterIds.has(chapter.id)}
                            loadingText="Ładowanie…"
                            type="button"
                            size="sm"
                            variant="outline"
                            disabled={
                              locked || loadingChapterIds.has(chapter.id)
                            }
                            aria-describedby={`${formId}-chapter-${chapter.id}`}
                            onClick={(event) => {
                              event.preventDefault();
                              void toggleChapter(chapter.id);
                            }}
                          >
                            {topics?.length &&
                            topics.every((topic) =>
                              selectedTopicIds.has(topic.id),
                            )
                              ? "Odznacz cały"
                              : "Wybierz cały"}
                          </Button>
                        </div>
                        <CollapsibleContent>
                          <div className="space-y-2 pb-4 pl-7">
                            {loadingChapterIds.has(chapter.id) && !topics ? (
                              <p className="text-sm text-muted-foreground">
                                Wczytywanie tematów…
                              </p>
                            ) : topics?.length ? (
                              topics.map((topic) => (
                                <label
                                  key={topic.id}
                                  className="flex cursor-pointer items-center gap-3 rounded-lg px-3 py-2 hover:bg-muted"
                                >
                                  <Checkbox
                                    checked={selectedTopicIds.has(topic.id)}
                                    onCheckedChange={() =>
                                      toggleTopic(topic.id)
                                    }
                                  />
                                  <span>{topic.title}</span>
                                </label>
                              ))
                            ) : (
                              <p className="text-sm text-muted-foreground">
                                Ten rozdział nie ma tematów.
                              </p>
                            )}
                          </div>
                        </CollapsibleContent>
                      </Collapsible>
                    );
                  })}
                  {(chapterChoices.hasMore || chapterChoices.failed) && (
                    <Button
                      type="button"
                      variant="outline"
                      loading={chapterChoices.loading}
                      disabled={chapterChoices.loading || locked}
                      onClick={() =>
                        void (chapterChoices.failed
                          ? chapterChoices.retry()
                          : chapterChoices.loadMore())
                      }
                    >
                      {chapterChoices.failed
                        ? "Spróbuj ponownie"
                        : "Pokaż więcej rozdziałów"}
                    </Button>
                  )}
                </div>
              </div>
            ) : (
              <div className="min-h-0 flex-1 overflow-y-auto pr-1">
                <div className="space-y-7">
                  {generatedTopics.map((topic) => (
                    <section key={topic.topicId}>
                      <div className="mb-3 flex items-center gap-2">
                        <h3 className="font-semibold">
                          {topic.chapterTitle} · {topic.topicTitle}
                        </h3>
                        {topic.cached && (
                          <span className="rounded-full bg-muted px-2 py-1 text-xs text-muted-foreground">
                            Zapisane
                          </span>
                        )}
                      </div>
                      <div className="space-y-4">
                        {topic.questions.map((question, index) => (
                          <fieldset
                            key={question.id}
                            aria-labelledby={`${formId}-question-${question.id}`}
                            className="rounded-xl border p-5"
                          >
                            <legend
                              id={`${formId}-question-${question.id}`}
                              tabIndex={-1}
                              className="font-medium"
                            >
                              Pytanie {index + 1} · {topic.topicTitle}
                            </legend>
                            <div className="mb-4 flex justify-end gap-3">
                              <div className="flex gap-1">
                                <Button
                                  type="button"
                                  size="sm"
                                  variant="outline"
                                  disabled={locked}
                                  loading={rerollingId === question.id}
                                  loadingText="Generowanie…"
                                  aria-describedby={`${formId}-question-${question.id}`}
                                  onClick={() => void reroll(question)}
                                >
                                  <RefreshCw />
                                  Generuj ponownie
                                </Button>
                                <Button
                                  type="button"
                                  size="icon-sm"
                                  variant="ghost"
                                  aria-label={`Usuń propozycję ${index + 1}: ${topic.topicTitle}`}
                                  disabled={locked}
                                  onClick={() => removeQuestion(question.id)}
                                >
                                  <Trash2 />
                                </Button>
                              </div>
                            </div>
                            <QuestionFormFields
                              idPrefix={`ai-${question.id}`}
                              value={createQuestionFormValue(question)}
                              disabled={locked}
                              onChange={(form) =>
                                updateQuestion(question.id, form)
                              }
                            />
                          </fieldset>
                        ))}
                      </div>
                    </section>
                  ))}
                  {!questions.length && (
                    <div className="rounded-xl border border-dashed py-12 text-center text-muted-foreground">
                      Wszystkie propozycje zostały usunięte.
                    </div>
                  )}
                </div>
              </div>
            )}
          </fieldset>
          {error && <SectionError message={error} focusOnMount />}
          <DialogFooter className="shrink-0">
            {step === "scope" ? (
              <>
                <Button
                  type="button"
                  variant="outline"
                  aria-busy={busy}
                  disabled={busy}
                  onClick={close.requestClose}
                >
                  Anuluj
                </Button>
                <Button
                  type="submit"
                  disabled={busy || selectedTopicIds.size === 0}
                  loading={generating}
                  loadingText="Generowanie…"
                >
                  <Sparkles /> Generuj propozycje
                </Button>
              </>
            ) : (
              <>
                <Button
                  variant="outline"
                  disabled={locked}
                  onClick={() => setStep("scope")}
                >
                  Zmień zakres
                </Button>
                <Button
                  type="submit"
                  disabled={busy || (!approvedResult && questions.length === 0)}
                  loading={approving}
                  loadingText="Zapisywanie…"
                >
                  {approvedResult
                    ? "Ponów odświeżenie"
                    : `Zatwierdź wszystkie (${questions.length})`}
                </Button>
              </>
            )}
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
