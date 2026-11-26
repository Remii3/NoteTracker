// @vitest-environment jsdom
import {
  act,
  cleanup,
  fireEvent,
  screen,
  waitFor,
} from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { useEffect, type ReactNode } from "react";
import { createMemoryRouter, RouterProvider, useNavigate } from "react-router";
import { render } from "@/test/render";
import { createQueryClient } from "@/lib/query-client";
import { ModulePage } from "./module-page";

const mocks = vi.hoisted(() => ({
  get: vi.fn(),
  getBySlug: vi.fn(),
  mount: vi.fn(),
  unmount: vi.fn(),
  visit: vi.fn(),
}));
vi.mock("@/features/auth", () => ({
  useAuth: () => ({ user: { id: "user", email: "test@example.com" } }),
  getUserDisplayName: () => "Test",
  AccountMenu: () => null,
}));
vi.mock("@/lib/supabase/client", () => ({ supabase: {} }));
vi.mock("@/features/modules/data/supabase-modules-repository", () => ({
  SupabaseModulesRepository: class {
    get = mocks.get;
    getBySlug = mocks.getBySlug;
  },
}));
vi.mock("@/features/modules/hooks/use-recent-modules", () => ({
  useRecordModuleVisit: () => ({ mutate: mocks.visit }),
  recentModulesKey: () => ["recent"],
}));
vi.mock("@/features/notes/offline/offline-module-service", () => ({
  OfflineModuleService: class {
    find = vi.fn();
    syncStored = vi.fn().mockResolvedValue(undefined);
  },
}));
vi.mock("@/layout/app-layout", () => ({
  AppLayout: ({
    children,
    sidebar,
    header,
  }: {
    children: ReactNode;
    sidebar: ReactNode;
    header: ReactNode;
  }) => (
    <div>
      {sidebar}
      {header}
      {children}
    </div>
  ),
}));
vi.mock("@/features/notes/components/module-workspace", () => ({
  ModuleWorkspace: () => {
    const navigate = useNavigate();
    useEffect(() => {
      mocks.mount();
      return mocks.unmount;
    }, []);
    return (
      <button onClick={() => navigate("/biology/chapters/chapter/topic")}>
        Open topic
      </button>
    );
  },
}));
afterEach(() => {
  cleanup();
  vi.clearAllMocks();
  vi.unstubAllEnvs();
});

it("shows section skeletons for module data and keeps the workspace mounted when route state disappears", async () => {
  let resolve!: (value: unknown) => void;
  vi.stubEnv("VITE_QUESTION_GENERATOR_API_URL", "");
  mocks.get.mockReturnValue(
    new Promise((done) => {
      resolve = done;
    }),
  );
  const router = createMemoryRouter(
    [
      {
        path: "/:moduleSlug/*",
        Component: ModulePage,
      },
    ],
    {
      initialEntries: [{ pathname: "/biology", state: { moduleId: "module" } }],
    },
  );
  render(<RouterProvider router={router} />, createQueryClient());
  expect(
    screen.getByRole("status", { name: "Ładowanie nawigacji modułu" }),
  ).toBeTruthy();
  expect(
    screen.getByRole("status", { name: "Ładowanie działań" }),
  ).toBeTruthy();
  expect(screen.queryByLabelText("Ładowanie aplikacji…")).toBeNull();
  await act(async () => {
    resolve({ id: "module", slug: "biology", name: "Biologia" });
  });
  fireEvent.click(await screen.findByRole("button", { name: "Open topic" }));
  await waitFor(() =>
    expect(router.state.location.pathname).toBe(
      "/biology/chapters/chapter/topic",
    ),
  );
  expect(mocks.getBySlug).not.toHaveBeenCalled();
  expect(mocks.mount).toHaveBeenCalledTimes(1);
  expect(mocks.unmount).not.toHaveBeenCalled();
  expect(screen.queryByRole("status", { name: "Ładowanie modułu" })).toBeNull();
});
