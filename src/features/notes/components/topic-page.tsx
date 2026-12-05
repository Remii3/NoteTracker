import type { Chapter, NoteContent, Topic } from "../types/model";
import {
  workspaceContentClass,
  workspaceTitleClass,
} from "@/features/notes/components/workspace-page-styles";

import { workspacePageClass } from "./workspace-page-styles";
import { TopicSectionNavigation } from "./topic-section-navigation";
import { SectionError } from "@/features/questions/components/section-error";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { NoteTextSkeleton } from "./workspace-loading-skeleton";
import { Plus } from "lucide-react";
import type { QuestionsRepository } from "@/features/questions/data/questions-repository";
import { Skeleton } from "@/components/ui/skeleton";
import { TopicImagesSection } from "./topic-images-section";
import type { TopicImagesService } from "../data/topic-images-service";
import { TopicQuestionsSection } from "@/features/questions/components/topic-questions-section";
import { WorkspaceBreadcrumb } from "./workspace-breadcrumb";
import { useWorkspaceModuleId } from "@/features/navigation/resource-route";
import { modulePath } from "@/features/navigation/paths";

type RichTextModule = typeof import("./rich-text-editor");

type Props = {
  noteError?: string;
  onRetryNote?: () => void;
  richTextError?: string | null;
  onRetryRichText?: () => void;
  moduleName?: string;
  chapter?: Chapter;
  topic?: Topic;
  isEditing: boolean;
  content: NoteContent;
  editorDirty: boolean;
  isSaving: boolean;
  richTextModule: RichTextModule | null;
  imagesService?: TopicImagesService;
  questionsRepository?: QuestionsRepository;
  chapters: Chapter[];
  loadChapterTopics: (chapterId: string) => Promise<Topic[] | null>;
  onContentChange: (content: NoteContent) => void;
  onSaveContent: () => void;
  onToggleCompleted: (completed: boolean) => void;
  onAddContent: () => void;
};

export function TopicPage({
  noteError,
  onRetryNote,
  richTextError,
  onRetryRichText,
  moduleName,
  chapter,
  topic,
  isEditing,
  content,
  editorDirty,
  isSaving,
  richTextModule,
  imagesService,
  questionsRepository,
  chapters,
  loadChapterTopics,
  onContentChange,
  onSaveContent,
  onToggleCompleted,
  onAddContent,
}: Props) {
  const moduleId = useWorkspaceModuleId();
  return (
    <main className={workspacePageClass}>
      {chapter && topic ? (
        <div className={`${workspaceContentClass} space-y-8`}>
          <div className="flex items-start justify-between gap-4">
            <div className="min-w-0 flex-1">
              <WorkspaceBreadcrumb
                moduleId={moduleId}
                moduleName={moduleName}
                chapter={chapter}
                topic={topic}
              />
              <h1 className={workspaceTitleClass}>{topic.title}</h1>
            </div>
            <label className="flex items-center gap-2 text-sm text-muted-foreground">
              <Checkbox
                checked={topic.completed}
                disabled={isSaving}
                onCheckedChange={onToggleCompleted}
              />
              Ukończone
            </label>
          </div>
          <TopicSectionNavigation
            key={topic.id}
            showQuestions={Boolean(questionsRepository)}
          />
          <section
            id="note"
            data-topic-section="note"
            tabIndex={-1}
            aria-label="Notatka tematu"
            className="outline-none"
          >
            {noteError || richTextError ? (
              <SectionError
                message={noteError || richTextError!}
                onRetry={() =>
                  noteError ? onRetryNote?.() : onRetryRichText?.()
                }
              />
            ) : isEditing ? (
              <>
                <div className="mb-4 flex items-center gap-3">
                  <h2 className="font-semibold">Notatka</h2>
                </div>
                <div id="note-editor">
                  {richTextModule ? (
                    <richTextModule.RichTextEditor
                      key={topic.id}
                      content={content}
                      onChange={onContentChange}
                    />
                  ) : (
                    <RichTextEditorSkeleton />
                  )}
                </div>
                <div className="mt-2 flex items-center justify-between gap-3">
                  {richTextModule && (
                    <p className="text-xs text-muted-foreground">
                      {isSaving
                        ? "Zapisywanie…"
                        : editorDirty
                          ? "Masz niezapisane zmiany."
                          : "Zapisano."}
                    </p>
                  )}
                  <Button
                    loading={isSaving}
                    loadingText="Zapisywanie…"
                    type="button"
                    size="sm"
                    disabled={!editorDirty || isSaving}
                    onClick={onSaveContent}
                  >
                    Zapisz zmiany
                  </Button>
                </div>
              </>
            ) : (
              <div>
                <div className="mb-4 flex items-center gap-3">
                  <h2 className="font-semibold">Notatka</h2>
                </div>
                {richTextModule ? (
                  <richTextModule.RichTextViewer
                    key={topic.id}
                    content={content}
                  />
                ) : (
                  <RichTextViewerSkeleton />
                )}
              </div>
            )}
          </section>
          <div
            id="images"
            data-topic-section="images"
            tabIndex={-1}
            aria-label="Zdjęcia tematu"
            className="outline-none"
          >
            <TopicImagesSection
              key={topic.id}
              topicId={topic.id}
              isEditing={isEditing}
              service={imagesService}
              galleryHref={`${modulePath(moduleId, "gallery")}?${new URLSearchParams({ topic: topic.id, q: topic.title })}`}
            />
          </div>
          <div
            id="questions"
            data-topic-section="questions"
            tabIndex={-1}
            aria-label="Pytania tematu"
            className="outline-none"
          >
            <TopicQuestionsSection
              questionsHref={`${modulePath(moduleId, "questions")}?${new URLSearchParams({ chapter: chapter.id, topic: topic.id })}`}
              key={`questions-${topic.id}`}
              chapter={chapter}
              topic={topic}
              isEditing={isEditing}
              chapters={chapters}
              repository={questionsRepository}
              loadTopics={loadChapterTopics}
            />
          </div>
        </div>
      ) : (
        <div className="grid min-h-[70dvh] place-items-center">
          <div className="text-center">
            <p className="text-sm font-medium text-foreground">
              {chapter
                ? "Ten rozdział nie ma jeszcze tematów"
                : "Nie masz jeszcze żadnych rozdziałów"}
            </p>
            <p className="mt-1 text-sm text-muted-foreground">
              {isEditing
                ? "Użyj wspólnego przycisku dodawania w panelu bocznym."
                : "Przejdź do trybu edycji, aby dodać zawartość."}
            </p>
            {isEditing && (
              <Button className="mt-4" onClick={onAddContent}>
                <Plus /> Dodaj zawartość
              </Button>
            )}
          </div>
        </div>
      )}
    </main>
  );
}

function RichTextEditorSkeleton() {
  return (
    <div
      role="status"
      aria-busy="true"
      aria-label="Ładowanie edytora"
      className="min-h-72 overflow-hidden rounded-md border"
    >
      <div
        className="flex min-h-10 flex-wrap items-center gap-1 border-b bg-muted/30 p-2"
        aria-hidden="true"
      >
        {[0, 1, 2].map((group) => (
          <div
            key={group}
            className="flex items-center gap-1 border-r pr-2 last:border-0"
          >
            {Array.from({ length: group === 0 ? 3 : 4 }, (_, index) => (
              <Skeleton key={index} className="size-7" />
            ))}
          </div>
        ))}
      </div>
      <div className="p-4">
        <NoteTextSkeleton />
      </div>
    </div>
  );
}
function RichTextViewerSkeleton() {
  return (
    <div role="status" aria-busy="true" aria-label="Ładowanie notatki">
      <NoteTextSkeleton />
    </div>
  );
}
