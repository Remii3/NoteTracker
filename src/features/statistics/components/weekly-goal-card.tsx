import { useState, type ReactNode } from "react";
import { SlidersHorizontal } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Progress } from "@/components/ui/progress";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import type { LearningActivityStatistics } from "../model/types";

import { goalMessage } from "../lib/weekly-goal";

type Goal = LearningActivityStatistics["goal"];

export function WeeklyGoalCard({
  goal,
  today,
  onSave,
  children,
}: {
  children?: ReactNode;
  goal: Goal;
  today: string;
  onSave: (goal: { target: number; enabled: boolean }) => Promise<void>;
}) {
  const [open, setOpen] = useState(false);
  const [target, setTarget] = useState(goal.target);
  const [enabled, setEnabled] = useState(goal.enabled);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const progress = goal.target
    ? Math.min(100, Math.round((goal.completed * 100) / goal.target))
    : 0;
  async function save() {
    if (saving || !Number.isInteger(target) || target < 1 || target > 7) return;
    setSaving(true);
    setError(null);
    try {
      await onSave({ target, enabled });
      setOpen(false);
    } catch {
      setError("Nie udało się zapisać celu. Spróbuj ponownie.");
    } finally {
      setSaving(false);
    }
  }
  return (
    <section
      className="rounded-xl border p-5 sm:p-6"
      aria-labelledby="weekly-goal-title"
    >
      <div className="flex items-center justify-between gap-3">
        <h2 id="weekly-goal-title" className="text-xl font-semibold">
          Cel tygodniowy
        </h2>
        <Popover
          open={open}
          onOpenChange={(next) => {
            if (saving) return;
            if (next) {
              setTarget(goal.target);
              setEnabled(goal.enabled);
              setError(null);
            }
            setOpen(next);
          }}
        >
          <PopoverTrigger
            render={
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                aria-label="Ustawienia celu tygodniowego"
              />
            }
          >
            <SlidersHorizontal />
          </PopoverTrigger>
          <PopoverContent align="end" className="w-72">
            <form
              className="space-y-4"
              onSubmit={(event) => {
                event.preventDefault();
                void save();
              }}
            >
              <p className="font-medium">Twój cel tygodniowy</p>
              <label className="flex items-center gap-2 text-sm">
                <Checkbox
                  checked={enabled}
                  disabled={saving}
                  onCheckedChange={(checked) => setEnabled(Boolean(checked))}
                />
                Włącz cel tygodniowy
              </label>
              <Select
                value={String(target)}
                disabled={saving || !enabled}
                onValueChange={(value) => setTarget(Number(value))}
              >
                <SelectTrigger aria-label="Liczba dni nauki w tygodniu">
                  <SelectValue>
                    {target} {target === 1 ? "dzień" : "dni"} w tygodniu
                  </SelectValue>
                </SelectTrigger>
                <SelectContent>
                  {[1, 2, 3, 4, 5, 6, 7].map((days) => (
                    <SelectItem key={days} value={String(days)}>
                      {days} {days === 1 ? "dzień" : "dni"}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <p className="text-xs text-muted-foreground">
                Cel obejmuje naukę we wszystkich modułach.
              </p>
              {error && (
                <p role="alert" className="text-sm text-destructive">
                  {error}
                </p>
              )}
              <Button
                type="submit"
                size="sm"
                loading={saving}
                loadingText="Zapisywanie…"
                disabled={
                  saving || (target === goal.target && enabled === goal.enabled)
                }
              >
                Zapisz cel
              </Button>
            </form>
          </PopoverContent>
        </Popover>
      </div>
      <p className="mt-1 text-sm text-muted-foreground">
        Dni nauki we wszystkich modułach, od poniedziałku do niedzieli.
      </p>
      {goal.enabled && (
        <>
          <div className="mt-5 flex items-center justify-between gap-3">
            <p className="text-3xl font-semibold">
              {goal.completed}
              <span className="text-base font-normal text-muted-foreground">
                {" "}
                / {goal.target} dni nauki
              </span>
            </p>
            <span className="text-lg font-medium text-primary">
              {progress}%
            </span>
          </div>
          <Progress
            className="mt-4"
            value={progress}
            aria-label="Postęp celu tygodniowego"
          />
        </>
      )}
      {goal.enabled && (
        <ul
          className="mt-6 grid grid-cols-7 gap-2"
          aria-label="Dni nauki w tym tygodniu"
        >
          {goal.days.map((day) => {
            const current = day.date === today;
            const future = day.date > today;
            const label = new Date(day.date + "T12:00:00Z").toLocaleDateString(
              "pl-PL",
              {
                weekday: "short",
                day: "numeric",
                month: "short",
                timeZone: "UTC",
              },
            );
            return (
              <li
                key={day.date}
                aria-current={current ? "date" : undefined}
                aria-label={`${label}${current ? ", dzisiaj" : ""}: ${future ? "nadchodzący dzień" : day.active ? "dzień nauki" : "bez aktywności"}`}
                className={`rounded-xl border py-3 text-center text-xs ${day.active ? "border-primary/30 bg-primary/10 font-medium text-primary" : "text-muted-foreground"} ${current ? "ring-2 ring-primary ring-offset-2 ring-offset-background" : ""} ${future ? "opacity-40" : ""}`}
              >
                {new Date(day.date + "T12:00:00Z").toLocaleDateString("pl-PL", {
                  weekday: "short",
                  timeZone: "UTC",
                })}
                <span className="mt-2 block" aria-hidden="true">
                  {day.active ? "✓" : current ? "•" : "—"}
                </span>
              </li>
            );
          })}
        </ul>
      )}
      <p className="mt-5 text-sm font-medium" role="status">
        {goalMessage(goal, today)}
      </p>
      {children}
    </section>
  );
}
