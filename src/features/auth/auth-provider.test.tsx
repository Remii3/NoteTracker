// @vitest-environment jsdom
import { act, cleanup, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type { AuthChangeEvent, Session } from "@supabase/supabase-js";
import { AuthProvider } from "./auth-provider";
import { useAuth } from "./auth-context";

const auth = vi.hoisted(() => ({
  onAuthStateChange: vi.fn(),
  signOut: vi.fn(),
  signInWithPassword: vi.fn(),
  updateUser: vi.fn(),
}));
vi.mock("@/lib/supabase/client", () => ({ supabase: { auth } }));
let notify: (event: AuthChangeEvent, session: Session | null) => void;
const session = { user: { id: "user" } } as Session;

beforeEach(() => {
  window.history.replaceState(null, "", "/update-password?type=recovery");
  window.sessionStorage.clear();
  auth.onAuthStateChange.mockImplementation((callback) => {
    notify = callback;
    return { data: { subscription: { unsubscribe: vi.fn() } } };
  });
  auth.signOut.mockResolvedValue({ error: null });
  auth.signInWithPassword.mockResolvedValue({ error: null });
  auth.updateUser.mockResolvedValue({ error: null });
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.clearAllMocks();
});

it("initializes recovery from the URL even when sessionStorage is denied", () => {
  vi.spyOn(window, "sessionStorage", "get").mockImplementation(() => {
    throw new DOMException("Denied", "SecurityError");
  });
  const { result } = renderHook(useAuth, { wrapper: AuthProvider });
  expect(result.current.isPasswordRecovery).toBe(true);
  act(() => notify("PASSWORD_RECOVERY", session));
  expect(result.current.isLoading).toBe(false);
  expect(result.current.user?.id).toBe("user");
});

it("finishes session initialization and login when storage reads and writes throw", async () => {
  window.history.replaceState(null, "", "/update-password");
  vi.spyOn(window, "sessionStorage", "get").mockImplementation(() => {
    throw new DOMException("Denied", "SecurityError");
  });
  const { result } = renderHook(useAuth, { wrapper: AuthProvider });
  act(() => notify("INITIAL_SESSION", null));
  expect(result.current.isLoading).toBe(false);
  expect(result.current.isPasswordRecovery).toBe(false);
  await act(async () => {
    await expect(
      result.current.signIn("user@example.com", "password", "captcha"),
    ).resolves.toBeUndefined();
  });
});

it("keeps recovery and the URL intact when cancellation fails, then allows retry", async () => {
  const error = new Error("Offline");
  auth.signOut.mockResolvedValueOnce({ error });
  const { result } = renderHook(useAuth, { wrapper: AuthProvider });
  act(() => notify("PASSWORD_RECOVERY", session));
  await act(async () => {
    await expect(result.current.cancelPasswordRecovery()).rejects.toBe(error);
  });
  expect(result.current.isPasswordRecovery).toBe(true);
  expect(window.location.pathname).toBe("/update-password");
  expect(window.sessionStorage.getItem("notetracker-password-recovery")).toBe(
    "true",
  );
  await act(async () => {
    await result.current.cancelPasswordRecovery();
  });
  expect(result.current.isPasswordRecovery).toBe(false);
  expect(window.location.pathname).toBe("/login");
  expect(
    window.sessionStorage.getItem("notetracker-password-recovery"),
  ).toBeNull();
});

it("completes recovery despite unavailable browser storage", async () => {
  vi.spyOn(window, "sessionStorage", "get").mockImplementation(() => {
    throw new DOMException("Denied", "SecurityError");
  });
  const { result } = renderHook(useAuth, { wrapper: AuthProvider });
  await act(async () => {
    await result.current.completePasswordRecovery("new-password");
  });
  expect(auth.updateUser).toHaveBeenCalledWith({ password: "new-password" });
  expect(result.current.isPasswordRecovery).toBe(false);
  expect(window.location.pathname).toBe("/");
});
