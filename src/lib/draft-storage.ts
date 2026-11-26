import {
  DRAFTS_STORE,
  openLocalDatabase,
  requestResult,
  supportsLocalDatabase,
  transactionComplete,
} from "./local-database";

export function supportsDraftStorage() {
  return supportsLocalDatabase();
}

export async function readDrafts<T>(key: string) {
  const database = await openLocalDatabase();
  try {
    const transaction = database.transaction(DRAFTS_STORE, "readonly");
    return (await requestResult(
      transaction.objectStore(DRAFTS_STORE).get(key),
    )) as T | undefined;
  } finally {
    database.close();
  }
}

export async function writeDrafts<T>(key: string, value: T) {
  const database = await openLocalDatabase();
  try {
    const transaction = database.transaction(DRAFTS_STORE, "readwrite");
    transaction.objectStore(DRAFTS_STORE).put(value, key);
    await transactionComplete(transaction);
  } finally {
    database.close();
  }
}

export async function removeDrafts(key: string) {
  const database = await openLocalDatabase();
  try {
    const transaction = database.transaction(DRAFTS_STORE, "readwrite");
    transaction.objectStore(DRAFTS_STORE).delete(key);
    await transactionComplete(transaction);
  } finally {
    database.close();
  }
}

export async function removeDraftsByPrefix(prefix: string) {
  const database = await openLocalDatabase();
  try {
    const transaction = database.transaction(DRAFTS_STORE, "readwrite");
    const store = transaction.objectStore(DRAFTS_STORE);
    // Start at the prefix and stop as soon as keys leave its range. Unlike
    // prefix + "\uffff", this also handles arbitrary UTF-16 keys correctly.
    const request = store.openKeyCursor(IDBKeyRange.lowerBound(prefix));
    request.onsuccess = () => {
      const cursor = request.result;
      if (
        !cursor ||
        typeof cursor.key !== "string" ||
        !cursor.key.startsWith(prefix)
      )
        return;
      store.delete(cursor.key);
      cursor.continue();
    };
    // Transaction aborts (including failed deletes) reject this single promise.
    await transactionComplete(transaction);
  } finally {
    database.close();
  }
}
