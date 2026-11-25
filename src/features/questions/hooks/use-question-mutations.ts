import { useMutation, useQueryClient } from "@tanstack/react-query";
import type { QuestionsRepository } from "../data/questions-repository";
import { invalidateQuestionReads } from "../data/question-query";

export function useSaveQuestion(repository: QuestionsRepository) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (input: Parameters<QuestionsRepository["save"]>[0]) =>
      repository.save(input),
    onSuccess: () => invalidateQuestionReads(client),
  });
}

export function useRemoveQuestion(repository: QuestionsRepository) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => repository.remove(id),
    onSuccess: () => invalidateQuestionReads(client),
  });
}

export function useAssignQuestions(repository: QuestionsRepository) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (input: Parameters<QuestionsRepository["bulkAssign"]>[0]) =>
      repository.bulkAssign(input),
    onSuccess: () => invalidateQuestionReads(client),
  });
}

export function useImportQuestions(repository: QuestionsRepository) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (
      input: Parameters<QuestionsRepository["importQuestions"]>[0],
    ) => repository.importQuestions(input),
    onSuccess: () => invalidateQuestionReads(client),
  });
}

export function useApproveQuestions(repository: QuestionsRepository) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (
      input: Parameters<QuestionsRepository["approveGeneratedQuestions"]>[0],
    ) => repository.approveGeneratedQuestions(input),
    onSuccess: () => invalidateQuestionReads(client),
  });
}
