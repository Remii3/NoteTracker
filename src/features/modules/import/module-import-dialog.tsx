import { UnsavedChangesDialog } from "@/components/unsaved-changes-dialog";
import { ModalStatus } from "@/components/modal-status";
import { useUnsavedChanges } from "@/hooks/use-unsaved-changes";
import { Alert, AlertDescription } from "@/components/ui/alert";
import {
  useEffect,
  useRef,
  useState,
  type ChangeEvent,
  type DragEvent,
} from "react";
import {
  ArrowLeft,
  BookOpen,
  BookOpenText,
  Check,
  ChevronDown,
  ChevronRight,
  FileCheck2,
  FileText,
  FileUp,
  Layers3,
  LoaderCircle,
  Pencil,
  Trash2,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import {
  useRichTextModule,
  type RichTextModule,
} from "@/features/notes/hooks/use-rich-text-module";
import { cn } from "@/lib/utils";
import { QuestionFormFields } from "@/features/questions/components/question-form-fields";
import { validateQuestionForm } from "@/features/questions/model/question-form";
import { MODULE_NAME_MAX_LENGTH } from "../lib/module-validation";
import { parseAnkiFile } from "./anki-import";
import { parseDocxFile } from "./docx-import";
import {
  normalizeContentImportDraft,
  normalizeQuestionImportDraft,
  MAX_QUESTION_FIELD_LENGTH,
  type ContentModuleImportDraft,
  type QuestionModuleImportDraft,
  type ModuleImportDraft,
} from "./import-model";
import {
  parseQuizletText,
  type QuizletRowSeparator,
  type QuizletTermSeparator,
} from "./quizlet-import";

type Props = {
  existingModuleNames: string[];
  onClose: () => void;
  onImport: (draft: ModuleImportDraft) => Promise<void>;
  allowedSources?: SupportedImportSource[];
  destination?: "new-module" | "current-module";
  targetModuleName?: string;
};

type ImportStep = "source" | "preview";
export type SupportedImportSource = "docx" | "quizlet" | "anki";
type PreviewSelection = { chapter: number; topic: number };

const ALL_IMPORT_SOURCES: SupportedImportSource[] = ["docx", "quizlet", "anki"];

export function ModuleImportDialog({
  existingModuleNames,
  onClose,
  onImport,
  allowedSources = ALL_IMPORT_SOURCES,
  destination = "new-module",
  targetModuleName,
}: Props) {
  const importsIntoCurrentModule = destination === "current-module";
  const [step, setStep] = useState<ImportStep>("source");
  const [source, setSource] = useState<SupportedImportSource>(
    allowedSources[0] ?? "docx",
  );
  const [draft, setDraft] = useState<ModuleImportDraft | null>(null);
  const [fileName, setFileName] = useState<string | null>(null);
  const [ankiFileName, setAnkiFileName] = useState<string | null>(null);
  const [quizletName, setQuizletName] = useState(
    targetModuleName ?? "Import z Quizleta",
  );
  const [quizletText, setQuizletText] = useState("");
  const [quizletTermSeparator, setQuizletTermSeparator] =
    useState<QuizletTermSeparator>("auto");
  const [quizletRowSeparator, setQuizletRowSeparator] =
    useState<QuizletRowSeparator>("newline");
  const [quizletSwapSides, setQuizletSwapSides] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [isParsing, setIsParsing] = useState(false);
  const [isImporting, setIsImporting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [preview, setPreview] = useState<PreviewSelection>({
    chapter: 0,
    topic: 0,
  });
  const { richTextModule } = useRichTextModule(true);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const ankiFileInputRef = useRef<HTMLInputElement>(null);
  const contentDraft = draft?.kind === "content" ? draft : null;
  const selectedTopic =
    contentDraft?.chapters[preview.chapter]?.topics[preview.topic];
  const validationError = draft ? validateDraft(draft) : null;
  const topicsCount =
    contentDraft?.chapters.reduce(
      (sum, chapter) => sum + chapter.topics.length,
      0,
    ) ?? 0;

  const titleRef = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    titleRef.current?.focus();
  }, [step]);
  const pending = useRef(false);
  const close = useUnsavedChanges({
    dirty: Boolean(draft || quizletText.trim() || fileName || ankiFileName),
    busy: () => pending.current,
    onClose,
  });
  function applyDestination<T extends ModuleImportDraft>(parsed: T): T {
    if (!importsIntoCurrentModule || !targetModuleName?.trim()) return parsed;
    return { ...parsed, name: targetModuleName.trim() };
  }

  async function readDocx(file: File) {
    if (pending.current) return;
    pending.current = true;
    setError(null);
    setIsParsing(true);
    try {
      const parsed = await parseDocxFile(file, existingModuleNames);
      const firstChapterWithTopic = Math.max(
        0,
        parsed.chapters.findIndex((chapter) => chapter.topics.length > 0),
      );
      setDraft(applyDestination(parsed));
      setFileName(file.name);
      setPreview({ chapter: firstChapterWithTopic, topic: 0 });
      setStep("preview");
    } catch (parseError) {
      setError(
        parseError instanceof Error
          ? parseError.message
          : "Nie udało się odczytać dokumentu Word.",
      );
    } finally {
      pending.current = false;
      setIsParsing(false);
    }
  }

  function selectDocx(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (file) void readDocx(file);
  }

  function dropDocx(event: DragEvent<HTMLButtonElement>) {
    event.preventDefault();
    setIsDragging(false);
    const file = event.dataTransfer.files?.[0];
    if (file) void readDocx(file);
  }

  async function readAnki(file: File) {
    if (pending.current) return;
    pending.current = true;
    setError(null);
    setIsParsing(true);
    try {
      const parsed = await parseAnkiFile(file, existingModuleNames);
      setDraft(applyDestination(parsed));
      setAnkiFileName(file.name);
      setStep("preview");
    } catch (parseError) {
      setError(
        parseError instanceof Error
          ? parseError.message
          : "Nie udało się odczytać eksportu Anki.",
      );
    } finally {
      pending.current = false;
      setIsParsing(false);
    }
  }

  function selectAnki(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (file) void readAnki(file);
  }

  function dropAnki(event: DragEvent<HTMLButtonElement>) {
    event.preventDefault();
    setIsDragging(false);
    const file = event.dataTransfer.files?.[0];
    if (file) void readAnki(file);
  }

  function prepareQuizletPreview() {
    if (pending.current) return;
    setError(null);
    try {
      const parsed = parseQuizletText(
        quizletText,
        quizletName,
        existingModuleNames,
        {
          termSeparator: quizletTermSeparator,
          rowSeparator: quizletRowSeparator,
          swapSides: quizletSwapSides,
        },
      );
      setDraft(applyDestination(parsed));
      setStep("preview");
    } catch (parseError) {
      setError(
        parseError instanceof Error
          ? parseError.message
          : "Nie udało się odczytać tekstu z Quizleta.",
      );
    }
  }

  async function submit() {
    if (pending.current) return;
    if (!draft || validationError) {
      setError(validationError);
      return;
    }
    const normalized =
      draft.kind === "content"
        ? normalizeContentImportDraft(draft)
        : normalizeQuestionImportDraft(draft);
    setDraft(normalized);
    pending.current = true;
    setIsImporting(true);
    setError(null);
    try {
      await onImport(normalized);
    } catch {
      setError("Nie udało się zaimportować materiałów. Spróbuj ponownie.");
      pending.current = false;
      setIsImporting(false);
    }
  }

  return (
    <Dialog open onOpenChange={(open) => !open && close.requestClose()}>
      <DialogContent
        initialFocus={titleRef}
        showCloseButton={!isParsing && !isImporting}
        className="flex h-[calc(100dvh-1rem)] w-[calc(100%-1rem)] max-w-none flex-col gap-3 overflow-hidden p-3 sm:h-[min(52rem,calc(100dvh-2rem))] sm:w-[calc(100%-2rem)] sm:max-w-[70rem] sm:gap-5 sm:p-6"
      >
        <UnsavedChangesDialog {...close.dialogProps} />
        <ModalStatus
          message={
            isParsing
              ? "Odczytywanie pliku…"
              : isImporting
                ? "Importowanie materiałów…"
                : undefined
          }
        />
        <DialogHeader className="shrink-0 pr-10">
          <DialogTitle ref={titleRef} tabIndex={-1}>
            {importsIntoCurrentModule ? "Importuj materiały" : "Importuj moduł"}
          </DialogTitle>
          <DialogDescription>
            {step === "preview"
              ? importsIntoCurrentModule
                ? `Sprawdź materiały przed dodaniem ich do modułu „${targetModuleName ?? ""}”.`
                : "Sprawdź materiały przed utworzeniem modułu."
              : "Wybierz źródło materiałów, a następnie sprawdź wynik importu."}
          </DialogDescription>
        </DialogHeader>

        <ImportSteps currentStep={step === "source" ? 1 : 2} />

        <fieldset
          aria-label={
            step === "source" ? "Źródło materiałów" : "Podgląd importu"
          }
          aria-busy={isParsing || isImporting}
          disabled={isParsing || isImporting}
          className="flex min-h-0 min-w-0 flex-1 flex-col gap-4 overflow-x-hidden overflow-y-auto overscroll-contain lg:overflow-hidden"
        >
          {step === "preview" && draft ? (
            draft.kind === "content" ? (
              <ContentImportPreview
                draft={draft}
                selectedTopic={selectedTopic}
                preview={preview}
                topicsCount={topicsCount}
                isImporting={isImporting}
                richTextModule={richTextModule}
                showModuleName={!importsIntoCurrentModule}
                onDraftChange={setDraft}
                onPreviewChange={setPreview}
                onErrorClear={() => setError(null)}
              />
            ) : (
              <QuestionImportPreview
                draft={draft}
                isImporting={isImporting}
                showModuleName={!importsIntoCurrentModule}
                onDraftChange={setDraft}
                onErrorClear={() => setError(null)}
              />
            )
          ) : (
            <ImportSourceStep
              source={source}
              allowedSources={allowedSources}
              showModuleName={!importsIntoCurrentModule}
              draftReady={draft?.source === source}
              fileName={fileName}
              ankiFileName={ankiFileName}
              isDragging={isDragging}
              isParsing={isParsing}
              quizletName={quizletName}
              quizletText={quizletText}
              quizletTermSeparator={quizletTermSeparator}
              quizletRowSeparator={quizletRowSeparator}
              quizletSwapSides={quizletSwapSides}
              fileInputRef={fileInputRef}
              ankiFileInputRef={ankiFileInputRef}
              onSourceChange={(nextSource) => {
                setSource(nextSource);
                setError(null);
              }}
              onDragStateChange={setIsDragging}
              onDrop={dropDocx}
              onFileChange={selectDocx}
              onAnkiDrop={dropAnki}
              onAnkiFileChange={selectAnki}
              onQuizletNameChange={setQuizletName}
              onQuizletTextChange={setQuizletText}
              onQuizletTermSeparatorChange={setQuizletTermSeparator}
              onQuizletRowSeparatorChange={setQuizletRowSeparator}
              onQuizletSwapSidesChange={setQuizletSwapSides}
            />
          )}
        </fieldset>
        {(error || (step === "preview" && validationError)) && (
          <Alert
            variant="destructive"
            className="max-h-[20dvh] shrink-0 overflow-y-auto [overflow-wrap:anywhere]"
          >
            <AlertDescription>{error ?? validationError}</AlertDescription>
          </Alert>
        )}
        <DialogFooter className="shrink-0 border-t pt-3 [&>button]:w-full sm:pt-4 sm:[&>button]:w-auto">
          {step === "preview" ? (
            <>
              <Button
                type="button"
                variant="outline"
                disabled={isImporting}
                onClick={() => {
                  setStep("source");
                  setError(null);
                }}
              >
                <ArrowLeft /> Wróć do importu
              </Button>
              <Button
                type="button"
                disabled={Boolean(validationError)}
                loading={isImporting}
                loadingText="Importowanie…"
                onClick={() => void submit()}
              >
                {importsIntoCurrentModule
                  ? "Dodaj do modułu"
                  : "Importuj moduł"}
              </Button>
            </>
          ) : (
            <>
              <Button
                type="button"
                variant="outline"
                disabled={isParsing}
                onClick={close.requestClose}
              >
                Anuluj
              </Button>
              {source === "quizlet" ? (
                <Button
                  type="button"
                  disabled={isParsing}
                  onClick={prepareQuizletPreview}
                >
                  Przejdź do podglądu
                </Button>
              ) : (
                draft?.source === source && (
                  <Button
                    type="button"
                    disabled={isParsing}
                    onClick={() => {
                      setStep("preview");
                      setError(null);
                    }}
                  >
                    Przejdź do podglądu
                  </Button>
                )
              )}
            </>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function ImportSteps({ currentStep }: { currentStep: 1 | 2 }) {
  const steps = [
    { number: 1, label: "Import" },
    { number: 2, label: "Podgląd" },
  ] as const;

  return (
    <ol
      className="relative mx-auto grid w-full max-w-md shrink-0 grid-cols-2"
      aria-label="Postęp importu"
    >
      <span
        className="absolute top-3 right-1/4 left-1/4 h-px bg-border"
        aria-hidden="true"
      />
      <span
        className={cn(
          "absolute top-3 left-1/4 h-px bg-primary transition-[width]",
          currentStep === 2 ? "w-1/2" : "w-0",
        )}
        aria-hidden="true"
      />
      {steps.map((item) => {
        const completed = item.number < currentStep;
        const current = item.number === currentStep;
        return (
          <li
            key={item.number}
            className="relative z-10 flex flex-col items-center gap-2 text-center text-xs font-medium"
            aria-current={current ? "step" : undefined}
          >
            <span
              className={cn(
                "flex size-6 items-center justify-center rounded-full border bg-background transition-colors",
                (completed || current) &&
                  "border-primary bg-primary text-primary-foreground",
                !completed && !current && "text-muted-foreground",
              )}
            >
              {completed ? <Check className="size-3.5" /> : item.number}
            </span>
            <span
              className={current ? "text-foreground" : "text-muted-foreground"}
            >
              {item.label}
            </span>
          </li>
        );
      })}
    </ol>
  );
}

type ImportSourceStepProps = {
  source: SupportedImportSource;
  allowedSources: SupportedImportSource[];
  showModuleName: boolean;
  draftReady: boolean;
  fileName: string | null;
  ankiFileName: string | null;
  isDragging: boolean;
  isParsing: boolean;
  quizletName: string;
  quizletText: string;
  quizletTermSeparator: QuizletTermSeparator;
  quizletRowSeparator: QuizletRowSeparator;
  quizletSwapSides: boolean;
  fileInputRef: React.RefObject<HTMLInputElement | null>;
  ankiFileInputRef: React.RefObject<HTMLInputElement | null>;
  onSourceChange: (source: SupportedImportSource) => void;
  onDragStateChange: (dragging: boolean) => void;
  onDrop: (event: DragEvent<HTMLButtonElement>) => void;
  onFileChange: (event: ChangeEvent<HTMLInputElement>) => void;
  onAnkiDrop: (event: DragEvent<HTMLButtonElement>) => void;
  onAnkiFileChange: (event: ChangeEvent<HTMLInputElement>) => void;
  onQuizletNameChange: (name: string) => void;
  onQuizletTextChange: (text: string) => void;
  onQuizletTermSeparatorChange: (separator: QuizletTermSeparator) => void;
  onQuizletRowSeparatorChange: (separator: QuizletRowSeparator) => void;
  onQuizletSwapSidesChange: (swap: boolean) => void;
};

function ImportSourceStep({
  source,
  allowedSources,
  showModuleName,
  draftReady,
  fileName,
  ankiFileName,
  isDragging,
  isParsing,
  quizletName,
  quizletText,
  quizletTermSeparator,
  quizletRowSeparator,
  quizletSwapSides,
  fileInputRef,
  ankiFileInputRef,
  onSourceChange,
  onDragStateChange,
  onDrop,
  onFileChange,
  onAnkiDrop,
  onAnkiFileChange,
  onQuizletNameChange,
  onQuizletTextChange,
  onQuizletTermSeparatorChange,
  onQuizletRowSeparatorChange,
  onQuizletSwapSidesChange,
}: ImportSourceStepProps) {
  return (
    <div className="min-w-0 shrink-0 py-1 lg:min-h-0 lg:flex-1 lg:overflow-y-auto lg:py-2">
      <div
        className={cn(
          "grid grid-cols-1 gap-3",
          allowedSources.length === 1
            ? "max-w-sm"
            : allowedSources.length === 2
              ? "sm:grid-cols-2"
              : "sm:grid-cols-3",
        )}
        role="group"
        aria-label="Źródło importu"
      >
        {allowedSources.includes("docx") && (
          <SourceCard
            active={source === "docx"}
            icon={<FileText />}
            title="Microsoft Word"
            description="Dokument DOCX"
            onClick={() => onSourceChange("docx")}
          />
        )}
        {allowedSources.includes("quizlet") && (
          <SourceCard
            active={source === "quizlet"}
            icon={<BookOpenText />}
            title="Quizlet"
            description="Skopiowany tekst"
            onClick={() => onSourceChange("quizlet")}
          />
        )}
        {allowedSources.includes("anki") && (
          <SourceCard
            active={source === "anki"}
            icon={<Layers3 />}
            title="Anki"
            description="APKG, TXT lub CSV"
            onClick={() => onSourceChange("anki")}
          />
        )}
      </div>

      {source === "docx" ? (
        <WordSourceForm
          draftReady={draftReady}
          fileName={fileName}
          isDragging={isDragging}
          isParsing={isParsing}
          fileInputRef={fileInputRef}
          onDragStateChange={onDragStateChange}
          onDrop={onDrop}
          onFileChange={onFileChange}
        />
      ) : source === "quizlet" ? (
        <QuizletSourceForm
          name={quizletName}
          showModuleName={showModuleName}
          text={quizletText}
          termSeparator={quizletTermSeparator}
          rowSeparator={quizletRowSeparator}
          swapSides={quizletSwapSides}
          onNameChange={onQuizletNameChange}
          onTextChange={onQuizletTextChange}
          onTermSeparatorChange={onQuizletTermSeparatorChange}
          onRowSeparatorChange={onQuizletRowSeparatorChange}
          onSwapSidesChange={onQuizletSwapSidesChange}
        />
      ) : (
        <AnkiSourceForm
          draftReady={draftReady}
          fileName={ankiFileName}
          isDragging={isDragging}
          isParsing={isParsing}
          fileInputRef={ankiFileInputRef}
          onDragStateChange={onDragStateChange}
          onDrop={onAnkiDrop}
          onFileChange={onAnkiFileChange}
        />
      )}
    </div>
  );
}

function SourceCard({
  active,
  icon,
  title,
  description,
  onClick,
}: {
  active: boolean;
  icon: React.ReactNode;
  title: string;
  description: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      className={cn(
        "flex items-center gap-3 rounded-xl border p-3 text-left outline-none transition-colors focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 sm:p-4",
        active
          ? "border-primary bg-primary/5"
          : "bg-background hover:bg-muted/40",
      )}
      aria-label={`${title}: ${description}`}
      aria-pressed={active}
      onClick={onClick}
    >
      <span
        className={cn(
          "shrink-0 rounded-lg border bg-background p-2.5",
          active ? "text-primary" : "text-muted-foreground",
        )}
      >
        {icon}
      </span>
      <span className="min-w-0">
        <span className="block font-semibold">{title}</span>
        <span className="block truncate text-xs text-muted-foreground">
          {description}
        </span>
      </span>
    </button>
  );
}

function WordSourceForm({
  draftReady,
  fileName,
  isDragging,
  isParsing,
  fileInputRef,
  onDragStateChange,
  onDrop,
  onFileChange,
}: Pick<
  ImportSourceStepProps,
  | "draftReady"
  | "fileName"
  | "isDragging"
  | "isParsing"
  | "fileInputRef"
  | "onDragStateChange"
  | "onDrop"
  | "onFileChange"
>) {
  return (
    <div className="mt-4 grid min-w-0 items-stretch gap-4 lg:mt-5 lg:grid-cols-[minmax(0,1fr)_minmax(15rem,20rem)] lg:gap-5">
      <section className="flex min-w-0 flex-col rounded-xl border bg-muted/10 p-4 sm:min-h-80 sm:p-7">
        <div>
          <h3 className="font-semibold">Wybierz dokument</h3>
          <p className="mt-1 text-sm text-muted-foreground">
            Możesz przeciągnąć plik do pola albo wybrać go z urządzenia.
          </p>
        </div>
        <input
          ref={fileInputRef}
          name="docxFile"
          aria-label="Dokument Word DOCX"
          className="sr-only"
          type="file"
          accept=".docx,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
          tabIndex={-1}
          onChange={onFileChange}
        />
        <button
          type="button"
          className={cn(
            "mt-4 flex min-h-36 min-w-0 flex-1 flex-col sm:min-h-52 items-center justify-center rounded-xl border-2 border-dashed px-6 py-8 text-center outline-none transition-colors focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50",
            isDragging && "border-primary bg-primary/5",
            draftReady &&
              !isDragging &&
              "border-emerald-500/50 bg-emerald-500/5",
            !draftReady &&
              !isDragging &&
              "border-border hover:border-primary/60 hover:bg-muted/30",
          )}
          disabled={isParsing}
          aria-describedby="docx-format-help"
          onClick={() => fileInputRef.current?.click()}
          onDragEnter={(event) => {
            event.preventDefault();
            onDragStateChange(true);
          }}
          onDragOver={(event) => event.preventDefault()}
          onDragLeave={(event) => {
            if (!event.currentTarget.contains(event.relatedTarget as Node))
              onDragStateChange(false);
          }}
          onDrop={onDrop}
        >
          {isParsing ? (
            <LoaderCircle className="size-9 animate-spin text-primary" />
          ) : draftReady ? (
            <FileCheck2 className="size-9 text-emerald-600" />
          ) : (
            <FileUp className="size-9 text-primary" />
          )}
          <span className="mt-4 max-w-full font-medium [overflow-wrap:anywhere]">
            {isParsing
              ? "Odczytywanie dokumentu…"
              : draftReady
                ? fileName
                : "Przeciągnij tutaj plik DOCX"}
          </span>
          <span className="mt-1 max-w-full text-sm text-muted-foreground [overflow-wrap:anywhere]">
            {draftReady
              ? "Dokument jest gotowy. Kliknij, aby wybrać inny plik."
              : "lub kliknij, aby wybrać plik"}
          </span>
        </button>
        <p id="docx-format-help" className="mt-3 text-xs text-muted-foreground">
          Obsługiwany format: Microsoft Word (.docx)
        </p>
      </section>

      <aside className="min-w-0 rounded-xl border bg-muted/20 p-4 [overflow-wrap:anywhere] sm:p-6">
        <div className="flex items-start gap-3">
          <div className="rounded-lg border bg-background p-2.5 text-primary">
            <FileText className="size-5" />
          </div>
          <div>
            <h3 className="font-semibold">Microsoft Word</h3>
            <p className="mt-1 text-sm text-muted-foreground">
              Import modułu z DOCX
            </p>
          </div>
        </div>
        <ul className="mt-6 space-y-3 text-sm text-muted-foreground">
          <li className="flex gap-2">
            <Check className="mt-0.5 size-4 shrink-0 text-primary" />
            Rozdziały i tematy zostaną odczytane ze struktury dokumentu.
          </li>
          <li className="flex gap-2">
            <Check className="mt-0.5 size-4 shrink-0 text-primary" />
            Nazwę modułu ustawimy na podstawie nazwy pliku.
          </li>
          <li className="flex gap-2">
            <Check className="mt-0.5 size-4 shrink-0 text-primary" />
            Przed importem możesz poprawić nazwy i przejrzeć treść.
          </li>
        </ul>
      </aside>
    </div>
  );
}

type QuizletSourceFormProps = {
  name: string;
  showModuleName: boolean;
  text: string;
  termSeparator: QuizletTermSeparator;
  rowSeparator: QuizletRowSeparator;
  swapSides: boolean;
  onNameChange: (name: string) => void;
  onTextChange: (text: string) => void;
  onTermSeparatorChange: (separator: QuizletTermSeparator) => void;
  onRowSeparatorChange: (separator: QuizletRowSeparator) => void;
  onSwapSidesChange: (swap: boolean) => void;
};

function QuizletSourceForm({
  name,
  showModuleName,
  text,
  termSeparator,
  rowSeparator,
  swapSides,
  onNameChange,
  onTextChange,
  onTermSeparatorChange,
  onRowSeparatorChange,
  onSwapSidesChange,
}: QuizletSourceFormProps) {
  return (
    <div className="mt-4 grid min-w-0 items-stretch gap-4 lg:mt-5 lg:grid-cols-[minmax(0,1fr)_minmax(15rem,20rem)] lg:gap-5">
      <section className="min-w-0 rounded-xl border bg-muted/10 p-4 sm:p-7">
        {showModuleName && (
          <label className="block space-y-2 text-sm font-medium">
            <span>Nazwa modułu</span>
            <Input
              name="quizletName"
              value={name}
              maxLength={MODULE_NAME_MAX_LENGTH}
              onChange={(event) => onNameChange(event.target.value)}
            />
          </label>
        )}
        <label
          className={cn(
            "block space-y-2 text-sm font-medium",
            showModuleName && "mt-5",
          )}
        >
          <span>Fiszki z Quizleta</span>
          <Textarea
            className="min-h-36 w-full min-w-0 resize-y font-mono text-sm sm:min-h-52"
            name="quizletText"
            value={text}
            placeholder={
              "Mitochondrium\tElektrownia komórki\nJądro\tPrzechowuje DNA"
            }
            onChange={(event) => onTextChange(event.target.value)}
          />
        </label>

        <div className="mt-5 grid gap-4 sm:grid-cols-2">
          <label className="space-y-2 text-sm font-medium">
            <span>Termin i definicja</span>
            <select
              className="h-9 w-full rounded-md border border-input bg-background px-2.5 text-sm shadow-xs outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
              name="termSeparator"
              value={termSeparator}
              onChange={(event) =>
                onTermSeparatorChange(
                  event.target.value as QuizletTermSeparator,
                )
              }
            >
              <option value="auto">Wykryj automatycznie</option>
              <option value="tab">Tabulator</option>
              <option value="comma">Przecinek</option>
              <option value="dash">Myślnik</option>
            </select>
          </label>
          <label className="space-y-2 text-sm font-medium">
            <span>Kolejne fiszki</span>
            <select
              className="h-9 w-full rounded-md border border-input bg-background px-2.5 text-sm shadow-xs outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
              name="rowSeparator"
              value={rowSeparator}
              onChange={(event) =>
                onRowSeparatorChange(event.target.value as QuizletRowSeparator)
              }
            >
              <option value="newline">Nowa linia</option>
              <option value="semicolon">Średnik</option>
            </select>
          </label>
        </div>

        <label className="mt-5 flex cursor-pointer items-center gap-3 text-sm">
          <input
            type="checkbox"
            className="size-4 accent-primary"
            name="swapSides"
            checked={swapSides}
            onChange={(event) => onSwapSidesChange(event.target.checked)}
          />
          Zamień termin z definicją
        </label>
      </section>

      <aside className="min-w-0 rounded-xl border bg-muted/20 p-4 [overflow-wrap:anywhere] sm:p-6">
        <div className="flex items-start gap-3">
          <div className="rounded-lg border bg-background p-2.5 text-primary">
            <BookOpenText className="size-5" />
          </div>
          <div>
            <h3 className="font-semibold">Quizlet</h3>
            <p className="mt-1 text-sm text-muted-foreground">
              Import przez kopiowanie tekstu
            </p>
          </div>
        </div>
        <ol className="mt-6 list-decimal space-y-3 pl-4 text-sm text-muted-foreground">
          <li>Otwórz własny zestaw na stronie Quizleta.</li>
          <li>Wybierz eksport i skopiuj terminy z definicjami.</li>
          <li>Wklej tekst, ustaw separatory i sprawdź podgląd.</li>
        </ol>
        <div className="mt-6 rounded-lg border bg-background p-3 text-xs text-muted-foreground">
          Każdy wiersz zostanie zapisany jako fiszka z jedną poprawną
          odpowiedzią.
        </div>
      </aside>
    </div>
  );
}

function AnkiSourceForm({
  draftReady,
  fileName,
  isDragging,
  isParsing,
  fileInputRef,
  onDragStateChange,
  onDrop,
  onFileChange,
}: Pick<
  ImportSourceStepProps,
  "draftReady" | "isDragging" | "isParsing" | "onDragStateChange"
> & {
  fileName: string | null;
  fileInputRef: React.RefObject<HTMLInputElement | null>;
  onDrop: (event: DragEvent<HTMLButtonElement>) => void;
  onFileChange: (event: ChangeEvent<HTMLInputElement>) => void;
}) {
  return (
    <div className="mt-4 grid min-w-0 items-stretch gap-4 lg:mt-5 lg:grid-cols-[minmax(0,1fr)_minmax(15rem,20rem)] lg:gap-5">
      <section className="flex min-w-0 flex-col rounded-xl border bg-muted/10 p-4 sm:min-h-80 sm:p-7">
        <div>
          <h3 className="font-semibold">Wybierz eksport Anki</h3>
          <p className="mt-1 text-sm text-muted-foreground">
            Przeciągnij plik z notatkami albo wybierz go z urządzenia.
          </p>
        </div>
        <input
          ref={fileInputRef}
          className="sr-only"
          type="file"
          accept=".apkg,.txt,.csv,application/zip,text/plain,text/csv"
          name="ankiFile"
          aria-label="Plik eksportu Anki"
          tabIndex={-1}
          onChange={onFileChange}
        />
        <button
          type="button"
          className={cn(
            "mt-4 flex min-h-36 min-w-0 flex-1 flex-col sm:min-h-52 items-center justify-center rounded-xl border-2 border-dashed px-6 py-8 text-center outline-none transition-colors focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50",
            isDragging && "border-primary bg-primary/5",
            draftReady &&
              !isDragging &&
              "border-emerald-500/50 bg-emerald-500/5",
            !draftReady &&
              !isDragging &&
              "border-border hover:border-primary/60 hover:bg-muted/30",
          )}
          disabled={isParsing}
          aria-describedby="anki-format-help"
          onClick={() => fileInputRef.current?.click()}
          onDragEnter={(event) => {
            event.preventDefault();
            onDragStateChange(true);
          }}
          onDragOver={(event) => event.preventDefault()}
          onDragLeave={(event) => {
            if (!event.currentTarget.contains(event.relatedTarget as Node)) {
              onDragStateChange(false);
            }
          }}
          onDrop={onDrop}
        >
          {isParsing ? (
            <LoaderCircle className="size-9 animate-spin text-primary" />
          ) : draftReady ? (
            <FileCheck2 className="size-9 text-emerald-600" />
          ) : (
            <FileUp className="size-9 text-primary" />
          )}
          <span className="mt-4 max-w-full font-medium [overflow-wrap:anywhere]">
            {isParsing
              ? "Odczytywanie eksportu…"
              : draftReady
                ? fileName
                : "Przeciągnij eksport Anki"}
          </span>
          <span className="mt-1 max-w-full text-sm text-muted-foreground [overflow-wrap:anywhere]">
            {draftReady
              ? "Eksport jest gotowy. Kliknij, aby wybrać inny plik."
              : "lub kliknij, aby wybrać plik"}
          </span>
        </button>
        <p id="anki-format-help" className="mt-3 text-xs text-muted-foreground">
          Obsługiwane formaty: paczka Anki (.apkg) oraz eksport tekstowy (.txt
          lub .csv)
        </p>
      </section>

      <aside className="min-w-0 rounded-xl border bg-muted/20 p-4 [overflow-wrap:anywhere] sm:p-6">
        <div className="flex items-start gap-3">
          <div className="rounded-lg border bg-background p-2.5 text-primary">
            <Layers3 className="size-5" />
          </div>
          <div>
            <h3 className="font-semibold">Anki</h3>
            <p className="mt-1 text-sm text-muted-foreground">
              Import notatek jako fiszek
            </p>
          </div>
        </div>
        <ol className="mt-6 list-decimal space-y-3 pl-4 text-sm text-muted-foreground">
          <li>W Anki wybierz talię i otwórz eksport.</li>
          <li>Wybierz paczkę Anki lub „Notes in Plain Text”.</li>
          <li>Zapisz plik i dodaj go tutaj.</li>
        </ol>
        <div className="mt-6 rounded-lg border bg-background p-3 text-xs text-muted-foreground">
          Pierwsze dwa pola notatki staną się przodem i tyłem fiszki. Luki cloze
          z paczek .apkg zostaną rozbite na osobne fiszki.
        </div>
      </aside>
    </div>
  );
}

type ContentImportPreviewProps = {
  draft: ContentModuleImportDraft;
  selectedTopic:
    ContentModuleImportDraft["chapters"][number]["topics"][number] | undefined;
  preview: PreviewSelection;
  topicsCount: number;
  isImporting: boolean;
  richTextModule: RichTextModule | null;
  showModuleName: boolean;
  onDraftChange: (draft: ContentModuleImportDraft) => void;
  onPreviewChange: (preview: PreviewSelection) => void;
  onErrorClear: () => void;
};

function ContentImportPreview({
  draft,
  selectedTopic,
  preview,
  topicsCount,
  isImporting,
  richTextModule,
  showModuleName,
  onDraftChange,
  onPreviewChange,
  onErrorClear,
}: ContentImportPreviewProps) {
  const [expandedChapters, setExpandedChapters] = useState<Set<number>>(
    () => new Set([preview.chapter]),
  );
  const [editingChapter, setEditingChapter] = useState<number | null>(null);

  function updateChapter(chapterIndex: number, title: string) {
    onDraftChange({
      ...draft,
      chapters: draft.chapters.map((chapter, index) =>
        index === chapterIndex ? { ...chapter, title } : chapter,
      ),
    });
    onErrorClear();
  }

  function updateTopic(title: string) {
    onDraftChange({
      ...draft,
      chapters: draft.chapters.map((chapter, chapterIndex) =>
        chapterIndex === preview.chapter
          ? {
              ...chapter,
              topics: chapter.topics.map((topic, topicIndex) =>
                topicIndex === preview.topic ? { ...topic, title } : topic,
              ),
            }
          : chapter,
      ),
    });
    onErrorClear();
  }

  function toggleChapter(chapterIndex: number) {
    setExpandedChapters((current) => {
      const next = new Set(current);
      if (next.has(chapterIndex)) next.delete(chapterIndex);
      else next.add(chapterIndex);
      return next;
    });
  }

  function selectTopic(chapter: number, topic: number) {
    setExpandedChapters((current) => new Set(current).add(chapter));
    onPreviewChange({ chapter, topic });
  }

  return (
    <div className="grid min-w-0 shrink-0 gap-4 lg:min-h-0 lg:flex-1 lg:grid-cols-[minmax(0,0.85fr)_minmax(0,1.15fr)] lg:grid-rows-1 lg:gap-5 lg:overflow-hidden">
      <section className="max-h-64 min-w-0 overflow-y-auto overscroll-contain rounded-xl border bg-muted/10 p-3 sm:p-5 lg:max-h-none lg:min-h-0">
        <div className="space-y-4">
          {showModuleName && (
            <label className="block space-y-2 text-sm font-medium">
              <span>Nazwa modułu</span>
              <Input
                name="moduleName"
                value={draft.name}
                maxLength={MODULE_NAME_MAX_LENGTH}
                disabled={isImporting}
                aria-invalid={!draft.name.trim()}
                onChange={(event) => {
                  onDraftChange({ ...draft, name: event.target.value });
                  onErrorClear();
                }}
              />
            </label>
          )}

          <p className="text-xs text-muted-foreground">
            Wykryto{" "}
            {formatCount(
              draft.chapters.length,
              "rozdział",
              "rozdziały",
              "rozdziałów",
            )}{" "}
            i {formatCount(topicsCount, "temat", "tematy", "tematów")}.
          </p>

          {draft.warnings.length > 0 && (
            <div className="rounded-md border border-amber-500/40 bg-amber-500/10 p-3 text-xs">
              <p className="font-medium">Uwagi do dokumentu:</p>
              <ul className="mt-1 list-disc space-y-1 pl-4 text-muted-foreground">
                {draft.warnings.map((warning, index) => (
                  <li key={`${warning}-${index}`}>{warning}</li>
                ))}
              </ul>
            </div>
          )}
        </div>

        <div className="mt-5">
          <h3 className="mb-2 text-xs font-semibold tracking-wide text-muted-foreground uppercase">
            Struktura dokumentu
          </h3>
          <div className="overflow-hidden rounded-lg border bg-background">
            {draft.chapters.map((chapter, chapterIndex) => {
              const hasTopics = chapter.topics.length > 0;
              const expanded = hasTopics && expandedChapters.has(chapterIndex);
              return (
                <div key={chapterIndex} className="border-b last:border-b-0">
                  <div className="flex min-h-11 items-center gap-1 p-1">
                    {editingChapter === chapterIndex ? (
                      <Input
                        autoFocus
                        className="h-8"
                        name="chapterTitle"
                        value={chapter.title}
                        disabled={isImporting}
                        aria-label="Nazwa rozdziału"
                        aria-invalid={!chapter.title.trim()}
                        onBlur={() => setEditingChapter(null)}
                        onKeyDown={(event) => {
                          if (event.key === "Enter" || event.key === "Escape")
                            setEditingChapter(null);
                        }}
                        onChange={(event) =>
                          updateChapter(chapterIndex, event.target.value)
                        }
                      />
                    ) : hasTopics ? (
                      <Button
                        type="button"
                        variant="ghost"
                        className="h-9 min-w-0 flex-1 justify-start px-2"
                        aria-expanded={expanded}
                        onClick={() => toggleChapter(chapterIndex)}
                      >
                        {expanded ? <ChevronDown /> : <ChevronRight />}
                        <BookOpen className="text-primary" />
                        <span className="truncate">{chapter.title}</span>
                      </Button>
                    ) : (
                      <div className="flex h-9 min-w-0 flex-1 items-center gap-2 px-2 text-sm">
                        <BookOpen className="size-4 shrink-0 text-muted-foreground" />
                        <span className="truncate">{chapter.title}</span>
                        <span className="ml-auto shrink-0 text-xs text-muted-foreground">
                          Brak tematów
                        </span>
                      </div>
                    )}
                    {editingChapter !== chapterIndex && (
                      <Button
                        type="button"
                        size="icon-xs"
                        variant="ghost"
                        disabled={isImporting}
                        aria-label={`Edytuj nazwę rozdziału ${chapter.title}`}
                        onClick={() => setEditingChapter(chapterIndex)}
                      >
                        <Pencil />
                      </Button>
                    )}
                  </div>
                  {expanded && (
                    <div className="space-y-0.5 border-t bg-muted/10 p-1.5 pl-7">
                      {chapter.topics.map((topic, topicIndex) => {
                        const selected =
                          preview.chapter === chapterIndex &&
                          preview.topic === topicIndex;
                        return (
                          <Button
                            key={topicIndex}
                            type="button"
                            variant={selected ? "secondary" : "ghost"}
                            className="h-auto min-h-8 w-full justify-start px-2 py-1.5 text-left font-normal"
                            aria-pressed={selected}
                            onClick={() =>
                              selectTopic(chapterIndex, topicIndex)
                            }
                          >
                            <FileText className="shrink-0" />
                            <span className="truncate">{topic.title}</span>
                          </Button>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </section>

      <section className="min-w-0 rounded-xl border p-3 [overflow-wrap:anywhere] sm:p-5 lg:min-h-0 lg:overflow-y-auto">
        {selectedTopic ? (
          <>
            <label className="block space-y-2 text-sm font-medium">
              <span>Nazwa tematu</span>
              <Input
                name="topicTitle"
                value={selectedTopic.title}
                disabled={isImporting}
                aria-invalid={!selectedTopic.title.trim()}
                onChange={(event) => updateTopic(event.target.value)}
              />
            </label>
            <div className="mt-5 border-t pt-5">
              <h3 className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
                Podgląd treści
              </h3>
              <div className="mt-3 min-w-0 overflow-x-auto">
                {richTextModule ? (
                  <richTextModule.RichTextViewer
                    key={`${preview.chapter}:${preview.topic}`}
                    content={selectedTopic.content}
                  />
                ) : (
                  <PreviewSkeleton />
                )}
              </div>
            </div>
          </>
        ) : (
          <div className="flex min-h-64 items-center justify-center text-center text-sm text-muted-foreground">
            Wybierz temat z listy, aby wyświetlić jego treść.
          </div>
        )}
      </section>
    </div>
  );
}

function QuestionImportPreview({
  draft,
  isImporting,
  showModuleName,
  onDraftChange,
  onErrorClear,
}: {
  draft: QuestionModuleImportDraft;
  isImporting: boolean;
  showModuleName: boolean;
  onDraftChange: (draft: QuestionModuleImportDraft) => void;
  onErrorClear: () => void;
}) {
  const [selectedQuestion, setSelectedQuestion] = useState(0);
  const question = draft.questions[selectedQuestion];
  const testCount = draft.questions.filter(
    (item) => item.mode === "test",
  ).length;
  const chapterCount = new Set(
    draft.questions.map((item) => item.chapterTitle).filter(Boolean),
  ).size;
  const topicCount = new Set(
    draft.questions
      .filter((item) => item.chapterTitle && item.topicTitle)
      .map((item) => `${item.chapterTitle}\u0000${item.topicTitle}`),
  ).size;

  function updateQuestion(
    value: QuestionModuleImportDraft["questions"][number],
  ) {
    onDraftChange({
      ...draft,
      questions: draft.questions.map((item, index) =>
        index === selectedQuestion ? value : item,
      ),
    });
    onErrorClear();
  }

  function removeQuestion(index: number) {
    const questions = draft.questions.filter(
      (_, questionIndex) => questionIndex !== index,
    );
    onDraftChange({ ...draft, questions });
    setSelectedQuestion((current) => {
      if (!questions.length) return 0;
      if (index < current) return current - 1;
      if (index === current) return Math.min(current, questions.length - 1);
      return current;
    });
    onErrorClear();
  }

  return (
    <div className="grid min-w-0 shrink-0 gap-4 lg:min-h-0 lg:flex-1 lg:grid-cols-[minmax(0,0.85fr)_minmax(0,1.15fr)] lg:grid-rows-1 lg:gap-5 lg:overflow-hidden">
      <section className="max-h-64 min-w-0 overflow-y-auto overscroll-contain rounded-xl border bg-muted/10 p-3 sm:p-5 lg:max-h-none lg:min-h-0">
        {showModuleName && (
          <label className="block space-y-2 text-sm font-medium">
            <span>Nazwa modułu</span>
            <Input
              name="moduleName"
              value={draft.name}
              maxLength={MODULE_NAME_MAX_LENGTH}
              disabled={isImporting}
              aria-invalid={!draft.name.trim()}
              onChange={(event) => {
                onDraftChange({ ...draft, name: event.target.value });
                onErrorClear();
              }}
            />
          </label>
        )}

        <p
          className={cn(
            "text-xs text-muted-foreground",
            showModuleName && "mt-3",
          )}
        >
          Wykryto{" "}
          {formatCount(draft.questions.length, "pozycję", "pozycje", "pozycji")}
          :{" "}
          {formatCount(
            testCount,
            "pytanie testowe",
            "pytania testowe",
            "pytań testowych",
          )}{" "}
          i{" "}
          {formatCount(
            draft.questions.length - testCount,
            "fiszkę",
            "fiszki",
            "fiszek",
          )}
          {chapterCount > 0 && (
            <>
              {" "}
              w{" "}
              {formatCount(
                chapterCount,
                "rozdziale",
                "rozdziałach",
                "rozdziałach",
              )}
              {topicCount > 0 && (
                <>
                  {" "}
                  i {formatCount(topicCount, "temacie", "tematach", "tematach")}
                </>
              )}
            </>
          )}
          .
        </p>

        {draft.warnings.length > 0 && (
          <div className="mt-4 rounded-md border border-amber-500/40 bg-amber-500/10 p-3 text-xs">
            <p className="font-medium">Uwagi do importu:</p>
            <ul className="mt-1 list-disc space-y-1 pl-4 text-muted-foreground">
              {draft.warnings.map((warning, index) => (
                <li key={`${warning}-${index}`}>{warning}</li>
              ))}
            </ul>
          </div>
        )}

        <h3 className="mt-5 mb-2 text-xs font-semibold tracking-wide text-muted-foreground uppercase">
          Materiały
        </h3>
        <div className="space-y-1 rounded-lg border bg-background p-1.5">
          {draft.questions.map((item, index) => (
            <div
              key={index}
              className={cn(
                "flex items-center rounded-md",
                selectedQuestion === index && "bg-secondary",
              )}
            >
              <Button
                type="button"
                variant="ghost"
                className="h-auto min-h-10 min-w-0 flex-1 justify-start px-3 py-2 text-left font-normal hover:bg-transparent"
                aria-pressed={selectedQuestion === index}
                onClick={() => setSelectedQuestion(index)}
              >
                <span className="w-7 shrink-0 text-xs text-muted-foreground">
                  {index + 1}.
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate">{item.content}</span>
                  {item.chapterTitle && (
                    <span className="block truncate text-[11px] text-muted-foreground">
                      {item.chapterTitle}
                      {item.topicTitle ? ` / ${item.topicTitle}` : ""}
                    </span>
                  )}
                </span>
                <span className="ml-2 shrink-0 text-[10px] font-semibold tracking-wide text-muted-foreground uppercase">
                  {item.mode === "test" ? "Test" : "Fiszka"}
                </span>
              </Button>
              <Button
                type="button"
                size="icon-sm"
                variant="ghost"
                disabled={isImporting}
                aria-label={`Usuń pozycję ${index + 1}`}
                onClick={() => removeQuestion(index)}
              >
                <Trash2 />
              </Button>
            </div>
          ))}
          {!draft.questions.length && (
            <p className="px-3 py-6 text-center text-sm text-muted-foreground">
              Wszystkie proponowane materiały zostały usunięte.
            </p>
          )}
        </div>
      </section>

      <section className="min-w-0 rounded-xl border p-3 [overflow-wrap:anywhere] sm:p-5 lg:min-h-0 lg:overflow-y-auto">
        {question ? (
          <>
            <h3 className="mb-5 font-semibold">
              Pozycja {selectedQuestion + 1}
            </h3>
            {draft.source === "anki" && (
              <div className="mb-5 grid gap-4 border-b pb-5 sm:grid-cols-2">
                <label className="block space-y-2 text-sm font-medium">
                  <span>Rozdział z talii Anki</span>
                  <Input
                    name="questionChapterTitle"
                    value={question.chapterTitle ?? ""}
                    disabled={isImporting}
                    maxLength={MAX_QUESTION_FIELD_LENGTH}
                    onChange={(event) =>
                      updateQuestion({
                        ...question,
                        chapterTitle: event.target.value || undefined,
                        topicTitle: event.target.value.trim()
                          ? question.topicTitle
                          : undefined,
                      })
                    }
                  />
                </label>
                <label className="block space-y-2 text-sm font-medium">
                  <span>Temat z podtalii</span>
                  <Input
                    name="questionTopicTitle"
                    value={question.topicTitle ?? ""}
                    disabled={isImporting || !question.chapterTitle?.trim()}
                    maxLength={MAX_QUESTION_FIELD_LENGTH}
                    onChange={(event) =>
                      updateQuestion({
                        ...question,
                        topicTitle: event.target.value || undefined,
                      })
                    }
                  />
                </label>
              </div>
            )}
            <QuestionFormFields
              key={selectedQuestion}
              idPrefix={`import-${selectedQuestion}`}
              value={question}
              disabled={isImporting}
              onChange={updateQuestion}
            />
          </>
        ) : (
          <div className="flex min-h-64 items-center justify-center text-center text-sm text-muted-foreground">
            Brak materiału do wyświetlenia.
          </div>
        )}
      </section>
    </div>
  );
}

function validateDraft(draft: ModuleImportDraft) {
  if (!draft.name.trim()) return "Podaj nazwę modułu.";
  if (draft.name.trim().length > MODULE_NAME_MAX_LENGTH) {
    return `Nazwa modułu może mieć maksymalnie ${MODULE_NAME_MAX_LENGTH} znaków.`;
  }
  if (draft.kind === "questions") {
    if (!draft.questions.length)
      return "Import musi zawierać co najmniej jedną fiszkę lub pytanie.";
    if (
      draft.questions.some(
        (question) =>
          (question.chapterTitle?.trim().length ?? 0) >
            MAX_QUESTION_FIELD_LENGTH ||
          (question.topicTitle?.trim().length ?? 0) > MAX_QUESTION_FIELD_LENGTH,
      )
    ) {
      return `Nazwa rozdziału i tematu może mieć maksymalnie ${MAX_QUESTION_FIELD_LENGTH} znaków.`;
    }
    if (
      draft.questions.some(
        (question) =>
          question.topicTitle?.trim() && !question.chapterTitle?.trim(),
      )
    ) {
      return "Temat z Anki wymaga przypisanego rozdziału.";
    }
    const invalidQuestion = draft.questions.find(validateQuestionForm);
    if (invalidQuestion) {
      return validateQuestionForm(invalidQuestion);
    }
    return null;
  }
  if (draft.chapters.some((chapter) => !chapter.title.trim())) {
    return "Każdy rozdział musi mieć nazwę.";
  }
  if (
    draft.chapters.some((chapter) =>
      chapter.topics.some((topic) => !topic.title.trim()),
    )
  ) {
    return "Każdy temat musi mieć nazwę.";
  }
  return null;
}

function formatCount(
  count: number,
  singular: string,
  paucal: string,
  plural: string,
) {
  const lastTwo = count % 100;
  const word =
    count === 1
      ? singular
      : count % 10 >= 2 && count % 10 <= 4 && !(lastTwo >= 12 && lastTwo <= 14)
        ? paucal
        : plural;
  return `${count} ${word}`;
}

function PreviewSkeleton() {
  return (
    <div className="space-y-3" aria-label="Ładowanie podglądu treści">
      <Skeleton className="h-4 w-3/4" />
      <Skeleton className="h-4 w-full" />
      <Skeleton className="h-4 w-5/6" />
    </div>
  );
}
