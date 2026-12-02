import { modulePath } from "@/features/navigation/paths";
import { useWorkspaceModuleId } from "@/features/navigation/resource-route";
import {
  ArrowLeft,
  BookOpenCheck,
  FileUp,
  History,
  Layers3,
  MoreHorizontal,
  Plus,
  Sparkles,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { AppHeaderActions } from "@/layout/app-header-actions";

type Props = {
  history: boolean;
  onboardingAction?: "flashcards" | "generate";
  availability: { flashcardsCount: number; testQuestionsCount: number } | null;
  onBack?: () => void;
  onHistory: () => void;
  onAdd: () => void;
  onImport: () => void;
  onGenerate?: () => void;
  onFlashcards: () => void;
  onTest: () => void;
};
export function QuestionsHeaderActions(props: Props) {
  const moduleSlug = useWorkspaceModuleId();
  const flashcardsDisabled = !props.availability?.flashcardsCount;
  const testDisabled = !props.availability?.testQuestionsCount;
  return (
    <AppHeaderActions>
      {props.history && props.onBack && (
        <Button
          type="button"
          size="sm"
          variant="ghost"
          aria-label="Wróć do bazy pytań"
          data-prefetch-to={`${modulePath(moduleSlug)}/questions`}
          onClick={props.onBack}
        >
          <ArrowLeft aria-hidden="true" />
          <span>Baza pytań</span>
        </Button>
      )}
      <div className="hidden items-center gap-2 xl:flex">
        {props.onGenerate && props.onboardingAction !== "generate" && (
          <Button
            type="button"
            size="sm"
            variant="outline"
            aria-label="Generuj pytania z AI"
            data-onboarding="generate-questions"
            onClick={props.onGenerate}
          >
            <Sparkles />
            Generuj z AI
          </Button>
        )}
        <Button
          type="button"
          size="sm"
          variant="outline"
          aria-label="Importuj pytania"
          onClick={props.onImport}
        >
          <FileUp />
          Importuj
        </Button>
        <Button
          type="button"
          size="sm"
          variant={props.history ? "secondary" : "outline"}
          data-prefetch-to={`${modulePath(moduleSlug)}/questions/history`}
          aria-label="Historia nauki"
          aria-current={props.history ? "page" : undefined}
          onClick={() => {
            if (!props.history) props.onHistory();
          }}
        >
          <History />
          Historia
        </Button>
        {props.onboardingAction !== "flashcards" && (
          <Button
            type="button"
            size="sm"
            variant="outline"
            aria-label="Sprawdź się w fiszkach"
            data-onboarding="start-flashcards"
            disabled={flashcardsDisabled}
            onClick={props.onFlashcards}
          >
            <Layers3 />
            Fiszki
          </Button>
        )}

        <Button
          type="button"
          size="sm"
          variant="outline"
          aria-label="Rozpocznij test"
          disabled={testDisabled}
          onClick={props.onTest}
        >
          <BookOpenCheck />
          Test
        </Button>
      </div>
      {props.onboardingAction === "flashcards" && (
        <Button
          type="button"
          size="sm"
          variant="outline"
          aria-label="Sprawdź się w fiszkach"
          data-onboarding="start-flashcards"
          disabled={flashcardsDisabled}
          onClick={props.onFlashcards}
        >
          <Layers3 />
          <span className="hidden sm:inline">Fiszki</span>
        </Button>
      )}
      {props.onboardingAction === "generate" && props.onGenerate && (
        <Button
          type="button"
          size="sm"
          variant="outline"
          aria-label="Generuj pytania z AI"
          data-onboarding="generate-questions"
          onClick={props.onGenerate}
        >
          <Sparkles />
          <span className="hidden sm:inline">Generuj z AI</span>
        </Button>
      )}
      <Button
        type="button"
        size="sm"
        aria-label="Dodaj pytanie"
        data-onboarding="add-question"
        onClick={props.onAdd}
      >
        <Plus />
        <span className="hidden sm:inline">Dodaj</span>
      </Button>
      <DropdownMenu>
        <DropdownMenuTrigger
          render={
            <Button
              type="button"
              size="icon-sm"
              variant="outline"
              className="xl:hidden"
              aria-label="Więcej akcji pytań"
              title="Więcej akcji pytań"
            />
          }
        >
          <MoreHorizontal />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-60">
          <DropdownMenuItem onClick={props.onImport}>
            <FileUp />
            Importuj pytania
          </DropdownMenuItem>
          {props.onGenerate && (
            <DropdownMenuItem onClick={props.onGenerate}>
              <Sparkles />
              Generuj pytania z AI
            </DropdownMenuItem>
          )}
          <DropdownMenuItem
            className={props.history ? "bg-muted font-medium" : undefined}
            aria-current={props.history ? "page" : undefined}
            onClick={() => {
              if (!props.history) props.onHistory();
            }}
          >
            <History />
            Historia nauki
          </DropdownMenuItem>
          <DropdownMenuItem
            disabled={flashcardsDisabled}
            onClick={props.onFlashcards}
          >
            <Layers3 />
            Rozpocznij fiszki
          </DropdownMenuItem>
          <DropdownMenuItem disabled={testDisabled} onClick={props.onTest}>
            <BookOpenCheck />
            Rozpocznij test
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </AppHeaderActions>
  );
}
