// @vitest-environment jsdom

import { MemoryRouter, useLocation, useNavigate } from "react-router";
import type { ReactNode } from "react";
import {
  cleanup,
  fireEvent,
  render as testingRender,
  screen,
  waitFor,
} from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, expect, it, vi } from "vitest";

import type { QuestionsRepository } from "../data/questions-repository";
import { StudyHistoryPage } from "./study-history-page";

afterEach(cleanup);
function render(ui: ReactNode, entry = "/") {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: 0 } },
  });
  return testingRender(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[entry]}>{ui}</MemoryRouter>
    </QueryClientProvider>,
  );
}

function LocationProbe() {
  const location = useLocation();
  const navigate = useNavigate();
  return (
    <>
      <output aria-label="URL">{location.search}</output>
      <button onClick={() => navigate(-1)}>Wstecz</button>
    </>
  );
}

it("reads the history page from the URL and supports browser back without dropping other parameters", async () => {
  const listSessions = vi.fn().mockResolvedValue({ sessions: [], total: 60 });
  render(
    <>
      <StudyHistoryPage
        userId="user"
        moduleId="module"
        repository={{ listSessions } as unknown as QuestionsRepository}
        onOpenSession={vi.fn()}
      />
      <LocationProbe />
    </>,
    "/?page=2&keep=yes",
  );
  await waitFor(() =>
    expect(listSessions).toHaveBeenCalledWith({ offset: 20, limit: 20 }),
  );
  fireEvent.click(await screen.findByRole("button", { name: "Następna" }));
  await waitFor(() =>
    expect(listSessions).toHaveBeenCalledWith({ offset: 40, limit: 20 }),
  );
  expect(screen.getByLabelText("URL").textContent).toBe("?page=3&keep=yes");
  fireEvent.click(screen.getByRole("button", { name: "Wstecz" }));
  await waitFor(() =>
    expect(screen.getByLabelText("URL").textContent).toBe("?page=2&keep=yes"),
  );
});

it("calculates a completed test result from answered questions", async () => {
  const repository = {
    listSessions: vi.fn().mockResolvedValue({
      total: 1,
      sessions: [
        {
          id: "session",
          mode: "test",
          status: "completed",
          configuration: { scope: "all" },
          startedAt: "2026-10-21T10:00:00.000Z",
          completedAt: "2026-10-21T10:10:00.000Z",
          totalCount: 10,
          answeredCount: 5,
          successfulCount: 5,
          ratingCounts: { 1: 0, 2: 0, 3: 5, 4: 0 },
        },
      ],
    }),
  } as unknown as QuestionsRepository;

  render(
    <StudyHistoryPage
      userId="user"
      moduleId="module"
      repository={repository}
      onOpenSession={vi.fn()}
    />,
  );

  expect(
    await screen.findByText("5/5 (100%) · odpowiedziano 5/10"),
  ).toBeTruthy();
  expect(screen.queryByText("5/10 (50%)")).toBeNull();
});

it("distinguishes a loading error from empty history and allows retry", async () => {
  const listSessions = vi
    .fn()
    .mockRejectedValueOnce(new Error("offline"))
    .mockResolvedValueOnce({ sessions: [], total: 0 });
  const repository = { listSessions } as unknown as QuestionsRepository;
  render(
    <StudyHistoryPage
      userId="user"
      moduleId="module"
      repository={repository}
      onOpenSession={vi.fn()}
    />,
  );
  expect(await screen.findByRole("alert")).toBeTruthy();
  expect(screen.queryByText("Brak historii nauki")).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "Ponów" }));
  expect(await screen.findByText("Brak historii nauki")).toBeTruthy();
  expect(listSessions).toHaveBeenCalledTimes(2);
});
