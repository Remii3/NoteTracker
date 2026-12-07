import type { LearningActivityStatistics } from "../model/types";

export function ModuleRegularityCard({
  regularity,
  today,
}: {
  regularity: LearningActivityStatistics["regularity"];
  today: string;
}) {
  const lastActive = regularity?.lastActive;
  const lastLabel = !lastActive
    ? "Brak aktywności"
    : lastActive === today
      ? "Dzisiaj"
      : new Intl.DateTimeFormat("pl-PL", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" })
          .format(new Date(lastActive + "T12:00:00Z"));
  return (
    <section className="rounded-xl border p-5 sm:p-6" aria-labelledby="module-regularity-title">
      <h2 id="module-regularity-title" className="text-xl font-semibold">Regularność nauki</h2>
      <p className="mt-2 text-sm text-muted-foreground">Twoja aktywność w tym module w bieżącym tygodniu.</p>
      {regularity ? (
        <>
          <dl className="mt-5 grid grid-cols-2 gap-4">
            <div>
              <dt className="text-xs text-muted-foreground">Dni nauki w tym tygodniu</dt>
              <dd className="mt-1 text-3xl font-semibold">{regularity.days.filter((day) => day.active).length} / 7</dd>
            </div>
            <div>
              <dt className="text-xs text-muted-foreground">Ostatnia aktywność</dt>
              <dd className="mt-1 text-lg font-semibold">{lastLabel}</dd>
            </div>
          </dl>
          <ul className="mt-5 grid grid-cols-7 gap-1" aria-label="Dni nauki w module">
            {regularity.days.map((day) => (
              <li key={day.date} className="text-center text-xs">
                <span className={day.active ? "mx-auto mb-2 block size-5 rounded-full bg-primary" : "mx-auto mb-2 block size-5 rounded-full border bg-muted"} aria-hidden="true" />
                <span aria-current={day.date === today ? "date" : undefined}>
                  {new Intl.DateTimeFormat("pl-PL", { weekday: "short", timeZone: "UTC" }).format(new Date(day.date + "T12:00:00Z"))}
                </span>
                <span className="sr-only"> {day.date}: {day.active ? "dzień nauki" : "brak aktywności"}</span>
              </li>
            ))}
          </ul>
        </>
      ) : <p className="mt-5 text-sm text-muted-foreground">Dane regularności są niedostępne.</p>}
    </section>
  );
}
