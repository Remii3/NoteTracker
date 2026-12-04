import { useState } from "react";
import {
  Combobox,
  ComboboxInput,
  ComboboxContent,
  ComboboxList,
  ComboboxCollection,
  ComboboxItem,
  ComboboxEmpty,
} from "@/components/ui/combobox";
import { Button } from "@/components/ui/button";
import { useChapterChoices } from "../hooks/use-chapter-choices";
import type { Chapter } from "../types/model";

type Option = { value: string; label: string };
export function ChapterPicker({
  chapters,
  value,
  onValueChange,
  label = "Rozdział",
  id,
  describedBy,
  disabled,
  required = false,
  placeholder = "Wyszukaj rozdział…",
}: {
  chapters: Chapter[];
  value: string;
  onValueChange: (id: string) => void;
  label?: string;
  id?: string;
  describedBy?: string;
  disabled?: boolean;
  required?: boolean;
  placeholder?: string;
}) {
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const choices = useChapterChoices(chapters, query, value, open);
  const options = choices.chapters.map((chapter) => ({
    value: chapter.id,
    label: chapter.title,
  }));
  const selected: Option | null = choices.selected
    ? { value: choices.selected.id, label: choices.selected.title }
    : null;
  return (
    <Combobox
      items={options}
      value={selected}
      filter={null}
      disabled={disabled}
      onOpenChange={(next) => {
        setOpen(next);
        if (!next) setQuery("");
      }}
      onInputValueChange={(input, details) => {
        if (["input-change", "clear-press"].includes(details.reason))
          setQuery(input);
      }}
      onValueChange={async (option) => {
        if (option && !(await choices.ensure(option.value))) return;
        onValueChange(option?.value ?? "");
        setQuery("");
      }}
      itemToStringLabel={(option) => option.label}
      itemToStringValue={(option) => option.value}
      isItemEqualToValue={(option, current) => option.value === current.value}
    >
      <ComboboxInput
        id={id}
        aria-describedby={describedBy}
        aria-required={required || undefined}
        aria-label={label}
        placeholder={placeholder}
        showClear={Boolean(value)}
        disabled={disabled}
        className="w-full"
      />
      <ComboboxContent>
        <ComboboxEmpty>
          {choices.loading
            ? "Ładowanie rozdziałów…"
            : choices.failed
              ? "Nie udało się pobrać rozdziałów."
              : "Nie znaleziono rozdziału."}
        </ComboboxEmpty>
        <ComboboxList>
          <ComboboxCollection>
            {(option: Option) => (
              <ComboboxItem key={option.value} value={option}>
                {option.label}
              </ComboboxItem>
            )}
          </ComboboxCollection>
        </ComboboxList>
        {(choices.hasMore || choices.failed) && (
          <div className="border-t p-1">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="w-full"
              loading={choices.loading}
              disabled={choices.loading}
              onClick={() =>
                void (choices.failed ? choices.retry() : choices.loadMore())
              }
            >
              {choices.failed ? "Spróbuj ponownie" : "Pokaż więcej rozdziałów"}
            </Button>
          </div>
        )}
      </ComboboxContent>
    </Combobox>
  );
}
