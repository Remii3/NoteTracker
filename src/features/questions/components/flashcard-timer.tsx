import { useEffect, useRef } from "react";

export function FlashcardTimer({
  seconds,
  elapsedSeconds,
  revealed,
  onExpire,
}: {
  seconds: number;
  elapsedSeconds: number;
  revealed: boolean;
  onExpire?: () => void;
}) {
  const remaining = Math.max(0, seconds - elapsedSeconds);
  const notified = useRef(false);
  useEffect(() => {
    if (!revealed && remaining === 0 && !notified.current) {
      notified.current = true;
      onExpire?.();
    }
  }, [remaining, revealed, onExpire]);
  return (
    <p className="mt-4 text-center text-sm text-muted-foreground">
      {remaining === 0 ? (
        <span role="status">
          {onExpire
            ? "Czas minął — zapisujemy błędną odpowiedź."
            : "Czas minął — odpowiedz we własnym tempie."}
        </span>
      ) : (
        <>
          Czas na pytanie: {Math.ceil(remaining)} s
          {revealed ? " · Zatrzymano" : ""}
        </>
      )}
    </p>
  );
}
