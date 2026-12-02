import { useState, type FormEvent } from "react";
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

export function RenameModuleDialog({
  module,
  modules,
  onClose,
  onRename,
}: {
  module: Module;
  modules: Module[];
  onClose: () => void;
  onRename: (name: string) => Promise<void>;
}) {
  const [name, setName] = useState(module.name);
  const [error, setError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  async function submit(event: FormEvent) {
    event.preventDefault();
    const validationError = validateModuleName(name, modules, module.id);
    setError(validationError);
    if (validationError) return;
    setIsSaving(true);
    try {
      await onRename(normalizeModuleName(name));
      onClose();
    } catch {
      setError("Nie udało się zmienić nazwy modułu.");
    } finally {
      setIsSaving(false);
    }
  }
  return (
    <Dialog open onOpenChange={(open) => !open && !isSaving && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Zmień nazwę modułu</DialogTitle>
        </DialogHeader>
        <form onSubmit={submit} className="space-y-4">
          <Input
            autoFocus
            maxLength={MODULE_NAME_MAX_LENGTH}
            value={name}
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
              disabled={isSaving}
              onClick={onClose}
            >
              Anuluj
            </Button>
            <Button
              loading={isSaving}
              loadingText="Zapisywanie…"
              type="submit"
              disabled={isSaving}
            >
              Zapisz
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
