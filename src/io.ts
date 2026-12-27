import type { Project } from './model';

/** Jalankan operasi dalam satu transaksi; hasil = result dari request yang dikembalikan. */
export function db<T>(mode: IDBTransactionMode, run: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  return new Promise((ok, fail) => {
    const open = indexedDB.open('pdt', 1);
    open.onupgradeneeded = () => open.result.createObjectStore('p');
    open.onerror = () => fail(open.error);
    open.onsuccess = () => {
      const tx = open.result.transaction('p', mode), req = run(tx.objectStore('p'));
      tx.oncomplete = () => { open.result.close(); ok(req.result); };
      tx.onabort = () => { open.result.close(); fail(tx.error); };
    };
  });
}

export interface Version { time: number; project: Project }
export const versions = (id: string) => db<Version[] | undefined>('readonly', s => s.get(`versions:${id}`)).then(v => v ?? []);
export const saveVersions = (id: string, v: Version[]) => db('readwrite', s => s.put(v, `versions:${id}`));

export function download(blob: Blob, name: string) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob); a.download = name; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
