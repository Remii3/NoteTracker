import { Controller, type UseFormReturn } from "react-hook-form";
import type * as z from "zod";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardHeader,
  CardTitle,
  CardDescription,
  CardContent,
} from "@/components/ui/card";
import {
  Field,
  FieldError,
  FieldGroup,
  FieldLabel,
} from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import type { profileFormSchema, passwordFormSchema } from "./auth-schema";
export function AccountProfileForm({
  form,
  onSubmit,
  disabled,
}: {
  form: UseFormReturn<z.infer<typeof profileFormSchema>>;
  onSubmit: (data: z.infer<typeof profileFormSchema>) => Promise<unknown>;
  disabled: boolean;
}) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>
          <h2>Profil</h2>
        </CardTitle>
        <CardDescription>
          To imię jest widoczne w interfejsie aplikacji.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <form className="space-y-4" onSubmit={form.handleSubmit(onSubmit)}>
          <Controller
            name="name"
            control={form.control}
            render={({ field, fieldState }) => (
              <Field data-invalid={fieldState.invalid}>
                <FieldLabel htmlFor={field.name}>Imię</FieldLabel>
                <Input
                  {...field}
                  id={field.name}
                  type="text"
                  autoComplete="name"
                  aria-invalid={fieldState.invalid}
                  disabled={disabled}
                  placeholder="Jak mamy się do Ciebie zwracać?"
                />
                {fieldState.invalid && (
                  <FieldError errors={[fieldState.error]} />
                )}
              </Field>
            )}
          />
          {form.formState.errors.root && (
            <FieldError errors={[form.formState.errors.root]} />
          )}
          <Button
            loading={form.formState.isSubmitting}
            loadingText="Zapisywanie…"
            type="submit"
            disabled={!form.formState.isDirty || disabled}
          >
            Zapisz imię
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}

export function AccountPasswordForm({
  form,
  onSubmit,
  disabled,
}: {
  form: UseFormReturn<z.infer<typeof passwordFormSchema>>;
  onSubmit: (data: z.infer<typeof passwordFormSchema>) => Promise<unknown>;
  disabled: boolean;
}) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>
          <h2>Hasło</h2>
        </CardTitle>
        <CardDescription>
          Ustaw nowe hasło do logowania na konto.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <form className="space-y-4" onSubmit={form.handleSubmit(onSubmit)}>
          <FieldGroup>
            <Controller
              name="oldPassword"
              control={form.control}
              render={({ field, fieldState }) => (
                <Field data-invalid={fieldState.invalid}>
                  <FieldLabel htmlFor={field.name}>Obecne hasło</FieldLabel>
                  <Input
                    {...field}
                    id={field.name}
                    type="password"
                    aria-invalid={fieldState.invalid}
                    autoComplete="current-password"
                    disabled={disabled}
                  />
                  {fieldState.invalid && (
                    <FieldError errors={[fieldState.error]} />
                  )}
                </Field>
              )}
            />
            <Controller
              name="newPassword"
              control={form.control}
              render={({ field, fieldState }) => (
                <Field data-invalid={fieldState.invalid}>
                  <FieldLabel htmlFor={field.name}>Nowe hasło</FieldLabel>
                  <Input
                    {...field}
                    id={field.name}
                    type="password"
                    aria-invalid={fieldState.invalid}
                    autoComplete="new-password"
                    disabled={disabled}
                  />
                  {fieldState.invalid && (
                    <FieldError errors={[fieldState.error]} />
                  )}
                </Field>
              )}
            />
            <Controller
              name="newPasswordConfirmation"
              control={form.control}
              render={({ field, fieldState }) => (
                <Field data-invalid={fieldState.invalid}>
                  <FieldLabel htmlFor={field.name}>
                    Powtórz nowe hasło
                  </FieldLabel>
                  <Input
                    {...field}
                    id={field.name}
                    type="password"
                    aria-invalid={fieldState.invalid}
                    autoComplete="new-password"
                    disabled={disabled}
                  />
                  {fieldState.invalid && (
                    <FieldError errors={[fieldState.error]} />
                  )}
                </Field>
              )}
            />
          </FieldGroup>
          {form.formState.errors.root && (
            <FieldError errors={[form.formState.errors.root]} />
          )}
          <Button
            loading={form.formState.isSubmitting}
            loadingText="Zapisywanie…"
            type="submit"
            disabled={!form.formState.isDirty || disabled}
          >
            Zmień hasło
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}
