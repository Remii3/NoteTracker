import { queryOptions } from "@tanstack/react-query";
import type { NotesRepository } from "./notes-repository";
import type { Chapter, LearningSummary } from "../types/model";

export type NotesCacheSnapshot = {
  chapters: Chapter[];
  learningSummary: LearningSummary | null;
};
export function notesSnapshotOptions(
  key: readonly unknown[],
  repository: NotesRepository,
) {
  return queryOptions({
    queryKey: key,
    queryFn: async (): Promise<NotesCacheSnapshot> => {
      const [chapters, learningSummary] = await Promise.all([
        repository.listChapters(),
        repository.getLearningSummary(),
      ]);
      return { chapters, learningSummary };
    },
  });
}
export function chapterReadOptions(
  key: readonly unknown[],
  repository: NotesRepository,
  chapterId: string,
) {
  return queryOptions({
    queryKey: [...key, "topics", chapterId],
    queryFn: () => repository.listChapterTopics(chapterId),
  });
}
export function topicReadOptions(
  key: readonly unknown[],
  repository: NotesRepository,
  chapterId: string,
  topicId: string,
) {
  return queryOptions({
    queryKey: [...key, "content", chapterId, topicId],
    queryFn: () => repository.getTopicContent(chapterId, topicId),
  });
}
