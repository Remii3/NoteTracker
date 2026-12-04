// @vitest-environment jsdom
import { act, cleanup, renderHook, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, expect, it, vi } from "vitest";
import {
  ModuleContext,
  type ModuleContextValue,
} from "../components/module-context";
import { useChapterChoices } from "./use-chapter-choices";
import type { Chapter } from "../types/model";
afterEach(cleanup);
function chapter(id: string): Chapter {
  return {
    id,
    slug: id,
    title: id,
    topics: [],
    topicsStatus: "idle",
    topicsCount: 0,
    completedTopicsCount: 0,
    position: 0,
    firstIncompleteTopicId: null,
    firstIncompleteTopicSlug: null,
  };
}
it("loads form choices independently of sidebar pages, searches remotely and resolves a selected chapter", async () => {
  const listChaptersPage = vi.fn().mockImplementation(async (options) => ({
    items: [
      chapter(
        options.chapterId ?? (options.query || `page-${options.offset ?? 0}`),
      ),
    ],
    total: 80,
    hasMore: !options.chapterId && !options.offset && !options.query,
  }));
  const ensureChapter = vi.fn().mockResolvedValue(undefined);
  const context = {
    moduleId: "module",
    notesRepository: { listChaptersPage },
    ensureChapter,
  } as unknown as ModuleContextValue;
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: 0 } },
  });
  const fallback = [chapter("sidebar-only")];
  const { result, rerender, unmount } = renderHook(
    ({ query }) => useChapterChoices(fallback, query, "selected"),
    {
      initialProps: { query: "" },
      wrapper: ({ children }) => (
        <QueryClientProvider client={client}>
          <ModuleContext.Provider value={context}>
            {children}
          </ModuleContext.Provider>
        </QueryClientProvider>
      ),
    },
  );
  await waitFor(() => expect(result.current.selected?.id).toBe("selected"));
  await waitFor(() => expect(result.current.chapters[0]?.id).toBe("page-0"));
  await act(() => result.current.loadMore());
  await waitFor(() =>
    expect(result.current.chapters.map((c) => c.id)).toEqual([
      "page-0",
      "page-40",
    ]),
  );
  rerender({ query: "Kości" });
  await waitFor(() => expect(result.current.chapters[0]?.id).toBe("Kości"));
  await act(() => result.current.ensure("selected"));
  expect(ensureChapter).toHaveBeenCalledWith("selected");
  expect(fallback.map((c) => c.id)).toEqual(["sidebar-only"]);
  unmount();
  client.clear();
});
