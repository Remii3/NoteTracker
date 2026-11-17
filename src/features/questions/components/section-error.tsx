import { useEffect, useId, useRef } from "react";
import { CircleAlert } from "lucide-react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";

export function SectionError({
  message,
  onRetry,
  retrying = false,
  className,
  focusOnMount = false,
}: {
  message: string;
  onRetry?: () => void;
  retrying?: boolean;
  className?: string;
  focusOnMount?: boolean;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const messageId = useId();
  useEffect(() => {
    if (focusOnMount) ref.current?.focus();
  }, [focusOnMount, message]);
  return (
    <Alert
      ref={ref}
      tabIndex={focusOnMount ? -1 : undefined}
      aria-labelledby={messageId}
      variant="destructive"
      className={className}
    >
      <CircleAlert aria-hidden="true" />
      <AlertDescription>
        <p id={messageId}>{message}</p>
        {onRetry && (
          <Button
            type="button"
            size="sm"
            variant="outline"
            className="mt-3"
            loading={retrying}
            loadingText="Ponawianie…"
            onClick={onRetry}
          >
            Ponów
          </Button>
        )}
      </AlertDescription>
    </Alert>
  );
}
