import { Button } from "@/components/ui/button";
import type {
  Chapter,
  NoteContent,
  Topic,
  TopicNavigation,
  TopicNavigationItem,
} from "../types/model";
import { useCallback, useEffect } from "react";

import { EMPTY_RICH_TEXT } from "../model/rich-text-content";
import { LoadError } from "@/components/load-error";
import type { QuestionsRepository } from "@/features/questions/data/questions-repository";
import type { RichTextModule } from "../hooks/use-rich-text-module";
import { TopicLoadingSkeleton } from "./workspace-loading-skeleton";
import { StudyNavigation } from "./study-navigation";
import type { TopicImagesService } from "../data/topic-images-service";
import { TopicPage } from "./topic-page";
import { useStudyKeyboardNavigation } from "../hooks/use-study-keyboard-navigation";

type Props = {
  moduleName?: string;
  chapter?: Chapter;
  topic?: Topic;
  chapterId: string;
  chapters: Chapter[];
  contentErrors: Record<string, string>;
  editorDirty: boolean;
  imagesService?: TopicImagesService;
  isEditing: boolean;
  isSaving: boolean;
  questionsRepository?: QuestionsRepository;
  richTextModule: RichTextModule | null;
  richTextError?: string | null;
  onRetryRichText?: () => void;
  storageError: string | null;
  topicNavigation: TopicNavigation | null;
  topicNavigationLoading?: boolean;
  expandChapter: (chapterId: string) => void;
  getDraftContent: (topic: Topic) => NoteContent;
  loadChapterTopics: (chapterId: string) => Promise<Topic[] | null>;
  loadTopicContent: (chapterId: string, topicId: string) => Promise<boolean>;
  loadTopicNavigation: (topicId: string) => Promise<TopicNavigation | null>;
  navigateHome: () => void;
  navigateToChapter: (chapterId: string, topicId?: string) => void;
  onAddContent: () => void;
  onContinueEditing: () => void;
  onSaveContent: () => Promise<boolean>;
  onToggleTopic: (
    chapterId: string,
    topicId: string,
    completed: boolean,
  ) => Promise<boolean>;
  reconcileDraft: (topic: Topic) => void;
  updateDraft: (topic: Topic, content: NoteContent, chapterId?: string) => void;
};

export function ChapterWorkspace({
  moduleName,
  chapter,
  topic,
  chapterId,
  chapters,
  contentErrors,
  editorDirty,
  imagesService,
  isEditing,
  isSaving,
  questionsRepository,
  richTextModule,
  richTextError,
  onRetryRichText,
  storageError,
  topicNavigation,
  topicNavigationLoading,
  expandChapter,
  getDraftContent,
  loadChapterTopics,
  loadTopicContent,
  loadTopicNavigation,
  navigateHome,
  navigateToChapter,
  onAddContent,
  onContinueEditing,
  onSaveContent,
  onToggleTopic,
  reconcileDraft,
  updateDraft,
}: Props) {
  const topicId = topic?.id;
  const openStudyTopic = useCallback(
    async (item: TopicNavigationItem) => {
      navigateToChapter(item.chapterId, item.topicId);
      expandChapter(item.chapterId);
    },
    [expandChapter, navigateToChapter],
  );
  useEffect(() => {
    if (
      !chapter ||
      !topic ||
      topic.contentLoaded !== false ||
      contentErrors[topic.id]
    )
      return;
    void loadTopicContent(chapter.id, topic.id);
  }, [chapter, contentErrors, loadTopicContent, topic]);

  useEffect(() => {
    if (!topic || topic.contentLoaded === false) return;
    reconcileDraft(topic);
  }, [reconcileDraft, topic]);

  useEffect(() => {
    if (!topicId) return;
    void loadTopicNavigation(topicId);
  }, [loadTopicNavigation, topicId]);

  useStudyKeyboardNavigation({
    enabled: !isEditing,
    previousTopic: topicNavigation?.previous ?? null,
    nextTopic: topicNavigation?.next ?? null,
    onOpenTopic: openStudyTopic,
  });

  return (
    <>
      {editorDirty && !isEditing && (
        <div
          role="status"
          className="flex items-center justify-between gap-3 border-b p-4 text-sm"
        >
          <p>Odzyskano niezapisany szkic tej notatki.</p>
          <Button
            type="button"
            variant="link"
            className="h-auto p-0 underline"
            onClick={onContinueEditing}
          >
            Kontynuuj edycję
          </Button>
        </div>
      )}
      {storageError && (
        <p role="alert" className="p-4 text-sm text-destructive">
          {storageError}
        </p>
      )}
      {chapter?.topicsStatus === "error" ? (
        <LoadError
          message="Nie udało się pobrać tematów."
          onRetry={() => void loadChapterTopics(chapter.id)}
          onBack={navigateHome}
        />
      ) : chapter && chapter.topicsStatus !== "loaded" ? (
        <TopicLoadingSkeleton
          moduleName={moduleName}
          chapterTitle={chapter.title}
        />
      ) : (
        <TopicPage
          noteError={topic ? contentErrors[topic.id] : undefined}
          onRetryNote={() =>
            topic && void loadTopicContent(chapterId, topic.id)
          }
          richTextError={richTextError}
          onRetryRichText={onRetryRichText}
          moduleName={moduleName}
          chapter={chapter}
          topic={topic}
          isEditing={isEditing}
          content={topic ? getDraftContent(topic) : EMPTY_RICH_TEXT}
          editorDirty={editorDirty}
          isSaving={isSaving}
          richTextModule={
            topic?.contentLoaded === false ? null : richTextModule
          }
          imagesService={imagesService}
          questionsRepository={questionsRepository}
          chapters={chapters}
          loadChapterTopics={loadChapterTopics}
          onContentChange={(content) => {
            if (isEditing && topic) updateDraft(topic, content, chapterId);
          }}
          onSaveContent={onSaveContent}
          onToggleCompleted={(completed) =>
            chapter && topic && onToggleTopic(chapter.id, topic.id, completed)
          }
          onAddContent={onAddContent}
        />
      )}
      {!isEditing && topic && (
        <StudyNavigation
          loading={topicNavigationLoading}
          previousTopic={topicNavigation?.previous ?? null}
          nextTopic={topicNavigation?.next ?? null}
          currentIndex={topicNavigation?.currentIndex ?? 0}
          total={topicNavigation?.total ?? 0}
          onOpenTopic={openStudyTopic}
        />
      )}
    </>
  );
}
