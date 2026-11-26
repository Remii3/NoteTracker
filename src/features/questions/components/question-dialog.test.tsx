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
import { QuestionDialog } from "./question-dialog";

vi.mock("@/components/ui/toast-manager", () => ({
  toast: { add: vi.fn() },
}));

afterEach(cleanup);

function renderDialog(
  repository: QuestionsRepository,
  callbacks: {
    onClose?: () => void;
    onSaved?: () => void | Promise<void>;
  } = {},
) {
  render(
    <QuestionDialog
      chapters={[]}
      repository={repository}
      loadTopics={vi.fn().mockResolvedValue([])}
      onClose={callbacks.onClose ?? vi.fn()}
      onSaved={callbacks.onSaved ?? vi.fn()}
    />,
  );

  fireEvent.change(screen.getByLabelText("Pytanie"), {
    target: { value: "Stolica Polski?" },
  });
  fireEvent.change(screen.getByLabelText("Odpowiedź 1"), {
    target: { value: "Warszawa" },
  });
}

it("blocks an exact duplicate before saving", async () => {
  const save = vi.fn();
  const repository = {
    getDuplicateStatus: vi
      .fn()
      .mockResolvedValue({ kind: "exact", questionId: "existing" }),
    save,
  } as unknown as QuestionsRepository;
  renderDialog(repository);

  fireEvent.click(screen.getByRole("button", { name: "Zapisz pytanie" }));

  expect(
    await screen.findByText(/Identyczne pytanie już istnieje/),
  ).toBeTruthy();
  expect(save).not.toHaveBeenCalled();
  expect(
    screen
      .getByRole("button", { name: "Zapisz pytanie" })
      .hasAttribute("disabled"),
  ).toBe(true);
});

it("requires confirmation for the same content with different answers", async () => {
  const save = vi.fn().mockResolvedValue("saved");
  const repository = {
    getDuplicateStatus: vi
      .fn()
      .mockResolvedValue({ kind: "same_content", questionId: "existing" }),
    save,
  } as unknown as QuestionsRepository;
  renderDialog(repository);

  fireEvent.click(screen.getByRole("button", { name: "Zapisz pytanie" }));
  const confirm = await screen.findByRole("button", {
    name: "Zapisz mimo to",
  });
  expect(save).not.toHaveBeenCalled();

  fireEvent.click(confirm);
  await waitFor(() => expect(save).toHaveBeenCalledTimes(1));
});

it("asks before discarding edits and allows continuing editing", async () => {
  const onClose = vi.fn();
  renderDialog({} as QuestionsRepository, { onClose });
  fireEvent.click(screen.getByRole("button", { name: "Anuluj" }));
  expect(await screen.findByRole("alertdialog")).toBeTruthy();
  expect(onClose).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("button", { name: "Kontynuuj edycję" }));
  await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull());
  expect((screen.getByLabelText("Pytanie") as HTMLTextAreaElement).value).toBe(
    "Stolica Polski?",
  );
  fireEvent.click(screen.getByRole("button", { name: "Anuluj" }));
  fireEvent.click(await screen.findByRole("button", { name: "Odrzuć zmiany" }));
  expect(onClose).toHaveBeenCalledTimes(1);
});

it("blocks dismissal and duplicate submissions while saving", async () => {
  let resolveDuplicate!: (value: null) => void;
  const getDuplicateStatus = vi.fn().mockReturnValue(
    new Promise((resolve) => {
      resolveDuplicate = resolve;
    }),
  );
  const save = vi.fn().mockResolvedValue("saved");
  const onClose = vi.fn();
  renderDialog({ getDuplicateStatus, save } as unknown as QuestionsRepository, {
    onClose,
  });
  const form = screen
    .getByRole("button", { name: "Zapisz pytanie" })
    .closest("form")!;
  fireEvent.submit(form);
  fireEvent.submit(form);
  expect(getDuplicateStatus).toHaveBeenCalledTimes(1);
  expect(screen.queryByRole("button", { name: "Zamknij" })).toBeNull();
  expect(
    (screen.getByRole("button", { name: "Anuluj" }) as HTMLButtonElement)
      .disabled,
  ).toBe(true);
  expect(
    (screen.getByLabelText("Pytanie") as HTMLTextAreaElement).disabled,
  ).toBe(true);
  expect(
    (screen.getByRole("combobox", { name: "Rozdział" }) as HTMLInputElement)
      .disabled,
  ).toBe(true);
  fireEvent.keyDown(document, { key: "Escape" });
  expect(onClose).not.toHaveBeenCalled();
  await act(async () => {
    resolveDuplicate(null);
  });
  await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
  expect(save).toHaveBeenCalledTimes(1);
});

it("retries refreshing after a successful save without inserting the question again", async () => {
  const save = vi.fn().mockResolvedValue("saved");
  const getDuplicateStatus = vi.fn().mockResolvedValue(null);
  const onSaved = vi
    .fn()
    .mockRejectedValueOnce(new Error("offline"))
    .mockResolvedValueOnce(undefined);
  const onClose = vi.fn();
  renderDialog({ save, getDuplicateStatus } as unknown as QuestionsRepository, {
    onSaved,
    onClose,
  });
  fireEvent.click(screen.getByRole("button", { name: "Zapisz pytanie" }));
  expect(await screen.findByText(/Pytanie zostało zapisane, ale/)).toBeTruthy();
  expect(onClose).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("button", { name: "Ponów odświeżenie" }));
  await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
  expect(save).toHaveBeenCalledTimes(1);
  expect(getDuplicateStatus).toHaveBeenCalledTimes(1);
  expect(onSaved).toHaveBeenCalledTimes(2);
});

it("shows a persistent save error and keeps the entered content", async () => {
  renderDialog({
    getDuplicateStatus: vi.fn().mockResolvedValue(null),
    save: vi.fn().mockRejectedValue(new Error("Brak połączenia")),
  } as unknown as QuestionsRepository);
  fireEvent.click(screen.getByRole("button", { name: "Zapisz pytanie" }));
  expect(await screen.findByRole("alert")).toBeTruthy();
  expect(screen.getByText("Brak połączenia")).toBeTruthy();
  expect((screen.getByLabelText("Pytanie") as HTMLTextAreaElement).value).toBe(
    "Stolica Polski?",
  );
});
