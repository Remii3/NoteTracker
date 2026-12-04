import { SelectControl } from "@/components/ui/select-control";
import {
  workspaceDescriptionClass,
  workspacePageClass,
  workspaceContentClass,
  workspaceTitleClass,
} from "@/features/notes/components/workspace-page-styles";
import { WorkspaceBreadcrumb } from "@/features/notes/components/workspace-breadcrumb";
import { useParams, useSearchParams } from "react-router";
import { modulePath } from "@/features/navigation/paths";
import { useWorkspaceModuleId } from "@/features/navigation/resource-route";
import { examListOptions } from "@/features/navigation/page-query";
import { userKeys, examKeys } from "@/lib/query-keys";
import {
  useInfiniteQuery,
  useQuery,
  useMutation,
  useQueryClient,
} from "@tanstack/react-query";
import {
  DndContext,
  KeyboardSensor,
  PointerSensor,
  useDraggable,
  useDroppable,
  useSensor,
  useSensors,
  type DragEndEvent,
} from "@dnd-kit/core";
import { CSS } from "@dnd-kit/utilities";
import {
  AlertTriangle,
  CalendarDays,
  CheckCircle2,
  GripVertical,
  Plus,
  Trash2,
} from "lucide-react";
import { useMemo, useState, type ReactNode } from "react";
import { useNavigate } from "react-router";

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { toast } from "@/components/ui/toast-manager";
import { useUser } from "@/features/auth";
import { useModuleContext } from "@/features/notes/components/module-context";
import { supabase } from "@/lib/supabase/client";
import { ExamPlanBuilder } from "@/features/exam-plans/components/exam-plan-builder";
import { SupabaseExamPlansRepository } from "@/features/exam-plans/data/supabase-exam-plans-repository";
import { buildOverloadSuggestions } from "@/features/exam-plans/domain/overload-suggestions";

function localDate(offsetDays = 0) {
  const date = new Date();
  date.setDate(date.getDate() + offsetDays);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

function formatDate(value: string) {
  return new Intl.DateTimeFormat("pl-PL", {
    weekday: "short",
    day: "numeric",
    month: "short",
  }).format(new Date(`${value}T12:00:00`));
}

export function ExamPlansPage() {
  const { examPlanId } = useParams<{ examPlanId?: string }>();
  return examPlanId ? <ExamTimeline planId={examPlanId} /> : <ExamPlanList />;
}

function useExamRepository() {
  const user = useUser();
  return useMemo(
    () => new SupabaseExamPlansRepository(supabase, user.id),
    [user.id],
  );
}

function ExamPlanList() {
  const moduleSlug = useWorkspaceModuleId();
  const { moduleId, moduleName } = useModuleContext();
  const repository = useExamRepository();
  const navigate = useNavigate();
  const [showBuilder, setShowBuilder] = useState(false);
  const [today] = useState(localDate);

  const [searchParams, setSearchParams] = useSearchParams();
  const rawStatus = searchParams.get("status");
  const status =
    rawStatus === "active" ||
    rawStatus === "completed" ||
    rawStatus === "archived"
      ? rawStatus
      : "all";
  const setStatus = (value: string) =>
    setSearchParams((current) => {
      const next = new URLSearchParams(current);
      if (value === "all") next.delete("status");
      else next.set("status", value);
      return next;
    });
  const resource = useInfiniteQuery(
    examListOptions(
      moduleId,
      repository,
      status === "all" ? undefined : status,
    ),
  );
  const plans = resource.data?.pages.flatMap((page) => page.items) ?? [];
  const loading = resource.isPending;
  const loadError = resource.isError && !resource.data;

  if (showBuilder)
    return (
      <ExamPlanBuilder
        onCancel={() => setShowBuilder(false)}
        onSaved={(id) => navigate(id)}
      />
    );

  return (
    <main className={workspacePageClass}>
      <div className={`${workspaceContentClass} space-y-8`}>
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <WorkspaceBreadcrumb
              moduleId={moduleId}
              moduleName={moduleName}
              pages={[{ label: "Plany egzaminów" }]}
            />
            <h1 className={workspaceTitleClass}>Terminy i plany egzaminów</h1>
            <p className={`${workspaceDescriptionClass} max-w-2xl`}>
              Każdy egzamin może obejmować inny, także nakładający się zakres.
            </p>
          </div>
          <Button onClick={() => setShowBuilder(true)}>
            <Plus /> Dodaj termin
          </Button>
        </div>

        <SelectControl
          value={status}
          onValueChange={(value) => setStatus(value as typeof status)}
          options={[
            { value: "all", label: "Wszystkie plany" },
            { value: "active", label: "Aktywne" },
            { value: "completed", label: "Zakończone" },
            { value: "archived", label: "Archiwalne" },
          ]}
          aria-label="Status planów"
        />
        {loading ? (
          <p className="text-sm text-muted-foreground">Ładowanie planów…</p>
        ) : loadError ? (
          <LoadError
            message="Nie udało się pobrać terminów egzaminów."
            onRetry={() => {
              void resource.refetch();
            }}
          />
        ) : plans.length ? (
          <div className="grid gap-4 md:grid-cols-2">
            {plans.map((plan) => {
              const days = Math.max(
                0,
                Math.ceil(
                  (new Date(`${plan.examDate}T00:00:00`).getTime() -
                    new Date(`${today}T00:00:00`).getTime()) /
                    86_400_000,
                ),
              );
              return (
                <button
                  key={plan.id}
                  type="button"
                  className="rounded-xl text-left outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  data-prefetch-to={`${modulePath(moduleSlug)}/exams/${plan.id}`}
                  onClick={() => navigate(plan.id)}
                >
                  <Card className="h-full cursor-pointer transition-colors hover:border-primary/40">
                    <CardHeader>
                      <CardTitle className="flex items-center gap-2">
                        <CalendarDays className="size-5 text-primary" />
                        {plan.name}
                      </CardTitle>
                    </CardHeader>
                    <CardContent className="space-y-2 text-sm">
                      <p className="font-medium">
                        {new Intl.DateTimeFormat("pl-PL", {
                          day: "numeric",
                          month: "long",
                          year: "numeric",
                        }).format(new Date(`${plan.examDate}T12:00:00`))}
                      </p>
                      <p className="text-muted-foreground">
                        {days === 0
                          ? "Termin minął lub jest dziś"
                          : `Pozostało ${days} dni`}
                        {" · "}cel {Math.round(plan.targetRetention * 100)}%
                      </p>
                    </CardContent>
                  </Card>
                </button>
              );
            })}
          </div>
        ) : (
          <Card>
            <CardContent className="py-12 text-center">
              <CalendarDays className="mx-auto mb-3 size-8 text-muted-foreground" />
              <p className="font-medium">Brak terminów dla tego modułu</p>
              <p className="mt-1 text-sm text-muted-foreground">
                Dodaj egzamin, aby aplikacja rozłożyła materiał i powtórki.
              </p>
            </CardContent>
          </Card>
        )}
        {resource.isError && plans.length > 0 && (
          <p role="alert" className="text-sm text-destructive">
            Nie udało się pobrać kolejnych planów.{" "}
            <Button
              variant="outline"
              disabled={resource.isFetching}
              onClick={() =>
                void resource.fetchNextPage({ cancelRefetch: false })
              }
            >
              Spróbuj ponownie
            </Button>
          </p>
        )}
        {resource.hasNextPage && !resource.isError && (
          <Button
            variant="outline"
            loading={resource.isFetchingNextPage}
            loadingText="Ładowanie planów…"
            disabled={resource.isFetching}
            onClick={() =>
              void resource.fetchNextPage({ cancelRefetch: false })
            }
          >
            Pokaż więcej
          </Button>
        )}
      </div>
    </main>
  );
}

function ExamTimeline({ planId }: { planId: string }) {
  const { moduleId, moduleName } = useModuleContext();
  const repository = useExamRepository();
  const navigate = useNavigate();
  const [editing, setEditing] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(KeyboardSensor),
  );

  const client = useQueryClient();
  const resource = useQuery({
    queryKey: examKeys.detail(planId),
    queryFn: async () => {
      await repository.rebuildAdaptivePlans();
      return repository.get(planId);
    },
    staleTime: 0,
  });
  const details = resource.data;
  const loadError = resource.isError && !details;
  const invalidate = () => {
    void client.invalidateQueries({
      queryKey: examKeys.all,
      refetchType: "none",
    });
    void client.invalidateQueries({
      queryKey: userKeys.all,
      refetchType: "none",
    });
  };
  const deleteMutation = useMutation({
    mutationFn: () => repository.delete(planId),
    onSuccess: invalidate,
  });
  const moveMutation = useMutation({
    mutationFn: ({
      topicId,
      targetDate,
    }: {
      topicId: string;
      targetDate: string;
    }) => repository.moveAssignment(planId, topicId, targetDate),
    onSuccess: (next) => {
      client.setQueryData(examKeys.detail(planId), next);
      invalidate();
    },
  });

  const movingTopicId = moveMutation.isPending
    ? moveMutation.variables?.topicId
    : undefined;
  const removing = deleteMutation.isPending;

  if (loadError)
    return (
      <div className="min-h-0 flex-1 overflow-y-auto p-6">
        <LoadError
          message="Nie udało się pobrać planu egzaminu."
          onRetry={() => {
            void resource.refetch();
          }}
        />
      </div>
    );
  if (!details)
    return (
      <p className="p-6 text-sm text-muted-foreground">Ładowanie planu…</p>
    );
  if (editing)
    return (
      <ExamPlanBuilder
        initialDetails={details}
        onCancel={() => setEditing(false)}
        onSaved={() => {
          void client.invalidateQueries({ queryKey: examKeys.all }).then(() => {
            setEditing(false);
          });
        }}
      />
    );
  const topics = new Map(details.topics.map((topic) => [topic.id, topic]));
  const overloadSuggestions = buildOverloadSuggestions(
    details.plan,
    details.days,
    details.scopeTopicIds.length,
  );

  async function remove() {
    try {
      await deleteMutation.mutateAsync();
      toast.add({
        data: { type: "success" },
        description: "Plan został trwale usunięty.",
      });
      navigate("..", { replace: true });
    } catch {
      toast.add({
        data: { type: "error" },
        description: "Nie udało się usunąć planu.",
      });
    }
  }

  async function moveTopic(topicId: string, targetDate: string) {
    try {
      await moveMutation.mutateAsync({ topicId, targetDate });
      toast.add({
        data: { type: "success" },
        description: "Temat został przeniesiony i zablokowany w tym dniu.",
      });
    } catch (error) {
      toast.add({
        data: { type: "error" },
        description:
          error instanceof Error
            ? error.message
            : "Nie udało się przenieść tematu.",
      });
    }
  }

  function handleDragEnd(event: DragEndEvent) {
    const topicId = String(event.active.id).replace(/^topic:/, "");
    const targetDate = event.over
      ? String(event.over.id).replace(/^day:/, "")
      : undefined;
    if (
      !String(event.active.id).startsWith("topic:") ||
      !event.over ||
      !String(event.over.id).startsWith("day:") ||
      !targetDate ||
      event.active.data.current?.scheduledFor === targetDate
    )
      return;
    void moveTopic(topicId, targetDate);
  }

  return (
    <>
      <main className={workspacePageClass}>
        <div className={`${workspaceContentClass} space-y-8`}>
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="flex items-start gap-3">
              <div>
                <WorkspaceBreadcrumb
                  moduleId={moduleId}
                  moduleName={moduleName}
                  pages={[
                    {
                      label: "Plany egzaminów",
                      to: modulePath(moduleId, "exams"),
                    },
                    { label: details.plan.name },
                  ]}
                />
                <h1 className={workspaceTitleClass}>{details.plan.name}</h1>
                <p className={workspaceDescriptionClass}>
                  Egzamin{" "}
                  {new Intl.DateTimeFormat("pl-PL", {
                    day: "numeric",
                    month: "long",
                    year: "numeric",
                  }).format(new Date(`${details.plan.examDate}T12:00:00`))}{" "}
                  · cel {Math.round(details.plan.targetRetention * 100)}%
                </p>
              </div>
            </div>
            <div className="flex gap-2">
              <Button variant="outline" onClick={() => setEditing(true)}>
                Edytuj plan
              </Button>
              <Button variant="destructive" onClick={() => setDeleteOpen(true)}>
                <Trash2 /> Usuń plan
              </Button>
            </div>
          </div>

          {overloadSuggestions.length ? (
            <Card className="border-amber-500/30 bg-amber-500/5">
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-base">
                  <AlertTriangle className="size-4 text-amber-600" />
                  Plan wymaga odciążenia
                </CardTitle>
              </CardHeader>
              <CardContent>
                <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                  {overloadSuggestions.map((suggestion) => (
                    <li key={suggestion.id} className="text-sm">
                      <p className="font-medium">{suggestion.title}</p>
                      <p className="mt-1 text-xs text-muted-foreground">
                        {suggestion.description}
                      </p>
                    </li>
                  ))}
                </ul>
                <Button
                  className="mt-4"
                  size="sm"
                  variant="outline"
                  onClick={() => setEditing(true)}
                >
                  Dostosuj plan
                </Button>
              </CardContent>
            </Card>
          ) : null}

          <DndContext sensors={sensors} onDragEnd={handleDragEnd}>
            <div className="space-y-3">
              {details.days.map((day) => (
                <DroppableTimelineDay
                  key={day.date}
                  date={day.date}
                  disabled={day.isBufferDay}
                >
                  <Card
                    className={
                      day.isOverloaded ? "border-destructive/50" : undefined
                    }
                  >
                    <CardContent className="py-4">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <p className="font-semibold">
                            {formatDate(day.date)}
                          </p>
                          <p className="text-xs text-muted-foreground">
                            {day.isBufferDay
                              ? "Bufor: utrwalenie całego zakresu"
                              : `${day.workloadPoints} pkt obciążenia`}{" "}
                            · {day.reviewForecastLow}–{day.reviewForecastHigh}{" "}
                            prognozowanych powtórek · około{" "}
                            {day.estimatedMinutesLow}–{day.estimatedMinutesHigh}{" "}
                            min
                          </p>
                        </div>
                        {day.isOverloaded ? (
                          <span className="flex items-center gap-1 text-xs text-destructive">
                            <AlertTriangle className="size-4" /> Przekroczony
                            limit
                          </span>
                        ) : null}
                      </div>
                      {day.assignments.length ? (
                        <div className="mt-3 space-y-2">
                          {day.assignments.map((assignment) => {
                            const topic = topics.get(assignment.topicId);
                            const canMove =
                              !assignment.completedAt && !topic?.completed;
                            return (
                              <DraggableTimelineTopic
                                key={assignment.topicId}
                                topicId={assignment.topicId}
                                scheduledFor={day.date}
                                disabled={
                                  !canMove || movingTopicId !== undefined
                                }
                                label={topic?.title ?? "Usunięty temat"}
                              >
                                {assignment.completedAt || topic?.completed ? (
                                  <CheckCircle2 className="size-4 text-primary" />
                                ) : (
                                  <span className="size-4 rounded-full border" />
                                )}
                                <span className="min-w-0 flex-1 truncate">
                                  {topic?.title ?? "Usunięty temat"}
                                </span>
                                <span className="text-xs text-muted-foreground">
                                  {assignment.workloadPoints} pkt
                                </span>
                                {canMove ? (
                                  <SelectControl
                                    aria-label={`Przenieś temat ${topic?.title ?? ""}`}
                                    className="h-8 max-w-36 text-xs"
                                    value={day.date}
                                    disabled={
                                      movingTopicId === assignment.topicId
                                    }
                                    onValueChange={(value) =>
                                      void moveTopic(assignment.topicId, value)
                                    }
                                    options={details.days
                                      .filter((option) => !option.isBufferDay)
                                      .map((option) => ({
                                        value: option.date,
                                        label: formatDate(option.date),
                                      }))}
                                  />
                                ) : null}
                              </DraggableTimelineTopic>
                            );
                          })}
                        </div>
                      ) : null}
                    </CardContent>
                  </Card>
                </DroppableTimelineDay>
              ))}
            </div>
          </DndContext>
          <p className="text-xs text-muted-foreground">
            Przeciągnij temat na inny dzień albo użyj listy wyboru. Ręcznie
            przeniesiony temat pozostanie zablokowany podczas automatycznych
            aktualizacji planu.
          </p>
        </div>
      </main>

      <AlertDialog open={deleteOpen} onOpenChange={setDeleteOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Trwale usunąć plan?</AlertDialogTitle>
            <AlertDialogDescription>
              Plan „{details.plan.name}” i jego podział na dni zostaną usunięte
              natychmiast. Ta operacja pomija kosz i nie można jej cofnąć.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={removing}>Anuluj</AlertDialogCancel>
            <AlertDialogAction
              loading={removing}
              loadingText="Usuwanie…"
              variant="destructive"
              disabled={removing}
              onClick={() => void remove()}
            >
              Usuń trwale
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}

function LoadError({
  message,
  onRetry,
}: {
  message: string;
  onRetry: () => void;
}) {
  return (
    <Card role="alert">
      <CardContent className="items-start py-6">
        <p className="font-medium">{message}</p>
        <Button variant="outline" onClick={onRetry}>
          Spróbuj ponownie
        </Button>
      </CardContent>
    </Card>
  );
}

function DroppableTimelineDay({
  date,
  disabled,
  children,
}: {
  date: string;
  disabled: boolean;
  children: ReactNode;
}) {
  const { isOver, setNodeRef } = useDroppable({
    id: `day:${date}`,
    disabled,
  });

  return (
    <div
      ref={setNodeRef}
      className={
        isOver
          ? "rounded-xl ring-2 ring-primary ring-offset-2 ring-offset-background"
          : undefined
      }
    >
      {children}
    </div>
  );
}

function DraggableTimelineTopic({
  topicId,
  scheduledFor,
  disabled,
  label,
  children,
}: {
  topicId: string;
  scheduledFor: string;
  disabled: boolean;
  label: string;
  children: ReactNode;
}) {
  const { attributes, listeners, setNodeRef, transform, isDragging } =
    useDraggable({
      id: `topic:${topicId}`,
      disabled,
      data: { scheduledFor },
    });

  return (
    <div
      ref={setNodeRef}
      style={{ transform: CSS.Translate.toString(transform) }}
      className={`flex items-center gap-2 rounded-md bg-muted/50 px-3 py-2 text-sm ${isDragging ? "relative z-10 opacity-70 shadow-lg" : ""}`}
    >
      {!disabled ? (
        <Button
          type="button"
          variant="ghost"
          size="icon-xs"
          className="touch-none cursor-grab rounded p-1 text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring active:cursor-grabbing"
          aria-label={`Przeciągnij temat ${label}`}
          {...attributes}
          {...listeners}
        >
          <GripVertical className="size-4" />
        </Button>
      ) : null}
      {children}
    </div>
  );
}
