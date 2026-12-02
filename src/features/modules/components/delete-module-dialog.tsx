import { useState } from "react";
import type { Module } from "../data/modules-repository";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";

export function DeleteModuleDialog({
  module,
  onClose,
  onDelete,
}: {
  module: Module;
  onClose: () => void;
  onDelete: () => Promise<void>;
}) {
  const [confirmation, setConfirmation] = useState("");
  const [isDeleting, setIsDeleting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const confirmed = confirmation === module.name;
  async function remove() {
    if (!confirmed || isDeleting) return;
    setIsDeleting(true);
    setError(null);
    try {
      await onDelete();
      onClose();
    } catch {
      setError(
        "Nie udało się usunąć modułu. Dane nie zostały usunięte z bazy.",
      );
      setIsDeleting(false);
    }
  }
  return (
    <AlertDialog
      open
      onOpenChange={(open) => !open && !isDeleting && onClose()}
    >
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>
            Przenieść moduł „{module.name}” do usuniętych?
          </AlertDialogTitle>
          <AlertDialogDescription>
            Moduł wraz z rozdziałami, tematami, zdjęciami, pytaniami i sesjami
            nauki będzie można przywrócić przez 24 godziny.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <div className="space-y-2">
          <label
            htmlFor="module-delete-confirmation"
            className="text-sm font-medium"
          >
            Aby potwierdzić, wpisz: <strong>{module.name}</strong>
          </label>
          <Input
            id="module-delete-confirmation"
            autoComplete="off"
            value={confirmation}
            disabled={isDeleting}
            onChange={(event) => setConfirmation(event.target.value)}
          />
          {error && (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          )}
        </div>
        <AlertDialogFooter>
          <AlertDialogCancel disabled={isDeleting}>Anuluj</AlertDialogCancel>
          <Button
            loading={isDeleting}
            loadingText="Przenoszenie…"
            variant="destructive"
            disabled={!confirmed || isDeleting}
            onClick={() => void remove()}
          >
            Przenieś do usuniętych
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
