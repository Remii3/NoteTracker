import type { ComponentProps, ReactNode } from "react";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "./select";

type Props = Pick<
  ComponentProps<typeof SelectTrigger>,
  "id" | "className" | "aria-label" | "aria-describedby"
> & {
  value: string;
  onValueChange: (value: string) => void;
  options: readonly { value: string | number; label: ReactNode }[];
  disabled?: boolean;
  name?: string;
};

/** Shared composition for selects with a plain list of options. */
export function SelectControl({
  value,
  onValueChange,
  options,
  disabled,
  name,
  ...triggerProps
}: Props) {
  const items = options.map((option) => ({
    ...option,
    value: String(option.value),
  }));

  return (
    <Select
      items={items}
      value={value}
      onValueChange={(next) => {
        if (next !== null) onValueChange(next);
      }}
      disabled={disabled}
      name={name}
    >
      <SelectTrigger {...triggerProps}>
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {items.map((item) => (
          <SelectItem key={item.value} value={item.value}>
            {item.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
