import type { QuestionOption, StudyResult } from "./types";

export type TestOptionState = "correct" | "incorrect" | "neutral";

export function getTestOptionState(
  option: QuestionOption,
  selectedOptionId: string | null,
  revealed: boolean,
  result: StudyResult | null,
): TestOptionState {
  if (!revealed) return "neutral";
  if (option.isCorrect) return "correct";

  const timedOut = result === "incorrect" && selectedOptionId === null;
  return timedOut || option.id === selectedOptionId ? "incorrect" : "neutral";
}

export function getTestAnswer(options: QuestionOption[], optionId?: string) {
  const correct =
    optionId !== undefined &&
    options.some((option) => option.id === optionId && option.isCorrect);
  return {
    result: correct ? ("correct" as const) : ("incorrect" as const),
    rating: correct ? (3 as const) : (1 as const),
    selectedOptionId: optionId ?? null,
  };
}
export function normalizeTestResult(
  result: StudyResult | null,
  mode: string,
): StudyResult | null {
  return mode === "test" && result === "forgotten" ? "incorrect" : result;
}
export function createAnswerGuard() {
  const claimed = new Set<string>();
  return {
    claim(id: string) {
      if (claimed.has(id)) return false;
      claimed.add(id);
      return true;
    },
    release(id: string) {
      claimed.delete(id);
    },
  };
}
