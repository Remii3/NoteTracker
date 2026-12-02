// @vitest-environment jsdom
import { cleanup, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { createMemoryRouter, RouterProvider } from "react-router";
import type { ReactNode } from "react";
import { render } from "@/test/render";
import { ModuleWorkspace } from "./module-workspace";
import { ResourceRouteContext } from "@/features/navigation/resource-route";
import { initialChapters } from "../data/mock-data";
vi.mock("@/features/auth", () => ({
  useUser: () => ({ id: "user" }),
  AccountMenu: () => null,
}));
vi.mock("@/features/pwa", () => ({ usePwa: () => ({ isOnline: true }) }));
vi.mock("./workspace-sidebar", () => ({ WorkspaceSidebar: () => null }));
vi.mock("./workspace-dialogs", () => ({ WorkspaceDialogs: () => null }));
vi.mock("../hooks/use-rich-text-module", () => ({
  useRichTextModule: () => ({
    richTextModule: null,
    preloadRichTextEditor: vi.fn(),
  }),
}));
vi.mock("@/layout/app-layout", () => ({
  AppLayout: ({
    header,
    children,
  }: {
    header: ReactNode;
    children: ReactNode;
  }) => (
    <>
      <header>{header}</header>
      {children}
    </>
  ),
}));
afterEach(cleanup);
it.each([false, true])(
  "does not wait for a topic in the header of a chapter overview (completed: %s)",
  (completed) => {
    const chapter = {
      ...initialChapters[0],
      topicsStatus: "loaded" as const,
      topics: initialChapters[0].topics.map((topic) => ({
        ...topic,
        completed,
      })),
    };
    const router = createMemoryRouter(
      [
        {
          element: (
            <ModuleWorkspace moduleId="module" initialChapters={[chapter]} />
          ),
          children: [
            {
              path: "/c/:chapterId",
              handle: { activeView: "notes" },
              element: <div>Chapter overview</div>,
            },
          ],
        },
      ],
      { initialEntries: [`/c/${chapter.id}`] },
    );
    render(<RouterProvider router={router} />);
    expect(screen.getByText("Chapter overview")).toBeTruthy();
    expect(
      screen.queryByRole("status", { name: "Ładowanie działań" }),
    ).toBeNull();
    expect(
      screen.getByRole("img", {
        name: "Synchronizacja notatek: Zsynchronizowano",
      }),
    ).toBeTruthy();
  },
);

it("still shows header skeletons while a topic's content is loading", () => {
  const chapter = {
    ...initialChapters[0],
    topicsStatus: "loaded" as const,
    topics: initialChapters[0].topics.map((topic) => ({
      ...topic,
      contentLoaded: false,
    })),
  };
  const router = createMemoryRouter(
    [
      {
        element: (
          <ResourceRouteContext.Provider
            value={{ moduleId: "module", chapterId: chapter.id }}
          >
            <ModuleWorkspace moduleId="module" initialChapters={[chapter]} />
          </ResourceRouteContext.Provider>
        ),
        children: [
          {
            path: "/t/:topicId",
            handle: { activeView: "notes" },
            element: <div>Topic</div>,
          },
        ],
      },
    ],
    { initialEntries: [`/t/${chapter.topics[0].id}`] },
  );
  render(<RouterProvider router={router} />);
  expect(
    screen.getByRole("status", { name: "Ładowanie działań" }),
  ).toBeTruthy();
});
