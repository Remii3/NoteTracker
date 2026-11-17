import { useRef, useState } from "react";
import {
  AlertDialog,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";

export function useUnsavedDialog({
  dirty,
  busy,
  onClose,
}: {
  dirty: boolean;
  busy: () => boolean;
  onClose: () => void;
}) {
  const [confirming, setConfirming] = useState(false);
  const continueButton = useRef<HTMLButtonElement>(null);
  const returnTarget = useRef<HTMLElement | null>(null);
  function requestClose() {
    if (busy()) return;
    if (dirty) {
      returnTarget.current =
        document.activeElement instanceof HTMLElement
          ? document.activeElement
          : null;
      setConfirming(true);
    } else onClose();
  }
  return {
    requestClose,
    confirmation: (
      <AlertDialog open={confirming} onOpenChange={setConfirming}>
        <AlertDialogContent
          initialFocus={continueButton}
          finalFocus={returnTarget}
        >
          <AlertDialogHeader>
            <AlertDialogTitle>Odrzucić niezapisane zmiany?</AlertDialogTitle>
            <AlertDialogDescription>
              Zmiany w tym oknie nie zostały zapisane. Zamknięcie okna spowoduje
              ich utratę.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <Button
              ref={continueButton}
              type="button"
              variant="outline"
              onClick={() => setConfirming(false)}
            >
              Kontynuuj edycję
            </Button>
            <Button
              type="button"
              variant="destructive"
              onClick={() => {
                if (busy()) return;
                setConfirming(false);
                onClose();
              }}
            >
              Odrzuć zmiany
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    ),
  };
}
