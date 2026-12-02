import { modulePath } from "@/features/navigation/paths";
import {
  BookOpen,
  Download,
  HardDriveDownload,
  LoaderCircle,
  Pencil,
  Pin,
  Trash2,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import type { Module } from "../data/modules-repository";

type Props = {
  module: Module;
  isOffline: boolean;
  pinDisabled: boolean;
  pinning: boolean;
  exportDisabled: boolean;
  exporting: boolean;
  onSelect: () => void;
  onTogglePin: () => void;
  onManageOffline?: () => void;
  onRename: () => void;
  onExport: () => void;
  onDelete: () => void;
};

export function ModuleCard({
  module,
  isOffline,
  pinDisabled,
  pinning,
  exportDisabled,
  exporting,
  onSelect,
  onTogglePin,
  onManageOffline,
  onRename,
  onExport,
  onDelete,
}: Props) {
  return (
    <article
      className="rounded-xl border bg-background p-5 transition-[border-color,box-shadow] has-[>button:first-child:focus-visible]:border-ring has-[>button:first-child:focus-visible]:ring-3 has-[>button:first-child:focus-visible]:ring-ring/50 data-[pinned=true]:border-primary/40"
      data-pinned={module.isPinned}
    >
      <button
        type="button"
        className="w-full text-left outline-none"
        data-prefetch-to={modulePath(module.id)}
        onClick={onSelect}
      >
        <BookOpen className="size-5 text-primary" />
        <span className="mt-4 block truncate font-semibold" title={module.name}>
          {module.name}
        </span>
        <span className="mt-1 block text-sm text-muted-foreground">
          {module.chaptersCount === 1
            ? "1 rozdział"
            : `${module.chaptersCount} rozdziałów`}
        </span>
        {module.topicsCount ? (
          <span className="mt-4 block">
            <span className="flex items-center justify-between gap-3 text-xs text-muted-foreground">
              <span>
                {module.completedTopicsCount}/{module.topicsCount} tematów
              </span>
              <span className="font-medium text-foreground">
                {getModuleProgress(module)}%
              </span>
            </span>
            <Progress
              className="mt-2"
              value={getModuleProgress(module)}
              aria-label={`Postęp modułu ${module.name}`}
            />
          </span>
        ) : (
          <div>
            <span className="mt-4 block text-xs text-muted-foreground">
              Brak tematów
            </span>
            <Progress
              className="mt-2"
              value={getModuleProgress(module)}
              aria-label={`Postęp modułu ${module.name}`}
            />
          </div>
        )}
      </button>
      <div className="mt-4 flex gap-1 border-t pt-3">
        <Button
          size="icon-sm"
          variant={module.isPinned ? "secondary" : "ghost"}
          aria-label={module.isPinned ? "Odepnij moduł" : "Przypnij moduł"}
          aria-pressed={module.isPinned}
          disabled={pinDisabled}
          onClick={onTogglePin}
        >
          {pinning ? (
            <LoaderCircle className="animate-spin" />
          ) : (
            <Pin className={module.isPinned ? "fill-current" : ""} />
          )}
        </Button>
        {onManageOffline && (
          <Button
            size="icon-sm"
            variant={isOffline ? "secondary" : "ghost"}
            aria-label={
              isOffline
                ? `Zarządzaj dostępem offline modułu ${module.name}`
                : `Pobierz moduł ${module.name} do użycia offline`
            }
            onClick={onManageOffline}
          >
            <HardDriveDownload />
          </Button>
        )}
        <Button
          size="icon-sm"
          variant="ghost"
          aria-label="Zmień nazwę"
          onClick={onRename}
        >
          <Pencil />
        </Button>
        <Button
          size="icon-sm"
          variant="ghost"
          aria-label={`Eksportuj moduł ${module.name} do Worda`}
          disabled={exportDisabled}
          onClick={onExport}
        >
          {exporting ? <LoaderCircle className="animate-spin" /> : <Download />}
        </Button>
        <Button
          size="icon-sm"
          variant="ghost"
          aria-label="Usuń moduł"
          onClick={onDelete}
        >
          <Trash2 />
        </Button>
      </div>
    </article>
  );
}

function getModuleProgress(module: Module) {
  return module.topicsCount
    ? Math.round((module.completedTopicsCount * 100) / module.topicsCount)
    : 0;
}
