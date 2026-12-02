import { useAssignQuestions } from "../hooks/use-question-mutations";
import { UnsavedChangesDialog } from "@/components/unsaved-changes-dialog";
import { ModalStatus } from "@/components/modal-status";
import { useUnsavedChanges } from "@/hooks/use-unsaved-changes";
import { SectionError } from "./section-error";
import { useChapterTopics } from "../hooks/use-chapter-topics";
import { useId, useRef, useState } from "react";

import {
  Combobox,
  ComboboxCollection,
  ComboboxContent,
  ComboboxEmpty,
  ComboboxInput,
  ComboboxItem,
  ComboboxList,
} from "@/components/ui/combobox";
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
import type { QuestionsRepository } from "../data/questions-repository";

type SelectOption = { value: string; label: string };

type Props = {
  questionIds: string[];
  chapters: Chapter[];
  repository: QuestionsRepository;
  loadTopics: (chapterId: string) => Promise<Topic[] | null>;
  onClose: () => void;
  onAssigned: () => void | Promise<void>;
};

export function BulkAssignQuestionsDialog({
  questionIds,
  chapters,
  repository,
  loadTopics,
  onClose,
  onAssigned,
}: Props) {
  const assignQuestions = useAssignQuestions(repository);
  const titleRef = useRef<HTMLHeadingElement>(null);
  const formId = useId();
  const [chapterId, setChapterId] = useState("");
  const [topicId, setTopicId] = useState("");
  const {
    topics,
    loading: topicsLoading,
    failed: topicsError,
    retry: retryTopics,
  } = useChapterTopics(chapterId, loadTopics);
  const [saving, setSaving] = useState(false);
  const pending = useRef(false);
  const [assignedCount, setAssignedCount] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const close = useUnsavedChanges({
    dirty: assignedCount === null && Boolean(chapterId || topicId),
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
  const selectedChapter =
    chapterOptions.find((option) => option.value === chapterId) ?? null;
  const selectedTopic =
    topicOptions.find((option) => option.value === topicId) ?? null;

  async function assign() {
    if (
      pending.current ||
      (assignedCount === null && (!chapterId || !questionIds.length))
    )
      return;
    pending.current = true;
    setSaving(true);
    setError(null);
    let written = assignedCount;
    try {
      if (written === null) {
        written = await assignQuestions.mutateAsync({
          questionIds,
          chapterId,
          topicId: topicId || null,
        });
        setAssignedCount(written);
      }
      await onAssigned();
      onClose();
      toast.add({
        data: { type: "success" },
        description: `Przypisano pytania: ${written}.`,
      });
    } catch (caught) {
      setError(
        written !== null
          ? "Pytania zostały przypisane, ale nie udało się odświeżyć listy. Ponów odświeżenie."
          : caught instanceof Error
            ? caught.message
            : "Nie udało się przypisać pytań.",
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
        <ModalStatus message={saving ? "Przypisywanie pytań…" : undefined} />
        <form
          noValidate
          className="flex min-h-0 flex-1 flex-col gap-6"
          onSubmit={(event) => {
            event.preventDefault();
            void assign();
          }}
        >
          <DialogHeader className="shrink-0">
            <DialogTitle ref={titleRef} tabIndex={-1}>
              Przypisz zaznaczone pytania
            </DialogTitle>
            <DialogDescription>
              Wybierz rozdział oraz opcjonalnie temat dla {questionIds.length}{" "}
              {questionIds.length === 1 ? "pytania" : "pytań"}. Wybranie samego
              rozdziału usunie wcześniejsze przypisanie do tematu.
            </DialogDescription>
          </DialogHeader>
          <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
            <fieldset
              aria-label="Przypisanie pytań"
              aria-busy={saving}
              disabled={saving || assignedCount !== null}
              className="min-w-0 space-y-4"
            >
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-2">
                  <label htmlFor={`${formId}-chapter`} className="font-medium">
                    Rozdział
                  </label>
                  <Combobox
                    disabled={saving || assignedCount !== null}
                    items={chapterOptions}
                    value={selectedChapter}
                    onValueChange={(option) => {
                      const nextChapterId = option?.value ?? "";
                      setChapterId(nextChapterId);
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
                      disabled={saving || assignedCount !== null}
                      placeholder="Wybierz rozdział…"
                      showClear={Boolean(selectedChapter)}
                      id={`${formId}-chapter`}
                      aria-required="true"
                      aria-label="Rozdział docelowy"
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
                </div>
                <div className="space-y-2">
                  <label htmlFor={`${formId}-topic`} className="font-medium">
                    Temat (opcjonalnie)
                  </label>
                  <Combobox
                    disabled={saving || assignedCount !== null}
                    items={topicOptions}
                    value={selectedTopic}
                    onValueChange={(option) => setTopicId(option?.value ?? "")}
                    itemToStringLabel={(option) => option.label}
                    itemToStringValue={(option) => option.value}
                    isItemEqualToValue={(option, value) =>
                      option.value === value.value
                    }
                  >
                    <ComboboxInput
                      className="w-full"
                      disabled={
                        saving ||
                        assignedCount !== null ||
                        !chapterId ||
                        topicsLoading ||
                        topicsError
                      }
                      showClear={Boolean(selectedTopic)}
                      id={`${formId}-topic`}
                      aria-label="Temat docelowy"
                      placeholder={
                        !chapterId
                          ? "Najpierw wybierz rozdział"
                          : topicsLoading
                            ? "Ładowanie tematów…"
                            : topicsError
                              ? "Nie udało się pobrać tematów"
                              : "Wybierz temat…"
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
                </div>
              </div>
              {topicsError && (
                <SectionError
                  message="Nie udało się pobrać tematów."
                  onRetry={retryTopics}
                />
              )}
            </fieldset>
          </div>
          {error && <SectionError message={error} focusOnMount />}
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
              disabled={
                assignedCount === null && (!chapterId || !questionIds.length)
              }
              loading={saving}
              loadingText="Przypisywanie…"
            >
              {assignedCount === null
                ? "Przypisz pytania"
                : "Ponów odświeżenie"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
