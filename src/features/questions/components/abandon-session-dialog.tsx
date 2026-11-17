import { ModalStatus } from "@/components/modal-status";
import { useRef, useState } from "react";
import {
  AlertDialog,
  AlertDialogContent,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogDescription,
  AlertDialogFooter,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { SectionError } from "./section-error";

export function AbandonSessionDialog({
  onAbandon,
  onClose,
}: {
  onAbandon: () => Promise<void>;
  onClose: () => void;
}) {
  const cancelRef = useRef<HTMLButtonElement>(null);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  async function abandon() {
    if (busy) return;
    setBusy(true);
    setFailed(false);
    try {
      await onAbandon();
      onClose();
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  }
  return (
    <AlertDialog open onOpenChange={(open) => !open && !busy && onClose()}>
      <AlertDialogContent initialFocus={cancelRef} className="sm:max-w-xl">
        <ModalStatus message={busy ? "Porzucanie sesji…" : undefined} />
        <AlertDialogHeader>
          <AlertDialogTitle>Porzucić tę sesję?</AlertDialogTitle>
          <AlertDialogDescription>
            Zapisane odpowiedzi pozostaną w historii, ale tej sesji nie będzie
            już można wznowić.
          </AlertDialogDescription>
        </AlertDialogHeader>
        {failed && (
          <SectionError
            focusOnMount
            message="Nie udało się porzucić sesji. Spróbuj ponownie."
          />
        )}
        <AlertDialogFooter>
          <Button
            ref={cancelRef}
            type="button"
            variant="outline"
            disabled={busy}
            onClick={onClose}
          >
            Anuluj
          </Button>
          <Button
            variant="destructive"
            loading={busy}
            loadingText="Zapisywanie…"
            onClick={() => void abandon()}
          >
            Porzuć sesję
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
