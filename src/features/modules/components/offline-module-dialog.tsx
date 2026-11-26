import { useState } from "react";
import { LoaderCircle } from "lucide-react";
import type { Module } from "../data/modules-repository";
import type { OfflineModuleService } from "@/features/notes/offline/offline-module-service";
import type { OfflineModuleSnapshot } from "@/features/notes/offline/offline-types";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { toast } from "@/components/ui/toast-manager";

export function OfflineModuleDialog({
  module,
  snapshot,
  service,
  onClose,
  onChanged,
}: {
  module: Module;
  snapshot?: OfflineModuleSnapshot;
  service: OfflineModuleService;
  onClose: () => void;
  onChanged: () => Promise<OfflineModuleSnapshot[]>;
}) {
  const [includeImages, setIncludeImages] = useState(
    snapshot?.includesImages ?? false,
  );
  const [isWorking, setIsWorking] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function save() {
    if (isWorking) return;
    setIsWorking(true);
    setError(null);
    try {
      await service.sync(module, includeImages);
      await onChanged();
      toast.add({
        data: { type: "success" },
        description: `Moduł „${module.name}” jest dostępny offline.`,
      });
      onClose();
    } catch (caughtError) {
      setError(
        caughtError instanceof Error
          ? caughtError.message
          : "Nie udało się pobrać modułu.",
      );
    } finally {
      setIsWorking(false);
    }
  }

  async function remove() {
    if (isWorking) return;
    setIsWorking(true);
    setError(null);
    try {
      await service.remove(module.id);
      await onChanged();
      onClose();
    } catch {
      setError("Nie udało się usunąć lokalnej kopii modułu.");
      setIsWorking(false);
    }
  }

  return (
    <Dialog open onOpenChange={(open) => !open && !isWorking && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Dostęp offline</DialogTitle>
        </DialogHeader>
        <div className="space-y-4">
          <p className="text-sm text-muted-foreground">
            {snapshot
              ? `Moduł „${module.name}” jest zapisany na tym urządzeniu.`
              : `Pobierz treść modułu „${module.name}”, aby korzystać z niej bez internetu.`}
          </p>
          <label className="flex items-start gap-3 rounded-lg border p-3">
            <Checkbox
              checked={includeImages}
              disabled={isWorking}
              onCheckedChange={setIncludeImages}
            />
            <span>
              <span className="block text-sm font-medium">Dołącz zdjęcia</span>
              <span className="block text-xs text-muted-foreground">
                Zdjęcia mogą zajmować znacznie więcej miejsca i transferu niż
                tekst.
              </span>
            </span>
          </label>
          {snapshot && (
            <p className="text-xs text-muted-foreground">
              Ostatnia synchronizacja:{" "}
              {new Date(snapshot.syncedAt).toLocaleString("pl-PL")}
            </p>
          )}
          {error && (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          )}
        </div>
        <DialogFooter>
          {snapshot && (
            <Button
              type="button"
              variant="destructive"
              disabled={isWorking}
              onClick={() => void remove()}
            >
              Usuń z urządzenia
            </Button>
          )}
          <Button
            type="button"
            disabled={isWorking}
            onClick={() => void save()}
          >
            {isWorking && <LoaderCircle className="animate-spin" />}
            {snapshot ? "Synchronizuj" : "Pobierz"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
