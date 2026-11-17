import type {
  Question,
  StudyProgress,
  QuestionOption,
  StudyMode,
  FsrsRating,
  StudyScope,
  StudySession,
  StudySessionSummary,
} from "../model/types";
import type { QuestionModuleImportDraft } from "@/features/modules/import/import-model";

export type QuestionSort = "newest" | "oldest" | "content_asc" | "content_desc";

export interface QuestionsRepository {
  getAvailability(filters?: {
    chapterId?: string;
    topicId?: string;
    onlyUnassigned?: boolean;
    ratings?: number[];
    questionIds?: string[];
  }): Promise<{
    flashcardsCount: number;
    testQuestionsCount: number;
  }>;
  list(filters?: {
    topicId?: string;
    chapterId?: string;
    query?: string;
    sort?: QuestionSort;
    ratings?: number[];
    offset?: number;
    limit?: number;
  }): Promise<{ questions: Question[]; total: number }>;
  save(input: {
    id?: string;
    chapterId: string | null;
    topicId: string | null;
    content: string;
    explanation: string | null;
    options: QuestionOption[];
  }): Promise<string>;
  getDuplicateStatus(input: {
    id?: string;
    content: string;
    options: QuestionOption[];
  }): Promise<{ kind: "exact" | "same_content"; questionId: string } | null>;
  remove(id: string): Promise<void>;
  bulkAssign(input: {
    questionIds: string[];
    chapterId: string;
    topicId: string | null;
  }): Promise<number>;
  importQuestions(draft: QuestionModuleImportDraft): Promise<number>;
  approveGeneratedQuestions(
    questions: Array<{
      topicId: string;
      content: string;
      explanation: string | null;
      options: QuestionOption[];
    }>,
  ): Promise<{ created: number; duplicatesSkipped: number }>;
  createSession(input: {
    mode: StudyMode;
    scope: StudyScope;
    chapterId?: string;
    topicId?: string;
    randomChapterCount: number;
    questionCount: number | null;
    hideFlashcardOptions: boolean;
    questionTimerSeconds?: number | null;
    ratings?: number[];
    questionIds?: string[];
  }): Promise<string>;
  listSessions(options?: {
    status?: StudySession["status"];
    offset?: number;
    limit?: number;
  }): Promise<{ sessions: StudySessionSummary[]; total: number }>;
  getSession(id: string): Promise<StudySession>;
  saveProgress(sessionId: string, progress: StudyProgress[]): Promise<void>;
  answerItem(
    id: string,
    rating: FsrsRating,
    selectedOptionId?: string,
    activeDurationSeconds?: number,
  ): Promise<void>;
  completeSession(id: string): Promise<void>;
  abandonSession(id: string): Promise<void>;
}
