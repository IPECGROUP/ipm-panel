const DATABASE_NAME = "ipm-petty-cash-drafts";
const STORE_NAME = "reports";

let connection;
function openDraftDatabase() {
  return connection ??= new Promise((resolve, reject) => {
    const request = indexedDB.open(DATABASE_NAME, 1);
    request.onupgradeneeded = () => {
      if (!request.result.objectStoreNames.contains(STORE_NAME)) request.result.createObjectStore(STORE_NAME);
    };
    request.onsuccess = () => {
      request.result.onversionchange = () => { request.result.close(); connection = null; };
      resolve(request.result);
    };
    request.onerror = () => reject(request.error);
    request.onblocked = () => reject(new Error("draft_storage_blocked"));
  }).catch((error) => { connection = null; throw error; });
}

// A single transaction keeps row edits and the open form in sync. Typing
// only writes the small form record, without cloning rows or File objects.
async function transact(key, mode, operation) {
  const db = await openDraftDatabase();
  return new Promise((resolve, reject) => {
    const transaction = db.transaction(STORE_NAME, mode);
    transaction.onabort = () => reject(transaction.error || new Error("draft_storage_aborted"));
    try {
      const result = operation(transaction.objectStore(STORE_NAME), key);
      transaction.oncomplete = () => resolve(result?.());
    } catch (error) {
      transaction.abort();
      reject(error);
    }
  });
}

export function readPettyCashDraft(key) {
  return transact(key, "readonly", (store) => {
    const form = store.get(key);
    const items = store.get([key, "items"]);
    const attachments = store.get([key, "attachments"]);
    return () => form.result && { ...form.result, items: items.result, attachments: attachments.result };
  });
}

export function writePettyCashDraft(key, { items, attachments, ...form }) {
  return transact(key, "readwrite", (store) => {
    store.put(form, key);
    if (items) store.put(items, [key, "items"]);
    if (attachments) store.put(attachments, [key, "attachments"]);
  });
}

export function pendingDraftKeys(userId) {
  return transact(null, "readonly", (store) => {
    const prefix = `expense:${userId}:`;
    const keys = store.getAllKeys(IDBKeyRange.bound(prefix, prefix + "\uffff"));
    return () => keys.result;
  });
}

export function removePettyCashDraft(key, saved) {
  return transact(key, "readwrite", (store) => {
    const remove = () => {
      store.delete(key);
      store.delete([key, "items"]);
      store.delete([key, "attachments"]);
    };
    if (!saved) return remove();
    // Another tab or a later keystroke may have queued a newer snapshot.
    const request = store.get(key);
    request.onsuccess = () => {
      const current = request.result;
      if (current?.writer === saved.writer && current.sequence === saved.sequence) remove();
    };
  });
}
