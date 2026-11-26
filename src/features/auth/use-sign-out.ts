import { useRef, useState } from "react";
import { useAuth } from "./auth-context";
import { removeOfflineDataByUser } from "@/features/notes/offline/offline-storage";
import { toast } from "@/components/ui/toast-manager";

export function useSignOut() {
  const { signOut, user } = useAuth();
  const pending = useRef(false);
  const [isSigningOut, setIsSigningOut] = useState(false);

  async function handleSignOut() {
    if (pending.current) return false;
    pending.current = true;
    setIsSigningOut(true);
    try {
      try {
        await signOut();
      } catch {
        toast.add({
          data: { type: "error" },
          description: "Nie udało się wylogować. Spróbuj ponownie.",
        });
        return false;
      }
      try {
        if (user) await removeOfflineDataByUser(user.id);
      } catch {
        toast.add({
          data: { type: "error" },
          description:
            "Wylogowano, ale nie udało się usunąć danych offline z tego urządzenia.",
        });
      }
      return true;
    } finally {
      pending.current = false;
      setIsSigningOut(false);
    }
  }

  return { isSigningOut, handleSignOut };
}
