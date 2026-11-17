import { useId } from "react";
import {
  Combobox,
  ComboboxCollection,
  ComboboxContent,
  ComboboxEmpty,
  ComboboxInput,
  ComboboxItem,
  ComboboxList,
} from "@/components/ui/combobox";

type Option = { id: string; title: string };
export function QuestionLocationSelect({
  label,
  value,
  items,
  onChange,
  disabled,
  placeholder,
  description,
  required = false,
}: {
  label: string;
  value: string;
  items: Option[];
  onChange: (value: string) => void;
  disabled?: boolean;
  placeholder?: string;
  description?: string;
  required?: boolean;
}) {
  const inputId = useId();
  const selected = items.find((item) => item.id === value) ?? null;
  return (
    <div className="grid gap-2">
      <label htmlFor={inputId} className="font-medium">
        {label}
      </label>
      <Combobox
        items={items}
        value={selected}
        disabled={disabled}
        itemToStringLabel={(item) => item.title}
        itemToStringValue={(item) => item.id}
        isItemEqualToValue={(item, other) => item.id === other.id}
        onValueChange={(item) => onChange(item?.id ?? "")}
      >
        <ComboboxInput
          id={inputId}
          aria-required={required || undefined}
          aria-describedby={description ? `${inputId}-help` : undefined}
          aria-label={label}
          className="w-full"
          placeholder={placeholder ?? "Wyszukaj…"}
          disabled={disabled}
          showClear={Boolean(selected)}
        />
        <ComboboxContent>
          <ComboboxEmpty>Brak wyników.</ComboboxEmpty>
          <ComboboxList>
            <ComboboxCollection>
              {(item: Option) => (
                <ComboboxItem key={item.id} value={item}>
                  {item.title}
                </ComboboxItem>
              )}
            </ComboboxCollection>
          </ComboboxList>
        </ComboboxContent>
      </Combobox>
      {description && (
        <p id={`${inputId}-help`} className="text-xs text-muted-foreground">
          {description}
        </p>
      )}
    </div>
  );
}
