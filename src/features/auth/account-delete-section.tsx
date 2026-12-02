import { useRef, useState } from "react";
import { useNavigate } from "react-router";
import { Trash2 } from "lucide-react";
import { isAuthError } from "@supabase/supabase-js";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Field, FieldLabel, FieldError } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { toast } from "@/components/ui/toast-manager";
import { clearDeletedUserLocalData } from "@/lib/user-local-data";
import { removeOfflineDataByUser } from "@/features/notes/offline/offline-storage";
import { useAuth } from "./auth-context";
import { getAuthErrorMessage } from "./auth-error";
import { TurnstileWidget } from "./turnstile-widget";

export function AccountDeleteSection({
  disabled,
  onBusyChange,
}: {
  disabled: boolean;
  onBusyChange: (busy: boolean) => void;
}) {
  const { user, deleteAccount, signOut } = useAuth();
  const navigate = useNavigate();
  const pending = useRef(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleteConfirmation, setDeleteConfirmation] = useState("");
  const [deletePassword, setDeletePassword] = useState("");
  const [deleteCaptchaToken, setDeleteCaptchaToken] = useState<string | null>(
    null,
  );
  const [deleteCaptchaResetKey, setDeleteCaptchaResetKey] = useState(0);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  if (!user) return null;
  const userId = user.id;
  async function handleDeleteAccount() {
    if (
      pending.current ||
      deleteConfirmation !== "USUŃ" ||
      !deletePassword ||
      !deleteCaptchaToken
    )
      return;
    pending.current = true;
    setDeleteError(null);
    setIsDeleting(true);
    onBusyChange(true);
    try {
      await deleteAccount(deletePassword, deleteCaptchaToken);
      const cleanupResults = await Promise.allSettled([
        clearDeletedUserLocalData(userId),
        removeOfflineDataByUser(userId),
      ]);
      if (cleanupResults.some((result) => result.status === "rejected")) {
        toast.add({
          data: { type: "error" },
          description:
            "Konto usunięto, ale nie udało się usunąć wszystkich lokalnych danych z tego urządzenia.",
        });
      }
      setDeleteOpen(false);
      try {
        await signOut();
      } catch {
        toast.add({
          data: { type: "error" },
          description:
            "Konto usunięto, ale lokalne wylogowanie nie powiodło się. Odśwież stronę.",
        });
      }
      navigate("/", { replace: true });
    } catch (error) {
      setDeleteError(
        error instanceof Error && !isAuthError(error)
          ? error.message
          : getAuthErrorMessage(error, "delete-account"),
      );
      setDeletePassword("");
      setDeleteCaptchaToken(null);
      setDeleteCaptchaResetKey((key) => key + 1);
    } finally {
      pending.current = false;
      setIsDeleting(false);
      onBusyChange(false);
    }
  }

  return (
    <>
      {" "}
      <section className="rounded-xl border border-destructive/40 bg-destructive/5 p-5 sm:p-6">
        <h2 className="font-semibold text-destructive">Strefa niebezpieczna</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          Usunięcie konta jest trwałe. Wszystkie moduły, rozdziały, tematy,
          statystyki oraz zdjęcia zostaną bezpowrotnie usunięte.
        </p>
        <Button
          type="button"
          variant="destructive"
          className="mt-5"
          disabled={disabled || isDeleting}
          onClick={() => setDeleteOpen(true)}
        >
          <Trash2 /> Usuń konto
        </Button>
      </section>{" "}
      <AlertDialog
        open={deleteOpen}
        onOpenChange={(open) => {
          if (isDeleting) return;
          setDeleteOpen(open);
          if (!open) {
            setDeleteConfirmation("");
            setDeletePassword("");
            setDeleteCaptchaToken(null);
            setDeleteCaptchaResetKey((key) => key + 1);
            setDeleteError(null);
          }
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Trwale usunąć konto?</AlertDialogTitle>
            <AlertDialogDescription>
              Tej operacji nie można cofnąć. Podaj obecne hasło i wpisz USUŃ,
              aby potwierdzić usunięcie konta wraz ze wszystkimi danymi i
              zdjęciami.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <Field>
            <FieldLabel htmlFor="delete-account-password">
              Obecne hasło
            </FieldLabel>
            <Input
              id="delete-account-password"
              type="password"
              value={deletePassword}
              onChange={(event) => {
                setDeletePassword(event.target.value);
                setDeleteError(null);
              }}
              autoComplete="current-password"
              autoFocus
              disabled={isDeleting}
            />
          </Field>
          <Field>
            <FieldLabel htmlFor="delete-account-confirmation">
              Potwierdzenie
            </FieldLabel>
            <Input
              id="delete-account-confirmation"
              value={deleteConfirmation}
              onChange={(event) => {
                setDeleteConfirmation(event.target.value);
                setDeleteError(null);
              }}
              autoComplete="off"
              disabled={isDeleting}
              placeholder="USUŃ"
            />
          </Field>
          <TurnstileWidget
            action="account-delete"
            onTokenChange={setDeleteCaptchaToken}
            resetKey={deleteCaptchaResetKey}
          />
          {deleteError && <FieldError>{deleteError}</FieldError>}
          <AlertDialogFooter>
            <AlertDialogCancel disabled={isDeleting}>Anuluj</AlertDialogCancel>
            <AlertDialogAction
              loading={isDeleting}
              loadingText="Usuwanie…"
              variant="destructive"
              disabled={
                deleteConfirmation !== "USUŃ" ||
                !deletePassword ||
                !deleteCaptchaToken ||
                isDeleting
              }
              onClick={() => void handleDeleteAccount()}
            >
              Usuń konto na zawsze
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
