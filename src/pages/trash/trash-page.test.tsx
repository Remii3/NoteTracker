// @vitest-environment jsdom
import { MemoryRouter, createMemoryRouter, RouterProvider } from "react-router";
import {
  act,
  cleanup,
  fireEvent,
  screen,
  waitFor,
} from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { QueryClient } from "@tanstack/react-query";
import { render } from "@/test/render";
import { toast } from "@/components/ui/toast-manager";
import { trashKeys } from "@/lib/query-keys";
import { TrashPage } from "./trash-page";

const mocks = vi.hoisted(() => ({
  listPage: vi.fn(),
  restoreNode: vi.fn(),
  purge: vi.fn(),
  sync: vi.fn(),
}));
vi.mock("@/lib/supabase/client", () => ({ supabase: {} }));
vi.mock("@/features/auth", () => ({ useUser: () => ({ id: "user" }) }));
vi.mock("@/components/ui/toast-manager", () => ({ toast: { add: vi.fn() } }));
vi.mock("@/features/trash/trash-offline", () => ({
  syncTrashOfflineData: mocks.sync,
}));
vi.mock("@/features/trash/trash-repository", () => ({
  TrashRepository: class {
    listPage = mocks.listPage;
    listNumberedPage = mocks.listPage;
    restoreNode = mocks.restoreNode;
    purge = mocks.purge;
  },
}));
const pageData = {
  items: [
    {
      id: "trash",
      item_id: "topic",
      item_type: "topic",
      title: "Deleted topic",
      source_path: [],
      purge_after: "2026-12-01T12:00:00Z",
      tree: {
        id: "topic",
        type: "topic",
        title: "Deleted topic",
        is_deleted: true,
        children: [],
      },
    },
  ],
  totalCount: 1,
  nextCursor: null,
};
beforeEach(() => {
  mocks.listPage.mockResolvedValue(pageData);
  mocks.restoreNode.mockResolvedValue(undefined);
  mocks.sync.mockResolvedValue(undefined);
});
afterEach(() => {
  cleanup();
  vi.resetAllMocks();
});

it("keeps cached items visible during a background refresh", async () => {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: 0 } },
  });
  render(
    <MemoryRouter>
      <TrashPage />
    </MemoryRouter>,
    client,
  );
  await screen.findByRole("heading", { name: "Deleted topic" });
  let complete!: (value: typeof pageData) => void;
  mocks.listPage.mockReturnValueOnce(
    new Promise((resolve) => {
      complete = resolve;
    }),
  );
  act(() => {
    void client.invalidateQueries({ queryKey: trashKeys.all });
  });
  expect(screen.getByRole("heading", { name: "Deleted topic" })).toBeTruthy();
  await act(async () => {
    complete(pageData);
  });
});
it("does not present a failed first load as an empty trash", async () => {
  mocks.listPage.mockRejectedValue(new Error("Offline"));
  render(
    <MemoryRouter>
      <TrashPage />
    </MemoryRouter>,
  );
  await screen.findByText("Nie udało się pobrać usuniętych elementów.");
  expect(
    screen.queryByText("Nie masz żadnych usuniętych elementów."),
  ).toBeNull();
});
it("shows the actual restore error instead of suggesting a name collision", async () => {
  mocks.restoreNode.mockRejectedValueOnce(
    new Error("Nie masz uprawnień do wykonania tej operacji."),
  );
  render(
    <MemoryRouter>
      <TrashPage />
    </MemoryRouter>,
  );
  fireEvent.click(await screen.findByRole("button", { name: "Przywróć" }));
  await waitFor(() =>
    expect(toast.add).toHaveBeenCalledWith(
      expect.objectContaining({
        description: "Nie masz uprawnień do wykonania tej operacji.",
      }),
    ),
  );
});
it("reports an offline refresh failure separately from successful restoration", async () => {
  mocks.sync.mockRejectedValueOnce(new Error("Storage unavailable"));
  render(
    <MemoryRouter>
      <TrashPage />
    </MemoryRouter>,
  );
  fireEvent.click(await screen.findByRole("button", { name: "Przywróć" }));
  await waitFor(() =>
    expect(toast.add).toHaveBeenCalledWith(
      expect.objectContaining({ data: { type: "success" } }),
    ),
  );
  expect(toast.add).toHaveBeenCalledWith(
    expect.objectContaining({
      description: expect.stringContaining("Operacja w koszu została wykonana"),
    }),
  );
});

it("restores a numbered page from the URL and follows browser back", async () => {
  mocks.listPage.mockImplementation(async (page: number) => ({
    ...pageData,
    items: [
      {
        ...pageData.items[0],
        id: `trash-${page}`,
        title: `Deleted page ${page + 1}`,
      },
    ],
    nextCursor: { id: "next", deletedAt: "2026-12-01T10:00:00Z" },
    totalCount: 60,
  }));
  const router = createMemoryRouter(
    [{ path: "/trash", element: <TrashPage /> }],
    { initialEntries: ["/trash?page=2&keep=yes"] },
  );
  render(<RouterProvider router={router} />);
  await screen.findByRole("heading", { name: "Deleted page 2" });
  expect(mocks.listPage).toHaveBeenCalledWith(1, 20);
  fireEvent.click(screen.getByRole("button", { name: /Następna/ }));
  await screen.findByRole("heading", { name: "Deleted page 3" });
  expect(router.state.location.search).toContain("page=3");
  expect(router.state.location.search).toContain("keep=yes");
  await act(async () => {
    await router.navigate(-1);
  });
  await screen.findByRole("heading", { name: "Deleted page 2" });
});
