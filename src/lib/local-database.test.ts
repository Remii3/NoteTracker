import { afterEach, expect, it, vi } from "vitest";
import {
  LOCAL_DATABASE_NAME,
  LOCAL_DATABASE_VERSION,
  openLocalDatabase,
  supportsLocalDatabase,
  transactionComplete,
} from "./local-database";

function emit(target: object, type: string) {
  Reflect.get(target, `on${type}`)?.call(target, new Event(type));
}

function setupOpen() {
  const database = { close: vi.fn() } as unknown as IDBDatabase;
  const request = { result: database } as IDBOpenDBRequest;
  const open = vi.fn(() => request);
  vi.stubGlobal("window", { indexedDB: { open } });
  return { database, request, open };
}

afterEach(() => vi.unstubAllGlobals());

it("closes a connection when another tab requests a new database version", async () => {
  const { database, request, open } = setupOpen();
  const result = openLocalDatabase();
  emit(request, "success");
  expect(await result).toBe(database);
  expect(open).toHaveBeenCalledWith(
    LOCAL_DATABASE_NAME,
    LOCAL_DATABASE_VERSION,
  );
  emit(database, "versionchange");
  expect(database.close).toHaveBeenCalledOnce();
});

it("closes a late connection after rejecting a blocked open", async () => {
  const { database, request } = setupOpen();
  const result = openLocalDatabase();
  const rejected = expect(result).rejects.toThrow("Local database is blocked");
  emit(request, "blocked");
  await rejected;
  emit(request, "success");
  expect(database.close).toHaveBeenCalledOnce();
});

it("aborts a late schema upgrade after rejecting a blocked open", async () => {
  const { request } = setupOpen();
  const transaction = { abort: vi.fn() };
  Object.defineProperty(request, "transaction", { value: transaction });
  const result = openLocalDatabase();
  const rejected = expect(result).rejects.toThrow("Local database is blocked");
  emit(request, "blocked");
  await rejected;
  emit(request, "upgradeneeded");
  expect(transaction.abort).toHaveBeenCalledOnce();
});

it("handles unavailable or inaccessible IndexedDB without throwing in the support check", async () => {
  const windowStub = {};
  vi.stubGlobal("window", windowStub);
  expect(supportsLocalDatabase()).toBe(false);
  Object.defineProperty(windowStub, "indexedDB", {
    get() {
      throw new DOMException("Denied", "SecurityError");
    },
  });
  expect(supportsLocalDatabase()).toBe(false);
  await expect(openLocalDatabase()).rejects.toMatchObject({
    name: "NotSupportedError",
  });
});

it("propagates an open failure even when the API exists", async () => {
  const { request } = setupOpen();
  const error = new DOMException("Denied", "SecurityError");
  Object.defineProperty(request, "error", { value: error });
  expect(supportsLocalDatabase()).toBe(true);
  const result = openLocalDatabase();
  const rejected = expect(result).rejects.toBe(error);
  emit(request, "error");
  await rejected;
});

it("reports manual transaction aborts as AbortError instead of null", async () => {
  const transaction = { error: null } as IDBTransaction;
  const result = transactionComplete(transaction);
  const rejected = expect(result).rejects.toMatchObject({ name: "AbortError" });
  emit(transaction, "abort");
  await rejected;
});

it("preserves the database error when a transaction fails", async () => {
  const error = new DOMException("Storage full", "QuotaExceededError");
  const transaction = { error } as IDBTransaction;
  const result = transactionComplete(transaction);
  const rejected = expect(result).rejects.toBe(error);
  emit(transaction, "error");
  await rejected;
});
