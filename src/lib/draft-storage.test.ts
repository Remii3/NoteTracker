import { afterEach, expect, it, vi } from "vitest";
import {
  removeDraftsByPrefix,
  supportsDraftStorage,
  writeDrafts,
} from "./draft-storage";
import { openLocalDatabase } from "./local-database";

vi.mock("./local-database", async (importOriginal) => ({
  ...(await importOriginal<typeof import("./local-database")>()),
  openLocalDatabase: vi.fn(),
}));

function emit(target: object, type: string) {
  Reflect.get(target, `on${type}`)?.call(target, new Event(type));
}

function setup() {
  const cursorRequest = {} as IDBRequest<IDBCursor | null>;
  const store = {
    openKeyCursor: vi.fn(() => cursorRequest),
    delete: vi.fn(),
    put: vi.fn(),
  };
  const transaction = {
    objectStore: vi.fn(() => store),
    error: null,
  } as unknown as IDBTransaction;
  const database = {
    transaction: vi.fn(() => transaction),
    close: vi.fn(),
  } as unknown as IDBDatabase;
  vi.mocked(openLocalDatabase).mockResolvedValue(database);
  const lowerBound = vi.fn((prefix: string) => ({ lower: prefix }));
  vi.stubGlobal("IDBKeyRange", { lowerBound });
  return { database, transaction, store, cursorRequest, lowerBound };
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

it("starts at the prefix, deletes matching keys and stops before another user's drafts", async () => {
  const { database, transaction, store, cursorRequest, lowerBound } = setup();
  const prefix = "drafts:user:";
  const pending = removeDraftsByPrefix(prefix);
  await Promise.resolve();
  expect(lowerBound).toHaveBeenCalledWith(prefix);
  expect(store.openKeyCursor).toHaveBeenCalledWith({ lower: prefix });
  for (const key of [
    prefix + "module",
    prefix + "\uffffextra",
    "drafts:user2:module",
  ]) {
    const cursor = { key, continue: vi.fn() };
    Object.defineProperty(cursorRequest, "result", {
      value: cursor,
      configurable: true,
    });
    emit(cursorRequest, "success");
    expect(cursor.continue).toHaveBeenCalledTimes(
      key.startsWith(prefix) ? 1 : 0,
    );
  }
  expect(store.delete.mock.calls).toEqual([
    [prefix + "module"],
    [prefix + "\uffffextra"],
  ]);
  expect(database.close).not.toHaveBeenCalled();
  emit(transaction, "complete");
  await pending;
  expect(database.close).toHaveBeenCalledOnce();
});

it("rejects and closes the database if a prefix deletion is aborted", async () => {
  const { database, transaction } = setup();
  const pending = removeDraftsByPrefix("drafts:user:");
  const rejected = expect(pending).rejects.toMatchObject({
    name: "AbortError",
  });
  await Promise.resolve();
  emit(transaction, "abort");
  await rejected;
  expect(database.close).toHaveBeenCalledOnce();
});

it("waits for the write transaction to commit before closing the database", async () => {
  const { database, transaction, store } = setup();
  const pending = writeDrafts("draft", { text: "content" });
  await Promise.resolve();
  expect(store.put).toHaveBeenCalledWith({ text: "content" }, "draft");
  expect(database.close).not.toHaveBeenCalled();
  emit(transaction, "complete");
  await pending;
  expect(database.close).toHaveBeenCalledOnce();
});

it("does not claim support when the indexedDB property is undefined", () => {
  vi.stubGlobal("window", { indexedDB: undefined });
  expect(supportsDraftStorage()).toBe(false);
});
