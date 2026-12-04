import type { Chapter, Topic } from "../types/model";

export type SidebarTreeRow = {
  key: string;
  chapter: Chapter;
  kind: "chapter" | "topic" | "loading" | "error" | "empty";
  topic?: Topic;
};

export function buildSidebarRows(
  chapters: Chapter[],
  expanded: Set<string>,
  search: string,
): SidebarTreeRow[] {
  const searching = Boolean(search.trim());
  return chapters.flatMap((chapter) => {
    const rows: SidebarTreeRow[] = [
      { key: chapter.id, kind: "chapter", chapter },
    ];
    if (!searching && !expanded.has(chapter.id)) return rows;
    if (
      !searching &&
      (chapter.topicsStatus === "loading" ||
        (chapter.topicsStatus === "idle" && chapter.topicsCount > 0))
    ) {
      for (let i = 0; i < chapter.topicsCount; i++)
        rows.push({
          key: `${chapter.id}:loading:${i}`,
          kind: "loading",
          chapter,
        });
    }
    rows.push(
      ...chapter.topics.map((topic) => ({
        key: topic.id,
        kind: "topic" as const,
        chapter,
        topic,
      })),
    );
    if (!searching && chapter.topicsStatus === "error")
      rows.push({ key: `${chapter.id}:error`, kind: "error", chapter });
    else if (
      !chapter.topics.length &&
      (searching ||
        chapter.topicsStatus === "loaded" ||
        chapter.topicsCount === 0)
    )
      rows.push({ key: `${chapter.id}:empty`, kind: "empty", chapter });
    return rows;
  });
}
