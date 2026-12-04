import { useEffect, useLayoutEffect, useRef, useState, useMemo } from "react";
import { defaultRangeExtractor, useVirtualizer } from "@tanstack/react-virtual";
import { DragOverlay, useDndContext, useDndMonitor } from "@dnd-kit/core";
import {
  SortableContext,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { CheckCircle2, Circle, GripVertical } from "lucide-react";
import { SidebarMenu } from "@/components/ui/sidebar";
import { SidebarTopicsSkeleton } from "./workspace-loading-skeleton";
import {
  SidebarChapterHeader,
  SidebarTopicRow,
  type SidebarChapterProps,
} from "./sidebar-chapter";
import type { Chapter } from "../types/model";
import { buildSidebarRows } from "../lib/sidebar-tree";

type Props = Omit<
  SidebarChapterProps,
  "chapter" | "completeChapter" | "expanded" | "pinned"
> & {
  visibleChapters: Chapter[];
  expandedChapters: Set<string>;
  scrollElement: HTMLElement | null;
  pinnedChapterId?: string;
};

const focusable =
  'button:not([disabled]), a[href], input:not([disabled]):not([type="hidden"]):not([tabindex="-1"]):not([aria-hidden="true"]), [tabindex]:not([tabindex="-1"])';

export function VirtualSidebarTree(props: Props) {
  const {
    visibleChapters,
    expandedChapters,
    search,
    scrollElement,
    chapterId,
    topicId,
    isEditing,
    sortMode,
  } = props;
  const rows = useMemo(
    () => buildSidebarRows(visibleChapters, expandedChapters, search),
    [visibleChapters, expandedChapters, search],
  );
  const listRef = useRef<HTMLUListElement>(null);
  const [scrollMargin, setScrollMargin] = useState(0);
  const [focusedKey, setFocusedKey] = useState<string | null>(null);
  const focusedNode = useRef<HTMLElement | null>(null);
  const focusedChapter = useRef<string | null>(null);
  const [pendingFocus, setPendingFocus] = useState<{
    key: string;
    last: boolean;
  } | null>(null);
  const [overlay, setOverlay] = useState<{
    title: string;
    completed: boolean;
    width: number;
  } | null>(null);
  const { active } = useDndContext();
  const enabled = rows.length > 40;
  // Read the live virtualizer on every render; React Compiler must not memoize it.
  // eslint-disable-next-line react-hooks/incompatible-library
  const virtualizer = useVirtualizer({
    count: rows.length,
    getScrollElement: () => scrollElement,
    getItemKey: (index) => rows[index].key,
    estimateSize: (index) =>
      rows[index].kind === "chapter" &&
      rows[index].key === props.pinnedChapterId
        ? 64
        : 40,
    overscan: 8,
    scrollMargin,
    enabled,
    rangeExtractor: (range) =>
      [
        ...new Set([
          ...defaultRangeExtractor(range),
          ...rows.flatMap((row, index) =>
            row.key === focusedKey ||
            row.key === pendingFocus?.key ||
            row.key === active?.id
              ? [index]
              : [],
          ),
        ]),
      ].sort((a, b) => a - b),
  });

  useDndMonitor({
    onDragStart: ({ active }) => {
      const row = rows.find((row) => row.key === active.id);
      if (!row) return;
      setOverlay({
        title: row.topic?.title ?? row.chapter.title,
        completed:
          row.topic?.completed ??
          (row.chapter.topicsCount > 0 &&
            row.chapter.completedTopicsCount === row.chapter.topicsCount),
        width: active.rect.current.initial?.width ?? 240,
      });
    },
    onDragEnd: () => setOverlay(null),
    onDragCancel: () => setOverlay(null),
  });

  useLayoutEffect(() => {
    const list = listRef.current;
    if (!list || !scrollElement) return;
    const measure = () =>
      setScrollMargin(
        list.getBoundingClientRect().top -
          scrollElement.getBoundingClientRect().top +
          scrollElement.scrollTop,
      );
    measure();
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(measure);
    observer.observe(scrollElement);
    if (list.parentElement) observer.observe(list.parentElement);
    return () => observer.disconnect();
  }, [scrollElement]);

  const revealedRoute = useRef("");
  useEffect(() => {
    if (search.trim() || !scrollElement || active) return;
    const route = `${chapterId}/${topicId}`;
    if (revealedRoute.current === route || !chapterId) return;
    const chapter = visibleChapters.find((item) => item.id === chapterId);
    if (!chapter) return;
    if (topicId && !expandedChapters.has(chapterId))
      props.onToggleExpanded(chapterId, true);
    const key = topicId || chapterId;
    const index = rows.findIndex((row) => row.key === key);
    if (index < 0) return;
    if (enabled) virtualizer.scrollToIndex(index, { align: "auto" });
    else
      listRef.current
        ?.querySelector<HTMLElement>(`[data-row-index="${index}"]`)
        ?.scrollIntoView?.({ block: "nearest" });
    revealedRoute.current = route;
  });

  useLayoutEffect(() => {
    if (
      focusedKey &&
      !rows.some((row) => row.key === focusedKey) &&
      focusedNode.current &&
      !focusedNode.current.isConnected &&
      document.activeElement === document.body
    ) {
      const parent = rows.find((row) => row.key === focusedChapter.current);
      if (parent) setPendingFocus({ key: parent.key, last: true });
      else setFocusedKey(null);
    }
    if (!pendingFocus) return;
    const index = rows.findIndex((row) => row.key === pendingFocus.key);
    if (index < 0) {
      setPendingFocus(null);
      return;
    }
    const controls = listRef.current
      ?.querySelector(`[data-row-index="${index}"]`)
      ?.querySelectorAll<HTMLElement>(focusable);
    const target = pendingFocus.last
      ? controls?.[controls.length - 1]
      : controls?.[0];
    if (!target) return;
    if (enabled) virtualizer.scrollToIndex(index, { align: "auto" });
    target.focus({ preventScroll: enabled });
    setPendingFocus(null);
  }, [focusedKey, rows, pendingFocus, enabled, virtualizer]);

  const rendered = enabled
    ? virtualizer.getVirtualItems()
    : rows.map((row, index) => ({ index, key: row.key, start: 0 }));
  return (
    <>
      <SortableContext
        items={rows
          .filter((row) => row.kind === "chapter" || row.kind === "topic")
          .map((row) => row.key)}
        strategy={verticalListSortingStrategy}
      >
        <SidebarMenu
          ref={listRef}
          aria-label="Rozdziały i tematy"
          className="relative gap-0"
          style={enabled ? { height: virtualizer.getTotalSize() } : undefined}
        >
          {rendered.map((item) => {
            const row = rows[item.index];
            const nested = row.kind !== "chapter";
            return (
              <li
                key={item.key}
                data-row-index={item.index}
                data-index={item.index}
                data-row-key={row.key}
                data-row-kind={row.kind}
                aria-posinset={item.index + 1}
                aria-setsize={rows.length}
                ref={enabled ? virtualizer.measureElement : undefined}
                style={
                  enabled
                    ? {
                        position: "absolute",
                        top: 0,
                        left: 0,
                        width: "100%",
                        transform: `translateY(${item.start - scrollMargin}px)`,
                      }
                    : undefined
                }
                className="group/menu-item relative"
                onFocusCapture={(event) => {
                  setFocusedKey(row.key);
                  focusedNode.current = event.target as HTMLElement;
                  focusedChapter.current = row.chapter.id;
                }}
                onKeyDown={(event) => {
                  if (
                    !enabled ||
                    active ||
                    event.key !== "Tab" ||
                    event.altKey ||
                    event.ctrlKey ||
                    event.metaKey
                  )
                    return;
                  const controls = [
                    ...event.currentTarget.querySelectorAll<HTMLElement>(
                      focusable,
                    ),
                  ];
                  const boundary = event.shiftKey
                    ? controls[0]
                    : controls[controls.length - 1];
                  if (event.target !== boundary) return;
                  const direction = event.shiftKey ? -1 : 1;
                  let index = item.index + direction;
                  while (
                    rows[index] &&
                    !["chapter", "topic"].includes(rows[index].kind)
                  )
                    index += direction;
                  if (!rows[index]) return;
                  event.preventDefault();
                  setPendingFocus({
                    key: rows[index].key,
                    last: event.shiftKey,
                  });
                }}
              >
                <div
                  className={
                    nested
                      ? `border-l border-sidebar-border pb-1 pl-4 ${isEditing && sortMode === "manual" && !search.trim() && row.chapter.id !== props.pinnedChapterId ? "ml-[3.75rem] md:ml-5" : "ml-4"}`
                      : "pb-1"
                  }
                >
                  {row.kind === "chapter" ? (
                    <SidebarChapterHeader
                      {...props}
                      chapter={row.chapter}
                      completeChapter={props.allChapters.find(
                        (chapter) => chapter.id === row.chapter.id,
                      )}
                      expanded={expandedChapters.has(row.chapter.id)}
                      pinned={row.chapter.id === props.pinnedChapterId}
                    />
                  ) : row.kind === "topic" && row.topic ? (
                    <SidebarTopicRow
                      {...props}
                      chapter={row.chapter}
                      child={row.topic}
                    />
                  ) : row.kind === "loading" ? (
                    <div
                      role="status"
                      aria-label="Pobieranie tematów"
                      aria-busy="true"
                    >
                      <SidebarTopicsSkeleton
                        count={1}
                        showDragHandle={isEditing && !search.trim()}
                        showActions={isEditing}
                      />
                    </div>
                  ) : row.kind === "error" ? (
                    <p
                      role="alert"
                      className="px-2 py-2 text-xs text-destructive"
                    >
                      Nie udało się pobrać tematów.
                    </p>
                  ) : (
                    <p className="px-2 py-2 text-xs text-muted-foreground">
                      {search.trim()
                        ? "Brak pasujących tematów."
                        : "Brak tematów w tym rozdziale."}
                    </p>
                  )}
                </div>
              </li>
            );
          })}
        </SidebarMenu>
      </SortableContext>
      <DragOverlay adjustScale={false} dropAnimation={null}>
        {overlay && (
          <div
            style={{ width: overlay.width }}
            className="flex min-h-8 items-center gap-2 rounded-lg border border-sidebar-border bg-sidebar px-2 py-1 shadow-lg"
            aria-hidden="true"
          >
            <GripVertical className="size-4 shrink-0 text-muted-foreground" />
            {overlay.completed ? (
              <CheckCircle2 className="size-4 shrink-0 text-primary" />
            ) : (
              <Circle className="size-4 shrink-0 text-muted-foreground" />
            )}
            <span className="truncate text-sm">{overlay.title}</span>
          </div>
        )}
      </DragOverlay>
    </>
  );
}
