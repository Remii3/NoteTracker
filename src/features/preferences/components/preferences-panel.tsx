import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { Brain, Target } from "lucide-react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Slider } from "@/components/ui/slider";
import { toast } from "@/components/ui/toast-manager";
import { userKeys } from "@/lib/query-keys";
import { supabase } from "@/lib/supabase/client";
import {
  PreferencesRepository,
  type UserPreferences,
} from "../data/preferences-repository";
import { preferencesOptions } from "../data/preferences-query";
import { PreferencesSkeleton } from "./preferences-skeleton";

export type PreferencesDraftController = {
  dirty: boolean;
  busy: boolean;
  save: () => Promise<boolean>;
  discard: () => void;
};
type Props = {
  userId: string;
  onControllerChange?: (controller: PreferencesDraftController) => void;
};
export function PreferencesPanel({ userId, onControllerChange }: Props) {
  const repository = useMemo(
    () => new PreferencesRepository(supabase, userId),
    [userId],
  );
  const resource = useQuery(preferencesOptions(userId, repository));
  if (!resource.data) {
    if (resource.isError)
      return (
        <div role="alert" className="space-y-3 rounded-xl border p-5">
          <p>
            Nie udało się pobrać preferencji. Spróbuj ponownie przed ich zmianą.
          </p>
          <Button
            variant="outline"
            disabled={resource.isFetching}
            onClick={() => void resource.refetch()}
          >
            Spróbuj ponownie
          </Button>
        </div>
      );
    return <PreferencesSkeleton />;
  }
  return (
    <>
      {resource.isError && (
        <p role="alert" className="mb-4 text-sm text-destructive">
          Nie udało się odświeżyć preferencji. Wyświetlam ostatnio pobrane
          ustawienia.
        </p>
      )}
      <PreferencesEditor
        key={userId}
        userId={userId}
        initial={resource.data}
        repository={repository}
        onControllerChange={onControllerChange}
      />
    </>
  );
}

function PreferencesEditor({
  userId,
  initial,
  repository,
  onControllerChange,
}: Props & {
  initial: UserPreferences;
  repository: PreferencesRepository;
}) {
  const client = useQueryClient();
  const [draft, setDraft] = useState(initial);
  const [baseline, setBaseline] = useState(initial);
  const [goalInput, setGoalInput] = useState(String(initial.weeklyTopics));
  const operation = useRef(false);
  const validGoal =
    Number.isInteger(Number(goalInput)) &&
    Number(goalInput) >= 1 &&
    Number(goalInput) <= 1000 &&
    goalInput.trim() !== "";
  const dirty =
    draft.weeklyGoalEnabled !== baseline.weeklyGoalEnabled ||
    Number(goalInput) !== baseline.weeklyTopics ||
    draft.fsrsDesiredRetention !== baseline.fsrsDesiredRetention;
  const saveMutation = useMutation({
    mutationFn: (next: UserPreferences) => repository.save(next),
  });
  const optimizeMutation = useMutation({
    mutationFn: () => repository.optimizeFsrs(),
  });
  const busy = saveMutation.isPending || optimizeMutation.isPending;
  useEffect(() => {
    if (dirty || busy || initial === baseline) return;
    let active = true;
    queueMicrotask(() => {
      if (active) {
        setDraft(initial);
        setBaseline(initial);
        setGoalInput(String(initial.weeklyTopics));
      }
    });
    return () => {
      active = false;
    };
  }, [initial, baseline, dirty, busy]);
  const invalidate = useCallback(() => {
    void client.invalidateQueries({
      queryKey: userKeys.detail(userId),
      refetchType: "none",
    });
    void client.invalidateQueries({ queryKey: userKeys.preferences(userId) });
  }, [client, userId]);
  const discard = useCallback(() => {
    setDraft(baseline);
    setGoalInput(String(baseline.weeklyTopics));
  }, [baseline]);
  const save = useCallback(async () => {
    if (operation.current) return false;
    if (!dirty) return true;
    if (draft.weeklyGoalEnabled && !validGoal) {
      toast.add({
        data: { type: "error" },
        description: "Cel musi wynosić od 1 do 1000 tematów.",
      });
      return false;
    }
    operation.current = true;
    const next = {
      ...draft,
      weeklyTopics: validGoal ? Number(goalInput) : baseline.weeklyTopics,
    };
    try {
      await saveMutation.mutateAsync(next);
      setDraft(next);
      setBaseline(next);
      setGoalInput(String(next.weeklyTopics));
      client.setQueryData<UserPreferences>(
        userKeys.preferences(userId),
        (old) => ({
          ...(old ?? next),
          weeklyGoalEnabled: next.weeklyGoalEnabled,
          weeklyTopics: next.weeklyTopics,
          fsrsDesiredRetention: next.fsrsDesiredRetention,
        }),
      );
      invalidate();
      toast.add({
        data: { type: "success" },
        description: "Preferencje zostały zapisane.",
      });
      return true;
    } catch {
      toast.add({
        data: { type: "error" },
        description: "Nie udało się zapisać preferencji.",
      });
      return false;
    } finally {
      operation.current = false;
    }
  }, [
    dirty,
    draft,
    goalInput,
    validGoal,
    baseline.weeklyTopics,
    saveMutation,
    client,
    userId,
    invalidate,
  ]);
  useEffect(() => {
    onControllerChange?.({ dirty, busy, save, discard });
  }, [dirty, busy, save, discard, onControllerChange]);
  async function optimize() {
    if (operation.current || dirty) return;
    operation.current = true;
    try {
      await optimizeMutation.mutateAsync();
      invalidate();
      toast.add({
        data: { type: "success" },
        description: "Parametry FSRS v6 zostały spersonalizowane.",
      });
    } catch (error) {
      toast.add({
        data: { type: "error" },
        description:
          error instanceof Error
            ? error.message
            : "Nie udało się zoptymalizować FSRS.",
      });
    } finally {
      operation.current = false;
    }
  }
  return (
    <form
      className="min-w-0 space-y-5"
      onSubmit={(event) => {
        event.preventDefault();
        void save();
      }}
    >
      <fieldset
        disabled={busy}
        className="min-w-0 space-y-5 disabled:opacity-70"
      >
        <PreferenceSection
          icon={Target}
          title="Cel tygodniowy"
          description="Ustal, ile tematów chcesz ukończyć w każdym tygodniu. Postęp zobaczysz w statystykach."
        >
          <label className="flex items-start gap-3">
            <Checkbox
              className="mt-0.5"
              checked={draft.weeklyGoalEnabled}
              onCheckedChange={(value) =>
                setDraft({ ...draft, weeklyGoalEnabled: Boolean(value) })
              }
            />
            <span className="text-sm font-medium">Włącz cel tygodniowy</span>
          </label>
          <div className="mt-5 w-full max-w-xs">
            <label
              className="mb-2 block text-sm font-medium"
              htmlFor="weekly-topic-goal"
            >
              Liczba tematów na tydzień
            </label>
            <Input
              id="weekly-topic-goal"
              type="number"
              min={1}
              max={1000}
              step={1}
              value={goalInput}
              disabled={!draft.weeklyGoalEnabled}
              aria-invalid={draft.weeklyGoalEnabled && !validGoal}
              aria-describedby={
                draft.weeklyGoalEnabled && !validGoal
                  ? "weekly-goal-error"
                  : undefined
              }
              onChange={(event) => setGoalInput(event.target.value)}
            />
            {draft.weeklyGoalEnabled && !validGoal && (
              <p
                id="weekly-goal-error"
                className="mt-2 text-sm text-destructive"
              >
                Podaj liczbę całkowitą od 1 do 1000.
              </p>
            )}
          </div>
        </PreferenceSection>
        <PreferenceSection
          icon={Brain}
          title="Powtórki FSRS v6"
          description="Terminy są wyliczane osobno dla każdego pytania. Po 1000 odpowiedziach możesz dopasować model do własnej pamięci."
        >
          <div className="w-full max-w-xs">
            <p id="fsrs-retention-label" className="mb-3 text-sm font-medium">
              Docelowa retencja: {Math.round(draft.fsrsDesiredRetention * 100)}%
            </p>
            <Slider
              aria-labelledby="fsrs-retention-label"
              min={70}
              max={99}
              step={1}
              value={Math.round(draft.fsrsDesiredRetention * 100)}
              disabled={busy}
              onValueChange={(value) =>
                setDraft({
                  ...draft,
                  fsrsDesiredRetention: Number(value) / 100,
                })
              }
            />
          </div>
          <p className="mt-3 text-sm text-muted-foreground">
            Wyższa retencja oznacza częstsze powtórki.
          </p>
          <p className="mt-4 text-sm text-muted-foreground">
            Historia: {initial.fsrsReviewCount} / 1000 powtórek
            {initial.fsrsOptimizedAt
              ? ` · model spersonalizowany ${new Date(initial.fsrsOptimizedAt).toLocaleDateString("pl-PL")}`
              : ""}
          </p>
          <Button
            className="mt-3 h-auto min-h-9 max-w-full whitespace-normal text-left"
            type="button"
            variant="outline"
            disabled={busy || dirty || initial.fsrsReviewCount < 1000}
            loading={optimizeMutation.isPending}
            loadingText="Optymalizowanie…"
            onClick={() => void optimize()}
          >
            Spersonalizuj harmonogram
          </Button>
          {dirty && initial.fsrsReviewCount >= 1000 && (
            <p className="mt-2 text-sm text-muted-foreground">
              Zapisz lub odrzuć zmiany przed optymalizacją.
            </p>
          )}
        </PreferenceSection>
      </fieldset>
      <div className="flex flex-wrap gap-2">
        <Button
          type="submit"
          loading={saveMutation.isPending}
          loadingText="Zapisywanie…"
          disabled={busy || !dirty || (draft.weeklyGoalEnabled && !validGoal)}
        >
          Zapisz preferencje
        </Button>
        <Button
          type="button"
          variant="outline"
          disabled={busy || !dirty}
          onClick={discard}
        >
          Odrzuć zmiany
        </Button>
      </div>
    </form>
  );
}
function PreferenceSection({
  children,
  description,
  icon: Icon,
  title,
}: {
  children: ReactNode;
  description: string;
  icon: typeof Target;
  title: string;
}) {
  return (
    <section className="min-w-0 rounded-xl border bg-card p-5 shadow-sm sm:p-6">
      <div className="mb-5 flex min-w-0 gap-3">
        <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-secondary">
          <Icon className="size-4" />
        </span>
        <div className="min-w-0">
          <h2 className="font-semibold">{title}</h2>
          <p className="mt-1 break-words text-sm text-muted-foreground">
            {description}
          </p>
        </div>
      </div>
      {children}
    </section>
  );
}
