import { useAsyncResource } from "@/hooks/use-async-resource";
import { SectionError } from "./section-error";
import { Skeleton } from "@/components/ui/skeleton";
import type { Chapter, Topic } from "@/features/notes/types/model";
import { Pencil, Plus, Trash2 } from "lucide-react";
import { useCallback, useState } from "react";

import { Button } from "@/components/ui/button";
import type { Question } from "../model/types";
import { QuestionDialog } from "./question-dialog";
import type { QuestionsRepository } from "../data/questions-repository";
import { toast } from "@/components/ui/toast";

type Props = {
  chapter: Chapter;
  topic: Topic;
  isEditing: boolean;
  chapters: Chapter[];
  repository?: QuestionsRepository;
  loadTopics: (chapterId: string) => Promise<Topic[] | null>;
};

export function TopicQuestionsSection({
  chapter,
  topic,
  isEditing,
  chapters,
  repository,
  loadTopics,
}: Props) {
  const [page, setPage] = useState(0);
  const [removing, setRemoving] = useState<string | null>(null);
  const [editing, setEditing] = useState<Question | null | undefined>();
  const load = useCallback(
    () =>
      repository
        ? repository.list({ topicId: topic.id, offset: page * 100, limit: 100 })
        : Promise.resolve({ questions: [], total: 0 }),
    [repository, topic.id, page],
  );
  const resource = useAsyncResource(load);
  const questions = resource.value?.questions ?? [];
  const total = resource.value?.total ?? 0;
  if (!repository) return null;
  return (
    <section>
      <div className="mb-4 flex items-center justify-between">
        <div>
          <h3 className="font-semibold">Pytania</h3>
          <p className="text-sm text-muted-foreground">
            {resource.loading
              ? "Ładowanie pytań…"
              : resource.failed
                ? "Pytania przypisane do tematu"
                : `${total} pytań w tym temacie`}
          </p>
        </div>
        {isEditing && (
          <Button size="sm" onClick={() => setEditing(null)}>
            <Plus /> Dodaj pytanie
          </Button>
        )}
      </div>
      {resource.loading ? (
        <Skeleton className="h-28 rounded-xl" />
      ) : resource.failed ? (
        <SectionError
          message="Nie udało się pobrać pytań tematu."
          onRetry={resource.retry}
        />
      ) : !questions.length ? (
        <div className="rounded-xl border border-dashed p-6 text-center text-sm text-muted-foreground">
          Ten temat nie ma jeszcze pytań.
        </div>
      ) : (
        <div className="space-y-2">
          {questions.map((question) => (
            <article key={question.id} className="rounded-xl border p-4">
              <div className="flex gap-3">
                <div className="min-w-0 flex-1">
                  <p className="font-medium">{question.content}</p>
                  <p className="mt-2 text-sm text-muted-foreground">
                    {
                      question.options.find((option) => option.isCorrect)
                        ?.content
                    }
                  </p>
                  <span className="mt-3 inline-block rounded-full bg-muted px-2 py-1 text-xs">
                    {question.options.length >= 2
                      ? "Fiszki i test"
                      : "Tylko fiszki"}
                  </span>
                </div>
                {isEditing && (
                  <div className="flex">
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      aria-label={`Edytuj pytanie: ${question.content}`}
                      disabled={removing !== null}
                      onClick={() => setEditing(question)}
                    >
                      <Pencil />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      aria-label={`Usuń pytanie: ${question.content}`}
                      disabled={removing !== null}
                      onClick={() => {
                        setRemoving(question.id);
                        void repository
                          .remove(question.id)
                          .then(() => {
                            if (questions.length === 1 && page > 0)
                              setPage(page - 1);
                            else resource.retry();
                          })
                          .catch(() =>
                            toast.add({
                              data: { type: "error" },
                              description: "Nie udało się usunąć pytania.",
                            }),
                          )
                          .finally(() => setRemoving(null));
                      }}
                    >
                      <Trash2 />
                    </Button>
                  </div>
                )}
              </div>
            </article>
          ))}
        </div>
      )}
      {total > 100 && (
        <div className="mt-4 flex items-center justify-center gap-3">
          <Button
            variant="outline"
            size="sm"
            disabled={resource.loading || page === 0}
            onClick={() => setPage(page - 1)}
          >
            Poprzednia
          </Button>
          <span className="text-sm">
            {page + 1} / {Math.ceil(total / 100)}
          </span>
          <Button
            variant="outline"
            size="sm"
            disabled={resource.loading || (page + 1) * 100 >= total}
            onClick={() => setPage(page + 1)}
          >
            Następna
          </Button>
        </div>
      )}
      {editing !== undefined && (
        <QuestionDialog
          question={editing}
          chapters={chapters}
          initialChapterId={chapter.id}
          initialTopicId={topic.id}
          repository={repository}
          loadTopics={loadTopics}
          onClose={() => setEditing(undefined)}
          onSaved={resource.retry}
        />
      )}
    </section>
  );
}
