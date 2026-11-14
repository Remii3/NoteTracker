import { describe, expect, it } from "vitest";
import {
  createAnswerGuard,
  getTestAnswer,
  getTestOptionState,
  normalizeTestResult,
} from "./test-answer";

const options = [
  { id: "yes", content: "Correct", isCorrect: true },
  { id: "no", content: "Wrong", isCorrect: false },
];

describe("timed test answers", () => {
  it("records timeout as incorrect without selecting an option", () => {
    expect(getTestAnswer(options)).toEqual({
      result: "incorrect",
      rating: 1,
      selectedOptionId: null,
    });
  });

  it("preserves normal answer grading", () => {
    expect(getTestAnswer(options, "yes").result).toBe("correct");
    expect(getTestAnswer(options, "no").result).toBe("incorrect");
  });

  it("marks every incorrect option after a timeout", () => {
    expect(
      options.map((option) =>
        getTestOptionState(option, null, true, "incorrect"),
      ),
    ).toEqual(["correct", "incorrect"]);
  });

  it("marks only the selected wrong option after a regular answer", () => {
    const extendedOptions = [
      ...options,
      { id: "other", content: "Also wrong", isCorrect: false },
    ];
    expect(
      extendedOptions.map((option) =>
        getTestOptionState(option, "no", true, "incorrect"),
      ),
    ).toEqual(["correct", "incorrect", "neutral"]);
  });

  it.each(["click", "timeout"])(
    "allows only one result when %s arrives first",
    () => {
      const guard = createAnswerGuard();
      expect(guard.claim("first")).toBe(true);
      expect(guard.claim("first")).toBe(false);
      expect(guard.claim("first")).toBe(false);
      expect(guard.claim("next")).toBe(true);
    },
  );

  it("allows retry after a failed save", () => {
    const guard = createAnswerGuard();
    guard.claim("question");
    guard.release("question");
    expect(guard.claim("question")).toBe(true);
    expect(guard.claim("question")).toBe(false);
  });

  it("reads persisted unanswered failures as incorrect only in tests", () => {
    expect(normalizeTestResult("forgotten", "test")).toBe("incorrect");
    expect(normalizeTestResult("forgotten", "flashcards")).toBe("forgotten");
    expect(normalizeTestResult(null, "test")).toBeNull();
    expect(normalizeTestResult("correct", "test")).toBe("correct");
  });
});
