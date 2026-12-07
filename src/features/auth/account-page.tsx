import { WorkspacePage } from "@/layout/workspace-page";
import {
  workspaceContentClass,
  workspaceTitleClass,
} from "@/layout/workspace-page-styles";
import { useState, useRef, useCallback, useEffect } from "react";
import { useForm } from "react-hook-form";
import { useNavigate, useBlocker, useSearchParams } from "react-router";
import { LogOut, UserRound } from "lucide-react";
import { zodResolver } from "@hookform/resolvers/zod";
import type * as z from "zod";
import { Button } from "@/components/ui/button";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { toast } from "@/components/ui/toast-manager";
import {
  AlertDialog,
  AlertDialogContent,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogDescription,
  AlertDialogFooter,
} from "@/components/ui/alert-dialog";
import {
  PreferencesPanel,
  type PreferencesDraftController,
} from "@/features/preferences/components/preferences-panel";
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
  const [searchParams, setSearchParams] = useSearchParams();
  const tab =
    searchParams.get("tab") === "learning" ? "preferences" : "account";
  const [pendingTab, setPendingTab] = useState<string | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [pendingSignOut, setPendingSignOut] = useState(false);
  const leaving = useRef(false);
  const saving = useRef(false);
  const controllers = useRef(new Map<string, PreferencesDraftController>());
  const [preferenceStatus, setPreferenceStatus] = useState({
    dirty: false,
    busy: false,
  });
  const register = useCallback(
    (key: string, controller: PreferencesDraftController) => {
      controllers.current.set(key, controller);
      const values = [...controllers.current.values()];
      const dirty = values.some((value) => value.dirty),
        busy = values.some((value) => value.busy);
      setPreferenceStatus((old) =>
        old.dirty === dirty && old.busy === busy ? old : { dirty, busy },
      );
    },
    [],
  );
  const learningController = useCallback(
    (value: PreferencesDraftController) => register("learning", value),
    [register],
  );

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
    isSigningOut ||
    preferenceStatus.busy ||
    confirming;
  const dirty =
    profileForm.formState.isDirty ||
    passwordForm.formState.isDirty ||
    preferenceStatus.dirty;
  const blocker = useBlocker(
    ({ currentLocation, nextLocation }) =>
      !leaving.current &&
      dirty &&
      (currentLocation.pathname !== nextLocation.pathname ||
        (new URLSearchParams(currentLocation.search).get("tab") ===
          "learning") !==
          (new URLSearchParams(nextLocation.search).get("tab") === "learning")),
  );
  useEffect(() => {
    if (!dirty) return;
    const warn = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);
  function setTab(value: string) {
    const next = new URLSearchParams(searchParams);
    next.set("tab", value === "preferences" ? "learning" : "account");
    // Tab changes reach here only after the unsaved-changes decision.
    leaving.current = true;
    try {
      setSearchParams(next);
    } finally {
      leaving.current = false;
    }
  }
  function cancelLeave() {
    setPendingTab(null);
    setPendingSignOut(false);
    if (blocker.state === "blocked") blocker.reset();
  }
  function continueLeave() {
    if (pendingSignOut) {
      setPendingSignOut(false);
      void signOutAndLeave();
    } else if (pendingTab) {
      setTab(pendingTab);
      setPendingTab(null);
    } else if (blocker.state === "blocked") blocker.proceed();
  }
  async function signOutAndLeave() {
    leaving.current = true;
    try {
      if (await handleSignOut()) navigate("/");
    } finally {
      leaving.current = false;
    }
  }
  function showFormError(section: string, focus: () => void) {
    cancelLeave();
    setTab(section);
    setTimeout(focus, 0);
  }
  function discardAndLeave() {
    profileForm.reset();
    passwordForm.reset();
    for (const controller of controllers.current.values()) controller.discard();
    continueLeave();
  }
  async function saveAndLeave() {
    if (isSubmitting || saving.current) return;
    saving.current = true;
    setConfirming(true);
    try {
      if (profileForm.formState.isDirty) {
        let ok = false;
        await profileForm.handleSubmit(async (values) => {
          ok = await submitProfile(values);
        })();
        if (!ok) {
          showFormError("account", () => profileForm.setFocus("name"));
          return;
        }
      }
      if (passwordForm.formState.isDirty) {
        let ok = false;
        await passwordForm.handleSubmit(async (values) => {
          ok = await submitPassword(values);
        })();
        if (!ok) {
          showFormError("account", () => {
            const errors = passwordForm.formState.errors;
            passwordForm.setFocus(
              errors.oldPassword
                ? "oldPassword"
                : errors.newPassword
                  ? "newPassword"
                  : errors.newPasswordConfirmation
                    ? "newPasswordConfirmation"
                    : "oldPassword",
            );
          });
          return;
        }
      }
      for (const controller of controllers.current.values())
        if (controller.dirty && !(await controller.save())) {
          showFormError("preferences", () =>
            document
              .querySelector<HTMLElement>('[aria-invalid="true"]')
              ?.focus(),
          );
          return;
        }
      continueLeave();
    } finally {
      saving.current = false;
      setConfirming(false);
    }
  }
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
      return true;
    } catch (error) {
      profileForm.setError("root", {
        message: getAuthErrorMessage(error, "update-name"),
      });
      return false;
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
      return true;
    } catch (error) {
      passwordForm.setError("root", {
        message: getAuthErrorMessage(error, "update-password"),
      });
      return false;
    }
  }

  return (
    <WorkspacePage>
      <div className={`${workspaceContentClass} space-y-6`}>
        <header className="space-y-2">
          <div className="flex items-center gap-3">
            <span className="grid size-11 place-items-center rounded-full bg-secondary">
              <UserRound className="size-5" />
            </span>
            <div className="min-w-0">
              <h1 className={workspaceTitleClass}>
                Ustawienia
              </h1>
              <p className="truncate text-sm text-muted-foreground">
                {user.email}
              </p>
            </div>
          </div>
        </header>

        <Tabs
          value={tab}
          onValueChange={(value) => {
            if (isSubmitting || !value || value === tab) return;
            if (dirty) setPendingTab(String(value));
            else setTab(String(value));
          }}
        >
          <TabsList aria-label="Ustawienia użytkownika" className="w-full">
            <TabsTrigger value="account">Konto</TabsTrigger>
            <TabsTrigger value="preferences">Nauka</TabsTrigger>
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
                loading={isSigningOut}
                loadingText="Wylogowywanie…"
                type="button"
                variant="outline"
                className="mt-5"
                disabled={isSubmitting}
                onClick={() => {
                  if (dirty) setPendingSignOut(true);
                  else void signOutAndLeave();
                }}
              >
                <LogOut /> Wyloguj
              </Button>
            </section>

            <InstallAppButton />

            <AccountDeleteSection
              disabled={isSubmitting}
              onBusyChange={setIsDeleting}
            />
          </TabsContent>
          <TabsContent value="preferences" keepMounted>
            <PreferencesPanel
              userId={userId}
              onControllerChange={learningController}
            />
          </TabsContent>
        </Tabs>
      </div>
      <AlertDialog
        open={
          pendingSignOut || Boolean(pendingTab) || blocker.state === "blocked"
        }
        onOpenChange={(open) => {
          if (!open && !isSubmitting) cancelLeave();
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Niezapisane zmiany</AlertDialogTitle>
            <AlertDialogDescription>
              Zapisz ustawienia przed przejściem dalej albo odrzuć wprowadzone
              zmiany.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter className="flex-wrap">
            <Button
              variant="outline"
              disabled={isSubmitting}
              onClick={cancelLeave}
            >
              Zostań
            </Button>
            <Button
              variant="destructive"
              disabled={isSubmitting}
              onClick={discardAndLeave}
            >
              Odrzuć zmiany
            </Button>
            <Button
              disabled={isSubmitting}
              loading={confirming}
              loadingText="Zapisywanie…"
              onClick={() => void saveAndLeave()}
            >
              Zapisz i kontynuuj
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </WorkspacePage>
  );
}
