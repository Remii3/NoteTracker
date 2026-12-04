// @vitest-environment jsdom
import { useState } from "react";
import {
  DndContext,
  KeyboardSensor,
  useSensor,
  useSensors,
} from "@dnd-kit/core";
import { sortableKeyboardCoordinates } from "@dnd-kit/sortable";
import { MemoryRouter } from "react-router";
import { SidebarProvider } from "@/components/ui/sidebar";
import { TooltipProvider } from "@/components/ui/tooltip";
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import type { Chapter } from "../types/model";
import { VirtualSidebarTree } from "./virtual-sidebar-tree";
import { buildSidebarRows } from "../lib/sidebar-tree";

vi.mock("@/hooks/use-mobile", () => ({ useIsMobile: () => false }));

function makeChapter(index: number, count = 150): Chapter {
  return {
    id: `chapter-${index}`,
    slug: `chapter-${index}`,
    title: `Rozdział ${index}`,
    position: index,
    topicsCount: count,
    completedTopicsCount: 0,
    firstIncompleteTopicId: null,
    firstIncompleteTopicSlug: null,
    topicsStatus: "loaded",
    topics: Array.from({ length: count }, (_, i) => ({
      id: `topic-${index}-${i}`,
      slug: `topic-${index}-${i}`,
      title: `Temat ${index}-${i + 1}`,
      position: i,
      completed: false,
      content: {},
    })),
  };
}
const chapters = [makeChapter(1), makeChapter(2)];
const callbacks = {
  onSelectChapter: vi.fn(),
  onSelectTopic: vi.fn(),
  onToggleExpanded: vi.fn(),
  onToggleChapter: vi.fn(),
  onToggleTopic: vi.fn(),
  onRenameItem: vi.fn(),
  onDeleteItem: vi.fn(),
};
function Fixture({
  expanded = true,
  topicId = "",
  editing = false,
  values = chapters,
  search = "",
}: {
  expanded?: boolean;
  topicId?: string;
  editing?: boolean;
  values?: Chapter[];
  search?: string;
}) {
  const [scrollElement, setScrollElement] = useState<HTMLDivElement | null>(
    null,
  );
  const sensors = useSensors(
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    }),
  );
  return (
    <MemoryRouter>
      <SidebarProvider>
        <TooltipProvider>
          <DndContext sensors={sensors}>
            <div data-testid="scroll" ref={setScrollElement}>
              <VirtualSidebarTree
                visibleChapters={values}
                allChapters={values}
                expandedChapters={
                  new Set(expanded ? values.map((c) => c.id) : [])
                }
                scrollElement={scrollElement}
                chapterId={topicId ? "chapter-2" : ""}
                topicId={topicId}
                search={search}
                sortMode="manual"
                isEditing={editing}
                {...callbacks}
              />
            </div>
          </DndContext>
        </TooltipProvider>
      </SidebarProvider>
    </MemoryRouter>
  );
}
const originalScrollTo = HTMLElement.prototype.scrollTo;
afterEach(() => {
  cleanup();
  HTMLElement.prototype.scrollTo = originalScrollTo;
  vi.restoreAllMocks();
  vi.clearAllMocks();
});
function mockLayout() {
  vi.spyOn(HTMLElement.prototype, "clientHeight", "get").mockReturnValue(400);
  vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(300);
  vi.spyOn(HTMLElement.prototype, "offsetHeight", "get").mockReturnValue(40);
  vi.spyOn(HTMLElement.prototype, "scrollHeight", "get").mockReturnValue(12080);
  vi.spyOn(HTMLElement.prototype, "offsetWidth", "get").mockReturnValue(300);
  vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(
    function (this: HTMLElement) {
      const top =
        this.tagName === "UL" ? -(this.parentElement?.scrollTop ?? 0) : 0;
      return {
        top,
        left: 0,
        bottom: top + 40,
        right: 300,
        width: 300,
        height: 40,
        x: 0,
        y: top,
        toJSON() {},
      };
    },
  );
  HTMLElement.prototype.scrollTo = function (
    options?: ScrollToOptions | number,
  ) {
    if (typeof options !== "number" && this.scrollTop !== (options?.top ?? 0)) {
      this.scrollTop = options?.top ?? 0;
      queueMicrotask(() => this.dispatchEvent(new Event("scroll")));
    }
  };
}

it("flattens expanded branches and represents loading, errors and empty chapters", () => {
  const loading = {
    ...makeChapter(3, 150),
    topics: [],
    topicsStatus: "loading" as const,
  };
  const error = {
    ...makeChapter(4),
    topics: [],
    topicsStatus: "error" as const,
  };
  const empty = makeChapter(5, 0);
  const values = [chapters[0], loading, error, empty];
  const rows = buildSidebarRows(values, new Set(values.map((c) => c.id)), "");
  expect(rows.filter((r) => r.kind === "topic")).toHaveLength(150);
  expect(rows.filter((r) => r.kind === "loading")).toHaveLength(150);
  expect(rows.filter((r) => r.kind === "error")).toHaveLength(1);
  expect(rows.filter((r) => r.kind === "empty")).toHaveLength(1);
  expect(buildSidebarRows(values, new Set(), "").map((r) => r.kind)).toEqual([
    "chapter",
    "chapter",
    "chapter",
    "chapter",
  ]);
  expect(buildSidebarRows([chapters[0]], new Set(), "Temat")).toHaveLength(151);
});

it("virtualizes the whole tree and reaches topics in the last chapter", async () => {
  mockLayout();
  const { container } = render(<Fixture />);
  expect(container.querySelectorAll("[data-row-key]").length).toBeLessThan(35);
  expect(screen.queryByRole("button", { name: "Temat 2-150" })).toBeNull();
  const scroll = screen.getByTestId("scroll");
  act(() => {
    scroll.scrollTop = 12000;
    fireEvent.scroll(scroll);
  });
  await waitFor(() =>
    expect(screen.getByRole("button", { name: "Temat 2-150" })).toBeTruthy(),
  );
  fireEvent.click(screen.getByRole("button", { name: "Temat 2-150" }));
  expect(callbacks.onSelectTopic).toHaveBeenCalledWith(
    "chapter-2",
    "topic-2-149",
  );
  expect(container.querySelectorAll("[data-row-key]").length).toBeLessThan(35);
});

it("reveals the active topic after its branch has loaded", async () => {
  mockLayout();
  const pending = {
    ...chapters[1],
    topics: [],
    topicsStatus: "loading" as const,
  };
  const { rerender } = render(
    <Fixture values={[chapters[0], pending]} topicId="topic-2-149" />,
  );
  rerender(<Fixture topicId="topic-2-149" />);
  await waitFor(() =>
    expect(
      screen
        .getByRole("button", { name: "Temat 2-150" })
        .getAttribute("aria-current"),
    ).toBe("page"),
  );
  expect(screen.getByTestId("scroll").scrollTop).toBeGreaterThan(10000);
});

it("keeps Tab navigation continuous and returns focus to a collapsed chapter", async () => {
  mockLayout();
  const { rerender } = render(<Fixture />);
  for (let i = 1; i < 25; i++) {
    const topic = screen.getByRole("button", { name: `Temat 1-${i}` });
    act(() => topic.focus());
    fireEvent.keyDown(topic, { key: "Tab" });
    await waitFor(() =>
      expect(document.activeElement?.getAttribute("aria-label")).toBe(
        `Zmień status Temat 1-${i + 1}`,
      ),
    );
  }
  act(() => screen.getByRole("button", { name: "Temat 1-25" }).focus());
  rerender(<Fixture expanded={false} />);
  await waitFor(() =>
    expect(document.activeElement?.getAttribute("aria-label")).toBe(
      "Rozwiń rozdział Rozdział 1",
    ),
  );
  expect(screen.queryByRole("button", { name: "Temat 1-25" })).toBeNull();
});

it("retains a dragged source when scrolling out of view and removes its overlay on cancel", async () => {
  mockLayout();
  const { container } = render(<Fixture editing />);
  const handle = screen.getAllByRole("button", {
    name: "Przeciągnij, aby zmienić kolejność",
  })[1];
  act(() => handle.focus());
  fireEvent.keyDown(handle, { code: "Space", key: " " });
  await waitFor(() =>
    expect(
      container.querySelector('[data-row-key="topic-1-0"] .opacity-0'),
    ).toBeTruthy(),
  );
  const scroll = screen.getByTestId("scroll");
  act(() => {
    scroll.scrollTop = 12000;
    fireEvent.scroll(scroll);
  });
  expect(container.querySelector('[data-row-key="topic-1-0"]')).toBeTruthy();
  fireEvent.keyDown(document, { code: "Escape", key: "Escape" });
  await waitFor(() =>
    expect(
      container.querySelector('[data-row-key="topic-1-0"] .opacity-0'),
    ).toBeNull(),
  );
});
