// @vitest-environment jsdom
import { render } from "@/test/render";

import { cleanup, fireEvent, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeAll, expect, it, vi } from "vitest";
import type { ReactNode } from "react";

import type { QuestionsRepository } from "../data/questions-repository";
import { QuestionsPage } from "./questions-page";

vi.mock("@/layout/app-header-actions", () => ({
  AppHeaderActions: ({ children }: { children: ReactNode }) => children,
}));

beforeAll(() => {
  HTMLElement.prototype.scrollTo = vi.fn();
});
afterEach(cleanup);

it("shows list data and filters without waiting for availability or unfinished sessions", async () => {
  const repository = {
    listSessions: vi.fn(() => new Promise(() => {})),
    list: vi.fn().mockResolvedValue({ questions: [], total: 0 }),
    getAvailability: vi.fn(() => new Promise(() => {})),
  } as unknown as QuestionsRepository;
  render(
    <QuestionsPage
      chapters={[]}
      repository={repository}
      loadTopics={vi.fn()}
      onOpenSession={vi.fn()}
      onOpenHistory={vi.fn()}
    />,
  );
  expect(screen.getByRole("textbox", { name: "Szukaj pytania" })).toBeTruthy();
  expect(
    screen.getByRole("combobox", { name: "Sortowanie pytań" }),
  ).toBeTruthy();
  expect(
    await screen.findByText("0 pytań przygotowanych do nauki."),
  ).toBeTruthy();
  expect(
    screen.getByRole("status", { name: "Ładowanie niedokończonych sesji" }),
  ).toBeTruthy();
});

it("requests the default sort order and exposes the sorting control", async () => {
  const list = vi.fn().mockResolvedValue({ questions: [], total: 0 });
  const repository = {
    listSessions: vi.fn().mockResolvedValue({ sessions: [], total: 0 }),
    list,
    getAvailability: vi.fn().mockResolvedValue({
      flashcardsCount: 0,
      testQuestionsCount: 0,
    }),
  } as unknown as QuestionsRepository;

  render(
    <QuestionsPage
      chapters={[]}
      repository={repository}
      loadTopics={vi.fn()}
      onOpenSession={vi.fn()}
      onOpenHistory={vi.fn()}
    />,
  );

  await waitFor(() =>
    expect(list).toHaveBeenCalledWith(
      expect.objectContaining({ sort: "newest", offset: 0 }),
    ),
  );
  expect(
    screen.getByRole("combobox", { name: "Sortowanie pytań" }).textContent,
  ).toContain("Najnowsze");
});

it("lets the user select questions and open bulk assignment", async () => {
  const repository = {
    listSessions: vi.fn().mockResolvedValue({ sessions: [], total: 0 }),
    list: vi.fn().mockResolvedValue({
      questions: [
        {
          id: "question-1",
          chapterId: null,
          topicId: null,
          chapterTitle: null,
          topicTitle: null,
          content: "Pierwsze pytanie",
          explanation: null,
          options: [{ id: "option-1", content: "Odpowiedź", isCorrect: true }],
        },
      ],
      total: 1,
    }),
    getAvailability: vi.fn().mockResolvedValue({
      flashcardsCount: 1,
      testQuestionsCount: 0,
    }),
  } as unknown as QuestionsRepository;

  render(
    <QuestionsPage
      chapters={[]}
      repository={repository}
      loadTopics={vi.fn()}
      onOpenSession={vi.fn()}
      onOpenHistory={vi.fn()}
    />,
  );

  fireEvent.click(
    await screen.findByRole("checkbox", {
      name: "Zaznacz pytanie: Pierwsze pytanie",
    }),
  );
  expect(screen.getByText("Zaznaczono: 1")).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: /Przypisz/ }));

  expect(
    screen.getByRole("heading", { name: "Przypisz zaznaczone pytania" }),
  ).toBeTruthy();
  expect(screen.getByText(/dla 1 pytania/)).toBeTruthy();
});

it("passes the flashcard answer visibility setting to the new session", async () => {
  const createSession = vi.fn().mockResolvedValue("session");
  const repository = {
    listSessions: vi.fn().mockResolvedValue({ sessions: [], total: 0 }),
    list: vi.fn().mockResolvedValue({ questions: [], total: 0 }),
    getAvailability: vi.fn().mockResolvedValue({
      flashcardsCount: 2,
      testQuestionsCount: 1,
    }),
    createSession,
  } as unknown as QuestionsRepository;
  const onOpenSession = vi.fn();

  render(
    <QuestionsPage
      chapters={[]}
      repository={repository}
      loadTopics={vi.fn()}
      onOpenSession={onOpenSession}
      onOpenHistory={vi.fn()}
    />,
  );

  const openFlashcards = screen.getByRole("button", {
    name: "Sprawdź się w fiszkach",
  });
  await waitFor(() =>
    expect(openFlashcards.hasAttribute("disabled")).toBe(false),
  );
  fireEvent.click(openFlashcards);

  expect(await screen.findByText(/Dostępnych pytań: 2\./)).toBeTruthy();
  const visibilitySwitch = screen.getByRole("switch", {
    name: "Ukryj odpowiedzi",
  });
  expect(visibilitySwitch.getAttribute("aria-checked")).toBe("false");
  fireEvent.click(visibilitySwitch);
  expect(visibilitySwitch.getAttribute("aria-checked")).toBe("true");

  fireEvent.click(screen.getByRole("button", { name: "Rozpocznij" }));

  await waitFor(() =>
    expect(createSession).toHaveBeenCalledWith({
      mode: "flashcards",
      scope: "all",
      chapterId: undefined,
      topicId: undefined,
      randomChapterCount: 3,
      questionCount: 20,
      hideFlashcardOptions: true,
      questionTimerSeconds: null,
      ratings: [],
      questionIds: undefined,
    }),
  );
  expect(onOpenSession).toHaveBeenCalledWith("flashcards", "session");
});

it("keeps the saved question dialog open when the list refresh fails and retries only the refresh", async () => {
  const list = vi
    .fn()
    .mockResolvedValueOnce({ questions: [], total: 0 })
    .mockRejectedValueOnce(new Error("offline"))
    .mockResolvedValue({ questions: [], total: 0 });
  const save = vi.fn().mockResolvedValue("saved");
  const repository = {
    list,
    save,
    listSessions: vi.fn().mockResolvedValue({ sessions: [], total: 0 }),
    getAvailability: vi
      .fn()
      .mockResolvedValue({ flashcardsCount: 0, testQuestionsCount: 0 }),
    getDuplicateStatus: vi.fn().mockResolvedValue(null),
  } as unknown as QuestionsRepository;
  render(
    <QuestionsPage
      chapters={[]}
      repository={repository}
      loadTopics={vi.fn()}
      onOpenSession={vi.fn()}
      onOpenHistory={vi.fn()}
    />,
  );
  await waitFor(() => expect(list).toHaveBeenCalledTimes(1));
  fireEvent.click(screen.getByRole("button", { name: "Dodaj pytanie" }));
  fireEvent.change(screen.getByLabelText("Pytanie"), {
    target: { value: "Nowe pytanie" },
  });
  fireEvent.change(screen.getByLabelText("Odpowiedź 1"), {
    target: { value: "Odpowiedź" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Zapisz pytanie" }));
  expect(await screen.findByText(/Pytanie zostało zapisane, ale/)).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "Ponów odświeżenie" }));
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  expect(save).toHaveBeenCalledTimes(1);
  expect(list).toHaveBeenCalledTimes(3);
});
