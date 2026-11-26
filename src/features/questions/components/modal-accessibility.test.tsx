// @vitest-environment jsdom
import { render } from "@/test/render";
import { cleanup, fireEvent, screen, waitFor } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { useState } from "react";
import type { QuestionsRepository } from "../data/questions-repository";
import { QuestionDialog } from "./question-dialog";
import { AbandonSessionDialog } from "./abandon-session-dialog";
import { StudySetup } from "./study-setup";

vi.mock("@/components/ui/toast-manager", () => ({ toast: { add: vi.fn() } }));
afterEach(cleanup);
const loadTopics = vi.fn().mockResolvedValue([]);
const repository = {
  getDuplicateStatus: vi.fn().mockResolvedValue(null),
  save: vi.fn().mockRejectedValue(new Error("Błąd połączenia")),
} as unknown as QuestionsRepository;
function Harness() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button onClick={() => setOpen(true)}>Otwórz formularz</button>
      {open && (
        <QuestionDialog
          chapters={[]}
          repository={repository}
          loadTopics={loadTopics}
          onSaved={vi.fn()}
          onClose={() => setOpen(false)}
        />
      )}
    </>
  );
}
function assertDescriptionsExist() {
  for (const element of document.querySelectorAll(
    "[aria-describedby], [aria-labelledby]",
  )) {
    for (const attribute of ["aria-describedby", "aria-labelledby"]) {
      for (const id of element
        .getAttribute(attribute)
        ?.split(/\s+/)
        .filter(Boolean) ?? [])
        expect(
          document.getElementById(id),
          `${attribute} references missing ${id}`,
        ).not.toBeNull();
    }
  }
}
async function openQuestion() {
  render(<Harness />);
  const opener = screen.getByRole("button", { name: "Otwórz formularz" });
  opener.focus();
  fireEvent.click(opener);
  await waitFor(() =>
    expect(document.activeElement).toBe(
      screen.getByRole("heading", { name: "Dodaj pytanie" }),
    ),
  );
  return opener;
}
it("names the dialog, associates descriptions, and restores focus to its opener", async () => {
  const opener = await openQuestion();
  expect(screen.getByRole("dialog", { name: "Dodaj pytanie" })).toBeTruthy();
  assertDescriptionsExist();
  expect(
    screen.getByRole("button", { name: "Pokaż opcje: Rozdział" }),
  ).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "Anuluj" }));
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  await waitFor(() => expect(document.activeElement).toBe(opener));
});
it("focuses the safe discard option and returns to the editor on Escape", async () => {
  await openQuestion();
  const input = screen.getByRole("textbox", { name: "Pytanie" });
  fireEvent.change(input, { target: { value: "Niezapisana treść" } });
  input.focus();
  fireEvent.keyDown(input, { key: "Escape", code: "Escape" });
  await screen.findByRole("alertdialog", {
    name: "Odrzucić niezapisane zmiany?",
  });
  await waitFor(() =>
    expect(document.activeElement).toBe(
      screen.getByRole("button", { name: "Kontynuuj edycję" }),
    ),
  );
  fireEvent.keyDown(document.activeElement!, { key: "Escape", code: "Escape" });
  await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull());
  await waitFor(() => expect(document.activeElement).toBe(input));
  expect((input as HTMLTextAreaElement).value).toBe("Niezapisana treść");
});
it("moves focus to a persistent error after a failed submission", async () => {
  await openQuestion();
  fireEvent.change(screen.getByRole("textbox", { name: "Pytanie" }), {
    target: { value: "Pytanie" },
  });
  fireEvent.change(screen.getByRole("textbox", { name: "Odpowiedź 1" }), {
    target: { value: "Odpowiedź" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Zapisz pytanie" }));
  const error = await screen.findByRole("alert", { name: "Błąd połączenia" });
  await waitFor(() => expect(document.activeElement).toBe(error));
  assertDescriptionsExist();
});
it("starts destructive confirmation on Cancel", async () => {
  render(<AbandonSessionDialog onClose={vi.fn()} onAbandon={vi.fn()} />);
  expect(
    screen.getByRole("alertdialog", { name: "Porzucić tę sesję?" }),
  ).toBeTruthy();
  await waitFor(() =>
    expect(document.activeElement).toBe(
      screen.getByRole("button", { name: "Anuluj" }),
    ),
  );
});
it("connects switch explanations and timer errors to their controls", async () => {
  const repo = {
    getAvailability: vi
      .fn()
      .mockResolvedValue({ flashcardsCount: 3, testQuestionsCount: 2 }),
  } as unknown as QuestionsRepository;
  render(
    <StudySetup
      moduleId="module"
      mode="flashcards"
      chapters={[]}
      repository={repo}
      loadTopics={loadTopics}
      onClose={vi.fn()}
      onOpenSession={vi.fn()}
    />,
  );
  await screen.findByText(/Dostępnych pytań: 3/);
  const timer = screen.getByRole("switch", { name: "Timer na pytanie" });
  const help = document.getElementById(timer.getAttribute("aria-describedby")!);
  expect(help?.textContent).toContain("Spokojne przypomnienie");
  fireEvent.click(timer);
  const input = screen.getByRole("spinbutton", {
    name: "Czas na pytanie (sekundy)",
  });
  fireEvent.change(input, { target: { value: "0" } });
  expect(input.getAttribute("aria-invalid")).toBe("true");
  expect(
    document.getElementById(input.getAttribute("aria-describedby")!)
      ?.textContent,
  ).toContain("Podaj liczbę większą od 0");
  assertDescriptionsExist();
});
