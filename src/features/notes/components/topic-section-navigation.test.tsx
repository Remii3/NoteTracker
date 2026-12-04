// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { useState } from "react";
import { AppHeaderActionsProvider } from "@/layout/app-header-actions";
import { TopicSectionNavigation } from "./topic-section-navigation";
const originalScrollTo = HTMLElement.prototype.scrollTo;
afterEach(() => {
  cleanup();
  HTMLElement.prototype.scrollTo = originalScrollTo;
  vi.restoreAllMocks();
});
function Fixture({ showQuestions = true }: { showQuestions?: boolean }) {
  const [target, setTarget] = useState<HTMLDivElement | null>(null);
  return (
    <AppHeaderActionsProvider target={null} centerTarget={target}>
      <header>
        <div ref={setTarget} data-testid="header-center" />
      </header>
      <main>
        <div>
          <TopicSectionNavigation showQuestions={showQuestions} />
          {["note", "images", "questions"].map((id) => (
            <section key={id} data-topic-section={id} tabIndex={-1}>
              {id}
            </section>
          ))}
        </div>
      </main>
    </AppHeaderActionsProvider>
  );
}
function geometry() {
  vi.spyOn(HTMLElement.prototype, "clientHeight", "get").mockReturnValue(600);
  vi.spyOn(HTMLElement.prototype, "scrollHeight", "get").mockReturnValue(2000);
  vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(
    function (this: HTMLElement) {
      const offset = this.closest("main")?.scrollTop ?? 0;
      const positions: Record<string, number> = {
        note: 100,
        images: 900,
        questions: 1500,
      };
      const top = this.dataset.topicSection
        ? positions[this.dataset.topicSection] - offset
        : 0;
      return {
        top,
        left: 0,
        right: 800,
        bottom: top + 48,
        height: 48,
        width: 800,
        x: 0,
        y: top,
        toJSON() {},
      };
    },
  );
  const scrollTo = vi.fn();
  HTMLElement.prototype.scrollTo = scrollTo;
  return scrollTo;
}
it("scrolls to a section from the header and focuses its content", () => {
  const scrollTo = geometry();
  render(<Fixture />);
  fireEvent.click(screen.getByRole("button", { name: "Zdjęcia" }));
  expect(scrollTo).toHaveBeenCalledWith({ top: 888, behavior: "smooth" });
  expect((document.activeElement as HTMLElement).dataset.topicSection).toBe(
    "images",
  );
});
it("keeps navigation neutral when clicking and scrolling", () => {
  geometry();
  render(<Fixture />);
  const main = screen.getByRole("main");
  fireEvent.click(screen.getByRole("button", { name: "Zdjęcia" }));
  main.scrollTop = 1400;
  fireEvent.scroll(main);
  for (const name of ["Notatka", "Zdjęcia", "Pytania"])
    expect(
      screen.getByRole("button", { name }).hasAttribute("aria-current"),
    ).toBe(false);
  expect(
    screen
      .getByTestId("header-center")
      .contains(screen.getByRole("navigation", { name: "Sekcje tematu" })),
  ).toBe(true);
});
it("omits navigation to unavailable questions", () => {
  geometry();
  render(<Fixture showQuestions={false} />);
  expect(screen.queryByRole("button", { name: "Pytania" })).toBeNull();
});
