import { useRef, type RefObject } from "react";
import {
  AlertDialog,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";

type UnsavedChangesDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onDiscard: () => void;
  returnTarget: RefObject<HTMLElement | null>;
};

export function UnsavedChangesDialog({
  open,
  onOpenChange,
  onDiscard,
  returnTarget,
}: UnsavedChangesDialogProps) {
  const continueButton = useRef<HTMLButtonElement>(null);

  return (
    <AlertDialog open={open} onOpenChange={onOpenChange}>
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
            onClick={() => onOpenChange(false)}
          >
            Kontynuuj edycję
          </Button>
          <Button type="button" variant="destructive" onClick={onDiscard}>
            Odrzuć zmiany
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
