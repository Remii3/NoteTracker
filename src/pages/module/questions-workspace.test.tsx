// @vitest-environment jsdom
import {
  act,
  cleanup,
  fireEvent,
  render as testingRender,
  screen,
  waitFor,
} from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeAll, expect, it, vi } from "vitest";
import {
  createMemoryRouter,
  Outlet,
  RouterProvider,
  useNavigate,
} from "react-router";
import { useMemo, type ReactNode } from "react";
import {
  ModuleContext,
  type ModuleContextValue,
} from "@/features/notes/components/module-context";
import type { QuestionsRepository } from "@/features/questions/data/questions-repository";
import { QuestionsPage } from "./questions-page";
import { QuestionHistoryPage } from "./question-history-page";

vi.mock("@/features/auth", () => ({ useUser: () => ({ id: "user" }) }));
vi.mock("@/layout/app-header-actions", () => ({
  AppHeaderActions: ({ children }: { children: ReactNode }) => (
    <div aria-label="Akcje pytań">{children}</div>
  ),
}));
beforeAll(() => {
  HTMLElement.prototype.scrollTo = vi.fn();
});
afterEach(cleanup);
function render(ui: ReactNode) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: 0 } },
  });
  return testingRender(
    <QueryClientProvider client={client}>{ui}</QueryClientProvider>,
  );
}

function setup(path = "/m/biology/questions") {
  const list = vi.fn().mockResolvedValue({ questions: [], total: 0 });
  const repository = {
    list,
    listSessions: vi.fn().mockResolvedValue({ sessions: [], total: 0 }),
    getAvailability: vi
      .fn()
      .mockResolvedValue({ flashcardsCount: 2, testQuestionsCount: 1 }),
  } as unknown as QuestionsRepository;
  const loadTopics = vi.fn().mockResolvedValue([]);
  function Host() {
    const navigate = useNavigate();
    const context = useMemo(
      () =>
        ({
          moduleId: "module",
          moduleName: "Biologia",
          orderedChapters: [],
          questionsRepository: repository,
          loadChapterTopics: loadTopics,
          navigateQuestions: () => navigate("/m/biology/questions"),
          navigateQuestionHistory: () =>
            navigate("/m/biology/questions/history"),
          navigateStudySession: vi.fn(),
        }) as unknown as ModuleContextValue,
      [navigate],
    );
    return (
      <ModuleContext.Provider value={context}>
        <Outlet />
      </ModuleContext.Provider>
    );
  }
  const router = createMemoryRouter(
    [
      {
        path: "/m/biology",
        element: <Host />,
        children: [
          {
            path: "questions",
            element: <QuestionsPage />,
            children: [
              { index: true, element: null },
              { path: "history", element: <QuestionHistoryPage /> },
            ],
          },
        ],
      },
    ],
    { initialEntries: [path] },
  );
  render(<RouterProvider router={router} />);
  return { router, list, repository };
}
it("preserves search, sort and scroll when navigating through history and browser back", async () => {
  const { list, router } = setup();
  await waitFor(() => expect(list).toHaveBeenCalledTimes(1));
  const search = await screen.findByRole("textbox", { name: /Szukaj/ });
  fireEvent.change(search, { target: { value: "komórka" } });
  await waitFor(() =>
    expect(list).toHaveBeenLastCalledWith(
      expect.objectContaining({ query: "komórka", sort: "newest" }),
    ),
  );
  fireEvent.click(
    await screen.findByRole("combobox", { name: "Sortowanie pytań" }),
  );
  const oldest = await screen.findByRole("option", { name: "Najstarsze" });
  fireEvent.pointerDown(oldest, { pointerType: "mouse" });
  fireEvent.click(oldest);
  fireEvent.click(
    await screen.findByRole("checkbox", { name: "Nie pamiętam" }),
  );
  await waitFor(() =>
    expect(list).toHaveBeenLastCalledWith(
      expect.objectContaining({
        query: "komórka",
        sort: "oldest",
        ratings: [1],
      }),
    ),
  );
  await screen.findByRole("checkbox", { name: "Nie pamiętam" });
  const calls = list.mock.calls.length;
  const main = screen.getByRole("main");
  main.scrollTop = 240;
  fireEvent.scroll(main);
  fireEvent.click(screen.getByRole("button", { name: "Historia nauki" }));
  await screen.findByRole("heading", { name: "Historia nauki" });
  expect(
    screen
      .getByRole("button", { name: "Historia nauki" })
      .getAttribute("aria-current"),
  ).toBe("page");
  expect(screen.getByRole("button", { name: "Dodaj pytanie" })).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "Wróć do bazy pytań" }));
  await screen.findByRole("heading", { name: "Baza pytań" });
  expect(
    (screen.getByRole("textbox", { name: /Szukaj/ }) as HTMLInputElement).value,
  ).toBe("komórka");
  expect(screen.getByRole("main").scrollTop).toBe(240);
  expect(
    screen.getByRole("combobox", { name: "Sortowanie pytań" }).textContent,
  ).toContain("Najstarsze");
  expect(
    screen
      .getByRole("checkbox", { name: "Nie pamiętam" })
      .getAttribute("aria-checked"),
  ).toBe("true");
  expect(list).toHaveBeenCalledTimes(calls);
  await act(async () => {
    await router.navigate(-1);
  });
  await screen.findByRole("heading", { name: "Historia nauki" });
  await act(async () => {
    await router.navigate(-1);
  });
  await screen.findByRole("heading", { name: "Baza pytań" });
  expect(
    (screen.getByRole("textbox", { name: /Szukaj/ }) as HTMLInputElement).value,
  ).toBe("komórka");
});
it("supports direct history links, a deterministic return and shared dialogs", async () => {
  const { router } = setup("/m/biology/questions/history");
  await screen.findByRole("heading", { name: "Historia nauki" });
  fireEvent.click(screen.getByRole("button", { name: "Dodaj pytanie" }));
  expect(
    await screen.findByRole("dialog", { name: "Dodaj pytanie" }),
  ).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "Anuluj" }));
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  fireEvent.click(screen.getByRole("button", { name: "Wróć do bazy pytań" }));
  await screen.findByRole("heading", { name: "Baza pytań" });
  expect(router.state.location.pathname).toBe("/m/biology/questions");
});
it("opens session setup and import from the history toolbar", async () => {
  setup("/m/biology/questions/history");
  await screen.findByRole("heading", { name: "Historia nauki" });
  const flashcards = screen.getByRole("button", {
    name: "Sprawdź się w fiszkach",
  });
  await waitFor(() =>
    expect((flashcards as HTMLButtonElement).disabled).toBe(false),
  );
  fireEvent.click(flashcards);
  expect(
    await screen.findByRole("dialog", { name: "Rozpocznij fiszki" }),
  ).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "Anuluj" }));
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  fireEvent.click(screen.getByRole("button", { name: "Importuj pytania" }));
  expect(
    await screen.findByRole("dialog", { name: "Importuj materiały" }),
  ).toBeTruthy();
});

it("keeps additional header actions available from the compact menu", async () => {
  setup("/m/biology/questions/history");
  await screen.findByRole("heading", { name: "Historia nauki" });
  fireEvent.click(screen.getByRole("button", { name: "Więcej akcji pytań" }));
  fireEvent.click(
    await screen.findByRole("menuitem", { name: "Importuj pytania" }),
  );
  expect(
    await screen.findByRole("dialog", { name: "Importuj materiały" }),
  ).toBeTruthy();
});
