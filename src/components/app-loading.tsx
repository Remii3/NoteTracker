import { cn } from "cn";

type Props = {
  label?: string;
  fullScreen?: boolean;
};

export function AppLoading({
  label = "Ładowanie aplikacji…",
  fullScreen = true,
}: Props) {
  const Container = fullScreen ? "main" : "div";

  return (
    <Container
      aria-busy="true"
      aria-label={label}
      className={cn(
        "grid place-items-center bg-background",
        fullScreen ? "min-h-svh" : "min-h-0 flex-1",
      )}
    >
      <div className="h-16 text-center">
        <div
          aria-hidden="true"
          className="mx-auto size-8 animate-spin rounded-full border-2 border-muted border-t-primary motion-reduce:animate-none"
        />
        <p className="mt-3 text-sm leading-5 text-muted-foreground">{label}</p>
      </div>
    </Container>
  );
}
