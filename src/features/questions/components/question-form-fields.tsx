import { useEffect, useId, useRef, useState } from "react";
import { Plus, Trash2 } from "lucide-react";

import { Button } from "@/components/ui/button";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Textarea } from "@/components/ui/textarea";
import {
  QUESTION_CONTENT_MAX_LENGTH,
  QUESTION_EXPLANATION_MAX_LENGTH,
  QUESTION_OPTION_MAX_COUNT,
  QUESTION_OPTION_MAX_LENGTH,
  setQuestionOptions,
  type QuestionFormValue,
} from "../model/question-form";

type Props = {
  value: QuestionFormValue;
  onChange: (value: QuestionFormValue) => void;
  disabled?: boolean;
  idPrefix?: string;
};

export function QuestionFormFields({
  value,
  onChange,
  disabled = false,
  idPrefix = "question",
}: Props) {
  const uniqueId = useId();
  const prefix = `${idPrefix}-${uniqueId}`;
  const [touched, setTouched] = useState<Set<string>>(new Set());
  const [announcement, setAnnouncement] = useState("");
  const pendingFocus = useRef<number | null>(null);
  const addButton = useRef<HTMLButtonElement>(null);
  const touch = (field: string) =>
    setTouched((current) => new Set(current).add(field));
  const questionError = !value.content.trim() ? "Podaj treść pytania." : "";
  const optionError = (index: number) => {
    const content = value.options[index].content.trim().toLocaleLowerCase("pl");
    if (!content) return "Uzupełnij odpowiedź.";
    return value.options.some(
      (option, other) =>
        other !== index &&
        option.content.trim().toLocaleLowerCase("pl") === content,
    )
      ? "Odpowiedzi nie mogą się powtarzać."
      : "";
  };
  useEffect(() => {
    if (pendingFocus.current === null) return;
    document
      .getElementById(`${prefix}-option-${pendingFocus.current}`)
      ?.focus();
    pendingFocus.current = null;
  }, [prefix, value.options.length]);
  function updateOption(
    index: number,
    update: Partial<(typeof value.options)[number]>,
  ) {
    onChange(
      setQuestionOptions(
        value,
        value.options.map((option, optionIndex) =>
          optionIndex === index ? { ...option, ...update } : option,
        ),
      ),
    );
  }

  function removeOption(index: number) {
    const options = value.options.filter(
      (_, optionIndex) => optionIndex !== index,
    );
    if (!options.some((option) => option.isCorrect) && options[0]) {
      options[0] = { ...options[0], isCorrect: true };
    }
    pendingFocus.current = Math.min(index, options.length - 1);
    setAnnouncement(`Usunięto odpowiedź ${index + 1}.`);
    onChange(setQuestionOptions(value, options));
  }

  return (
    <div className="space-y-5">
      <p id={`${prefix}-required`} className="text-sm text-muted-foreground">
        Pytanie i odpowiedzi są wymagane. Zaznacz jedną poprawną odpowiedź.
      </p>
      <p role="status" aria-atomic="true" className="sr-only">
        {announcement}
      </p>
      <div className="space-y-2">
        <label htmlFor={`${prefix}-content`} className="font-medium">
          Pytanie
        </label>
        <Textarea
          id={`${prefix}-content`}
          required
          aria-describedby={`${prefix}-required${touched.has("content") && questionError ? ` ${prefix}-content-error` : ""}`}
          aria-invalid={touched.has("content") && Boolean(questionError)}
          onBlur={() => touch("content")}
          className="min-h-24"
          maxLength={QUESTION_CONTENT_MAX_LENGTH}
          value={value.content}
          disabled={disabled}
          onChange={(event) =>
            onChange({ ...value, content: event.target.value })
          }
        />
        {touched.has("content") && questionError && (
          <span
            id={`${prefix}-content-error`}
            className="block text-sm text-destructive"
          >
            {questionError}
          </span>
        )}
      </div>

      <fieldset
        className="space-y-3"
        aria-describedby={`${prefix}-option-help`}
      >
        <legend className="font-medium">Odpowiedzi</legend>
        <div className="flex items-center justify-between gap-3">
          <Button
            ref={addButton}
            type="button"
            size="sm"
            variant="outline"
            disabled={
              disabled || value.options.length >= QUESTION_OPTION_MAX_COUNT
            }
            onClick={() => {
              pendingFocus.current = value.options.length;
              setAnnouncement(`Dodano odpowiedź ${value.options.length + 1}.`);
              onChange(
                setQuestionOptions(value, [
                  ...value.options,
                  { content: "", isCorrect: false },
                ]),
              );
            }}
          >
            <Plus /> Dodaj odpowiedź
          </Button>
        </div>
        <RadioGroup
          aria-label="Poprawna odpowiedź"
          aria-describedby={`${prefix}-option-help`}
          name={`${prefix}-correct`}
          required
          disabled={disabled}
          value={
            value.options.findIndex((option) => option.isCorrect) >= 0
              ? String(value.options.findIndex((option) => option.isCorrect))
              : null
          }
          onValueChange={(selected) => {
            if (selected === null) return;
            onChange(
              setQuestionOptions(
                value,
                value.options.map((item, index) => ({
                  ...item,
                  isCorrect: index === Number(selected),
                })),
              ),
            );
          }}
        >
          {value.options.map((option, index) => (
            <div key={index} className="flex items-start gap-2">
              <RadioGroupItem
                className="mt-3"
                value={String(index)}
                aria-label={`Odpowiedź ${index + 1} jest poprawna`}
              />
              <div className="min-w-0 flex-1">
                <label
                  htmlFor={`${prefix}-option-${index}`}
                  className="sr-only"
                >
                  Odpowiedź {index + 1}
                </label>
                <Textarea
                  id={`${prefix}-option-${index}`}
                  onKeyDown={(event) => {
                    // RadioGroup arrow navigation must not move the caret out of an answer.
                    if (event.key.startsWith("Arrow")) event.stopPropagation();
                  }}
                  required
                  aria-invalid={
                    touched.has(`option-${index}`) &&
                    Boolean(optionError(index))
                  }
                  aria-describedby={
                    touched.has(`option-${index}`) && optionError(index)
                      ? `${prefix}-option-error-${index}`
                      : undefined
                  }
                  onBlur={() => touch(`option-${index}`)}
                  className="min-h-20"
                  maxLength={QUESTION_OPTION_MAX_LENGTH}
                  value={option.content}
                  disabled={disabled}
                  onChange={(event) =>
                    updateOption(index, { content: event.target.value })
                  }
                />
                {touched.has(`option-${index}`) && optionError(index) && (
                  <p
                    id={`${prefix}-option-error-${index}`}
                    className="mt-1 text-sm text-destructive"
                  >
                    {optionError(index)}
                  </p>
                )}
              </div>
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                disabled={disabled || value.options.length <= 1}
                aria-label={`Usuń odpowiedź ${index + 1}`}
                onClick={() => removeOption(index)}
              >
                <Trash2 />
              </Button>
            </div>
          ))}
        </RadioGroup>
        <p
          id={`${prefix}-option-help`}
          className="text-sm text-muted-foreground"
        >
          {value.options.length >= 2
            ? "Materiał będzie dostępny jako fiszka i pytanie testowe."
            : "Materiał będzie dostępny tylko jako fiszka."}
        </p>
      </fieldset>

      <label className="block space-y-2">
        <span className="font-medium">
          Wyjaśnienie{" "}
          <span className="text-muted-foreground">(opcjonalne)</span>
        </span>
        <Textarea
          id={`${prefix}-explanation`}
          name="explanation"
          className="min-h-20"
          maxLength={QUESTION_EXPLANATION_MAX_LENGTH}
          value={value.explanation}
          disabled={disabled}
          onChange={(event) =>
            onChange({ ...value, explanation: event.target.value })
          }
        />
      </label>
    </div>
  );
}
