// @vitest-environment jsdom
import { MemoryRouter } from "react-router";
import { render } from "@/test/render";
import {
  cleanup,
  fireEvent,
  screen,
  within,
  waitFor,
} from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { useState, type ReactNode } from "react";
import { AppHeaderActionsProvider } from "@/layout/app-header-actions";
import { StatisticsPage } from "./statistics-page";
import { GlobalStatisticsPage } from "./global-statistics-page";
import type { StatisticsRepository } from "../data/statistics-repository";
import type { LearningActivityStatistics } from "../model/types";

afterEach(cleanup);

it("updates the activity card and chart period without changing module regularity", async () => {
  const get = vi.fn().mockImplementation(({ range }) =>
    Promise.resolve({
      ...statistics,
      summary: { ...statistics.summary, topics: range === 7 ? 12 : 1 },
    }),
  );
  render(
    <MemoryRouter>
      <HeaderFixture>
        <StatisticsPage
          repository={{ get, saveGoal: vi.fn() }}
          moduleId="module"
        />
      </HeaderFixture>
    </MemoryRouter>,
  );
  fireEvent.click(
    await screen.findByRole("combobox", { name: "Okres aktywności" }),
  );
  const option = await screen.findByRole("option", { name: "7 dni" });
  fireEvent.pointerDown(option);
  fireEvent.click(option);
  await waitFor(() =>
    expect(get).toHaveBeenLastCalledWith(expect.objectContaining({ range: 7 })),
  );
  const activity = (
    await screen.findByRole("heading", { name: "Aktywność" })
  ).closest("section")!;
  expect(
    await within(activity).findByText("12", { selector: "dd" }),
  ).toBeTruthy();
  expect(
    within(activity).getByText("Dni nauki").parentElement?.textContent,
  ).toContain("1");
  expect(
    screen.getByRole("img", { name: "Ukończono 20% materiału" }),
  ).toBeTruthy();
  expect(screen.queryByText(/Cel osiągnięty .*razy/)).toBeNull();
});
it("shows skeletons while a new period is loading", async () => {
  let finish!: (data: LearningActivityStatistics) => void;
  const get = vi
    .fn()
    .mockResolvedValueOnce(statistics)
    .mockImplementation(
      () =>
        new Promise<LearningActivityStatistics>((resolve) => {
          finish = resolve;
        }),
    );
  render(
    <MemoryRouter>
      <HeaderFixture>
        <StatisticsPage
          repository={{ get, saveGoal: vi.fn() }}
          moduleId="module"
        />
      </HeaderFixture>
    </MemoryRouter>,
  );
  await screen.findByRole("heading", { name: "Aktywność" });
  fireEvent.click(screen.getByRole("combobox", { name: "Okres aktywności" }));
  const options = screen.getAllByRole("option");
  expect(options.map((option) => option.textContent)).toEqual([
    "7 dni",
    "30 dni",
    "3 miesiące",
    "Rok",
    "Cały okres",
  ]);
  const option = screen.getByRole("option", { name: "Rok" });
  fireEvent.pointerDown(option);
  fireEvent.click(option);
  expect(
    await screen.findByLabelText("Ładowanie wykresu aktywności"),
  ).toBeTruthy();
  expect(screen.getByLabelText("Ładowanie wykresu aktywności")).toBeTruthy();
  expect(
    screen.getByLabelText("Ładowanie podsumowania aktywności"),
  ).toBeTruthy();
  expect(screen.getByLabelText("Ładowanie wyników testów")).toBeTruthy();
  const card = screen.getByLabelText(
    "Ładowanie wykresu aktywności",
  ).parentElement!;
  expect(card.querySelector('[aria-hidden="true"][inert]')).toBeTruthy();
  expect(card.querySelector('[aria-hidden="true"]')?.className).toContain(
    "invisible",
  );
  expect(screen.getByRole("heading", { name: "Regularność nauki" })).toBeTruthy();
  finish(statistics);
  await waitFor(() =>
    expect(screen.queryByLabelText("Ładowanie wykresu aktywności")).toBeNull(),
  );
});
const statistics: LearningActivityStatistics = {
  material: {
    topics: 5,
    completedTopics: 1,
    chapters: 2,
    completedChapters: 0,
  },
  summary: {
    topics: 1,
    flashcards: 150,
    tests: 80,
    flashcardSessions: 7,
    testSessions: 4,
    activeDays: 1,
  },
  chart: {
    granularity: "day",
    points: [{ date: "2026-12-01", topics: 1, flashcards: 7, tests: 4 }],
  },
  regularity: {
    lastActive: "2026-12-01",
    days: Array.from({ length: 7 }, (_, index) => ({
      date: `2026-12-0${index + 1}`,
      active: index === 0,
    })),
  },
  week: { topics: 1, flashcards: 2, tests: 3, activeDays: 3 },
  streak: { current: 3, longest: 7, todayActive: true },
  goal: {
    enabled: true,
    target: 4,
    completed: 3,
    days: Array.from({ length: 7 }, (_, index) => ({
      date: `2026-11-${23 + index}`,
      active: index < 3,
    })),
  },
};
function show(data = statistics, moduleId: string = "module") {
  const repository = {
    get: vi.fn().mockResolvedValue(data),
    saveGoal: vi.fn().mockResolvedValue(undefined),
    getModulesPage: vi.fn(),
    getChaptersPage: vi.fn(),
    getTopicsPage: vi.fn(),
  };
  render(
    <MemoryRouter>
      <HeaderFixture>
        <StatisticsPage
          repository={repository}
          moduleId={moduleId}
          moduleName="Anatomia"
        />
      </HeaderFixture>
    </MemoryRouter>,
  );
  return repository;
}
function HeaderFixture({ children }: { children: ReactNode }) {
  const [target, setTarget] = useState<HTMLDivElement | null>(null);
  return (
    <>
      <div ref={setTarget} />
      <AppHeaderActionsProvider target={target}>
        {children}
      </AppHeaderActionsProvider>
    </>
  );
}
it("shows material and learning consistency without redundant sections or requests", async () => {
  const repository = show();
  expect(
    await screen.findByRole("heading", { name: "Postęp materiału" }),
  ).toBeTruthy();
  expect(
    screen.getByRole("img", { name: "Ukończono 20% materiału" }),
  ).toBeTruthy();
  expect(screen.getByText("1 z 5")).toBeTruthy();
  expect(screen.getByText("150")).toBeTruthy();
  expect(screen.getByText("80")).toBeTruthy();
  expect(screen.getByText("7 ukończonych sesji")).toBeTruthy();
  expect(screen.getByText("4 ukończone testy")).toBeTruthy();
  expect(screen.queryByText(/Cel osiągnięty .*razy/)).toBeNull();
  expect(screen.queryByText("Aktualna seria dni")).toBeNull();
  expect(screen.queryByText("Najdłuższa seria dni")).toBeNull();
  expect(
    screen.getByRole("list", { name: "Dni nauki w module" }).children,
  ).toHaveLength(7);
  for (const name of [
    "Postęp rozdziałów",
    "Lista tematów",
    "Jakość powtórek",
    "Trend wyników powtórek",
    "Ostatnie sesje powtórek",
  ])
    expect(screen.queryByRole("heading", { name })).toBeNull();
  expect(screen.queryByRole("button", { name: /Historia/ })).toBeNull();
  expect(
    screen.getByRole("combobox", { name: "Okres aktywności" }),
  ).toBeTruthy();
  expect(
    screen.queryByRole("combobox", { name: "Rodzaj powtórek" }),
  ).toBeNull();
  expect(repository.getChaptersPage).not.toHaveBeenCalled();
  expect(repository.getTopicsPage).not.toHaveBeenCalled();
  expect(repository.getModulesPage).not.toHaveBeenCalled();
  expect(repository.get).toHaveBeenCalledWith(
    expect.objectContaining({ mode: "all", range: 90, moduleId: "module" }),
  );
});
it("shows all three activity kinds and toggles their trends together", async () => {
  show();
  const button = await screen.findByRole("button", { name: "Trend" });
  expect(
    screen.getByRole("list", { name: "Legenda aktywności" }).children,
  ).toHaveLength(3);
  expect(screen.getAllByText("Fiszki")).toHaveLength(1);
  expect(screen.getByText("Sesje fiszek")).toBeTruthy();
  expect(screen.getAllByText("Pytania")).toHaveLength(1);
  expect(screen.getByText("Ukończone testy")).toBeTruthy();
  fireEvent.click(button);
  expect(button.getAttribute("aria-pressed")).toBe("true");
  expect(
    screen.getByText(
      "Linie przerywane pokazują średnią kroczącą z maksymalnie 7 dni. Niepełne okresy nie są uwzględniane w średniej.",
    ),
  ).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "Słupki" }));
  expect(button.getAttribute("aria-pressed")).toBe("false");
  const legendButton = screen.getByRole("button", { name: "Sesje fiszek" });
  fireEvent.click(legendButton);
  expect(legendButton.getAttribute("aria-pressed")).toBe("false");
  fireEvent.click(legendButton);
  expect(legendButton.getAttribute("aria-pressed")).toBe("true");
});
it("keeps activity visible when the goal is disabled and the range is empty", async () => {
  show({
    ...statistics,
    summary: {
      topics: 0,
      flashcards: 0,
      tests: 0,
      flashcardSessions: 0,
      testSessions: 0,
      activeDays: 0,
    },
    chart: { granularity: "day", points: [] },
    goal: { ...statistics.goal, enabled: false },
  });
  expect(await screen.findByText(/Cel jest wyłączony/)).toBeTruthy();
  expect(screen.queryByText("Pierwszy osiągnięty cel przed Tobą!")).toBeNull();
  expect(screen.getByText(/Brak aktywności w tym okresie/)).toBeTruthy();
  expect(screen.getByRole("heading", { name: "Aktywność" })).toBeTruthy();
});
it("offers retry when statistics cannot be loaded", async () => {
  const get = vi
    .fn()
    .mockRejectedValueOnce(new Error("offline"))
    .mockResolvedValue(statistics);
  render(
    <MemoryRouter>
      <StatisticsPage
        repository={{ get } as unknown as StatisticsRepository}
        moduleId="module"
      />
    </MemoryRouter>,
  );
  expect(await screen.findByRole("alert")).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "Ponów" }));
  expect(
    await screen.findByRole("heading", { name: "Postęp materiału" }),
  ).toBeTruthy();
});

it("uses monthly chart buckets while keeping exact period totals", async () => {
  show({
    ...statistics,
    chart: {
      granularity: "month",
      points: [{ date: "2026-12-01", topics: 1, flashcards: 2, tests: 3 }],
    },
  });
  expect(
    await screen.findByRole("heading", { name: "Aktywność w czasie" }),
  ).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "Trend" }));
  expect(
    screen.getByText(
      "Linie przerywane pokazują średnią kroczącą z maksymalnie 7 miesięcy. Niepełne okresy nie są uwzględniane w średniej.",
    ),
  ).toBeTruthy();
});

it("shows weighted test performance in module statistics", async () => {
  show({
    ...statistics,
    testResults: {
      answered: 25,
      correct: 21,
      percent: 84,
      points: [{ date: "2026-12-01", percent: 84 }],
    },
  });
  expect(await screen.findByText("84%")).toBeTruthy();
  expect(screen.getByText("21 z 25 odpowiedzi")).toBeTruthy();
  expect(
    screen.getByRole("img", {
      name: "Zmiana procentu poprawnych odpowiedzi w testach",
    }),
  ).toBeTruthy();
  expect(screen.queryByRole("region", { name: "Serie dni" })).toBeNull();
  expect(screen.queryByText(/^Zakres:/)).toBeNull();
});
it("distinguishes no test answers from a zero percent result", async () => {
  show({
    ...statistics,
    testResults: { answered: 0, correct: 0, percent: null, points: [] },
  });
  expect(
    await screen.findByRole("heading", { name: "Brak wyników testów" }),
  ).toBeTruthy();
  expect(
    screen.queryByRole("img", {
      name: "Zmiana procentu poprawnych odpowiedzi w testach",
    }),
  ).toBeNull();
});

it("groups three separate cards and the period selector under learning history", async () => {
  show();
  const history = await screen.findByRole("region", { name: "Historia nauki" });
  expect(
    within(history).getByRole("combobox", { name: "Okres aktywności" }),
  ).toBeTruthy();
  for (const name of ["Aktywność", "Aktywność w czasie", "Wyniki testów"]) {
    const card = within(history).getByRole("region", { name });
    expect(card.className).toContain("rounded-xl");
    expect(card.className).toContain("border");
  }
  expect(history.className).not.toContain("border");
});

it("shows study-day streaks only in global statistics", async () => {
  const repository = {
    get: vi.fn().mockResolvedValue(statistics),
    saveGoal: vi.fn(),
  };
  render(
    <MemoryRouter>
      <GlobalStatisticsPage repository={repository} />
    </MemoryRouter>,
  );
  const streak = await screen.findByRole("region", { name: "Serie dni" });
  expect(within(streak).getByText("Aktualna seria dni")).toBeTruthy();
  expect(within(streak).getByText("Najdłuższa seria dni")).toBeTruthy();
  expect(within(streak).getByRole("button", { name: "Jak liczymy serie dni" })).toBeTruthy();
  expect(repository.get).toHaveBeenCalledWith(
    expect.objectContaining({ moduleId: null }),
  );
});

it("preserves results and their period when a new range fails, including retry", async () => {
  const get = vi
    .fn()
    .mockResolvedValueOnce(statistics)
    .mockRejectedValueOnce(new Error("Offline"))
    .mockResolvedValueOnce({
      ...statistics,
      summary: { ...statistics.summary, flashcards: 200 },
    });
  render(
    <MemoryRouter>
      <StatisticsPage
        repository={{ get, saveGoal: vi.fn() }}
        moduleId="module"
      />
    </MemoryRouter>,
  );
  await screen.findByText("150");
  fireEvent.click(screen.getByRole("combobox", { name: "Okres aktywności" }));
  const option = await screen.findByRole("option", { name: "Rok" });
  fireEvent.pointerDown(option);
  fireEvent.click(option);
  await screen.findByText(/Wyświetlane dane: 3 miesiące/);
  expect(screen.getByText("150")).toBeTruthy();
  expect(
    screen.getByRole("heading", { name: "Postęp materiału" }),
  ).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "Ponów" }));
  expect(await screen.findByText("200")).toBeTruthy();
  expect(screen.queryByText(/Wyświetlane dane:/)).toBeNull();
});

it("keeps the global goal outside module statistics", async () => {
  show();
  await screen.findByRole("heading", { name: "Regularność nauki" });
  expect(screen.queryByRole("heading", { name: "Cel tygodniowy" })).toBeNull();
  const days = screen.getByRole("list", { name: "Dni nauki w module" });
  expect(days.children).toHaveLength(7);
  expect(screen.getByText("1 / 7")).toBeTruthy();
});

it("shows global material and module progress outside the history filter", async () => {
  const modules = Array.from({ length: 6 }, (_, index) => ({
    id: `module-${index}`, name: `Moduł ${index}`, topics: index === 5 ? 0 : 5,
    completedTopics: index === 0 ? 5 : index === 1 ? 2 : 0,
  }));
  const get = vi.fn().mockResolvedValue({
    ...statistics, modules,
    testResults: { answered: 10, correct: 7, percent: 70, completedTests: 2, bestPercent: 100, points: [] },
    moduleResults: [{ id: "module-0", name: "Moduł 0", answered: 10, correct: 7, percent: 70 }],
  });
  render(<MemoryRouter><GlobalStatisticsPage repository={{ get, saveGoal: vi.fn() }} /></MemoryRouter>);
  await screen.findByRole("heading", { name: "Postęp według modułów" });
  expect(screen.queryByRole("img", { name: /Ukończono .* materiału/ })).toBeNull();
  const material = screen.getByRole("heading", { name: "Postęp materiału" }).closest("section")!;
  expect(within(material).getByText("Rozpoczęte moduły").parentElement?.textContent).toContain("2");
  expect(within(material).getByText("Ukończone moduły").parentElement?.textContent).toContain("1");
  const list = document.getElementById("module-progress-list")!;
  expect(list.children).toHaveLength(5);
  fireEvent.click(screen.getByRole("button", { name: "Zobacz wszystkie" }));
  expect(list.children).toHaveLength(6);
  expect(within(list).getByRole("link", { name: /Moduł 0/ }).getAttribute("href")).toBe("/m/module-0/statistics");
  const goal = screen.getByRole("heading", { name: "Cel tygodniowy" }).closest("section")!;
  expect(within(goal).getByLabelText("Serie dni")).toBeTruthy();
  const history = screen.getByRole("heading", { name: "Historia nauki" }).closest("section")!;
  expect(within(history).queryByLabelText("Serie dni")).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "Linie" }));
  expect(screen.getByRole("button", { name: "Linie" }).getAttribute("aria-pressed")).toBe("true");
  expect(screen.queryByText(/Linie przerywane pokazują/)).toBeNull();
  expect(screen.getByRole("heading", { name: "Skuteczność według modułów" })).toBeTruthy();
  expect(get).toHaveBeenCalledWith(expect.objectContaining({ moduleId: null }));
});
