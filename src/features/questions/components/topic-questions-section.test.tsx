// @vitest-environment jsdom
import { render } from "@/test/render";
import { cleanup, fireEvent, screen, waitFor } from "@testing-library/react";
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
it("uses the total count and allows reading questions beyond the first hundred", async () => {
  const list = vi.fn().mockResolvedValue({
    questions: [{ id: "one", content: "Pytanie", options: [] }],
    total: 150,
  });
  show(list);
  expect(await screen.findByText("150 pytań w tym temacie")).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "Następna" }));
  await waitFor(() =>
    expect(list).toHaveBeenLastCalledWith({
      topicId: "topic",
      offset: 100,
      limit: 100,
    }),
  );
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
