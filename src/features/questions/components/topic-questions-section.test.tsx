// @vitest-environment jsdom
import { render } from "@/test/render";
import { cleanup, fireEvent, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import type { Chapter, Topic } from "@/features/notes/types/model";
import type { QuestionsRepository } from "../data/questions-repository";
import { TopicQuestionsSection } from "./topic-questions-section";

afterEach(cleanup);
const chapter = {
  id: "chapter",
  title: "Rozdział",
  topics: [],
} as unknown as Chapter;
const topic = { id: "topic" } as Topic;
function show(list: ReturnType<typeof vi.fn>) {
  render(
    <TopicQuestionsSection
      chapter={chapter}
      topic={topic}
      chapters={[chapter]}
      repository={{ list } as unknown as QuestionsRepository}
      isEditing={false}
      loadTopics={vi.fn()}
    />,
  );
}
it("loads eight questions and appends the next page without revealing answers", async () => {
  const list = vi
    .fn()
    .mockResolvedValueOnce({
      questions: Array.from({ length: 8 }, (_, index) => ({
        id: String(index),
        content: `Pytanie ${index}`,
        options: [{ content: "Sekretna odpowiedź", isCorrect: true }],
      })),
      total: 9,
    })
    .mockResolvedValueOnce({
      questions: [{ id: "last", content: "Ostatnie pytanie", options: [] }],
      total: 9,
    });
  show(list);
  expect(await screen.findByText("9 pytań w tym temacie")).toBeTruthy();
  expect(list).toHaveBeenCalledWith({ topicId: "topic", offset: 0, limit: 8 });
  expect(screen.queryByText("Sekretna odpowiedź")).toBeNull();
  fireEvent.click(
    screen.getAllByRole("button", { name: "Pokaż odpowiedź" })[0],
  );
  expect(screen.getByText("Sekretna odpowiedź")).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "Zobacz więcej" }));
  expect(await screen.findByText("Ostatnie pytanie")).toBeTruthy();
  expect(screen.getByText("Pytanie 0")).toBeTruthy();
  expect(list).toHaveBeenLastCalledWith({
    topicId: "topic",
    offset: 8,
    limit: 8,
  });
  expect(screen.queryByRole("button", { name: "Zobacz więcej" })).toBeNull();
});
it("shows a retriable error instead of claiming there are no questions", async () => {
  const list = vi
    .fn()
    .mockRejectedValueOnce(new Error("offline"))
    .mockResolvedValueOnce({ questions: [], total: 0 });
  show(list);
  expect(await screen.findByRole("alert")).toBeTruthy();
  expect(screen.queryByText("Ten temat nie ma jeszcze pytań.")).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "Ponów" }));
  expect(
    await screen.findByText("Ten temat nie ma jeszcze pytań."),
  ).toBeTruthy();
});
