import { useLayoutEffect, useRef, useState } from "react";
import { defaultRangeExtractor, useVirtualizer } from "@tanstack/react-virtual";
import { ArrowRight, CheckCircle2, Circle } from "lucide-react";
import { Link } from "react-router";
import { topicPath } from "@/features/navigation/paths";
import type { Topic } from "../types/model";

// Small chapters retain the ordinary list, including native browser find.
const VIRTUALIZE_AFTER = 40;

export function ChapterTopicsList({
  topics,
  scrollElement,
}: {
  topics: Topic[];
  scrollElement: HTMLElement | null;
}) {
  const listRef = useRef<HTMLOListElement>(null);
  const [scrollMargin, setScrollMargin] = useState(0);
  const [focusedIndex, setFocusedIndex] = useState<number | null>(null);
  const [pendingFocus, setPendingFocus] = useState<number | null>(null);
  const enabled = topics.length > VIRTUALIZE_AFTER;
  // This component deliberately reads the live virtualizer on every render.
  // eslint-disable-next-line react-hooks/incompatible-library
  const virtualizer = useVirtualizer({
    count: topics.length,
    getScrollElement: () => scrollElement,
    estimateSize: () => 57,
    getItemKey: (index) => topics[index].id,
    overscan: 6,
    scrollMargin,
    enabled,
    rangeExtractor: (range) =>
      [
        ...new Set([
          ...defaultRangeExtractor(range),
          ...(focusedIndex === null ? [] : [focusedIndex]),
          ...(pendingFocus === null ? [] : [pendingFocus]),
        ]),
      ]
        .filter((index) => index < topics.length)
        .sort((a, b) => a - b),
  });

  useLayoutEffect(() => {
    if (!enabled) return;
    const list = listRef.current;
    const scroll = scrollElement;
    if (!list || !scroll) return;
    const measure = () =>
      setScrollMargin(
        list.getBoundingClientRect().top -
          scroll.getBoundingClientRect().top +
          scroll.scrollTop,
      );
    measure();
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(measure);
    observer.observe(scroll);
    // Description/editor changes can move the list without resizing the viewport.
    if (list.parentElement) observer.observe(list.parentElement);
    return () => observer.disconnect();
  }, [enabled, scrollElement]);

  useLayoutEffect(() => {
    if (pendingFocus === null) return;
    const link = listRef.current?.querySelector<HTMLAnchorElement>(
      `[data-topic-index="${pendingFocus}"]`,
    );
    if (!link) return;
    virtualizer.scrollToIndex(pendingFocus, { align: "auto" });
    link.focus({ preventScroll: true });
    setPendingFocus(null);
  }, [pendingFocus, virtualizer]);

  const rows = enabled
    ? virtualizer.getVirtualItems()
    : topics.map((topic, index) => ({ index, key: topic.id, start: 0 }));

  return (
    <ol
      ref={listRef}
      aria-label="Tematy rozdziału"
      className="relative mt-4 overflow-hidden rounded-xl border"
      style={enabled ? { height: virtualizer.getTotalSize() } : undefined}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget))
          setFocusedIndex(null);
      }}
    >
      {rows.map((row) => {
        const topic = topics[row.index];
        return (
          <li
            key={row.key}
            data-index={row.index}
            ref={enabled ? virtualizer.measureElement : undefined}
            aria-posinset={row.index + 1}
            aria-setsize={topics.length}
            className={row.index ? "border-t" : undefined}
            style={
              enabled
                ? {
                    position: "absolute",
                    top: 0,
                    left: 0,
                    width: "100%",
                    transform: `translateY(${row.start - scrollMargin}px)`,
                  }
                : undefined
            }
          >
            <Link
              to={topicPath(topic.id)}
              data-topic-index={row.index}
              onFocus={() => setFocusedIndex(row.index)}
              onKeyDown={(event) => {
                if (
                  !enabled ||
                  event.key !== "Tab" ||
                  event.altKey ||
                  event.ctrlKey ||
                  event.metaKey
                )
                  return;
                const next = row.index + (event.shiftKey ? -1 : 1);
                if (next < 0 || next >= topics.length) return;
                event.preventDefault();
                setPendingFocus(next);
              }}
              className="flex min-w-0 items-center gap-3 p-4 transition-colors hover:bg-muted/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
            >
              {topic.completed ? (
                <CheckCircle2
                  className="size-5 shrink-0 text-primary"
                  aria-label="Ukończony"
                />
              ) : (
                <Circle
                  className="size-5 shrink-0 text-muted-foreground"
                  aria-label="Nieukończony"
                />
              )}
              <span className="text-sm tabular-nums text-muted-foreground">
                {row.index + 1}.
              </span>
              <span className="min-w-0 flex-1 break-words font-medium">
                {topic.title}
              </span>
              <ArrowRight className="size-4 shrink-0 text-muted-foreground" />
            </Link>
          </li>
        );
      })}
    </ol>
  );
}
