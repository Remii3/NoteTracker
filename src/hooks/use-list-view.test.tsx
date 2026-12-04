// @vitest-environment jsdom
import { act, cleanup, renderHook } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, expect, it, vi } from "vitest";
import type { ReactNode, UIEvent } from "react";
import { useListView } from "./use-list-view";

afterEach(cleanup);

it("restores filters and scroll on remount and resets scroll when filters change", () => {
  const client = new QueryClient();
  const element = document.createElement("main");
  element.scrollTo = vi.fn();
  const root = { current: element };
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={client}>{children}</QueryClientProvider>
  );
  const mount = () =>
    renderHook(() => useListView("modules:user", { search: "" }, root), {
      wrapper,
    });
  const first = mount();
  act(() => first.result.current.setFilters({ search: "Biologia" }));
  element.scrollTop = 500;
  act(() =>
    first.result.current.onScroll({
      currentTarget: element,
    } as UIEvent<HTMLElement>),
  );
  first.unmount();
  const second = mount();
  expect(second.result.current.filters.search).toBe("Biologia");
  expect(element.scrollTo).toHaveBeenLastCalledWith({
    top: 500,
    behavior: "instant",
  });
  act(() => second.result.current.setFilters({ search: "Chemia" }));
  expect(element.scrollTo).toHaveBeenLastCalledWith({
    top: 0,
    behavior: "instant",
  });
  second.unmount();
  client.clear();
});
