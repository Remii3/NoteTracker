import { useState, type FormEvent } from "react";
import { LoaderCircle } from "lucide-react";
import type { Module } from "../data/modules-repository";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  MODULE_NAME_MAX_LENGTH,
  normalizeModuleName,
  validateModuleName,
} from "../lib/module-validation";

export function CreateModuleDialog({
  modules,
  onClose,
  onCreate,
}: {
  modules: Module[];
  onClose: () => void;
  onCreate: (name: string) => Promise<void>;
}) {
  const [name, setName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    const validationError = validateModuleName(name, modules);
    setError(validationError);
    if (validationError) return;
    setIsSubmitting(true);
    try {
      await onCreate(normalizeModuleName(name));
    } catch {
      setError("Nie udało się utworzyć modułu.");
      setIsSubmitting(false);
    }
  }

  return (
    <Dialog open onOpenChange={(open) => !open && !isSubmitting && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Nowy moduł</DialogTitle>
        </DialogHeader>
        <form className="space-y-4" onSubmit={submit}>
          <Input
            autoFocus
            value={name}
            maxLength={MODULE_NAME_MAX_LENGTH}
            aria-invalid={Boolean(error)}
            placeholder="Nazwa nowego modułu"
            onChange={(event) => {
              setName(event.target.value);
              setError(null);
            }}
          />
          <div className="flex justify-between text-xs">
            <span className="text-destructive">{error}</span>
            <span className="text-muted-foreground">
              {name.length}/{MODULE_NAME_MAX_LENGTH}
            </span>
          </div>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              disabled={isSubmitting}
              onClick={onClose}
            >
              Anuluj
            </Button>
            <Button type="submit" disabled={!name.trim() || isSubmitting}>
              {isSubmitting && <LoaderCircle className="animate-spin" />}
              Utwórz
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
