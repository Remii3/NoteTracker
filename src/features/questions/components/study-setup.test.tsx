// @vitest-environment jsdom
import { render } from "@/test/render";
import {
  act,
  cleanup,
  fireEvent,
  screen,
  waitFor,
} from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import type { QuestionsRepository } from "../data/questions-repository";
import { StudySetup } from "./study-setup";

afterEach(cleanup);
it("retries availability without closing setup and saves timer configuration with the session", async () => {
  const getAvailability = vi
    .fn()
    .mockRejectedValueOnce(new Error("offline"))
    .mockResolvedValue({ flashcardsCount: 3, testQuestionsCount: 2 });
  const createSession = vi.fn().mockResolvedValue("created");
  const repository = {
    getAvailability,
    createSession,
  } as unknown as QuestionsRepository;
  render(
    <StudySetup
      moduleId="module"
      mode="flashcards"
      chapters={[]}
      repository={repository}
      loadTopics={vi.fn()}
      onClose={vi.fn()}
      onOpenSession={vi.fn()}
    />,
  );
  expect(await screen.findByRole("alert")).toBeTruthy();
  expect(
    (screen.getByRole("button", { name: "Rozpocznij" }) as HTMLButtonElement)
      .disabled,
  ).toBe(true);
  fireEvent.click(screen.getByRole("button", { name: "Ponów" }));
  await screen.findByText(/Dostępnych pytań: 3/);
  fireEvent.click(screen.getByRole("switch", { name: "Timer na pytanie" }));
  fireEvent.click(screen.getByRole("button", { name: "Rozpocznij" }));
  await waitFor(() =>
    expect(createSession).toHaveBeenCalledWith(
      expect.objectContaining({ questionTimerSeconds: 30 }),
    ),
  );
});

it("prevents closing and submitting twice while creating a session", async () => {
  let resolveSession!: (value: string) => void;
  const createSession = vi.fn().mockReturnValue(
    new Promise((resolve) => {
      resolveSession = resolve;
    }),
  );
  const repository = {
    getAvailability: vi
      .fn()
      .mockResolvedValue({ flashcardsCount: 3, testQuestionsCount: 2 }),
    createSession,
  } as unknown as QuestionsRepository;
  const onClose = vi.fn();
  const onOpenSession = vi.fn();
  render(
    <StudySetup
      moduleId="module"
      mode="test"
      chapters={[]}
      repository={repository}
      loadTopics={vi.fn()}
      onClose={onClose}
      onOpenSession={onOpenSession}
    />,
  );
  await screen.findByText(/Dostępnych pytań: 2/);
  const form = screen
    .getByRole("button", { name: "Rozpocznij" })
    .closest("form")!;
  fireEvent.submit(form);
  fireEvent.submit(form);
  await waitFor(() => expect(createSession).toHaveBeenCalledTimes(1));
  expect(screen.queryByRole("button", { name: "Zamknij" })).toBeNull();
  expect(
    (screen.getByRole("button", { name: "Anuluj" }) as HTMLButtonElement)
      .disabled,
  ).toBe(true);
  expect(screen.getByLabelText("Zakres").matches(":disabled")).toBe(true);
  fireEvent.keyDown(document, { key: "Escape" });
  expect(onClose).not.toHaveBeenCalled();
  expect(onOpenSession).not.toHaveBeenCalled();
  await act(async () => {
    resolveSession("created");
  });
  expect(onOpenSession).toHaveBeenCalledWith("test", "created");
});

it("keeps a session creation error inside the dialog", async () => {
  const repository = {
    getAvailability: vi
      .fn()
      .mockResolvedValue({ flashcardsCount: 3, testQuestionsCount: 2 }),
    createSession: vi.fn().mockRejectedValue(new Error("Brak połączenia")),
  } as unknown as QuestionsRepository;
  render(
    <StudySetup
      moduleId="module"
      mode="test"
      chapters={[]}
      repository={repository}
      loadTopics={vi.fn()}
      onClose={vi.fn()}
      onOpenSession={vi.fn()}
    />,
  );
  await screen.findByText(/Dostępnych pytań: 2/);
  fireEvent.click(screen.getByRole("button", { name: "Rozpocznij" }));
  expect(await screen.findByRole("alert")).toBeTruthy();
  expect(screen.getByText("Brak połączenia")).toBeTruthy();
  expect(
    (screen.getByRole("button", { name: "Rozpocznij" }) as HTMLButtonElement)
      .disabled,
  ).toBe(false);
});
