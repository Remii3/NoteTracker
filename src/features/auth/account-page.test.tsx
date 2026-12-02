// @vitest-environment jsdom

import {
  cleanup,
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { createMemoryRouter, RouterProvider } from "react-router";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { clearDeletedUserLocalData } from "@/lib/user-local-data";
import { removeOfflineDataByUser } from "@/features/notes/offline/offline-storage";
import { toast } from "@/components/ui/toast-manager";

import { AccountSettings } from "./account-page";

const auth = vi.hoisted(() => ({
  deleteAccount: vi.fn(),
  signOut: vi.fn(),
  updateName: vi.fn(),
  updatePassword: vi.fn(),
}));

vi.mock("./auth-context", () => ({
  useAuth: () => ({
    ...auth,
    user: {
      id: "10000000-0000-4000-8000-000000000000",
      email: "user@example.com",
      user_metadata: { full_name: "Jan" },
    },
  }),
}));

vi.mock("./turnstile-widget", () => ({
  TurnstileWidget: ({
    onTokenChange,
  }: {
    onTokenChange: (token: string) => void;
  }) => (
    <button type="button" onClick={() => onTokenChange("captcha-token")}>
      Potwierdź CAPTCHA
    </button>
  ),
}));

vi.mock("@/features/pwa", () => ({ InstallAppButton: () => null }));
vi.mock("@/features/preferences/components/preferences-panel", () => ({
  PreferencesPanel: () => <div>Preferencje użytkownika</div>,
}));
vi.mock("@/lib/user-local-data", () => ({
  clearDeletedUserLocalData: vi.fn(),
}));
vi.mock("@/features/notes/offline/offline-storage", () => ({
  removeOfflineDataByUser: vi.fn(),
}));
vi.mock("@/components/ui/toast-manager", () => ({ toast: { add: vi.fn() } }));

beforeEach(() => {
  auth.deleteAccount.mockResolvedValue(undefined);
  auth.signOut.mockResolvedValue(undefined);
  vi.mocked(clearDeletedUserLocalData).mockResolvedValue(undefined);
  vi.mocked(removeOfflineDataByUser).mockResolvedValue(undefined);
});

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

it("requires explicit confirmation and permanently deletes the account", async () => {
  auth.deleteAccount.mockResolvedValue(undefined);
  auth.signOut.mockResolvedValue(undefined);
  const router = createMemoryRouter(
    [{ path: "/", element: <AccountSettings /> }],
    { initialEntries: ["/"] },
  );
  render(<RouterProvider router={router} />);

  fireEvent.click(screen.getByRole("button", { name: "Usuń konto" }));
  fireEvent.change(
    screen.getByLabelText("Obecne hasło", {
      selector: "#delete-account-password",
    }),
    { target: { value: "secret-password" } },
  );
  const confirmation = screen.getByLabelText("Potwierdzenie");
  const submit = screen.getByRole("button", { name: "Usuń konto na zawsze" });
  expect((submit as HTMLButtonElement).disabled).toBe(true);

  fireEvent.change(confirmation, { target: { value: "USUŃ" } });
  fireEvent.click(screen.getByRole("button", { name: "Potwierdź CAPTCHA" }));
  expect((submit as HTMLButtonElement).disabled).toBe(false);
  fireEvent.click(submit);

  await waitFor(() =>
    expect(auth.deleteAccount).toHaveBeenCalledWith(
      "secret-password",
      "captcha-token",
    ),
  );
  await waitFor(() => expect(auth.signOut).toHaveBeenCalledOnce());
  expect(auth.deleteAccount.mock.invocationCallOrder[0]).toBeLessThan(
    auth.signOut.mock.invocationCallOrder[0],
  );
});

function submitDeletion() {
  const router = createMemoryRouter(
    [{ path: "/", element: <AccountSettings /> }],
    { initialEntries: ["/"] },
  );
  render(<RouterProvider router={router} />);
  fireEvent.click(screen.getByRole("button", { name: "Usuń konto" }));
  fireEvent.change(
    screen.getByLabelText("Obecne hasło", {
      selector: "#delete-account-password",
    }),
    {
      target: { value: "secret-password" },
    },
  );
  fireEvent.change(screen.getByLabelText("Potwierdzenie"), {
    target: { value: "USUŃ" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Potwierdź CAPTCHA" }));
  fireEvent.click(screen.getByRole("button", { name: "Usuń konto na zawsze" }));
}

it("waits for local cleanup before signing out", async () => {
  let complete!: () => void;
  vi.mocked(clearDeletedUserLocalData).mockReturnValueOnce(
    new Promise<void>((resolve) => {
      complete = resolve;
    }),
  );
  submitDeletion();
  await waitFor(() => expect(clearDeletedUserLocalData).toHaveBeenCalledOnce());
  expect(removeOfflineDataByUser).toHaveBeenCalledOnce();
  expect(auth.signOut).not.toHaveBeenCalled();
  complete();
  await waitFor(() => expect(auth.signOut).toHaveBeenCalledOnce());
});

it.each(["drafts", "offline"])(
  "still signs out and reports incomplete %s cleanup after account deletion",
  async (storage) => {
    const cleanup =
      storage === "drafts"
        ? clearDeletedUserLocalData
        : removeOfflineDataByUser;
    vi.mocked(cleanup).mockRejectedValueOnce(new Error("Storage unavailable"));
    submitDeletion();
    await waitFor(() => expect(auth.signOut).toHaveBeenCalledOnce());
    expect(toast.add).toHaveBeenCalledWith(
      expect.objectContaining({
        description:
          "Konto usunięto, ale nie udało się usunąć wszystkich lokalnych danych z tego urządzenia.",
      }),
    );
    expect(auth.deleteAccount).toHaveBeenCalledOnce();
  },
);

it("blocks repeated sign-out clicks while the request is pending", async () => {
  let complete!: () => void;
  auth.signOut.mockReturnValueOnce(
    new Promise<void>((resolve) => {
      complete = resolve;
    }),
  );
  render(
    <RouterProvider
      router={createMemoryRouter([{ path: "/", element: <AccountSettings /> }])}
    />,
  );
  fireEvent.click(screen.getByRole("button", { name: "Wyloguj" }));
  const pending = screen.getByRole("button", { name: "Wylogowywanie…" });
  expect((pending as HTMLButtonElement).disabled).toBe(true);
  fireEvent.click(pending);
  expect(auth.signOut).toHaveBeenCalledOnce();
  await act(async () => {
    complete();
  });
});

it("connects settings tabs to panels and supports keyboard navigation without losing edits", async () => {
  render(
    <RouterProvider
      router={createMemoryRouter([{ path: "/", element: <AccountSettings /> }])}
    />,
  );
  fireEvent.change(screen.getByLabelText("Imię"), {
    target: { value: "Nowe imię" },
  });
  const account = screen.getByRole("tab", { name: "Konto" });
  const preferences = screen.getByRole("tab", { name: "Nauka" });
  expect(account.getAttribute("aria-controls")).toBe(
    screen.getByRole("tabpanel", { name: "Konto" }).id,
  );
  act(() => account.focus());
  fireEvent.keyDown(account, { key: "ArrowRight" });
  await waitFor(() => expect(document.activeElement).toBe(preferences));
  fireEvent.click(preferences);
  expect(screen.getByRole("alertdialog")).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "Zostań" }));
  expect((screen.getByLabelText("Imię") as HTMLInputElement).value).toBe(
    "Nowe imię",
  );
  fireEvent.click(preferences);
  fireEvent.click(screen.getByRole("button", { name: "Zapisz i kontynuuj" }));
  await waitFor(() =>
    expect(
      screen.getByRole("tabpanel", { name: "Nauka" }).textContent,
    ).toContain("Preferencje użytkownika"),
  );
  fireEvent.click(account);
  expect((screen.getByLabelText("Imię") as HTMLInputElement).value).toBe(
    "Nowe imię",
  );
});

it("requires a decision about edits before signing out", async () => {
  render(
    <RouterProvider
      router={createMemoryRouter([{ path: "/", element: <AccountSettings /> }])}
    />,
  );
  fireEvent.change(screen.getByLabelText("Imię"), {
    target: { value: "Zmiana" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Wyloguj" }));
  expect(auth.signOut).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("button", { name: "Zostań" }));
  expect(auth.signOut).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("button", { name: "Wyloguj" }));
  fireEvent.click(screen.getByRole("button", { name: "Odrzuć zmiany" }));
  await waitFor(() => expect(auth.signOut).toHaveBeenCalledOnce());
});

it("reveals invalid fields instead of leaving them behind the confirmation dialog", async () => {
  render(
    <RouterProvider
      router={createMemoryRouter([{ path: "/", element: <AccountSettings /> }])}
    />,
  );
  fireEvent.change(screen.getByLabelText("Imię"), { target: { value: "" } });
  fireEvent.click(screen.getByRole("tab", { name: "Nauka" }));
  fireEvent.click(screen.getByRole("button", { name: "Zapisz i kontynuuj" }));
  await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull());
  await waitFor(() =>
    expect(document.activeElement).toBe(screen.getByLabelText("Imię")),
  );
  expect(screen.getByLabelText("Imię").getAttribute("aria-invalid")).toBe(
    "true",
  );
  expect(auth.updateName).not.toHaveBeenCalled();
});

it("opens the tab from the URL and records tab changes in browser history", async () => {
  const router = createMemoryRouter(
    [{ path: "/settings", element: <AccountSettings /> }],
    { initialEntries: ["/settings?tab=learning"] },
  );
  render(<RouterProvider router={router} />);
  expect(
    screen.getByRole("tab", { name: "Nauka" }).getAttribute("aria-selected"),
  ).toBe("true");
  fireEvent.click(screen.getByRole("tab", { name: "Konto" }));
  await waitFor(() =>
    expect(router.state.location.search).toBe("?tab=account"),
  );
  await act(async () => {
    await router.navigate(-1);
  });
  expect(
    screen.getByRole("tab", { name: "Nauka" }).getAttribute("aria-selected"),
  ).toBe("true");
});
it("protects unsaved changes when browser navigation changes the tab URL", async () => {
  const router = createMemoryRouter(
    [{ path: "/settings", element: <AccountSettings /> }],
    {
      initialEntries: ["/settings?tab=learning", "/settings?tab=account"],
      initialIndex: 1,
    },
  );
  render(<RouterProvider router={router} />);
  fireEvent.change(screen.getByLabelText("Imię"), {
    target: { value: "Zmiana" },
  });
  await act(async () => {
    await router.navigate(-1);
  });
  expect(screen.getByRole("alertdialog")).toBeTruthy();
  expect(router.state.location.search).toBe("?tab=account");
  fireEvent.click(screen.getByRole("button", { name: "Odrzuć zmiany" }));
  await waitFor(() =>
    expect(router.state.location.search).toBe("?tab=learning"),
  );
});
