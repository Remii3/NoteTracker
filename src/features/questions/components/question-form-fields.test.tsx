// @vitest-environment jsdom

import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { afterEach, expect, it } from "vitest";
import { useState } from "react";

import { createQuestionFormValue } from "../model/question-form";
import { QuestionFormFields } from "./question-form-fields";

afterEach(cleanup);

function FormHarness() {
  const [value, setValue] = useState(() => createQuestionFormValue());
  return <QuestionFormFields value={value} onChange={setValue} />;
}

it("uses one form for flashcards and test questions", () => {
  render(<FormHarness />);

  expect(screen.queryByText("Typ materiału")).toBeNull();
  expect(
    screen.getByText("Materiał będzie dostępny tylko jako fiszka."),
  ).toBeTruthy();

  fireEvent.change(screen.getByLabelText("Odpowiedź 1"), {
    target: { value: "Warszawa" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Dodaj odpowiedź" }));

  expect(screen.getByLabelText("Odpowiedź 2")).toBeTruthy();
  expect(
    screen.getByText("Materiał będzie dostępny jako fiszka i pytanie testowe."),
  ).toBeTruthy();

  fireEvent.change(screen.getByLabelText("Odpowiedź 2"), {
    target: { value: "Kraków" },
  });
  fireEvent.click(
    screen.getByRole("radio", { name: "Odpowiedź 2 jest poprawna" }),
  );
  expect(
    (
      screen.getByRole("radio", {
        name: "Odpowiedź 2 jest poprawna",
      }) as HTMLInputElement
    ).checked,
  ).toBe(true);

  fireEvent.click(screen.getByRole("button", { name: "Usuń odpowiedź 1" }));
  expect(screen.queryByLabelText("Odpowiedź 2")).toBeNull();
  expect(screen.getByDisplayValue("Kraków")).toBeTruthy();
  expect(
    screen.getByText("Materiał będzie dostępny tylko jako fiszka."),
  ).toBeTruthy();
});

it("marks required fields and associates errors without changing their names", () => {
  render(<FormHarness />);
  const question = screen.getByRole("textbox", { name: "Pytanie" });
  expect(question.hasAttribute("required")).toBe(true);
  fireEvent.blur(question);
  expect(question.getAttribute("aria-invalid")).toBe("true");
  const descriptions = question
    .getAttribute("aria-describedby")!
    .split(" ")
    .map((id) => document.getElementById(id)?.textContent)
    .join(" ");
  expect(descriptions).toContain("Podaj treść pytania.");
  expect(screen.getByRole("group", { name: "Odpowiedzi" })).toBeTruthy();
});

it("keeps radio names and field IDs unique between editors", () => {
  render(
    <>
      <FormHarness />
      <FormHarness />
    </>,
  );
  const radios = screen.getAllByRole("radio");
  expect((radios[0] as HTMLInputElement).name).not.toBe(
    (radios[1] as HTMLInputElement).name,
  );
  const ids = [...document.querySelectorAll("[id]")].map(
    (element) => element.id,
  );
  expect(new Set(ids).size).toBe(ids.length);
});

it("focuses newly added answers and announces removals", async () => {
  render(<FormHarness />);
  fireEvent.click(screen.getByRole("button", { name: "Dodaj odpowiedź" }));
  await waitFor(() =>
    expect(document.activeElement).toBe(
      screen.getByRole("textbox", { name: "Odpowiedź 2" }),
    ),
  );
  expect(screen.getByRole("status").textContent).toBe("Dodano odpowiedź 2.");
  fireEvent.click(screen.getByRole("button", { name: "Usuń odpowiedź 2" }));
  await waitFor(() =>
    expect(document.activeElement).toBe(
      screen.getByRole("textbox", { name: "Odpowiedź 1" }),
    ),
  );
  expect(screen.getByRole("status").textContent).toBe("Usunięto odpowiedź 2.");
});
