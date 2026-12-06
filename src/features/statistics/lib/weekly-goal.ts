import type { LearningActivityStatistics } from "../model/types";
type Goal = LearningActivityStatistics["goal"];

export function goalMessage(goal: Goal, today: string) {
  if (!goal.enabled)
    return "Cel jest wyłączony. Możesz go włączyć w ustawieniach tej karty.";
  if (goal.completed >= goal.target)
    return "Gratulacje! Cel na ten tydzień osiągnięty. Nowy cel czeka w przyszłym tygodniu.";
  const remaining = goal.target - goal.completed;
  const available = goal.days.filter(
    (day) => day.date >= today && !day.active,
  ).length;
  if (remaining > available) {
    if (!available)
      return "Nowy tydzień to kolejna szansa na cel. Wróć do nauki w poniedziałek.";
    return `Do końca tygodnia możesz zaliczyć jeszcze ${available} ${available === 1 ? "dzień nauki" : "dni nauki"}. Każdy dzień się liczy.`;
  }
  const suffix = remaining === 1 ? "dzień nauki" : "dni nauki";
  return `${goal.days.some((day) => day.date === today && day.active) ? "Dzisiejszy dzień zaliczony. " : ""}Jeszcze ${remaining} ${suffix} do celu.`;
}
