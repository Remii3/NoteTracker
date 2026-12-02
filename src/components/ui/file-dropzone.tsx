import type { ComponentProps, ReactNode } from "react";
import { FileCheck2, type LucideIcon } from "lucide-react";
import { cn } from "cn";
import { Button } from "./button";

type Props = Omit<
  ComponentProps<typeof Button>,
  | "children"
  | "title"
  | "variant"
  | "size"
  | "onDragEnter"
  | "onDragOver"
  | "onDragLeave"
> & {
  icon: LucideIcon;
  title: ReactNode;
  description: ReactNode;
  hint?: ReactNode;
  compact?: boolean;
  isDragging: boolean;
  ready?: boolean;
  onDragStateChange: (dragging: boolean) => void;
};

/** Shared upload presentation and drag feedback; callers validate and process files. */
export function FileDropzone({
  className,
  icon: Icon,
  title,
  description,
  hint,
  compact = false,
  isDragging,
  ready = false,
  loading = false,
  disabled,
  onDragStateChange,
  onDrop,
  ...props
}: Props) {
  const unavailable = disabled || loading;
  return (
    <Button
      {...props}
      type="button"
      variant="outline"
      disabled={unavailable}
      loading={loading}
      className={cn(
        "h-auto min-h-44 min-w-0 w-full whitespace-normal rounded-xl border-2 border-dashed bg-muted/10 px-6 py-8 text-center shadow-none transition-[color,background-color,border-color,box-shadow] hover:border-primary/60 hover:bg-muted/30 dark:bg-muted/10 dark:hover:bg-muted/30",
        !compact && "sm:min-h-52",
        ready && "border-primary/50 bg-primary/5 dark:bg-primary/5",
        isDragging &&
          !unavailable &&
          "border-primary bg-primary/10 dark:bg-primary/10",
        className,
      )}
      onDragEnter={(event) => {
        event.preventDefault();
        if (!unavailable) onDragStateChange(true);
      }}
      onDragOver={(event) => event.preventDefault()}
      onDragLeave={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) {
          onDragStateChange(false);
        }
      }}
      onDrop={(event) => {
        event.preventDefault();
        onDragStateChange(false);
        if (!unavailable) onDrop?.(event);
      }}
    >
      <span className="flex min-w-0 flex-col items-center justify-center [overflow-wrap:anywhere]">
        <span aria-hidden="true" className="text-primary">
          {ready ? (
            <FileCheck2 className="size-9" />
          ) : (
            <Icon className="size-9" />
          )}
        </span>
        <span className="mt-4 max-w-full font-medium">{title}</span>
        <span className="mt-1 max-w-full text-sm font-normal text-muted-foreground">
          {description}
        </span>
        {hint && (
          <span className="mt-2 max-w-full text-xs font-normal text-muted-foreground">
            {hint}
          </span>
        )}
      </span>
    </Button>
  );
}
