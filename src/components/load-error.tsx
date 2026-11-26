import { Button } from "@/components/ui/button";
import { cn } from "cn";

export function LoadError({
  message,
  onRetry,
  onBack,
  fullScreen = false,
}: {
  message: string;
  onRetry?: () => void;
  onBack: () => void;
  fullScreen?: boolean;
}) {
  const Container = fullScreen ? "main" : "div";

  return (
    <Container
      className={cn(
        "grid place-items-center p-8",
        fullScreen ? "min-h-svh" : "min-h-0 flex-1",
      )}
    >
      <div className="space-y-4 text-center">
        <p role="alert">{message}</p>
        <div className="flex justify-center gap-3">
          {onRetry && <Button onClick={onRetry}>Spróbuj ponownie</Button>}
          <Button variant="outline" onClick={onBack}>
            Wróć
          </Button>
        </div>
      </div>
    </Container>
  );
}
