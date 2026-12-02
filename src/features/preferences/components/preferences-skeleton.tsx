import { Skeleton } from "@/components/ui/skeleton";
export function PreferencesSkeleton() {
  return (
    <div
      role="status"
      aria-busy="true"
      aria-label="Ładowanie preferencji"
      className="min-w-0 space-y-5"
    >
      {Array.from({ length: 2 }, (_, index) => (
        <div
          key={index}
          aria-hidden="true"
          className="min-w-0 rounded-xl border p-5 sm:p-6"
        >
          <div className="mb-5 flex gap-3">
            <Skeleton className="size-9 shrink-0" />
            <div className="min-w-0 flex-1">
              <Skeleton className="h-5 w-36 max-w-full" />
              <Skeleton className="mt-2 h-4 w-full" />
              <Skeleton className="mt-2 h-4 w-3/4" />
            </div>
          </div>
          <Skeleton className="h-5 w-40 max-w-full" />
          <Skeleton className="mt-5 h-5 w-48 max-w-full" />
          <Skeleton className="mt-2 h-9 w-full max-w-xs" />
        </div>
      ))}
      <Skeleton aria-hidden="true" className="h-9 w-36" />
    </div>
  );
}
