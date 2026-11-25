// @vitest-environment jsdom
import { render } from "@/test/render";

import { cleanup, fireEvent, screen, waitFor } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";

import type { QuestionsRepository } from "../data/questions-repository";
import type { StudySession as StudySessionModel } from "../model/types";
import { StudySession } from "./study-session";
import { QueryClient } from "@tanstack/react-query";
import { studyKeys } from "../data/study-query";

afterEach(cleanup);

it("loads fresh session state before resuming a cached session", async () => {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: 0 } },
  });
  client.setQueryData(
    studyKeys.session("user", "module", "session"),
    createSession(false),
  );
  const repository = createRepository(createSession(true));
  render(
    <StudySession
      userId="user"
      moduleId="module"
      sessionId="session"
      repository={repository}
      onClose={vi.fn()}
    />,
    client,
  );
  expect(screen.queryByText("A. Warszawa")).toBeNull();
  await screen.findByRole("button", { name: "Pokaż prawidłową odpowiedź" });
  expect(repository.getSession).toHaveBeenCalledTimes(1);
  expect(screen.queryByText("A. Warszawa")).toBeNull();
});

function createSession(hideFlashcardOptions: boolean): StudySessionModel {
  return {
    id: "session",
    mode: "flashcards",
    status: "in_progress",
    configuration: { hideFlashcardOptions },
    startedAt: new Date().toISOString(),
    completedAt: null,
    fsrsProfile: {
      desiredRetention: 0.9,
      parameters: null,
      parametersVersion: 1,
    },
    items: [
      {
        id: "item",
        questionId: "question",
        position: 1,
        question: "Stolica Polski to:",
        options: [
          { id: "warsaw", content: "Warszawa", isCorrect: true },
          { id: "krakow", content: "Kraków", isCorrect: false },
        ],
        explanation: null,
        selectedOptionId: null,
        result: null,
        activeDurationSeconds: 0,
        activeDurationMs: 0,
        questionElapsedMs: 0,
        answerRevealed: false,
        rating: null,
        fsrs: {
          dueAt: new Date().toISOString(),
          lastReviewedAt: null,
          stability: 0,
          difficulty: 0,
          elapsedDays: 0,
          scheduledDays: 0,
          learningSteps: 0,
          repetitions: 0,
          lapses: 0,
          state: "new",
          learningStatus: "new",
          version: 1,
        },
      },
    ],
  };
}

function createRepository(session: StudySessionModel): QuestionsRepository {
  return {
    getSession: vi.fn().mockResolvedValue(session),
    saveProgress: vi.fn().mockResolvedValue(undefined),
  } as unknown as QuestionsRepository;
}

it("shows all variants on a multi-answer flashcard and marks the correct one", async () => {
  render(
    <StudySession
      userId="user"
      moduleId="module"
      sessionId="session"
      repository={createRepository(createSession(false))}
      onClose={vi.fn()}
    />,
  );

  expect(await screen.findByText("A. Warszawa")).toBeTruthy();
  expect(screen.getByText("B. Kraków")).toBeTruthy();

  fireEvent.click(
    screen.getByRole("button", { name: "Pokaż prawidłową odpowiedź" }),
  );

  expect(await screen.findByText("A. Warszawa ✓")).toBeTruthy();
  expect(
    screen.getByText("Prawidłowa odpowiedź została oznaczona powyżej."),
  ).toBeTruthy();
});

it("keeps variants hidden until reveal when the session option is enabled", async () => {
  render(
    <StudySession
      userId="user"
      moduleId="module"
      sessionId="session"
      repository={createRepository(createSession(true))}
      onClose={vi.fn()}
    />,
  );

  const reveal = await screen.findByRole("button", {
    name: "Pokaż prawidłową odpowiedź",
  });
  expect(screen.queryByText("A. Warszawa")).toBeNull();
  expect(screen.queryByText("B. Kraków")).toBeNull();

  fireEvent.click(reveal);

  expect(await screen.findByText("Warszawa")).toBeTruthy();
  expect(screen.queryByText("Kraków")).toBeNull();
});

it("preserves the exact flashcard self-rating in the session summary", async () => {
  const session = createSession(false);
  const repository = createRepository(session);
  repository.answerItem = vi.fn().mockResolvedValue(undefined);
  repository.completeSession = vi.fn().mockResolvedValue(undefined);

  render(
    <StudySession
      userId="user"
      moduleId="module"
      sessionId="session"
      repository={repository}
      onClose={vi.fn()}
    />,
  );

  fireEvent.click(
    await screen.findByRole("button", { name: "Pokaż prawidłową odpowiedź" }),
  );
  fireEvent.click(screen.getByRole("button", { name: "Trudne" }));

  await waitFor(() =>
    expect(repository.answerItem).toHaveBeenCalledWith(
      "item",
      2,
      undefined,
      expect.any(Number),
    ),
  );
  fireEvent.click(await screen.findByRole("button", { name: "Zakończ sesję" }));

  expect(await screen.findByText("Oceniono 1 fiszkę")).toBeTruthy();
  expect(screen.getAllByText("Trudne").length).toBeGreaterThan(0);
});

it("restores question countdown from the database rather than restarting it", async () => {
  const session = createSession(false);
  session.configuration.questionTimerSeconds = 30;
  session.items[0].activeDurationMs = 10000;
  session.items[0].questionElapsedMs = 10000;
  render(
    <StudySession
      userId="user"
      moduleId="module"
      sessionId="session"
      repository={createRepository(session)}
      onClose={vi.fn()}
    />,
  );
  expect(await screen.findByText("Czas na pytanie: 20 s")).toBeTruthy();
  expect(screen.getByText("Czas sesji: 00:10")).toBeTruthy();
});

it("supports revealing and rating a flashcard with the keyboard", async () => {
  const repository = createRepository(createSession(false));
  repository.answerItem = vi.fn().mockResolvedValue(undefined);
  render(
    <StudySession
      userId="user"
      moduleId="module"
      sessionId="session"
      repository={repository}
      onClose={vi.fn()}
    />,
  );
  await screen.findByRole("button", { name: "Pokaż prawidłową odpowiedź" });
  fireEvent.keyDown(document.body, { code: "Space", key: " " });
  expect(screen.getByRole("button", { name: "Łatwe" })).toBeTruthy();
  fireEvent.keyDown(document.body, { key: "4" });
  await waitFor(() =>
    expect(repository.answerItem).toHaveBeenCalledWith(
      "item",
      4,
      undefined,
      expect.any(Number),
    ),
  );
});
