// @vitest-environment jsdom
import { act, cleanup } from "@testing-library/react";
import { render } from "@/test/render";
import { afterEach, expect, it, vi } from "vitest";
import { useState } from "react";
import { createMemoryRouter, RouterProvider } from "react-router";
import { useWorkspaceDnd } from "./use-workspace-dnd";
import { useWorkspaceRoute } from "./use-workspace-route";
import type { Chapter } from "../types/model";
import { initialChapters } from "../data/mock-data";
import { ResourceRouteContext } from "@/features/navigation/resource-route";
const source = { ...initialChapters[0], topicsStatus: "loaded" as const };
const target = {
  ...source,
  id: "target",
  slug: "target",
  title: "Docelowy",
  topics: [],
  topicsCount: 0,
  completedTopicsCount: 0,
  firstIncompleteTopicId: null,
};
afterEach(cleanup);
it.each(["reorder", "move", "cancel"])(
  "keeps the chapter URL when a topic drag ends with %s",
  async (operation) => {
    let dnd!: ReturnType<typeof useWorkspaceDnd>;
    const commit = vi.fn().mockResolvedValue(true);
    function Workspace() {
      const [chapters, setChapters] = useState<Chapter[]>([source, target]);
      const route = useWorkspaceRoute({
        chapters,
        isTopicDirty: () => false,
        resolveChapterTopics: vi.fn(),
      });
      dnd = useWorkspaceDnd({
        chapters,
        isSaving: false,
        sortMode: "manual",
        previewChapters: setChapters,
        restoreChapters: setChapters,
        commitDrag: commit,
        expandChapter: vi.fn(),
        setError: vi.fn(),
        loadChapterTopics: vi.fn().mockResolvedValue([]),
      });
      return <span>{route.chapter?.title}</span>;
    }
    const router = createMemoryRouter(
      [
        {
          path: "/c/:chapterId",
          element: <Workspace />,
          handle: { activeView: "notes" },
        },
      ],
      { initialEntries: [`/c/${source.id}`] },
    );
    render(<RouterProvider router={router} />);
    const active = {
      rect: { current: { initial: null, translated: null } },
      id: source.topics[0].id,
      data: { current: { type: "topic", chapterId: source.id } },
    };
    await act(async () =>
      dnd.handleDragStart({
        active,
        activatorEvent: new Event("pointerdown"),
      } as Parameters<typeof dnd.handleDragStart>[0]),
    );
    if (operation !== "reorder") {
      await act(async () =>
        dnd.handleDragOver({
          active,
          over: { id: target.id, data: { current: { type: "chapter" } } },
        } as unknown as Parameters<typeof dnd.handleDragOver>[0]),
      );
    }
    await act(async () => {
      if (operation === "cancel") dnd.handleDragCancel();
      else
        await dnd.handleDragEnd({
          active,
          over: {
            id: operation === "reorder" ? source.topics[1].id : target.id,
            data: {
              current: {
                type: operation === "reorder" ? "topic" : "chapter",
                chapterId: source.id,
              },
            },
          },
        } as unknown as Parameters<typeof dnd.handleDragEnd>[0]);
    });
    expect(router.state.location.pathname).toBe(`/c/${source.id}`);
    expect(commit).toHaveBeenCalledTimes(operation === "cancel" ? 0 : 1);
  },
);
it("keeps an open topic selected after its optimistic move, despite old route metadata", () => {
  const moved = source.topics[0];
  function Workspace() {
    const route = useWorkspaceRoute({
      chapters: [
        { ...source, topics: source.topics.filter((t) => t.id !== moved.id) },
        { ...target, topics: [moved] },
      ],
      isTopicDirty: () => false,
      resolveChapterTopics: vi.fn(),
    });
    return (
      <span>
        {route.chapter?.id}:{route.topic?.id}
      </span>
    );
  }
  const router = createMemoryRouter(
    [
      {
        path: "/t/:topicId",
        handle: { activeView: "notes" },
        element: (
          <ResourceRouteContext.Provider
            value={{
              moduleId: "module",
              chapterId: source.id,
              topicId: moved.id,
            }}
          >
            <Workspace />
          </ResourceRouteContext.Provider>
        ),
      },
    ],
    { initialEntries: [`/t/${moved.id}`] },
  );
  const view = render(<RouterProvider router={router} />);
  expect(view.getByText(`target:${moved.id}`)).toBeTruthy();
  expect(router.state.location.pathname).toBe(`/t/${moved.id}`);
});
