import { useQueryClient } from "@tanstack/react-query";
import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type RefObject,
  type UIEvent,
} from "react";

type Snapshot<T> = { filters: T; scrollTop: number };

/** UI state only; the signed-in user's QueryClient owns its lifetime. */
export function useListView<T>(
  id: string,
  defaults: T,
  root: RefObject<HTMLElement | null>,
) {
  const client = useQueryClient();
  const [initial] = useState(
    () =>
      client.getQueryData<Snapshot<T>>(["list-view", id]) ?? {
        filters: defaults,
        scrollTop: 0,
      },
  );
  const [filters, setFilters] = useState(initial.filters);
  const scrollTop = useRef(initial.scrollTop);
  const filterId = JSON.stringify(filters);
  const previousFilterId = useRef(filterId);
  const restored = useRef(false);

  useLayoutEffect(() => {
    if (previousFilterId.current !== filterId) {
      scrollTop.current = 0;
      previousFilterId.current = filterId;
    }
    if (root.current)
      root.current.scrollTo({ top: scrollTop.current, behavior: "instant" });
    restored.current = true;
  }, [filterId, root]);

  useEffect(() => {
    client.setQueryData<Snapshot<T>>(["list-view", id], {
      filters,
      scrollTop: scrollTop.current,
    });
  }, [client, id, filters]);

  const onScroll = (event: UIEvent<HTMLElement>) => {
    if (!restored.current) return;
    scrollTop.current = event.currentTarget.scrollTop;
    client.setQueryData<Snapshot<T>>(["list-view", id], {
      filters,
      scrollTop: scrollTop.current,
    });
  };
  return {
    filters,
    setFilters,
    onScroll,
    initialScrollTop: initial.scrollTop,
    restoreScroll: () => {
      if (root.current)
        root.current.scrollTo({ top: scrollTop.current, behavior: "instant" });
    },
  };
}
