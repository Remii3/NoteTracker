import { moduleKeys } from "@/lib/query-keys";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { clearMemoryCacheByPrefix } from "@/lib/memory-cache";
import { useState } from "react";
import { LoaderCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import type { Chapter } from "@/features/notes/types/model";
import type { ModulesRepository } from "./data/modules-repository";
import { compareModules } from "./lib/module-validation";

export function MoveChapterDialog({
  chapter,
  currentModuleId,
  repository,
  onClose,
  onMoved,
}: {
  chapter: Chapter;
  currentModuleId: string;
  repository: ModulesRepository;
  onClose: () => void;
  onMoved: () => Promise<void>;
}) {
  const [selectedId, setSelectedId] = useState("");
  const [error, setError] = useState<string | null>(null);
  const client = useQueryClient();
  const resource = useQuery({
    queryKey: moduleKeys.choices,
    queryFn: () => repository.list(),
    staleTime: 0,
  });
  const modules = (resource.data ?? [])
    .filter((module) => module.id !== currentModuleId)
    .sort(compareModules);
  const mutation = useMutation({
    mutationFn: (id: string) => repository.moveChapter(chapter.id, id),
    onSuccess: () => {
      clearMemoryCacheByPrefix("notes:");
      void client.invalidateQueries({ refetchType: "none" });
    },
  });
  const isLoading = resource.isPending || mutation.isPending;
  async function move() {
    if (!selectedId) return;
    setError(null);
    try {
      await mutation.mutateAsync(selectedId);
      await onMoved();
      onClose();
    } catch {
      setError("Nie udało się przenieść rozdziału.");
    }
  }
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Przenieś „{chapter.title}”</DialogTitle>
          <DialogDescription>
            Wybierz moduł docelowy. Tematy, notatki, pytania i zdjęcia pozostaną
            przy rozdziale.
          </DialogDescription>
        </DialogHeader>
        {isLoading && !modules.length ? (
          <LoaderCircle className="mx-auto animate-spin" />
        ) : modules.length ? (
          <div className="space-y-2">
            {modules.map((module) => (
              <Button
                key={module.id}
                type="button"
                variant={selectedId === module.id ? "secondary" : "outline"}
                className="h-auto w-full justify-between py-3"
                onClick={() => setSelectedId(module.id)}
              >
                <span>{module.name}</span>
                <span className="text-xs text-muted-foreground">
                  {module.chaptersCount} rozdz.
                </span>
              </Button>
            ))}
          </div>
        ) : (
          <p className="text-sm text-muted-foreground">
            Utwórz drugi moduł, aby przenieść rozdział.
          </p>
        )}
        {(error || resource.isError) && (
          <p role="alert" className="text-sm text-destructive">
            {error ?? "Nie udało się pobrać modułów."}
          </p>
        )}
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            Anuluj
          </Button>
          <Button
            disabled={!selectedId || isLoading}
            onClick={() => void move()}
          >
            {isLoading && selectedId ? "Przenoszenie…" : "Przenieś"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
