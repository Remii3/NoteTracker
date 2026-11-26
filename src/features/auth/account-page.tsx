import { useState } from "react";
import { useForm } from "react-hook-form";
import { useNavigate } from "react-router";
import { LoaderCircle, LogOut, UserRound } from "lucide-react";
import { zodResolver } from "@hookform/resolvers/zod";
import type * as z from "zod";
import { Button } from "@/components/ui/button";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { toast } from "@/components/ui/toast-manager";
import { PreferencesPanel } from "@/features/preferences/components/preferences-panel";
import { InstallAppButton } from "@/features/pwa";
import { getAuthErrorMessage } from "./auth-error";
import { useAuth } from "./auth-context";
import { getUserDisplayName } from "./user-display-name";
import { useSignOut } from "./use-sign-out";
import { AccountDeleteSection } from "./account-delete-section";
import { AccountProfileForm, AccountPasswordForm } from "./account-forms";
import { profileFormSchema, passwordFormSchema } from "./auth-schema";

export function AccountSettings() {
  const { updateName, updatePassword, user } = useAuth();
  const { isSigningOut, handleSignOut } = useSignOut();
  const navigate = useNavigate();
  const [isDeleting, setIsDeleting] = useState(false);
  const profileForm = useForm<z.infer<typeof profileFormSchema>>({
    resolver: zodResolver(profileFormSchema),
    defaultValues: { name: user ? getUserDisplayName(user) : "" },
  });
  const passwordForm = useForm<z.infer<typeof passwordFormSchema>>({
    resolver: zodResolver(passwordFormSchema),
    defaultValues: {
      oldPassword: "",
      newPassword: "",
      newPasswordConfirmation: "",
    },
  });
  const isSubmitting =
    profileForm.formState.isSubmitting ||
    passwordForm.formState.isSubmitting ||
    isDeleting ||
    isSigningOut;
  if (!user) return null;
  const userId = user.id;

  async function submitProfile(data: z.infer<typeof profileFormSchema>) {
    profileForm.clearErrors("root");
    try {
      await updateName(data.name);
      profileForm.reset({ name: data.name.trim() });
      toast.add({
        data: { type: "success" },
        description: "Zaktualizowano imię.",
      });
    } catch (error) {
      profileForm.setError("root", {
        message: getAuthErrorMessage(error, "update-name"),
      });
    }
  }

  async function submitPassword(data: z.infer<typeof passwordFormSchema>) {
    passwordForm.clearErrors("root");
    try {
      await updatePassword(data.oldPassword, data.newPassword);
      passwordForm.reset();
      toast.add({
        data: { type: "success" },
        description: "Zmieniono hasło.",
      });
    } catch (error) {
      passwordForm.setError("root", {
        message: getAuthErrorMessage(error, "update-password"),
      });
    }
  }

  return (
    <main className="min-h-0 flex-1 overflow-y-auto">
      <div className="mx-auto w-full max-w-3xl space-y-8 px-4 py-8 sm:px-6 sm:py-10">
        <header className="space-y-2">
          <div className="flex items-center gap-3">
            <span className="grid size-11 place-items-center rounded-full bg-secondary">
              <UserRound className="size-5" />
            </span>
            <div className="min-w-0">
              <h1 className="text-2xl font-semibold tracking-tight">
                Ustawienia
              </h1>
              <p className="truncate text-sm text-muted-foreground">
                {user.email}
              </p>
            </div>
          </div>
        </header>

        <Tabs defaultValue="account">
          <TabsList aria-label="Ustawienia użytkownika" className="w-full">
            <TabsTrigger value="account">Konto</TabsTrigger>
            <TabsTrigger value="preferences">Preferencje</TabsTrigger>
          </TabsList>
          <TabsContent value="account" keepMounted className="space-y-8">
            <AccountProfileForm
              form={profileForm}
              onSubmit={submitProfile}
              disabled={isSubmitting}
            />

            <AccountPasswordForm
              form={passwordForm}
              onSubmit={submitPassword}
              disabled={isSubmitting}
            />

            <section className="rounded-xl border bg-card p-5 shadow-sm sm:p-6">
              <h2 className="font-semibold">Sesja</h2>
              <p className="mt-1 text-sm text-muted-foreground">
                Zakończ bieżącą sesję na tym urządzeniu.
              </p>
              <Button
                type="button"
                variant="outline"
                className="mt-5"
                disabled={isSubmitting}
                onClick={async () => {
                  if (await handleSignOut()) navigate("/");
                }}
              >
                {isSigningOut ? (
                  <LoaderCircle className="animate-spin" />
                ) : (
                  <LogOut />
                )}{" "}
                {isSigningOut ? "Wylogowywanie…" : "Wyloguj"}
              </Button>
            </section>

            <InstallAppButton />

            <AccountDeleteSection
              disabled={isSubmitting}
              onBusyChange={setIsDeleting}
            />
          </TabsContent>
          <TabsContent value="preferences">
            <PreferencesPanel userId={userId} />
          </TabsContent>
        </Tabs>
      </div>
    </main>
  );
}
