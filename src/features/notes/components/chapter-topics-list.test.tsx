// @vitest-environment jsdom
import { useState } from "react";
import { MemoryRouter } from "react-router";
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { ChapterTopicsList } from "./chapter-topics-list";
import type { Topic } from "../types/model";

function Fixture({ count }: { count: number }) {
  const [scrollElement, setScrollElement] = useState<HTMLDivElement | null>(
    null,
  );
  const topics: Topic[] = Array.from({ length: count }, (_, i) => ({
    id: `topic-${i}`,
    slug: `topic-${i}`,
    title: `Temat ${i + 1}`,
    completed: i === 0,
    position: i,
    content: {},
  }));
  return (
    <MemoryRouter>
      <div ref={setScrollElement} data-testid="scroll">
        <ChapterTopicsList topics={topics} scrollElement={scrollElement} />
        <button>Koniec</button>
      </div>
    </MemoryRouter>
  );
}
const originalScrollTo = HTMLElement.prototype.scrollTo;
afterEach(() => {
  HTMLElement.prototype.scrollTo = originalScrollTo;
  cleanup();
  vi.restoreAllMocks();
});

function mockLayout() {
  vi.spyOn(HTMLElement.prototype, "clientHeight", "get").mockReturnValue(400);
  vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(800);
  vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(
    function (this: HTMLElement) {
      const top =
        this.tagName === "OL" ? -(this.parentElement?.scrollTop ?? 0) : 0;
      return {
        top,
        bottom: top + 57,
        left: 0,
        right: 800,
        width: 800,
        height: 57,
        x: 0,
        y: top,
        toJSON() {},
      };
    },
  );
  vi.spyOn(HTMLElement.prototype, "offsetHeight", "get").mockReturnValue(57);
  // jsdom does not implement native scrolling.
  HTMLElement.prototype.scrollTo = function (
    options?: ScrollToOptions | number,
  ) {
    if (typeof options !== "number") this.scrollTop = options?.top ?? 0;
    this.dispatchEvent(new Event("scroll"));
  };
}

it("renders only a window of 150 topics and reaches the final topic on scroll", async () => {
  mockLayout();
  render(<Fixture count={150} />);
  expect(screen.getAllByRole("link").length).toBeLessThan(30);
  expect(screen.queryByText("Temat 150")).toBeNull();
  const scroll = screen.getByTestId("scroll");
  act(() => {
    scroll.scrollTop = 8500;
    fireEvent.scroll(scroll);
  });
  await waitFor(() => expect(screen.getByText("Temat 150")).toBeTruthy());
  expect(
    screen.getByText("Temat 150").closest("li")?.getAttribute("aria-setsize"),
  ).toBe("150");
  expect(screen.getAllByRole("link").length).toBeLessThan(30);
});

it("keeps keyboard navigation continuous across unmounted rows", async () => {
  mockLayout();
  render(<Fixture count={150} />);
  act(() => screen.getByRole("link", { name: /Temat 1$/ }).focus());
  for (let i = 1; i < 25; i++) {
    fireEvent.keyDown(document.activeElement!, { key: "Tab" });
    await waitFor(() =>
      expect(document.activeElement?.getAttribute("href")).toBe(
        `/t/topic-${i}`,
      ),
    );
  }
  fireEvent.keyDown(document.activeElement!, { key: "Tab", shiftKey: true });
  await waitFor(() =>
    expect(document.activeElement?.getAttribute("href")).toBe("/t/topic-23"),
  );
});

it("retains the ordinary list for small chapters", () => {
  render(<Fixture count={3} />);
  expect(screen.getAllByRole("link")).toHaveLength(3);
  expect(screen.getByRole("list").style.height).toBe("");
});
