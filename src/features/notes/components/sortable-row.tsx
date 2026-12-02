import { Button } from "@/components/ui/button";
import {
  sidebarRowClassName,
  sidebarDragHandleClassName,
} from "./sidebar-row-styles";
import type { ReactNode } from "react";
import { useSortable } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { GripVertical } from "lucide-react";
import { cn } from "cn";

type Props = {
  id: string;
  children: ReactNode;
  active?: boolean;
  disabled?: boolean;
  data?: {
    type: "chapter" | "topic";
    chapterId?: string;
  };
  className?: string;
};

export function SortableRow({
  id,
  children,
  active = false,
  disabled = false,
  data,
  className,
}: Props) {
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id, disabled, data });
  return (
    <div
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      className={cn(
        sidebarRowClassName,
        active
          ? "border-sidebar-border bg-sidebar-accent"
          : "hover:bg-sidebar-accent/70",
        isDragging && "relative z-10 opacity-60 shadow-lg",
        className,
      )}
    >
      {!disabled && (
        <Button
          type="button"
          variant="ghost"
          size="icon-xs"
          aria-label="Przeciągnij, aby zmienić kolejność"
          className={cn(
            sidebarDragHandleClassName,
            "touch-none cursor-grab rounded-md text-muted-foreground opacity-30 hover:bg-background hover:opacity-100 focus-visible:opacity-100 active:cursor-grabbing",
          )}
          {...attributes}
          {...listeners}
        >
          <GripVertical className="size-4" />
        </Button>
      )}
      {children}
    </div>
  );
}
