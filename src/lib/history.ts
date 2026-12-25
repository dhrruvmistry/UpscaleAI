import type { Model } from "./upscaler";

/** A finished image, kept only in this browser. */
export type Saved = { id: string; name: string; model: Model; at: number; ms: number; device: "gpu" | "cpu"; input: Blob; output: Blob; original?: Blob };

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open("upscaleai", 1);
    request.onupgradeneeded = () => request.result.createObjectStore("images", { keyPath: "id" });
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

async function withStore<T>(mode: IDBTransactionMode, action: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await open();
  return new Promise<T>((resolve, reject) => {
    const tx = db.transaction("images", mode);
    const request = action(tx.objectStore("images"));
    tx.oncomplete = () => resolve(request.result);
    tx.onerror = tx.onabort = () => reject(tx.error);
  }).finally(() => db.close());
}

export const loadSaved = () => withStore<Saved[]>("readonly", (s) => s.getAll()).then((all) => all.sort((a, b) => b.at - a.at));
export const save = (image: Saved) => withStore("readwrite", (s) => s.put(image));
export const forget = (id: string) => withStore("readwrite", (s) => s.delete(id));
export const forgetAll = () => withStore("readwrite", (s) => s.clear());
