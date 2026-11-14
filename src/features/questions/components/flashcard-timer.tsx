import { useEffect, useRef, useState } from "react";
import { updateCountdown, type Countdown } from "../model/flashcard-timer";

export function FlashcardTimer({
  seconds,
  revealed,
  onExpire,
}: {
  seconds: number;
  revealed: boolean;
  onExpire?: () => void;
}) {
  const countdown = useRef<Countdown>({ remaining: seconds, startedAt: null });
  const notified = useRef(false);
  const [remaining, setRemaining] = useState(seconds);

  useEffect(() => {
    const update = () => {
      countdown.current = updateCountdown(
        countdown.current,
        performance.now(),
        !revealed && document.visibilityState === "visible",
      );
      setRemaining(countdown.current.remaining);
      if (!revealed && countdown.current.remaining === 0 && !notified.current) {
        notified.current = true;
        onExpire?.();
      }
    };
    update();
    if (revealed || countdown.current.remaining === 0) return;
    const interval = window.setInterval(() => {
      update();
      if (countdown.current.remaining === 0) window.clearInterval(interval);
    }, 100);
    document.addEventListener("visibilitychange", update);
    return () => {
      window.clearInterval(interval);
      document.removeEventListener("visibilitychange", update);
    };
  }, [revealed, onExpire]);

  return (
    <p className="mt-4 text-center text-sm text-muted-foreground">
      {remaining === 0 ? (
        <span role="status">
          {onExpire ? (
            <>
              Czas minął — pytanie oznaczono jako{" "}
              <span className="font-medium text-destructive">błędne</span>.
            </>
          ) : (
            "Czas minął — odpowiedz we własnym tempie."
          )}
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
