// @vitest-environment jsdom
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { WeeklyGoalCard } from "./weekly-goal-card";
import { goalMessage } from "../lib/weekly-goal";
import type { LearningActivityStatistics } from "../model/types";

afterEach(cleanup);
const goal: LearningActivityStatistics["goal"] = {
  enabled: true,
  target: 3,
  completed: 2,
  days: [
    "2026-11-30",
    "2026-12-01",
    "2026-12-02",
    "2026-12-03",
    "2026-12-04",
    "2026-12-05",
    "2026-12-06",
  ].map((date, index) => ({ date, active: index === 1 || index === 2 })),
};
it("marks today and distinguishes future days while showing useful progress", () => {
  render(<WeeklyGoalCard goal={goal} today="2026-12-02" onSave={vi.fn()} />);
  expect(screen.getByText(/Jeszcze 1 dzień nauki do celu/)).toBeTruthy();
  expect(screen.getByLabelText(/dzisiaj/).getAttribute("aria-current")).toBe(
    "date",
  );
  expect(screen.getAllByLabelText(/nadchodzący dzień/)).toHaveLength(4);
  expect(screen.getAllByLabelText(/nadchodzący dzień/)[0].className).toContain(
    "opacity-40",
  );
  expect(screen.queryByText("Pierwszy osiągnięty cel przed Tobą!")).toBeNull();
});
it("uses different messages for reached, disabled and no-longer-reachable goals", () => {
  expect(goalMessage({ ...goal, completed: 3 }, "2026-12-02")).toContain(
    "osiągnięty",
  );
  expect(goalMessage({ ...goal, enabled: false }, "2026-12-02")).toContain(
    "wyłączony",
  );
  expect(goalMessage({ ...goal, target: 7 }, "2026-12-02")).toContain(
    "jeszcze 4 dni",
  );
});
it("saves a seven-day goal directly from the card", async () => {
  const onSave = vi.fn().mockResolvedValue(undefined);
  render(<WeeklyGoalCard goal={goal} today="2026-12-02" onSave={onSave} />);
  fireEvent.click(
    screen.getByRole("button", { name: "Ustawienia celu tygodniowego" }),
  );
  fireEvent.click(
    screen.getByRole("combobox", { name: "Liczba dni nauki w tygodniu" }),
  );
  const option = await screen.findByRole("option", { name: "7 dni" });
  fireEvent.pointerDown(option);
  fireEvent.click(option);
  fireEvent.click(screen.getByRole("button", { name: "Zapisz cel" }));
  await waitFor(() =>
    expect(onSave).toHaveBeenCalledExactlyOnceWith({
      target: 7,
      enabled: true,
    }),
  );
});
it("keeps settings open on failure and allows retry", async () => {
  const onSave = vi
    .fn()
    .mockRejectedValueOnce(new Error("Offline"))
    .mockResolvedValue(undefined);
  render(<WeeklyGoalCard goal={goal} today="2026-12-02" onSave={onSave} />);
  fireEvent.click(
    screen.getByRole("button", { name: "Ustawienia celu tygodniowego" }),
  );
  fireEvent.click(
    screen.getByRole("checkbox", { name: "Włącz cel tygodniowy" }),
  );
  fireEvent.click(screen.getByRole("button", { name: "Zapisz cel" }));
  expect(await screen.findByRole("alert")).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "Zapisz cel" }));
  await waitFor(() => expect(onSave).toHaveBeenCalledTimes(2));
  expect(onSave).toHaveBeenLastCalledWith({ target: 3, enabled: false });
});

it("hides calendar and progress when the goal is disabled", () => {
  render(
    <WeeklyGoalCard
      goal={{ ...goal, enabled: false }}
      today="2026-12-02"
      onSave={vi.fn()}
    />,
  );
  expect(screen.queryByRole("list")).toBeNull();
  expect(screen.queryByRole("progressbar")).toBeNull();
  expect(screen.getByText(/Cel jest wyłączony/)).toBeTruthy();
});
