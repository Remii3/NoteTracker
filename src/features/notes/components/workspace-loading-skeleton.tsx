import { Skeleton } from "@/components/ui/skeleton";

export function WorkspaceLoadingSkeleton() {
  return (
    <main
      className="min-h-0 flex-1 overflow-hidden px-5 py-8 sm:px-8 lg:px-12 lg:py-12"
      role="status"
      aria-busy="true"
      aria-label="Ładowanie modułu"
    >
      <div className="mx-auto max-w-6xl space-y-8" aria-hidden="true">
        <div className="space-y-3">
          <Skeleton className="h-4 w-28" />
          <Skeleton className="h-9 w-64 max-w-full" />
          <Skeleton className="h-4 w-80 max-w-full" />
        </div>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 3 }, (_, index) => (
            <div key={index} className="rounded-xl border p-5">
              <Skeleton className="size-9 rounded-lg" />
              <Skeleton className="mt-5 h-4 w-2/3" />
              <Skeleton className="mt-2 h-7 w-1/3" />
            </div>
          ))}
        </div>
        <div className="rounded-xl border p-6">
          <Skeleton className="h-5 w-40" />
          <div className="mt-5 space-y-3">
            <Skeleton className="h-14 w-full" />
            <Skeleton className="h-14 w-full" />
            <Skeleton className="h-14 w-4/5" />
          </div>
        </div>
      </div>
    </main>
  );
}

export function WorkspaceActionsSkeleton() {
  return (
    <div
      role="status"
      aria-label="Ładowanie działań"
      aria-busy="true"
      className="flex items-center gap-2"
    >
      <Skeleton className="h-8 w-20" />
      <Skeleton className="h-8 w-24" />
    </div>
  );
}

export function ModuleSidebarSkeleton() {
  return (
    <div
      role="status"
      aria-label="Ładowanie nawigacji modułu"
      aria-busy="true"
      className="space-y-4 p-3"
    >
      <div className="flex gap-2" aria-hidden="true">
        {Array.from({ length: 5 }, (_, index) => (
          <Skeleton key={index} className="size-8" />
        ))}
      </div>
      <Skeleton className="h-9 w-full" />
      {Array.from({ length: 6 }, (_, index) => (
        <Skeleton key={index} className="h-6 w-full" />
      ))}
    </div>
  );
}
