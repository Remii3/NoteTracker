// @vitest-environment jsdom
import { act, cleanup, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { useSignOut } from "./use-sign-out";
import { removeOfflineDataByUser } from "@/features/notes/offline/offline-storage";
import { toast } from "@/components/ui/toast-manager";

const signOut = vi.hoisted(() => vi.fn());
vi.mock("./auth-context", () => ({
  useAuth: () => ({ signOut, user: { id: "user" } }),
}));
vi.mock("@/features/notes/offline/offline-storage", () => ({
  removeOfflineDataByUser: vi.fn(),
}));
vi.mock("@/components/ui/toast-manager", () => ({ toast: { add: vi.fn() } }));

beforeEach(() => {
  signOut.mockResolvedValue(undefined);
  vi.mocked(removeOfflineDataByUser).mockResolvedValue(undefined);
});
afterEach(() => {
  cleanup();
  vi.resetAllMocks();
});

it("prevents duplicate requests and stays busy until offline cleanup finishes", async () => {
  let complete!: () => void;
  vi.mocked(removeOfflineDataByUser).mockReturnValueOnce(
    new Promise<void>((resolve) => {
      complete = resolve;
    }),
  );
  const { result } = renderHook(useSignOut);
  let first!: Promise<boolean>;
  await act(async () => {
    first = result.current.handleSignOut();
    expect(await result.current.handleSignOut()).toBe(false);
  });
  expect(result.current.isSigningOut).toBe(true);
  expect(signOut).toHaveBeenCalledOnce();
  await act(async () => {
    complete();
    expect(await first).toBe(true);
  });
  expect(result.current.isSigningOut).toBe(false);
});

it("reports a failed sign-out without deleting offline data and allows retry", async () => {
  signOut.mockRejectedValueOnce(new Error("Offline"));
  const { result } = renderHook(useSignOut);
  await act(async () => {
    expect(await result.current.handleSignOut()).toBe(false);
  });
  expect(removeOfflineDataByUser).not.toHaveBeenCalled();
  expect(result.current.isSigningOut).toBe(false);
  expect(toast.add).toHaveBeenCalledWith(
    expect.objectContaining({
      description: "Nie udało się wylogować. Spróbuj ponownie.",
    }),
  );
  await act(async () => {
    expect(await result.current.handleSignOut()).toBe(true);
  });
  expect(removeOfflineDataByUser).toHaveBeenCalledWith("user");
});

it("reports cleanup failure separately from successful sign-out", async () => {
  vi.mocked(removeOfflineDataByUser).mockRejectedValueOnce(
    new Error("Database blocked"),
  );
  const { result } = renderHook(useSignOut);
  await act(async () => {
    expect(await result.current.handleSignOut()).toBe(true);
  });
  expect(toast.add).toHaveBeenCalledWith(
    expect.objectContaining({
      description:
        "Wylogowano, ale nie udało się usunąć danych offline z tego urządzenia.",
    }),
  );
});
