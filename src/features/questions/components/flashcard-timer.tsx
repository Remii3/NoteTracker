import { useEffect, useRef, useState } from "react";
import { updateCountdown, type Countdown } from "../model/flashcard-timer";

export function FlashcardTimer({
  seconds,
  revealed,
}: {
  seconds: number;
  revealed: boolean;
}) {
  const countdown = useRef<Countdown>({ remaining: seconds, startedAt: null });
  const [remaining, setRemaining] = useState(seconds);

  useEffect(() => {
    const update = () => {
      countdown.current = updateCountdown(
        countdown.current,
        performance.now(),
        !revealed && document.visibilityState === "visible",
      );
      setRemaining(countdown.current.remaining);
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
  }, [revealed]);

  return (
    <p className="mt-4 text-center text-sm text-muted-foreground">
      {remaining === 0 ? (
        <span role="status">Czas minął — odpowiedz we własnym tempie.</span>
      ) : (
        <>
          Czas na pytanie: {Math.ceil(remaining)} s
          {revealed ? " · Zatrzymano" : ""}
        </>
      )}
    </p>
  );
}
