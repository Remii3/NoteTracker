import type { LearningActivityStatistics } from "../model/types";

export function MaterialProgressDashboard({
  data,
}: {
  data: LearningActivityStatistics;
}) {
  const { material } = data;
  const percent = material.topics
    ? Math.round((material.completedTopics * 100) / material.topics)
    : 0;
  return (
    <section
      className="rounded-xl border p-5 sm:p-6"
      aria-labelledby="material-progress-title"
    >
      <h2 id="material-progress-title" className="text-xl font-semibold">
        Postęp materiału
      </h2>
      <p className="mt-1 text-sm text-muted-foreground">
        Na podstawie tematów oznaczonych jako ukończone.
      </p>
      <div className="mt-6 grid items-center gap-6 sm:grid-cols-[10rem_minmax(0,1fr)] lg:grid-cols-1 xl:grid-cols-[10rem_minmax(0,1fr)]">
        <div
          className="relative mx-auto grid size-40 place-items-center rounded-full"
          style={{
            background: `conic-gradient(var(--primary) ${percent}%, color-mix(in oklch, var(--primary) 12%, transparent) 0)`,
          }}
          role="img"
          aria-label={`Ukończono ${percent}% materiału`}
        >
          <div className="grid size-28 place-items-center rounded-full bg-background text-center">
            <div>
              <p className="text-3xl font-semibold">{percent}%</p>
              <p className="text-xs text-muted-foreground">ukończono</p>
            </div>
          </div>
        </div>
        <dl className="grid gap-3">
          <div className="rounded-xl p-4">
            <dt className="text-sm text-muted-foreground">Tematy</dt>
            <dd className="mt-1 text-2xl font-semibold">
              {material.completedTopics} z {material.topics}
            </dd>
          </div>
          <div className="rounded-xl p-4">
            <dt className="text-sm text-muted-foreground">Rozdziały</dt>
            <dd className="mt-1 text-2xl font-semibold">
              {material.completedChapters} z {material.chapters}
            </dd>
          </div>
        </dl>
      </div>
    </section>
  );
}
