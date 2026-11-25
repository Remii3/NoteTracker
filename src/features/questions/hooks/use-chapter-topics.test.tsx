// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, cleanup, renderHook, waitFor } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import type { ReactNode } from "react";
import type { Topic } from "@/features/notes/types/model";
import { useChapterTopics } from "./use-chapter-topics";

afterEach(cleanup);
function wrapper() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: 0 } },
  });
  return ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={client}>{children}</QueryClientProvider>
  );
}

it("does not load topics until a chapter is selected", () => {
  const load = vi.fn();
  const hook = renderHook(() => useChapterTopics("", load), {
    wrapper: wrapper(),
  });
  expect(load).not.toHaveBeenCalled();
  expect(hook.result.current.loading).toBe(false);
  expect(hook.result.current.topics).toEqual([]);
});

it("does not replace the new chapter with a late response for the previous one", async () => {
  let resolveOld!: (topics: Topic[]) => void;
  const oldTopics = [{ id: "old" }] as Topic[];
  const newTopics = [{ id: "new" }] as Topic[];
  const load = vi.fn((id: string) =>
    id === "old"
      ? new Promise<Topic[]>((resolve) => {
          resolveOld = resolve;
        })
      : Promise.resolve(newTopics),
  );
  const hook = renderHook(({ id }) => useChapterTopics(id, load), {
    initialProps: { id: "old" },
    wrapper: wrapper(),
  });
  hook.rerender({ id: "new" });
  await waitFor(() => expect(hook.result.current.topics).toEqual(newTopics));
  await act(async () => resolveOld(oldTopics));
  expect(hook.result.current.topics).toEqual(newTopics);
});

it("treats a null response as an error and supports retry", async () => {
  const load = vi.fn().mockResolvedValueOnce(null).mockResolvedValueOnce([]);
  const hook = renderHook(() => useChapterTopics("chapter", load), {
    wrapper: wrapper(),
  });
  await waitFor(() => expect(hook.result.current.failed).toBe(true));
  act(() => hook.result.current.retry());
  await waitFor(() => expect(hook.result.current.failed).toBe(false));
  expect(load).toHaveBeenCalledTimes(2);
});
