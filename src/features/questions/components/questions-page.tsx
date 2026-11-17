import { QuestionsHeaderActions } from "./questions-header-actions";
import { ModalStatus } from "@/components/modal-status";
import {
  AlertDialog,
  AlertDialogContent,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogDescription,
  AlertDialogFooter,
} from "@/components/ui/alert-dialog";
import { useChapterTopics } from "../hooks/use-chapter-topics";
import { SectionError } from "./section-error";
import { RatingFilter, StudySetup } from "./study-setup";
import {
  ArrowUpDown,
  FolderInput,
  Layers3,
  Pencil,
  Search,
  Trash2,
} from "lucide-react";
import type { Chapter, Topic } from "@/features/notes/types/model";
import {
  Combobox,
  ComboboxCollection,
  ComboboxContent,
  ComboboxEmpty,
  ComboboxInput,
  ComboboxItem,
  ComboboxList,
} from "@/components/ui/combobox";
import type { Question, StudyMode } from "../model/types";
import type {
  QuestionSort,
  QuestionsRepository,
} from "../data/questions-repository";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";

import { AiQuestionGenerationDialog } from "./ai-question-generation-dialog";
import { UnfinishedSessions } from "./unfinished-sessions";
import { Skeleton } from "@/components/ui/skeleton";
import type { StudySessionSummary } from "../model/types";
import { BulkAssignQuestionsDialog } from "./bulk-assign-questions-dialog";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { ModuleImportDialog } from "@/features/modules/import/module-import-dialog";
import { QuestionDialog } from "./question-dialog";
import type { QuestionGenerationService } from "../data/question-generation-service";
import { SpotlightGuide } from "@/features/onboarding/components/spotlight-guide";
import { toast } from "@/components/ui/toast";

const PAGE_SIZE = 20;
type FilterOption = { value: string; label: string };
const SORT_LABELS: Record<QuestionSort, string> = {
  newest: "Najnowsze",
  oldest: "Najstarsze",
  content_asc: "Pytanie A–Z",
  content_desc: "Pytanie Z–A",
};

type Props = {
  moduleId?: string;
  chapters: Chapter[];
  moduleName?: string;
  repository: QuestionsRepository;
  loadTopics: (chapterId: string) => Promise<Topic[] | null>;
  onOpenSession: (mode: StudyMode, id: string) => void;
  onOpenHistory: () => void;
  onBackToQuestions?: () => void;
  view?: "questions" | "history";
  historyContent?: ReactNode;
  generationService?: QuestionGenerationService;
  onboarding?: boolean;
  onFinishOnboarding?: () => void;
};

export function QuestionsPage({
  moduleId,
  moduleName,
  chapters,
  repository,
  loadTopics,
  onOpenSession,
  onOpenHistory,
  onBackToQuestions,
  view = "questions",
  historyContent,
  generationService,
  onboarding = false,
  onFinishOnboarding,
}: Props) {
  const [questions, setQuestions] = useState<Question[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [initialQuestionsSettled, setInitialQuestionsSettled] = useState(false);
  const [initialSessions, setInitialSessions] = useState<
    { sessions: StudySessionSummary[]; total: number } | null | undefined
  >(undefined);
  const [sessionsVersion, setSessionsVersion] = useState(0);
  const initialLoading =
    !initialQuestionsSettled || initialSessions === undefined;
  useEffect(() => {
    if (view === "history") return;
    let cancelled = false;
    repository
      .listSessions({ status: "in_progress", limit: 2 })
      .then((result) => {
        if (!cancelled) {
          setInitialSessions(result);
          setSessionsVersion((value) => value + 1);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setInitialSessions(null);
          setSessionsVersion((value) => value + 1);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [repository, view]);
  const [loadFailed, setLoadFailed] = useState(false);
  const [hasMore, setHasMore] = useState(false);
  const scrollRoot = useRef<HTMLElement | null>(null);
  const listScrollTop = useRef(0);
  const listHeading = useRef<HTMLHeadingElement>(null);
  const previousView = useRef(view);
  useLayoutEffect(() => {
    if (view === "questions" && scrollRoot.current) {
      scrollRoot.current.scrollTop = listScrollTop.current;
      if (previousView.current === "history")
        listHeading.current?.focus({ preventScroll: true });
    }
    previousView.current = view;
  }, [view]);
  const loadMoreTarget = useRef<HTMLDivElement | null>(null);
  const requestVersion = useRef(0);
  const nextOffset = useRef(0);
  const fetching = useRef(false);
  const [query, setQuery] = useState("");
  const [ratings, setRatings] = useState<number[]>([]);
  const [selectedFlashcardIds, setSelectedFlashcardIds] = useState<
    string[] | undefined
  >();
  const [sort, setSort] = useState<QuestionSort>("newest");
  const [chapterFilter, setChapterFilter] = useState("");
  const [topicFilter, setTopicFilter] = useState("");
  const filterTopicResource = useChapterTopics(chapterFilter, loadTopics);
  const {
    topics: filterTopics,
    loading: filterTopicsLoading,
    failed: filterTopicsError,
  } = filterTopicResource;
  const [editing, setEditing] = useState<Question | null | undefined>();
  const [studyMode, setStudyMode] = useState<StudyMode | null>(null);
  const [importOpen, setImportOpen] = useState(false);
  const [generationOpen, setGenerationOpen] = useState(false);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [bulkAssignOpen, setBulkAssignOpen] = useState(false);
  const [deleteIds, setDeleteIds] = useState<string[]>([]);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const deletingRef = useRef(false);
  const deleteCancelRef = useRef<HTMLButtonElement>(null);

  async function deleteSelectedQuestions() {
    if (deletingRef.current || !deleteIds.length) return;
    deletingRef.current = true;
    setDeleting(true);
    setDeleteError(null);
    const failed: string[] = [];
    try {
      // Keep requests bounded even when many loaded questions are selected.
      for (const id of deleteIds) {
        try {
          await repository.remove(id);
        } catch {
          failed.push(id);
        }
      }
      const removed = deleteIds.length - failed.length;
      setDeleteError(
        failed.length
          ? `Przeniesiono do kosza: ${removed}. Nie udało się usunąć: ${failed.length}. Ponów operację dla pozostałych pytań.`
          : null,
      );
      toast.add({
        data: { type: failed.length ? "error" : "success" },
        description: failed.length
          ? `Przeniesiono do kosza: ${removed}. Nie udało się usunąć: ${failed.length}. Spróbuj ponownie.`
          : `Przeniesiono do kosza pytania: ${removed}.`,
      });
      await load();
      setSelectedIds(new Set(failed));
      setDeleteIds(failed);
    } finally {
      deletingRef.current = false;
      setDeleting(false);
    }
  }
  const [availability, setAvailability] = useState<{
    flashcardsCount: number;
    testQuestionsCount: number;
  } | null>(null);
  const load = useCallback(
    async (append = false) => {
      if (append && fetching.current) return;
      const version = ++requestVersion.current;
      const offset = append ? nextOffset.current : 0;
      fetching.current = true;
      setLoading(true);
      setLoadFailed(false);
      if (!append) {
        listScrollTop.current = 0;
        scrollRoot.current?.scrollTo({ top: 0 });
        setQuestions([]);
        setSelectedIds(new Set());
        setHasMore(false);
        nextOffset.current = 0;
      }
      try {
        const [result, nextAvailability] = await Promise.all([
          repository.list({
            query,
            ratings,
            sort,
            chapterId: topicFilter ? undefined : chapterFilter || undefined,
            topicId: topicFilter || undefined,
            offset,
            limit: PAGE_SIZE,
          }),
          repository.getAvailability(),
        ]);
        if (version !== requestVersion.current) return;
        setQuestions((current) =>
          append
            ? [
                ...new Map(
                  [...current, ...result.questions].map((question) => [
                    question.id,
                    question,
                  ]),
                ).values(),
              ]
            : result.questions,
        );
        nextOffset.current = offset + result.questions.length;
        setHasMore(
          result.questions.length > 0 && nextOffset.current < result.total,
        );
        setTotal(result.total);
        setAvailability(nextAvailability);
        return true;
      } catch {
        if (version !== requestVersion.current) return;
        setLoadFailed(true);
        toast.add({
          data: { type: "error" },
          description: "Nie udało się pobrać bazy pytań.",
        });
        return false;
      } finally {
        if (version === requestVersion.current) {
          fetching.current = false;
          setLoading(false);
          setInitialQuestionsSettled(true);
        }
      }
    },
    [chapterFilter, query, ratings, repository, sort, topicFilter],
  );
  const refreshAfterMutation = useCallback(async () => {
    if (!(await load()))
      throw new Error("Nie udało się odświeżyć listy pytań.");
  }, [load]);
  useEffect(() => {
    const timeout = window.setTimeout(() => void load(), 200);
    return () => {
      window.clearTimeout(timeout);
      requestVersion.current += 1;
      fetching.current = true;
    };
  }, [load]);
  useEffect(() => {
    if (
      view === "history" ||
      initialLoading ||
      loading ||
      loadFailed ||
      !hasMore ||
      !loadMoreTarget.current
    )
      return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) void load(true);
      },
      { root: scrollRoot.current, rootMargin: "300px" },
    );
    observer.observe(loadMoreTarget.current);
    return () => observer.disconnect();
  }, [view, initialLoading, hasMore, loading, loadFailed, load]);
  const pageQuestionIds = questions.map((question) => question.id);
  const allPageQuestionsSelected =
    pageQuestionIds.length > 0 &&
    pageQuestionIds.every((id) => selectedIds.has(id));
  const chapterOptions: FilterOption[] = chapters.map((chapter) => ({
    value: chapter.id,
    label: chapter.title,
  }));
  const topicOptions: FilterOption[] = filterTopics.map((topic) => ({
    value: topic.id,
    label: topic.title,
  }));
  const selectedChapterOption =
    chapterOptions.find((option) => option.value === chapterFilter) ?? null;
  const selectedTopicOption =
    topicOptions.find((option) => option.value === topicFilter) ?? null;

  function selectChapter(option: FilterOption | null) {
    setChapterFilter(option?.value ?? "");
    setTopicFilter("");
  }

  return (
    <>
      <QuestionsHeaderActions
        history={view === "history"}
        availability={availability}
        onboardingAction={
          view === "questions" && onboarding && availability
            ? availability.flashcardsCount > 0
              ? "flashcards"
              : generationService && moduleId
                ? "generate"
                : undefined
            : undefined
        }
        onBack={onBackToQuestions}
        onHistory={() => {
          listScrollTop.current = scrollRoot.current?.scrollTop ?? 0;
          onOpenHistory();
        }}
        onAdd={() => setEditing(null)}
        onImport={() => setImportOpen(true)}
        onGenerate={
          generationService && moduleId
            ? () => setGenerationOpen(true)
            : undefined
        }
        onFlashcards={() => setStudyMode("flashcards")}
        onTest={() => setStudyMode("test")}
      />
      {historyContent}
      {view === "questions" && onboarding && availability && (
        <SpotlightGuide
          target={
            availability.flashcardsCount > 0
              ? '[data-onboarding="start-flashcards"]'
              : generationService && moduleId
                ? '[data-onboarding="generate-questions"]'
                : '[data-onboarding="add-question"]'
          }
          title={
            availability.flashcardsCount > 0
              ? "Rozpocznij pierwszą sesję"
              : generationService && moduleId
                ? "Utwórz pytania z materiału"
                : "Dodaj pierwsze pytanie"
          }
          description={
            availability.flashcardsCount > 0
              ? "Krótka sesja pokaże, jak Sylabio planuje kolejne powtórki."
              : generationService && moduleId
                ? "Wybierz tematy, przejrzyj propozycje AI i zatwierdź najlepsze pytania."
                : "Dodaj pytanie i poprawną odpowiedź, aby uruchomić pierwszą sesję."
          }
          step={availability.flashcardsCount > 0 ? 4 : 3}
          steps={4}
          onTargetClick={() => {
            if (availability.flashcardsCount > 0) onFinishOnboarding?.();
          }}
          onSkip={() => onFinishOnboarding?.()}
        />
      )}
      <main
        ref={scrollRoot}
        hidden={view === "history"}
        onScroll={(event) => {
          if (view === "questions")
            listScrollTop.current = event.currentTarget.scrollTop;
        }}
        className="min-h-0 flex-1 overflow-y-auto px-5 py-8 sm:px-8 lg:px-12 lg:py-12"
      >
        <div className="mx-auto max-w-6xl">
          <div>
            <p className="mb-2 text-sm font-medium text-primary">
              {moduleName}
            </p>
            <h1
              ref={listHeading}
              tabIndex={-1}
              className="text-3xl font-semibold"
            >
              Baza pytań
            </h1>
            {initialLoading ? (
              <Skeleton className="mt-2 h-6 w-64" />
            ) : (
              <p className="mt-2 text-muted-foreground">
                {total} pytań przygotowanych do nauki.
              </p>
            )}
          </div>
          {initialLoading ? (
            <QuestionsPageSkeleton />
          ) : (
            <>
              <UnfinishedSessions
                key={sessionsVersion}
                initialData={initialSessions ?? null}
                repository={repository}
                chapters={chapters}
                onOpenSession={onOpenSession}
              />
              {availability && availability.flashcardsCount === 0 && (
                <p className="mt-3 text-sm text-muted-foreground">
                  Dodaj pierwsze pytanie, aby rozpocząć naukę z fiszkami.
                </p>
              )}
              {availability &&
                availability.flashcardsCount > 0 &&
                availability.testQuestionsCount === 0 && (
                  <p className="mt-3 text-sm text-muted-foreground">
                    Aby rozpocząć test, dodaj do pytania przynajmniej drugą
                    odpowiedź.
                  </p>
                )}
              <div className="mt-8 grid gap-3 md:grid-cols-2 lg:grid-cols-[minmax(0,1fr)_minmax(0,14rem)_minmax(0,14rem)_minmax(0,12rem)]">
                <div className="relative">
                  <Search className="absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    value={query}
                    onChange={(event) => {
                      setQuery(event.target.value);
                    }}
                    aria-label="Szukaj pytania"
                    name="questionSearch"
                    placeholder="Szukaj pytania"
                    className="pl-9"
                  />
                </div>
                <Combobox
                  items={chapterOptions}
                  value={selectedChapterOption}
                  onValueChange={selectChapter}
                  itemToStringLabel={(option) => option.label}
                  itemToStringValue={(option) => option.value}
                  isItemEqualToValue={(option, value) =>
                    option.value === value.value
                  }
                >
                  <ComboboxInput
                    className="w-full"
                    placeholder="Wszystkie rozdziały"
                    showClear={Boolean(selectedChapterOption)}
                    aria-label="Filtruj według rozdziału"
                  />
                  <ComboboxContent>
                    <ComboboxEmpty>Nie znaleziono rozdziału.</ComboboxEmpty>
                    <ComboboxList>
                      <ComboboxCollection>
                        {(option: FilterOption) => (
                          <ComboboxItem key={option.value} value={option}>
                            {option.label}
                          </ComboboxItem>
                        )}
                      </ComboboxCollection>
                    </ComboboxList>
                  </ComboboxContent>
                </Combobox>
                <Combobox
                  items={topicOptions}
                  value={selectedTopicOption}
                  onValueChange={(option) => {
                    setTopicFilter(option?.value ?? "");
                  }}
                  itemToStringLabel={(option) => option.label}
                  itemToStringValue={(option) => option.value}
                  isItemEqualToValue={(option, value) =>
                    option.value === value.value
                  }
                >
                  <ComboboxInput
                    className={`w-full ${
                      !chapterFilter || filterTopicsLoading || filterTopicsError
                        ? "cursor-not-allowed opacity-60"
                        : ""
                    }`}
                    disabled={
                      !chapterFilter || filterTopicsLoading || filterTopicsError
                    }
                    showClear={Boolean(selectedTopicOption)}
                    placeholder={
                      !chapterFilter
                        ? "Najpierw wybierz rozdział"
                        : filterTopicsLoading
                          ? "Ładowanie tematów…"
                          : filterTopicsError
                            ? "Nie udało się pobrać tematów"
                            : "Wszystkie tematy"
                    }
                    aria-label="Filtruj według tematu"
                  />
                  <ComboboxContent>
                    <ComboboxEmpty>Nie znaleziono tematu.</ComboboxEmpty>
                    <ComboboxList>
                      <ComboboxCollection>
                        {(option: FilterOption) => (
                          <ComboboxItem key={option.value} value={option}>
                            {option.label}
                          </ComboboxItem>
                        )}
                      </ComboboxCollection>
                    </ComboboxList>
                  </ComboboxContent>
                </Combobox>
                <Select
                  value={sort}
                  onValueChange={(value) => {
                    if (!value) return;
                    setSort(value as QuestionSort);
                  }}
                >
                  <SelectTrigger
                    className="w-full"
                    aria-label="Sortowanie pytań"
                  >
                    <ArrowUpDown />
                    <SelectValue>{SORT_LABELS[sort]}</SelectValue>
                  </SelectTrigger>
                  <SelectContent align="end">
                    {Object.entries(SORT_LABELS).map(([value, label]) => (
                      <SelectItem key={value} value={value}>
                        {label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="mt-4">
                <RatingFilter value={ratings} onChange={setRatings} />
                {filterTopicsError && (
                  <SectionError
                    message="Nie udało się pobrać tematów filtra."
                    onRetry={filterTopicResource.retry}
                  />
                )}
              </div>
              <div className="mt-6 flex min-h-9 flex-wrap items-center justify-between gap-3">
                <label className="flex cursor-pointer items-center gap-2 text-sm">
                  <Checkbox
                    checked={allPageQuestionsSelected}
                    disabled={!questions.length}
                    aria-label="Zaznacz wszystkie załadowane pytania"
                    onCheckedChange={(checked) =>
                      setSelectedIds((current) => {
                        const next = new Set(current);
                        for (const id of pageQuestionIds) {
                          if (checked) next.add(id);
                          else next.delete(id);
                        }
                        return next;
                      })
                    }
                  />
                  Zaznacz załadowane pytania
                </label>
                {selectedIds.size > 0 && (
                  <div className="flex flex-wrap items-center gap-3">
                    <span className="text-sm text-muted-foreground">
                      Zaznaczono: {selectedIds.size}
                    </span>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => setBulkAssignOpen(true)}
                    >
                      <FolderInput />
                      Przypisz
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => {
                        setSelectedFlashcardIds([...selectedIds]);
                        setStudyMode("flashcards");
                      }}
                    >
                      <Layers3 />
                      Fiszki z zaznaczonych
                    </Button>
                    <Button
                      size="sm"
                      variant="destructive"
                      disabled={deleting}
                      onClick={() => {
                        setDeleteError(null);
                        setDeleteIds([...selectedIds]);
                      }}
                    >
                      <Trash2 />
                      Usuń zaznaczone
                    </Button>
                  </div>
                )}
              </div>
              {loading && !questions.length ? (
                <QuestionCardsSkeleton />
              ) : (
                <div className="mt-6 grid xl:grid-cols-3 grid-cols-1 lg:grid-cols-2 gap-4">
                  {questions.map((question) => {
                    const chapter = chapters.find(
                      (item) => item.id === question.chapterId,
                    );
                    return (
                      <article
                        key={question.id}
                        className={`rounded-xl border p-5 ${
                          selectedIds.has(question.id)
                            ? "border-primary/50 bg-primary/5"
                            : ""
                        }`}
                      >
                        <div className="flex flex-col">
                          <div className="flex justify-between">
                            <Checkbox
                              className="mt-1"
                              checked={selectedIds.has(question.id)}
                              aria-label={`Zaznacz pytanie: ${question.content}`}
                              onCheckedChange={(checked) =>
                                setSelectedIds((current) => {
                                  const next = new Set(current);
                                  if (checked) next.add(question.id);
                                  else next.delete(question.id);
                                  return next;
                                })
                              }
                            />

                            <div className="flex">
                              <Button
                                variant="ghost"
                                size="icon-sm"
                                onClick={() => setEditing(question)}
                              >
                                <Pencil />
                              </Button>
                              <Button
                                variant="ghost"
                                size="icon-sm"
                                onClick={() =>
                                  void repository
                                    .remove(question.id)
                                    .then(() => {
                                      setSelectedIds((current) => {
                                        const next = new Set(current);
                                        next.delete(question.id);
                                        return next;
                                      });
                                      return load();
                                    })
                                    .catch(() =>
                                      toast.add({
                                        data: { type: "error" },
                                        description:
                                          "Nie udało się usunąć pytania.",
                                      }),
                                    )
                                }
                              >
                                <Trash2 />
                              </Button>
                            </div>
                          </div>
                          <div className="min-w-0 flex-1">
                            <p className="font-semibold">{question.content}</p>
                            <ol className="mt-3 space-y-1 text-sm">
                              {question.options.map((option, index) => (
                                <li
                                  key={option.id ?? index}
                                  className={
                                    option.isCorrect
                                      ? "text-primary"
                                      : "text-muted-foreground"
                                  }
                                >
                                  {String.fromCharCode(65 + index)}.{" "}
                                  {option.content}
                                  {option.isCorrect ? " ✓" : ""}
                                </li>
                              ))}
                            </ol>
                            {question.explanation && (
                              <p className="mt-3 text-sm text-muted-foreground">
                                {question.explanation}
                              </p>
                            )}
                            <div className="mt-3 flex gap-2 text-xs">
                              <span className="rounded-full bg-muted px-2 py-1">
                                {question.options.length >= 2
                                  ? "Fiszki i test"
                                  : "Tylko fiszki"}
                              </span>
                              <span className="rounded-full bg-muted px-2 py-1">
                                {chapter || question.chapterTitle
                                  ? `${chapter?.title ?? question.chapterTitle}${question.topicTitle ? ` · ${question.topicTitle}` : ""}`
                                  : "Nieprzypisane"}
                              </span>
                            </div>
                          </div>
                        </div>
                      </article>
                    );
                  })}
                  {!questions.length && !loading && !loadFailed && (
                    <div className="rounded-xl border border-dashed py-12 text-center text-sm text-muted-foreground">
                      Brak pytań.
                    </div>
                  )}
                </div>
              )}
              {loading && questions.length > 0 && (
                <QuestionCardsSkeleton count={3} />
              )}
              <div
                ref={loadMoreTarget}
                className="mt-6 flex min-h-10 flex-col items-center gap-3 text-sm text-muted-foreground"
              >
                {loadFailed && (
                  <SectionError
                    message="Nie udało się pobrać pytań."
                    onRetry={() => void load(questions.length > 0)}
                    retrying={loading}
                  />
                )}

                {questions.length > 0 && (
                  <p>
                    Wyświetlono {questions.length} z {total} pytań
                  </p>
                )}
              </div>
            </>
          )}
          <AlertDialog
            open={deleteIds.length > 0}
            onOpenChange={(open) => {
              if (!open && !deletingRef.current) setDeleteIds([]);
            }}
          >
            <AlertDialogContent initialFocus={deleteCancelRef}>
              <ModalStatus
                message={deleting ? "Przenoszenie pytań do kosza…" : undefined}
              />
              <AlertDialogHeader>
                <AlertDialogTitle>Usunąć zaznaczone pytania?</AlertDialogTitle>
                <AlertDialogDescription>
                  Wybrane pytania ({deleteIds.length}) zostaną przeniesione do
                  kosza. Możesz je później przywrócić.
                </AlertDialogDescription>
              </AlertDialogHeader>
              {deleteError && (
                <SectionError message={deleteError} focusOnMount />
              )}
              <AlertDialogFooter>
                <Button
                  ref={deleteCancelRef}
                  type="button"
                  variant="outline"
                  disabled={deleting}
                  onClick={() => setDeleteIds([])}
                >
                  Anuluj
                </Button>
                <Button
                  variant="destructive"
                  loading={deleting}
                  loadingText="Usuwanie…"
                  onClick={() => void deleteSelectedQuestions()}
                >
                  Przenieś do kosza
                </Button>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
          {editing !== undefined && (
            <QuestionDialog
              question={editing}
              chapters={chapters}
              repository={repository}
              loadTopics={loadTopics}
              onClose={() => {
                setEditing(undefined);
              }}
              onSaved={refreshAfterMutation}
            />
          )}
          {bulkAssignOpen && (
            <BulkAssignQuestionsDialog
              questionIds={[...selectedIds]}
              chapters={chapters}
              repository={repository}
              loadTopics={loadTopics}
              onClose={() => setBulkAssignOpen(false)}
              onAssigned={async () => {
                setSelectedIds(new Set());
                await refreshAfterMutation();
              }}
            />
          )}
          {studyMode && (
            <StudySetup
              questionIds={selectedFlashcardIds}
              mode={studyMode}
              chapters={chapters}
              repository={repository}
              loadTopics={loadTopics}
              onClose={() => {
                setStudyMode(null);
                setSelectedFlashcardIds(undefined);
              }}
              onOpenSession={onOpenSession}
            />
          )}
          {importOpen && (
            <ModuleImportDialog
              existingModuleNames={[]}
              allowedSources={["quizlet", "anki"]}
              destination="current-module"
              targetModuleName={moduleName ?? "Bieżący moduł"}
              onClose={() => setImportOpen(false)}
              onImport={async (draft) => {
                if (draft.kind !== "questions") {
                  throw new Error(
                    "Ten widok obsługuje wyłącznie pytania i fiszki.",
                  );
                }
                const imported = await repository.importQuestions(draft);
                setImportOpen(false);
                toast.add({
                  data: { type: "success" },
                  description: `Zaimportowano pozycje: ${imported}.`,
                });
                await load();
              }}
            />
          )}
          {generationOpen && generationService && moduleId && (
            <AiQuestionGenerationDialog
              moduleId={moduleId}
              chapters={chapters}
              service={generationService}
              repository={repository}
              loadTopics={loadTopics}
              onClose={() => {
                setGenerationOpen(false);
              }}
              onApproved={refreshAfterMutation}
            />
          )}
        </div>
      </main>
    </>
  );
}

function QuestionCardsSkeleton({ count = 6 }: { count?: number }) {
  return (
    <div
      role="status"
      aria-label="Ładowanie pytań"
      className="mt-6 grid grid-cols-1 gap-4 lg:grid-cols-2 xl:grid-cols-3"
    >
      {Array.from({ length: count }, (_, index) => (
        <div
          key={index}
          aria-hidden="true"
          className="space-y-4 rounded-xl border p-5"
        >
          <Skeleton className="h-5 w-3/4" />
          <Skeleton className="h-5 w-full" />
          <Skeleton className="h-12 w-full" />
          <Skeleton className="h-12 w-full" />
          <Skeleton className="h-5 w-1/2" />
        </div>
      ))}
    </div>
  );
}

function QuestionsPageSkeleton() {
  return (
    <div role="status" aria-label="Ładowanie bazy pytań" aria-busy="true">
      <div aria-hidden="true" className="mt-6 space-y-4 rounded-xl border p-4">
        <Skeleton className="h-5 w-40" />
        <Skeleton className="h-12 w-full" />
        <Skeleton className="h-12 w-full" />
      </div>
      <div
        aria-hidden="true"
        className="mt-8 grid gap-3 md:grid-cols-2 lg:grid-cols-4"
      >
        {Array.from({ length: 4 }, (_, index) => (
          <Skeleton key={index} className="h-10 w-full" />
        ))}
      </div>
      <Skeleton className="mt-6 h-9 w-56" />
      <QuestionCardsSkeleton />
    </div>
  );
}
