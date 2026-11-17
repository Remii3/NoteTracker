import type { FsrsRating, SessionConfiguration, StudyMode } from "./types";

export const ratingLabels: Record<FsrsRating, string> = {
  1: "Nie pamiętam",
  2: "Trudne",
  3: "Pamiętam",
  4: "Łatwe",
};
export const studyModeLabel = (mode: StudyMode) =>
  mode === "test" ? "Test" : "Fiszki";
export function studyScopeLabel(configuration: SessionConfiguration) {
  switch (configuration.scope) {
    case "selected":
      return "Zaznaczone pytania";
    case "chapter":
      return "Wybrany rozdział";
    case "topic":
      return "Wybrany temat";
    case "random_chapters":
      return "Losowe rozdziały";
    case "unassigned":
      return "Nieprzypisane pytania";
    case "fsrs_due":
      return "Powtórki na dziś";
    default:
      return "Cały moduł";
  }
}
export function formatSessionTime(seconds: number) {
  const total = Math.max(0, Math.floor(seconds));
  const minutes = Math.floor(total / 60);
  const remainder = String(total % 60).padStart(2, "0");
  return minutes < 60
    ? `${String(minutes).padStart(2, "0")}:${remainder}`
    : `${Math.floor(minutes / 60)}:${String(minutes % 60).padStart(2, "0")}:${remainder}`;
}
