// @vitest-environment jsdom
import { useState } from "react";
import { cleanup, fireEvent, screen, waitFor } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { render } from "@/test/render";
import { ModuleContext, type ModuleContextValue } from "./module-context";
import { ChapterPicker } from "./chapter-picker";
import type { Chapter } from "../types/model";
afterEach(cleanup);
function chapter(id: string): Chapter {
  return {
    id,
    slug: id,
    title: id,
    position: 0,
    topics: [],
    topicsCount: 0,
    completedTopicsCount: 0,
    firstIncompleteTopicId: null,
    firstIncompleteTopicSlug: null,
    topicsStatus: "idle",
  };
}
it("selects and prepares a chapter absent from the sidebar after loading another choice page", async () => {
  const ensureChapter = vi.fn().mockResolvedValue(undefined);
  const listChaptersPage = vi
    .fn()
    .mockImplementation(async (options) => ({
      items: [
        chapter(options.offset ? "Dalszy rozdział" : "Pierwszy rozdział"),
      ],
      total: 41,
      hasMore: !options.offset,
    }));
  const context = {
    moduleId: "module",
    notesRepository: { listChaptersPage },
    ensureChapter,
  } as unknown as ModuleContextValue;
  function Fixture() {
    const [value, setValue] = useState("");
    return (
      <ModuleContext.Provider value={context}>
        <ChapterPicker chapters={[]} value={value} onValueChange={setValue} />
        <output>{value}</output>
      </ModuleContext.Provider>
    );
  }
  render(<Fixture />);
  fireEvent.click(
    screen.getByRole("button", { name: "Pokaż opcje: Rozdział" }),
  );
  await screen.findByRole("option", { name: "Pierwszy rozdział" });
  fireEvent.click(
    screen.getByRole("button", { name: "Pokaż więcej rozdziałów" }),
  );
  fireEvent.click(
    await screen.findByRole("option", { name: "Dalszy rozdział" }),
  );
  await waitFor(() =>
    expect(ensureChapter).toHaveBeenCalledWith("Dalszy rozdział"),
  );
  await waitFor(() =>
    expect(screen.getByRole("status").textContent).toBe("Dalszy rozdział"),
  );
});
