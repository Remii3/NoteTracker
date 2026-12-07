import type { ReactNode } from "react";
import { Info } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";

export function StatisticsInfo({ label, children }: { label: string; children: ReactNode }) {
  return (
    <Popover>
      <PopoverTrigger render={<Button type="button" size="icon-xs" variant="ghost" aria-label={label} />}>
        <Info className="size-4 text-muted-foreground" />
      </PopoverTrigger>
      <PopoverContent className="max-w-[calc(100vw-2rem)] text-sm" align="end">
        {children}
      </PopoverContent>
    </Popover>
  );
}
