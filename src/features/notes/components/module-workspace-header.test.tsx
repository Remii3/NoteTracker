// @vitest-environment jsdom
import { act, cleanup, fireEvent, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { createMemoryRouter, RouterProvider } from "react-router";
import { useState, type ReactNode } from "react";
import { render } from "@/test/render";
import { ModuleWorkspace } from "./module-workspace";
import { ResourceRouteContext } from "@/features/navigation/resource-route";
import { initialChapters } from "../data/mock-data";
import { AppHeaderActionsProvider } from "@/layout/app-header-actions";
import { OverviewDescription } from "./overview-description";
import { useModuleContext } from "./module-context";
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
  }) => {
    const [target, setTarget] = useState<HTMLDivElement | null>(null);
    return (
      <AppHeaderActionsProvider target={target}>
        <header>
          {header}
          <div ref={setTarget} />
        </header>
        {children}
      </AppHeaderActionsProvider>
    );
  },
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

it("keeps the mode toggle available while a topic's content is loading", () => {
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
    screen.queryByRole("status", { name: "Ładowanie działań" }),
  ).toBeNull();
  expect(
    screen.getByRole("button", { name: "Włącz tryb edycji" }),
  ).toBeTruthy();
});

it("shares editing mode across module, chapter and topic pages", async () => {
  const chapter = { ...initialChapters[0], topicsStatus: "loaded" as const };
  const repository = {
    read: vi.fn(async (scope: string) => `Opis: ${scope}`),
    save: vi.fn(async (_scope: string, _id: string, text: string) => text),
  };
  function DescriptionPage({ scope }: { scope: "module" | "chapter" }) {
    const context = useModuleContext();
    return (
      <OverviewDescription
        key={scope}
        userId="user"
        scope={scope}
        resourceId={scope === "module" ? "module" : chapter.id}
        repository={repository}
        editing={context.isEditing}
        onEditingChange={context.onChangeEditingMode}
        navigationBlocker={context.descriptionNavigationBlocker}
        onNavigationGuardChange={context.setDescriptionNavigationBlocked}
      />
    );
  }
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
            path: "/m/module",
            handle: { activeView: "chapters" },
            element: <DescriptionPage scope="module" />,
          },
          {
            path: "/c/:chapterId",
            handle: { activeView: "notes" },
            element: <DescriptionPage scope="chapter" />,
          },
          {
            path: "/t/:topicId",
            handle: { activeView: "notes" },
            element: <div>Topic</div>,
          },
        ],
      },
    ],
    { initialEntries: ["/m/module"] },
  );
  render(<RouterProvider router={router} />);
  fireEvent.click(
    await screen.findByRole("button", { name: "Włącz tryb edycji" }),
  );
  expect(
    (
      screen.getByRole("textbox", {
        name: "Opis modułu",
      }) as HTMLTextAreaElement
    ).value,
  ).toBe("Opis: module");
  await act(async () => {
    await router.navigate(`/c/${chapter.id}`);
  });
  expect(
    (
      (await screen.findByRole("textbox", {
        name: "Opis rozdziału",
      })) as HTMLTextAreaElement
    ).value,
  ).toBe("Opis: chapter");
  expect(
    screen.getAllByRole("button", { name: "Włącz tryb edycji" }),
  ).toHaveLength(1);
  fireEvent.click(screen.getByRole("button", { name: "Włącz tryb podglądu" }));
  expect(screen.queryByRole("textbox")).toBeNull();
  await act(async () => {
    await router.navigate(`/t/${chapter.topics[0].id}`);
  });
  expect(
    screen
      .getByRole("button", { name: "Włącz tryb podglądu" })
      .getAttribute("aria-pressed"),
  ).toBe("true");
  fireEvent.click(screen.getByRole("button", { name: "Włącz tryb edycji" }));
  await act(async () => {
    await router.navigate("/m/module");
  });
  expect(
    await screen.findByRole("textbox", { name: "Opis modułu" }),
  ).toBeTruthy();
  fireEvent.change(screen.getByRole("textbox", { name: "Opis modułu" }), {
    target: { value: "Niezapisany opis" },
  });
  await act(async () => {
    await router.navigate(`/c/${chapter.id}`);
  });
  expect(await screen.findByRole("alertdialog")).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "Odrzuć zmiany" }));
  expect(
    (
      (await screen.findByRole("textbox", {
        name: "Opis rozdziału",
      })) as HTMLTextAreaElement
    ).value,
  ).toBe("Opis: chapter");
});
