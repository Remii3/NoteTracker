import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { removeDraftsByPrefix, supportsDraftStorage } from "./draft-storage";
import { clearDeletedUserLocalData } from "./user-local-data";

vi.mock("./draft-storage", () => ({
  removeDraftsByPrefix: vi.fn(),
  supportsDraftStorage: vi.fn(),
}));

function storage() {
  const entries = new Map<string, string>();
  return {
    get length() {
      return entries.size;
    },
    key: (index: number) => [...entries.keys()][index] ?? null,
    setItem: (key: string, value: string) => entries.set(key, value),
    getItem: (key: string) => entries.get(key) ?? null,
    removeItem: vi.fn((key: string) => {
      entries.delete(key);
    }),
  };
}

beforeEach(() => {
  vi.mocked(supportsDraftStorage).mockReturnValue(true);
  vi.mocked(removeDraftsByPrefix).mockResolvedValue(undefined);
  vi.stubGlobal("window", {
    localStorage: storage(),
    sessionStorage: storage(),
  });
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.resetAllMocks();
});

it("removes only the deleted user's local history and drafts", async () => {
  for (const userId of ["user", "user-other"]) {
    window.localStorage.setItem(`recent-modules:${userId}`, "[]");
    for (const version of ["v2", "v3-fallback"])
      for (const moduleId of ["one", "two"])
        window.sessionStorage.setItem(
          `notetracker:drafts:${version}:${userId}:${moduleId}`,
          "{}",
        );
  }
  await clearDeletedUserLocalData("user");
  expect(removeDraftsByPrefix).toHaveBeenCalledWith(
    "notetracker:drafts:v3:user:",
  );
  expect(window.localStorage.getItem("recent-modules:user")).toBeNull();
  expect(window.localStorage.getItem("recent-modules:user-other")).toBe("[]");
  expect(window.sessionStorage.length).toBe(4);
  for (const version of ["v2", "v3-fallback"])
    for (const moduleId of ["one", "two"])
      expect(
        window.sessionStorage.getItem(
          `notetracker:drafts:${version}:user-other:${moduleId}`,
        ),
      ).toBe("{}");
});

it("waits for IndexedDB deletion to finish", async () => {
  let complete!: () => void;
  vi.mocked(removeDraftsByPrefix).mockReturnValue(
    new Promise<void>((resolve) => {
      complete = resolve;
    }),
  );
  const settled = vi.fn();
  const pending = clearDeletedUserLocalData("user").then(settled);
  await Promise.resolve();
  expect(settled).not.toHaveBeenCalled();
  complete();
  await pending;
  expect(settled).toHaveBeenCalledOnce();
});

it("continues other cleanup and reports an IndexedDB failure", async () => {
  const error = new Error("Database blocked");
  vi.mocked(removeDraftsByPrefix).mockRejectedValue(error);
  window.sessionStorage.setItem("notetracker:drafts:v2:user:module", "{}");
  await expect(clearDeletedUserLocalData("user")).rejects.toMatchObject({
    errors: [error],
  });
  expect(window.sessionStorage.length).toBe(0);
  expect(window.localStorage.removeItem).toHaveBeenCalledWith(
    "recent-modules:user",
  );
});

it("cleans drafts even if localStorage access throws", async () => {
  Object.defineProperty(window, "localStorage", {
    get() {
      throw new DOMException("Denied", "SecurityError");
    },
    configurable: true,
  });
  window.sessionStorage.setItem("notetracker:drafts:v2:user:module", "{}");
  await expect(clearDeletedUserLocalData("user")).rejects.toBeInstanceOf(
    AggregateError,
  );
  expect(window.sessionStorage.length).toBe(0);
  expect(removeDraftsByPrefix).toHaveBeenCalledOnce();
});

it("cleans browser storage when IndexedDB is unsupported", async () => {
  vi.mocked(supportsDraftStorage).mockReturnValue(false);
  await clearDeletedUserLocalData("user");
  expect(removeDraftsByPrefix).not.toHaveBeenCalled();
  expect(window.localStorage.removeItem).toHaveBeenCalledOnce();
});
