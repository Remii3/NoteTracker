import { readChapterPage } from "@/features/notes/data/chapter-page";
import { modulePath } from "@/features/navigation/paths";
import {
  ChaptersOverview,
  type ChaptersOverviewState,
} from "@/features/notes/components/chapters-overview";
import { useQueryClient } from "@tanstack/react-query";
import { overviewKeys } from "@/lib/query-keys";
import { ResourceDescription } from "@/features/notes/components/resource-description";
import { useModuleContext } from "@/features/notes/components/module-context";
import { useCallback, useState } from "react";
import { ModuleImportDialog } from "@/features/modules/import/module-import-dialog";
import { toast } from "@/components/ui/toast-manager";
import { AiSummaryDialog } from "@/features/summaries/components/ai-summary-dialog";
import { useNavigate, useSearchParams } from "react-router";
import { SpotlightGuide } from "@/features/onboarding/components/spotlight-guide";
import { dismissOnboarding } from "@/features/onboarding/lib/onboarding-storage";
import { useUser } from "@/features/auth";
import { Button } from "@/components/ui/button";
import { ArrowRight, X } from "lucide-react";

export function ChaptersPage() {
  const user = useUser();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const isOnboarding = searchParams.get("onboarding") === "content";
  const [guideOpen, setGuideOpen] = useState(isOnboarding);
  const [reviewing, setReviewing] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [summaryOpen, setSummaryOpen] = useState(false);
  const {
    notesRepository,
    ensureChapter,
    chapters,
    learningSummary,
    loadChapterTopics,
    moduleId,
    moduleName,
    openChapter,
    importDocx,
    refreshNotes,
    summaryGenerationService,
    chapterWorkspaceProps,
  } = useModuleContext();
  const queryClient = useQueryClient();
  const rememberView = useCallback(
    (state: ChaptersOverviewState) => {
      queryClient.setQueryData(
        overviewKeys.chapterView(user.id, moduleId),
        state,
      );
    },
    [queryClient, user.id, moduleId],
  );

  function finishOnboarding() {
    dismissOnboarding(user.id);
    setGuideOpen(false);
    navigate(modulePath(moduleId), { replace: true, state: { moduleId } });
  }

  return (
    <>
      <ChaptersOverview
        key={moduleId}
        repository={notesRepository}
        cacheScope={`${user.id}:${moduleId}`}
        initialViewState={queryClient.getQueryData<ChaptersOverviewState>(
          overviewKeys.chapterView(user.id, moduleId),
        )}
        onViewStateChange={rememberView}
        description={
          <ResourceDescription scope="module" resourceId={moduleId} />
        }
        chapters={chapters}
        moduleName={moduleName}
        moduleId={moduleId}
        reviewing={reviewing}
        onReview={async () => {
          if (reviewing) return;
          setReviewing(true);
          try {
            if (learningSummary?.nextTopic) {
              await openChapter(
                learningSummary.nextTopic.chapterId,
                learningSummary.nextTopic.id,
              );
              return;
            }
            let first = [...chapters]
              .sort((a, b) => a.position - b.position)
              .find((chapter) => chapter.topicsCount > 0);
            if (!first && notesRepository) {
              let offset = 0;
              while (!first) {
                const page = await readChapterPage(notesRepository, {
                  offset,
                  limit: 20,
                });
                first = page.items.find((c) => c.topicsCount > 0);
                if (!page.hasMore) break;
                offset += 20;
              }
            }
            if (!first) return;
            await ensureChapter?.(first.id);
            const topics =
              first.topicsStatus === "loaded"
                ? first.topics
                : await loadChapterTopics(first.id);
            const topic =
              topics && [...topics].sort((a, b) => a.position - b.position)[0];
            if (topic) await openChapter(first.id, topic.id);
            else
              toast.add({
                data: { type: "error" },
                description:
                  "Nie udało się otworzyć materiału. Spróbuj ponownie.",
              });
          } catch {
            toast.add({
              data: { type: "error" },
              description:
                "Nie udało się otworzyć materiału. Spróbuj ponownie.",
            });
          } finally {
            setReviewing(false);
          }
        }}
        summary={learningSummary}
        onOpenChapter={openChapter}
        onImport={() => setImportOpen(true)}
        onSummarize={
          summaryGenerationService ? () => setSummaryOpen(true) : undefined
        }
        onAddContent={chapterWorkspaceProps.onAddContent}
      />
      {guideOpen && isOnboarding && chapters.length === 0 && (
        <SpotlightGuide
          target='[data-onboarding="add-content"]'
          title="Dodaj pierwszy materiał"
          description="Utwórz rozdział i wpisz tematy, których chcesz się nauczyć. Możesz dodać kilka tematów naraz."
          step={2}
          steps={4}
          onSkip={finishOnboarding}
        />
      )}
      {isOnboarding && chapters.length > 0 && (
        <aside className="fixed right-4 bottom-4 z-40 w-[min(22rem,calc(100vw-2rem))] rounded-xl border bg-background p-5 shadow-xl">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-xs font-semibold tracking-wide text-primary uppercase">
                Krok 3 z 4
              </p>
              <h2 className="mt-1 font-semibold">Materiał jest gotowy</h2>
            </div>
            <Button
              size="icon-sm"
              variant="ghost"
              aria-label="Zakończ przewodnik"
              onClick={finishOnboarding}
            >
              <X />
            </Button>
          </div>
          <p className="mt-2 text-sm text-muted-foreground">
            Teraz dodaj pytania ręcznie albo wygeneruj je na podstawie notatek.
          </p>
          <Button
            className="mt-4 w-full"
            onClick={() =>
              navigate(
                `${modulePath(moduleId)}/questions?onboarding=questions`,
                {
                  state: { moduleId },
                },
              )
            }
          >
            Przejdź do pytań <ArrowRight />
          </Button>
        </aside>
      )}
      {summaryOpen && summaryGenerationService && (
        <AiSummaryDialog
          moduleId={moduleId}
          chapters={chapters}
          service={summaryGenerationService}
          loadTopics={loadChapterTopics}
          onClose={() => setSummaryOpen(false)}
          onSaved={async (note) => {
            await refreshNotes();
            await openChapter(note.chapterId, note.topicId);
          }}
        />
      )}
      {importOpen && (
        <ModuleImportDialog
          existingModuleNames={[]}
          allowedSources={["docx"]}
          destination="current-module"
          targetModuleName={moduleName ?? "Bieżący moduł"}
          onClose={() => setImportOpen(false)}
          onImport={async (draft) => {
            if (draft.kind !== "content") {
              throw new Error("Ten widok obsługuje wyłącznie dokumenty Word.");
            }
            const imported = await importDocx(draft);
            setImportOpen(false);
            toast.add({
              data: { type: "success" },
              description: `Zaimportowano rozdziały: ${imported}.`,
            });
          }}
        />
      )}
    </>
  );
}
