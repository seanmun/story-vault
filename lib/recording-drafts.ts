export type Draft = {
  id: string;
  owner: string;
  seconds: number;
  prompt: string;
  blob: Blob;
  pending: boolean;
};

// Draft IDs keep separate tabs from overwriting one another. Never expose another
// account's audio when two people share the same browser.
async function transaction<T>(
  mode: IDBTransactionMode,
  run: (store: IDBObjectStore) => IDBRequest<T>,
): Promise<T> {
  const db = await new Promise<IDBDatabase>((resolve, reject) => {
    const open = indexedDB.open("tp-recordings", 1);
    open.onupgradeneeded = () =>
      open.result
        .createObjectStore("drafts", { keyPath: "id" })
        .createIndex("owner", "owner");
    open.onsuccess = () => resolve(open.result);
    open.onerror = () => reject(open.error);
  });
  try {
    return await new Promise<T>((resolve, reject) => {
      const tx = db.transaction("drafts", mode);
      const request = run(tx.objectStore("drafts"));
      tx.oncomplete = () => resolve(request.result);
      tx.onabort = () => reject(tx.error);
    });
  } finally {
    db.close();
  }
}
export function saveDraft(draft: Draft) {
  return transaction("readwrite", (s) => s.put(draft));
}
export function removeDraft(id: string) {
  return transaction("readwrite", (s) => s.delete(id));
}
export async function getDraft(owner: string): Promise<Draft | undefined> {
  return transaction("readonly", (s) => s.index("owner").get(owner));
}
