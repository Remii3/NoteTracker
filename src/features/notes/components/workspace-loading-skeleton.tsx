import {
  workspaceLoadingPageClass,
  workspaceContentClass,
} from "@/features/notes/components/workspace-page-styles";
import { ChapterOverviewSkeleton } from "./chapter-overview";
import { cn } from "cn";
import {
  sidebarRowClassName,
  sidebarChaptersHeaderRowClassName,
  sidebarDragHandleClassName,
  sidebarRowActionClassName,
} from "./sidebar-row-styles";
import type { ReactNode } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Link } from "react-router";
import { modulePath } from "@/features/navigation/paths";
import {
  ArrowUpDown,
  BarChart3,
  CalendarClock,
  Images,
  Layers3,
  LibraryBig,
  MoreHorizontal,
  Plus,
  Search,
  Target,
  GraduationCap,
  Clock3,
  Play,
  BookOpenCheck,
  Sparkles,
} from "lucide-react";

const pageClass = workspaceLoadingPageClass;

function HeadingSkeleton({ eyebrow = true }: { eyebrow?: boolean }) {
  return (
    <div>
      {eyebrow && <Skeleton className="mb-2 h-5 w-28" />}
      <Skeleton className="h-9 w-72 max-w-full" />
      <Skeleton className="mt-2 h-6 w-96 max-w-full" />
    </div>
  );
}
function ProgressSkeleton() {
  return (
    <div className="flex items-center justify-between gap-4">
      <Skeleton className="h-4 w-36" />
      <Skeleton className="h-4 w-9" />
    </div>
  );
}
export function ModuleCardsSkeleton() {
  return (
    <>
      {Array.from({ length: 6 }, (_, index) => (
        <div
          key={index}
          className="rounded-xl border bg-background p-5"
          aria-hidden="true"
        >
          <Skeleton className="size-5 rounded-md" />
          <Skeleton className="mt-4 h-6 w-3/4" />
          <Skeleton className="mt-1 h-5 w-24" />
          <div className="mt-4 space-y-2">
            <ProgressSkeleton />
            <Skeleton className="h-2 w-full" />
          </div>
          <div className="mt-4 flex gap-1 border-t pt-3">
            {Array.from({ length: 5 }, (_, action) => (
              <Skeleton key={action} className="size-8" />
            ))}
          </div>
        </div>
      ))}
    </>
  );
}
function ChapterCardsSkeleton() {
  return (
    <div className="mt-4 grid gap-4 md:grid-cols-2">
      {Array.from({ length: 4 }, (_, index) => (
        <div key={index} className="rounded-xl border bg-background p-5">
          <div className="mb-5 flex justify-between gap-4">
            <div className="min-w-0 flex-1">
              <Skeleton className="h-6 w-2/3" />
              <Skeleton className="mt-1 h-5 w-24" />
            </div>
            <Skeleton className="h-5 w-9" />
          </div>
          <Skeleton className="h-2 w-full" />
          <div className="mt-4 flex items-center justify-between gap-3">
            <Skeleton className="h-4 w-28" />
            <Skeleton className="h-8 w-32" />
          </div>
        </div>
      ))}
    </div>
  );
}
function ChaptersSkeleton() {
  return (
    <>
      <HeadingSkeleton eyebrow={false} />
      <section className="mt-6 rounded-xl border bg-muted/20 p-5">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
          <div className="min-w-0 flex-1">
            <div className="flex items-center justify-between gap-4">
              <div>
                <Skeleton className="h-6 w-32" />
                <Skeleton className="mt-1 h-5 w-48 max-w-full" />
              </div>
              <Skeleton className="h-7 w-12" />
            </div>
            <Skeleton className="mt-3 h-2 w-full" />
          </div>
          <Skeleton className="h-9 w-44 shrink-0" />
        </div>
      </section>
      <div className="mt-6 flex flex-wrap gap-2">
        {[0, 1, 2, 3].map((index) => (
          <Skeleton key={index} className="h-9 w-28" />
        ))}
      </div>
      <Skeleton className="mt-8 h-7 w-32" />
      <ChapterCardsSkeleton />
    </>
  );
}
export function TopicLoadingSkeleton({
  moduleName,
  chapterTitle,
}: {
  moduleName?: string;
  chapterTitle?: string;
}) {
  return (
    <main
      className={pageClass}
      role="status"
      aria-busy="true"
      aria-label="Ładowanie rozdziału"
    >
      <div className={`${workspaceContentClass} space-y-8`} aria-hidden="true">
        <div className="flex items-start justify-between gap-4">
          <div className="min-w-0 flex-1">
            {chapterTitle ? (
              <p className="mb-2 text-sm font-medium text-primary/90">
                {moduleName} <span>/</span> {chapterTitle}
              </p>
            ) : (
              <Skeleton className="mb-2 h-5 w-52" />
            )}
            <Skeleton className="h-9 w-80 max-w-full" />
          </div>
          <div className="flex items-center gap-2">
            <Skeleton className="size-4 rounded-sm" />
            <Skeleton className="h-5 w-20" />
          </div>
        </div>
        <section>
          <div className="mb-4 flex items-center gap-3">
            <Skeleton className="h-6 w-16" />
            <Skeleton className="h-5 w-16 rounded-full" />
          </div>
          <NoteTextSkeleton />
        </section>
        <section className="space-y-4">
          <Skeleton className="h-6 w-24" />
          <Skeleton className="h-5 w-64 max-w-full" />
        </section>
        <section className="space-y-4">
          <Skeleton className="h-6 w-36" />
          <Skeleton className="h-20 w-full rounded-xl" />
        </section>
      </div>
    </main>
  );
}
export function NoteTextSkeleton() {
  return (
    <div className="min-h-40 space-y-6" aria-hidden="true">
      {[0, 1].map((paragraph) => (
        <div key={paragraph} className="space-y-3">
          <Skeleton className="h-5 w-full" />
          <Skeleton className="h-5 w-11/12" />
          <Skeleton className={paragraph ? "h-5 w-2/3" : "h-5 w-4/5"} />
        </div>
      ))}
    </div>
  );
}
export function TodayLoadingSkeleton({
  heading = "Czas na naukę",
}: { heading?: string } = {}) {
  return (
    <main
      className="min-h-0 flex-1 overflow-hidden bg-muted/25 p-4 sm:p-7 lg:p-9"
      role="status"
      aria-busy="true"
      aria-label="Ładowanie planu dnia"
    >
      <div className="mx-auto max-w-6xl space-y-6">
        <div className="flex flex-col justify-between gap-5 sm:flex-row sm:items-center">
          <div>
            <Skeleton className="h-5 w-40" />
            <h1 className="mt-1 text-3xl font-semibold tracking-tight sm:text-4xl">
              {heading}
            </h1>
            <Skeleton className="mt-3 h-6 w-48" />
            <p className="mt-2 text-muted-foreground">
              Najważniejsze rzeczy na dziś — bez przekopywania się przez
              statystyki.
            </p>
          </div>
          <Button size="lg" disabled className="h-12 px-5 shadow-sm">
            <Play className="fill-current" />
            Rozpocznij 10-minutową sesję
          </Button>
        </div>
        <div className="grid gap-4 lg:grid-cols-3">
          {[
            { title: "Cel tygodniowy", Icon: Target },
            { title: "Najbliższy egzamin", Icon: GraduationCap },
            { title: "Ostatnia sesja", Icon: Clock3 },
          ].map(({ title, Icon }) => (
            <div key={title} className="rounded-xl border bg-card p-6">
              <div className="flex items-center justify-between">
                <h2 className="font-semibold">{title}</h2>
                <Icon
                  className="size-5 text-muted-foreground"
                  aria-hidden="true"
                />
              </div>
              <Skeleton className="mt-4 h-9 w-16" />
              <Skeleton className="mt-2 h-4 w-40" />
            </div>
          ))}
        </div>
        <div className="grid gap-6 lg:grid-cols-[minmax(0,1.35fr)_minmax(19rem,.65fr)]">
          {[
            { title: "Pytania na dziś", Icon: BookOpenCheck },
            { title: "Warto kontynuować", Icon: Sparkles },
          ].map(({ title, Icon }) => (
            <div
              key={title}
              className="overflow-hidden rounded-xl border bg-card"
            >
              <div className="flex items-center gap-3 p-6">
                <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-primary/10 text-primary">
                  <Icon className="size-5" />
                </span>
                <div className="flex-1">
                  <h2 className="text-lg font-semibold">{title}</h2>
                  <Skeleton className="mt-1 h-4 w-28" />
                </div>
              </div>
              <ListRowsSkeleton />
            </div>
          ))}
        </div>
      </div>
    </main>
  );
}
function ListRowsSkeleton() {
  return (
    <div>
      {[0, 1, 2].map((index) => (
        <div key={index} className="flex items-center gap-3 border-t px-5 py-4">
          <div className="min-w-0 flex-1">
            <Skeleton className="h-5 w-4/5" />
            <Skeleton className="mt-1 h-4 w-1/2" />
          </div>
          <Skeleton className="size-8 shrink-0" />
        </div>
      ))}
    </div>
  );
}
export function StatisticsSkeleton() {
  return (
    <div className="mt-8 space-y-6">
      <div className="rounded-xl border p-6">
        <Skeleton className="h-6 w-40" />
        <div className="mt-6 grid items-center gap-6 sm:grid-cols-[10rem_1fr]">
          <Skeleton className="mx-auto size-40 rounded-full" />
          <div className="grid grid-cols-2 gap-3">
            <Skeleton className="h-24" />
            <Skeleton className="h-24" />
          </div>
        </div>
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <Skeleton className="h-80 rounded-xl" />
        <Skeleton className="h-80 rounded-xl" />
      </div>
      <div className="rounded-xl border p-6">
        <Skeleton className="h-6 w-40" />
        <div className="mt-6 flex h-48 items-end gap-3 border-b">
          {[40, 65, 50, 85, 60, 95, 75].map((height, index) => (
            <Skeleton
              key={index}
              className="min-w-0 flex-1 rounded-b-none"
              style={{ height: `${height}%` }}
            />
          ))}
        </div>
      </div>
    </div>
  );
}
export function CalendarSkeleton() {
  return (
    <div className="mt-6 rounded-xl border p-4 sm:p-6">
      <div className="mb-6 flex items-center justify-between">
        <Skeleton className="h-7 w-40" />
        <div className="flex gap-2">
          <Skeleton className="size-8" />
          <Skeleton className="size-8" />
        </div>
      </div>
      <div className="grid grid-cols-7 gap-px overflow-hidden rounded-md border bg-border">
        {Array.from({ length: 42 }, (_, index) => (
          <div key={index} className="min-h-16 bg-background p-2 sm:min-h-24">
            <Skeleton className="size-4" />
            {index % 3 === 0 && <Skeleton className="mt-5 h-3 w-full" />}
          </div>
        ))}
      </div>
    </div>
  );
}

export function TrashItemsSkeleton() {
  return (
    <div className="mt-8 space-y-4">
      {[0, 1, 2].map((index) => (
        <div key={index} className="rounded-xl border p-5">
          <div className="flex justify-between gap-4">
            <div className="min-w-0 flex-1">
              <Skeleton className="h-4 w-16" />
              <Skeleton className="mt-1 h-6 w-48 max-w-full" />
              <Skeleton className="mt-1 h-5 w-64 max-w-full" />
            </div>
            <Skeleton className="h-8 w-24" />
            <Skeleton className="size-8" />
          </div>
          <div className="mt-4 rounded-lg border p-3">
            <Skeleton className="h-5 w-3/4" />
          </div>
        </div>
      ))}
    </div>
  );
}

export function WorkspaceLoadingSkeleton({
  pathname,
  moduleName,
}: {
  pathname?: string;
  moduleName?: string;
}) {
  const segments = pathname?.split("/").filter(Boolean) ?? [];
  const scope = segments[0] ?? "";
  const view = scope === "m" ? (segments[2] ?? "") : "";
  if (pathname === "/") return <TodayLoadingSkeleton />;
  if (scope === "c" || (view === "chapters" && !segments[4]))
    return <ChapterOverviewSkeleton />;
  if (view === "chapters" || scope === "t")
    return <TopicLoadingSkeleton moduleName={moduleName} />;
  const variant = [
    "modules",
    "calendar",
    "statistics",
    "trash",
    "welcome",
    "settings",
  ].includes(scope)
    ? scope
    : scope === "s"
      ? "study"
      : view || "chapters";
  let content: ReactNode;
  if (variant === "settings")
    content = (
      <>
        <div className="flex items-center gap-3">
          <Skeleton className="size-11 rounded-full" />
          <div>
            <Skeleton className="h-8 w-40" />
            <Skeleton className="mt-2 h-5 w-56" />
          </div>
        </div>
        <div className="mt-8 flex gap-2 rounded-lg bg-muted p-1">
          {[0, 1].map((index) => (
            <Skeleton key={index} className="h-9 min-w-0 flex-1" />
          ))}
        </div>
        <div className="mt-6 space-y-6">
          {[0, 1].map((index) => (
            <div key={index} className="space-y-4 rounded-xl border p-6">
              <Skeleton className="h-6 w-24" />
              <Skeleton className="h-4 w-3/4" />
              <Skeleton className="h-9 w-full" />
              <Skeleton className="h-9 w-28" />
            </div>
          ))}
        </div>
      </>
    );
  else if (variant === "chapters") content = <ChaptersSkeleton />;
  else if (variant === "modules")
    content = (
      <>
        <HeadingSkeleton />
        <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <ModuleCardsSkeleton />
        </div>
      </>
    );
  else if (variant === "calendar")
    content = (
      <>
        <HeadingSkeleton eyebrow={false} />
        <CalendarSkeleton />
      </>
    );
  else if (variant === "statistics")
    content = (
      <>
        <HeadingSkeleton />
        <StatisticsSkeleton />
      </>
    );
  else if (variant === "trash")
    content = (
      <>
        <HeadingSkeleton />
        <TrashItemsSkeleton />
      </>
    );
  else if (variant === "questions" || variant === "study")
    content = (
      <>
        <HeadingSkeleton />
        <div className="mt-6 flex gap-3">
          <Skeleton className="h-9 min-w-0 flex-1" />
          <Skeleton className="h-9 w-32" />
        </div>
        <div className="mt-6 overflow-hidden rounded-xl border">
          <ListRowsSkeleton />
          <ListRowsSkeleton />
        </div>
      </>
    );
  else if (variant === "gallery")
    content = (
      <>
        <HeadingSkeleton />
        <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {[0, 1, 2, 3, 4, 5].map((index) => (
            <div key={index} className="overflow-hidden rounded-xl border">
              <Skeleton className="aspect-4/3 w-full rounded-none" />
              <div className="space-y-2 p-4">
                <Skeleton className="h-5 w-3/4" />
                <Skeleton className="h-4 w-1/2" />
              </div>
            </div>
          ))}
        </div>
      </>
    );
  else
    content = (
      <>
        <HeadingSkeleton />
        <div className="mt-4 grid gap-4 md:grid-cols-2">
          {[0, 1, 2, 3].map((index) => (
            <div key={index} className="space-y-4 rounded-xl border p-5">
              <Skeleton className="h-6 w-3/4" />
              <Skeleton className="h-5 w-1/2" />
              <Skeleton className="h-2 w-full" />
              <Skeleton className="h-8 w-24" />
            </div>
          ))}
        </div>
      </>
    );
  return (
    <main
      className={
        variant === "calendar"
          ? "min-h-0 flex-1 overflow-hidden p-4 sm:p-6 lg:p-8"
          : pageClass
      }
      role="status"
      aria-busy="true"
      aria-label={
        variant === "chapters"
          ? "Ładowanie modułu"
          : ((
              {
                settings: "Ładowanie ustawień",
                modules: "Ładowanie modułów",
                calendar: "Ładowanie kalendarza",
                statistics: "Ładowanie statystyk",
                trash: "Ładowanie kosza",
                questions: "Ładowanie pytań",
                study: "Ładowanie sesji nauki",
                gallery: "Ładowanie galerii",
                exams: "Ładowanie egzaminów",
                welcome: "Ładowanie wprowadzenia",
              } as Record<string, string>
            )[variant] ?? "Ładowanie widoku")
      }
    >
      <div
        className={
          variant === "modules" || variant === "trash"
            ? undefined
            : workspaceContentClass
        }
        aria-hidden="true"
      >
        {content}
      </div>
    </main>
  );
}

export function SidebarTopicsSkeleton({
  count = 3,
  showDragHandle = true,
  showActions = true,
}: {
  count?: number;
  showDragHandle?: boolean;
  showActions?: boolean;
}) {
  return (
    <div className="flex min-w-0 flex-col gap-1" aria-hidden="true">
      {Array.from({ length: Math.max(0, count) }, (_, index) => (
        <div key={index} className={sidebarRowClassName}>
          {showDragHandle && (
            <div className={sidebarDragHandleClassName}>
              <Skeleton className="size-4" />
            </div>
          )}
          <Skeleton className="size-4 shrink-0 rounded-[4px]" />
          <div className="flex h-8 min-w-0 flex-1 -translate-x-px items-center">
            <Skeleton className={index % 2 ? "h-3.5 w-2/3" : "h-3.5 w-4/5"} />
          </div>
          {showActions && (
            <div
              className={cn(
                "grid shrink-0 place-items-center",
                sidebarRowActionClassName,
              )}
            >
              <Skeleton className="h-1 w-4 rounded-sm" />
            </div>
          )}
        </div>
      ))}
    </div>
  );
}
export function SidebarChapterRowsSkeleton({
  showDragHandle = true,
  showActions = true,
}: {
  showDragHandle?: boolean;
  showActions?: boolean;
}) {
  return (
    <div className="space-y-1" aria-hidden="true">
      {[0, 1, 2, 3].map((index) => (
        <div key={index} className={sidebarRowClassName}>
          {showDragHandle && (
            <div className={sidebarDragHandleClassName}>
              <Skeleton className="size-4" />
            </div>
          )}
          <Skeleton className="size-4 shrink-0 rounded-[4px]" />
          <div className="flex h-8 min-w-0 flex-1 items-center">
            <Skeleton className={index % 2 ? "h-3.5 w-2/3" : "h-3.5 w-4/5"} />
          </div>
          <Skeleton className="h-3 w-6 shrink-0" />
          {showActions && (
            <div
              className={cn(
                "grid shrink-0 place-items-center",
                sidebarRowActionClassName,
              )}
            >
              <Skeleton className="h-1 w-4 rounded-sm" />
            </div>
          )}
          <div
            className={cn(
              "grid shrink-0 place-items-center",
              sidebarRowActionClassName,
            )}
          >
            <Skeleton className="size-3" />
          </div>
        </div>
      ))}
    </div>
  );
}

export function ModuleSidebarSkeleton({
  moduleId,
}: { moduleId?: string } = {}) {
  return (
    <div
      role="status"
      aria-label="Ładowanie nawigacji modułu"
      aria-busy="true"
      className="flex min-h-0 flex-1 flex-col overflow-hidden"
    >
      <div className="flex h-10 shrink-0 items-center gap-1 border-b px-2">
        <span className="mr-auto text-xs font-medium text-sidebar-foreground/70">
          Widoki
        </span>
        {[
          { path: "", label: "Moduł", Icon: LibraryBig },
          { path: "statistics", label: "Statystyki", Icon: BarChart3 },
          { path: "exams", label: "Plany egzaminów", Icon: CalendarClock },
          { path: "gallery", label: "Galeria", Icon: Images },
          { path: "questions", label: "Baza pytań", Icon: Layers3 },
        ].map(({ path, label, Icon }) => (
          <Button
            key={path}
            variant="ghost"
            size="icon-sm"
            className="size-10 shrink-0 md:size-8"
            aria-label={label}
            disabled={!moduleId}
            nativeButton={!moduleId}
            render={
              moduleId ? <Link to={modulePath(moduleId, path)} /> : undefined
            }
          >
            <Icon />
          </Button>
        ))}
      </div>
      <div className="shrink-0 space-y-2 border-b p-2">
        <div className={sidebarChaptersHeaderRowClassName}>
          <span className="mr-auto text-xs font-medium text-sidebar-foreground/70">
            Rozdziały
          </span>
          <Button
            variant="ghost"
            size="icon-sm"
            disabled
            aria-label="Dodaj rozdział"
          >
            <Plus />
          </Button>
          <Button
            variant="ghost"
            size="icon-sm"
            disabled
            aria-label="Opcje rozdziałów"
          >
            <MoreHorizontal />
          </Button>
        </div>
        <div className="flex gap-2">
          <div className="relative min-w-0 flex-1">
            <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              disabled
              className="pl-8"
              placeholder="Szukaj rozdziałów i tematów"
              aria-label="Szukaj rozdziałów i tematów"
            />
          </div>
          <Button
            variant="outline"
            size="icon"
            disabled
            aria-label="Sortowanie rozdziałów"
          >
            <ArrowUpDown />
          </Button>
        </div>
      </div>
      <div className="min-h-0 flex-1 overflow-hidden p-2" aria-hidden="true">
        <SidebarChapterRowsSkeleton />
      </div>
    </div>
  );
}
