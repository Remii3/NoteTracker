import { Button, buttonVariants } from "@/components/ui/button";
import type { Chapter, Topic } from "@/features/notes/types/model";
import { ChevronDown, Layers3, Pencil, Plus, Trash2 } from "lucide-react";
import {
  invalidateQuestionReads,
  questionKeys,
  topicQuestionsInfiniteQueryOptions,
} from "../data/question-query";
import {
  useInfiniteQuery,
  useMutation,
  useQueryClient,
} from "@tanstack/react-query";

import { Link } from "react-router";
import type { Question } from "../model/types";
import { QuestionDialog } from "./question-dialog";
import type { QuestionsRepository } from "../data/questions-repository";
import { SectionError } from "./section-error";
import { Skeleton } from "@/components/ui/skeleton";
import { pluralizePl } from "@/lib/pluralize-pl";
import { toast } from "@/components/ui/toast-manager";
import { useState } from "react";

type Props = {
  questionsHref?: string;
  chapter: Chapter;
  topic: Topic;
  isEditing: boolean;
  chapters: Chapter[];
  repository?: QuestionsRepository;
  loadTopics: (chapterId: string) => Promise<Topic[] | null>;
};

export function TopicQuestionsSection({
  chapter,
  questionsHref,
  topic,
  isEditing,
  chapters,
  repository,
  loadTopics,
}: Props) {
  const [revealed, setRevealed] = useState<Set<string>>(new Set());
  const [removing, setRemoving] = useState<string | null>(null);
  const [editing, setEditing] = useState<Question | null | undefined>();
  const queryClient = useQueryClient();
  const removeQuestion = useMutation({
    mutationFn: (id: string) => repository!.remove(id),
  });
  const resource = useInfiniteQuery(
    topicQuestionsInfiniteQueryOptions(topic.id, repository),
  );
  const refreshQuestions = () => {
    invalidateQuestionReads(queryClient);
    void queryClient.invalidateQueries({ queryKey: questionKeys.all });
  };
  const questions = [
    ...new Map(
      (resource.data?.pages.flatMap((page) => page.questions) ?? []).map(
        (question) => [question.id, question],
      ),
    ).values(),
  ];
  const total = resource.data?.pages[0]?.total ?? 0;
  if (!repository) return null;
  return (
    <section aria-label="Pytania tematu">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="font-semibold">Pytania</h2>
          <p className="text-sm text-muted-foreground">
            {resource.isPending
              ? "Ładowanie pytań…"
              : resource.isError && !resource.data
                ? "Pytania przypisane do tematu"
                : `${total} ${pluralizePl(total, {
                    one: "pytanie",
                    few: "pytania",
                    many: "pytań",
                    other: "pytania",
                  })} w tym temacie`}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {questionsHref && (
            <Link
              to={questionsHref}
              className={buttonVariants({ variant: "link", size: "sm" })}
            >
              <Layers3 /> Zobacz w bazie pytań
            </Link>
          )}
          {isEditing && (
            <Button
              type="button"
              variant="default"
              size="sm"
              onClick={() => setEditing(null)}
            >
              <Plus /> Dodaj pytanie
            </Button>
          )}
        </div>
      </div>
      {resource.isPending ? (
        <Skeleton className="h-28 rounded-xl" />
      ) : resource.isError && !resource.data ? (
        <SectionError
          message="Nie udało się pobrać pytań tematu."
          onRetry={() => void resource.refetch()}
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
                  {!isEditing && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      className="mt-2"
                      aria-expanded={revealed.has(question.id)}
                      onClick={() =>
                        setRevealed((current) => {
                          const next = new Set(current);
                          if (next.has(question.id)) next.delete(question.id);
                          else next.add(question.id);
                          return next;
                        })
                      }
                    >
                      {revealed.has(question.id)
                        ? "Ukryj odpowiedź"
                        : "Pokaż odpowiedź"}
                    </Button>
                  )}
                  {(isEditing || revealed.has(question.id)) && (
                    <p className="mt-2 text-sm text-muted-foreground">
                      {question.options.find((option) => option.isCorrect)
                        ?.content ?? "Brak poprawnej odpowiedzi"}
                    </p>
                  )}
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
                      variant="ghost-destructive"
                      loading={removing === question.id}
                      loadingText="Usuwanie pytania…"
                      size="icon-sm"
                      aria-label={`Usuń pytanie: ${question.content}`}
                      disabled={removing !== null}
                      onClick={() => {
                        setRemoving(question.id);
                        void removeQuestion
                          .mutateAsync(question.id)
                          .then(() => {
                            refreshQuestions();
                            toast.add({
                              data: { type: "success" },
                              description: "Pytanie przeniesiono do kosza.",
                            });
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
      {resource.isError && resource.data && (
        <SectionError
          message="Nie udało się odświeżyć lub pobrać kolejnych pytań."
          onRetry={() =>
            void (resource.isFetchNextPageError
              ? resource.fetchNextPage()
              : resource.refetch())
          }
        />
      )}
      {resource.hasNextPage && !resource.isError && (
        <div className="mt-4 flex flex-col items-center gap-2">
          <p className="text-xs text-muted-foreground">
            Wyświetlono {questions.length} z {total} pytań
          </p>
          <Button
            type="button"
            variant="outline"
            size="sm"
            loading={resource.isFetchingNextPage}
            loadingText="Ładowanie pytań…"
            disabled={resource.isFetching || removing !== null}
            onClick={() =>
              void resource.fetchNextPage({ cancelRefetch: false })
            }
          >
            <ChevronDown /> Zobacz więcej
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
          onSaved={refreshQuestions}
        />
      )}
    </section>
  );
}
