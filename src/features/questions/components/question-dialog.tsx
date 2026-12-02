import { useSaveQuestion } from "../hooks/use-question-mutations";
import { UnsavedChangesDialog } from "@/components/unsaved-changes-dialog";
import { ModalStatus } from "@/components/modal-status";
import { useUnsavedChanges } from "@/hooks/use-unsaved-changes";
import { SectionError } from "./section-error";
import { useChapterTopics } from "../hooks/use-chapter-topics";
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
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import type { Question } from "../model/types";
import { useId, useRef, useState } from "react";

import { Button } from "@/components/ui/button";
import type { QuestionsRepository } from "../data/questions-repository";
import { toast } from "@/components/ui/toast-manager";
import { QuestionFormFields } from "./question-form-fields";
import {
  createQuestionFormValue,
  normalizeQuestionForm,
  validateQuestionForm,
} from "../model/question-form";

type Props = {
  question?: Question | null;
  chapters: Chapter[];
  initialChapterId?: string;
  initialTopicId?: string;
  repository: QuestionsRepository;
  loadTopics: (chapterId: string) => Promise<Topic[] | null>;
  onClose: () => void;
  onSaved: () => void | Promise<void>;
};

type SelectOption = {
  value: string;
  label: string;
};

export function QuestionDialog({
  question,
  chapters,
  initialChapterId,
  initialTopicId,
  repository,
  loadTopics,
  onClose,
  onSaved,
}: Props) {
  const saveQuestionMutation = useSaveQuestion(repository);
  const titleRef = useRef<HTMLHeadingElement>(null);
  const formId = useId();
  const [form, setForm] = useState(() =>
    createQuestionFormValue(question ?? undefined),
  );
  const [chapterId, setChapterId] = useState(
    question?.chapterId ?? initialChapterId ?? "",
  );
  const [topicId, setTopicId] = useState(
    question?.topicId ?? initialTopicId ?? "",
  );
  const {
    topics,
    loading: topicsLoading,
    failed: topicsError,
    retry: retryTopics,
  } = useChapterTopics(chapterId, loadTopics);
  const [saving, setSaving] = useState(false);
  const [duplicateStatus, setDuplicateStatus] = useState<
    "exact" | "same_content" | null
  >(null);
  const pending = useRef(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [initial] = useState(() =>
    JSON.stringify({
      form: createQuestionFormValue(question ?? undefined),
      chapterId: question?.chapterId ?? initialChapterId ?? "",
      topicId: question?.topicId ?? initialTopicId ?? "",
    }),
  );
  const close = useUnsavedChanges({
    dirty: !saved && initial !== JSON.stringify({ form, chapterId, topicId }),
    busy: () => pending.current,
    onClose,
  });
  const chapterOptions: SelectOption[] = chapters.map((chapter) => ({
    value: chapter.id,
    label: chapter.title,
  }));
  const topicOptions: SelectOption[] = topics.map((topic) => ({
    value: topic.id,
    label: topic.title,
  }));
  const selectedChapterOption =
    chapterOptions.find((option) => option.value === chapterId) ?? null;
  const selectedTopicOption =
    topicOptions.find((option) => option.value === topicId) ?? null;

  const validationError = validateQuestionForm(form);

  async function saveQuestion(allowSameContent = false) {
    if (pending.current || (!saved && validationError)) return;
    pending.current = true;
    setSaving(true);
    setError(null);
    let written = saved;
    try {
      if (!written) {
        const normalized = normalizeQuestionForm(form);
        const duplicate = await repository.getDuplicateStatus({
          id: question?.id,
          content: normalized.content,
          options: normalized.options,
        });
        if (duplicate?.kind === "exact") {
          setDuplicateStatus("exact");
          return;
        }
        if (duplicate?.kind === "same_content" && !allowSameContent) {
          setDuplicateStatus("same_content");
          return;
        }
        await saveQuestionMutation.mutateAsync({
          id: question?.id,
          chapterId: chapterId || null,
          topicId: topicId || null,
          content: normalized.content,
          explanation: normalized.explanation || null,
          options: normalized.options,
        });
        written = true;
        setSaved(true);
      }
      await onSaved();
      onClose();
      toast.add({
        data: { type: "success" },
        description: "Zapisano pytanie.",
      });
    } catch (caught) {
      setError(
        written
          ? "Pytanie zostało zapisane, ale nie udało się odświeżyć listy. Ponów odświeżenie."
          : caught instanceof Error
            ? caught.message
            : "Nie udało się zapisać pytania.",
      );
    } finally {
      pending.current = false;
      setSaving(false);
    }
  }

  return (
    <Dialog open onOpenChange={(open) => !open && close.requestClose()}>
      <DialogContent
        initialFocus={titleRef}
        showCloseButton={!saving}
        className="flex max-h-[calc(100dvh-2rem)] flex-col overflow-hidden sm:max-w-xl"
      >
        <UnsavedChangesDialog {...close.dialogProps} />
        <ModalStatus message={saving ? "Zapisywanie pytania…" : undefined} />
        <form
          noValidate
          className="flex min-h-0 flex-1 flex-col gap-6"
          onSubmit={(event) => {
            event.preventDefault();
            void saveQuestion(duplicateStatus === "same_content");
          }}
        >
          <DialogHeader className="shrink-0">
            <DialogTitle ref={titleRef} tabIndex={-1}>
              {question ? "Edytuj pytanie" : "Dodaj pytanie"}
            </DialogTitle>
            <DialogDescription>
              Dodaj odpowiedzi i wskaż prawidłową. Dwie lub więcej odpowiedzi
              udostępnią materiał również w testach.
            </DialogDescription>
          </DialogHeader>
          <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain pr-1">
            <fieldset
              aria-label="Dane pytania"
              aria-busy={saving}
              disabled={saving || saved}
              className="min-w-0 space-y-5"
            >
              <QuestionFormFields
                value={form}
                onChange={(value) => {
                  setForm(value);
                  setDuplicateStatus(null);
                }}
                disabled={saving || saved}
              />
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-2">
                  <label htmlFor={`${formId}-chapter`} className="font-medium">
                    Rozdział
                  </label>
                  <Combobox
                    disabled={saving || saved}
                    items={chapterOptions}
                    value={selectedChapterOption}
                    onValueChange={(option) => {
                      setChapterId(option?.value ?? "");
                      setTopicId("");
                    }}
                    itemToStringLabel={(option) => option.label}
                    itemToStringValue={(option) => option.value}
                    isItemEqualToValue={(option, value) =>
                      option.value === value.value
                    }
                  >
                    <ComboboxInput
                      className="w-full"
                      id={`${formId}-chapter`}
                      aria-describedby={
                        !chapterId ? `${formId}-chapter-help` : undefined
                      }
                      aria-label="Rozdział"
                      disabled={saving || saved}
                      placeholder="Wyszukaj rozdział…"
                      showClear={Boolean(selectedChapterOption)}
                    />
                    <ComboboxContent>
                      <ComboboxEmpty>Nie znaleziono rozdziału.</ComboboxEmpty>
                      <ComboboxList>
                        <ComboboxCollection>
                          {(option: SelectOption) => (
                            <ComboboxItem key={option.value} value={option}>
                              {option.label}
                            </ComboboxItem>
                          )}
                        </ComboboxCollection>
                      </ComboboxList>
                    </ComboboxContent>
                  </Combobox>
                  {!chapterId && (
                    <span
                      id={`${formId}-chapter-help`}
                      className="block text-xs text-muted-foreground"
                    >
                      Pozostaw puste, aby nie przypisywać pytania.
                    </span>
                  )}
                </div>
                <div className="space-y-2">
                  <label htmlFor={`${formId}-topic`} className="font-medium">
                    Temat
                  </label>
                  <Combobox
                    disabled={saving || saved}
                    items={topicOptions}
                    value={selectedTopicOption}
                    onValueChange={(option) => setTopicId(option?.value ?? "")}
                    itemToStringLabel={(option) => option.label}
                    itemToStringValue={(option) => option.value}
                    isItemEqualToValue={(option, value) =>
                      option.value === value.value
                    }
                  >
                    <ComboboxInput
                      className="w-full"
                      id={`${formId}-topic`}
                      aria-describedby={
                        !chapterId || topicsLoading || topicsError
                          ? `${formId}-topic-help`
                          : undefined
                      }
                      aria-label="Temat"
                      disabled={
                        saving ||
                        saved ||
                        !chapterId ||
                        topicsLoading ||
                        topicsError
                      }
                      showClear={Boolean(selectedTopicOption)}
                      placeholder={
                        !chapterId
                          ? "Najpierw wybierz rozdział"
                          : topicsLoading
                            ? "Ładowanie tematów…"
                            : topicsError
                              ? "Nie udało się pobrać tematów"
                              : "Wyszukaj temat…"
                      }
                    />
                    <ComboboxContent>
                      <ComboboxEmpty>Nie znaleziono tematu.</ComboboxEmpty>
                      <ComboboxList>
                        <ComboboxCollection>
                          {(option: SelectOption) => (
                            <ComboboxItem key={option.value} value={option}>
                              {option.label}
                            </ComboboxItem>
                          )}
                        </ComboboxCollection>
                      </ComboboxList>
                    </ComboboxContent>
                  </Combobox>
                  {(!chapterId || topicsLoading || topicsError) && (
                    <p
                      id={`${formId}-topic-help`}
                      className="text-xs text-muted-foreground"
                    >
                      {!chapterId
                        ? "Najpierw wybierz rozdział."
                        : topicsLoading
                          ? "Ładowanie tematów…"
                          : "Nie udało się pobrać tematów. Użyj przycisku Ponów."}
                    </p>
                  )}
                  {!topicsLoading &&
                    !topicsError &&
                    chapterId &&
                    !topics.length && (
                      <span className="block text-xs text-muted-foreground">
                        Ten rozdział nie ma jeszcze tematów.
                      </span>
                    )}
                </div>
              </div>
              {duplicateStatus && (
                <div
                  className="rounded-md border border-amber-500/40 bg-amber-500/10 p-3 text-sm"
                  role="alert"
                >
                  {duplicateStatus === "exact"
                    ? "Identyczne pytanie już istnieje w tym module. Zmień jego treść lub odpowiedzi."
                    : "Pytanie o tej samej treści już istnieje w tym module, ale ma inne odpowiedzi. Możesz zapisać je mimo to."}
                </div>
              )}
              {topicsError && (
                <SectionError
                  message="Nie udało się pobrać tematów."
                  onRetry={retryTopics}
                />
              )}
            </fieldset>
          </div>
          {error && <SectionError message={error} focusOnMount />}
          {validationError && (
            <p
              id={`${formId}-validation`}
              role="status"
              className="text-sm text-muted-foreground"
            >
              {validationError}
            </p>
          )}
          <DialogFooter className="shrink-0">
            <Button
              type="button"
              variant="outline"
              disabled={saving}
              onClick={close.requestClose}
            >
              Anuluj
            </Button>
            <Button
              type="submit"
              aria-describedby={
                validationError ? `${formId}-validation` : undefined
              }
              loading={saving}
              loadingText="Zapisywanie…"
              disabled={
                !saved &&
                (Boolean(validationError) || duplicateStatus === "exact")
              }
            >
              {saved
                ? "Ponów odświeżenie"
                : duplicateStatus === "same_content"
                  ? "Zapisz mimo to"
                  : "Zapisz pytanie"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
