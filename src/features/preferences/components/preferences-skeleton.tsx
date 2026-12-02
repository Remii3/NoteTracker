import { Skeleton } from "@/components/ui/skeleton";
import { Button } from "@/components/ui/button";
import { PreferenceSection } from "./preference-section";
import { preferenceSections } from "./preference-sections";
export function PreferencesSkeleton() {
  return (
    <div
      role="status"
      aria-busy="true"
      aria-label="Ładowanie preferencji"
      className="min-w-0 space-y-5"
    >
      <PreferenceSection {...preferenceSections.goal}>
        <div className="flex items-center gap-3">
          <Skeleton className="size-4" />
          <span className="text-sm font-medium">Włącz cel tygodniowy</span>
        </div>
        <p className="mt-5 text-sm font-medium">Liczba tematów na tydzień</p>
        <Skeleton className="mt-2 h-9 w-full max-w-xs" />
      </PreferenceSection>
      <PreferenceSection {...preferenceSections.fsrs}>
        <div className="flex items-center gap-2 text-sm font-medium">
          Docelowa retencja:
          <Skeleton className="h-5 w-10" />
        </div>
        <Skeleton className="mt-3 h-5 w-full max-w-xs" />
        <Skeleton className="mt-4 h-5 w-48" />
        <Button type="button" variant="outline" disabled className="mt-3">
          Spersonalizuj harmonogram
        </Button>
      </PreferenceSection>
      <Button type="button" disabled>
        Zapisz preferencje
      </Button>
    </div>
  );
}
