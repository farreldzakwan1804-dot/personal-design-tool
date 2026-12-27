import { uid } from './uid';
import { db } from './io';
import type { Project } from './model';

export interface Meta { id: string; name: string; updated: number; thumb: string }

export const listProjects = () => db<Meta[] | undefined>('readonly', s => s.get('projects')).then(v => v ?? []);
export const readProject = (id: string) => db<Project | undefined>('readonly', s => s.get(`project:${id}`));
export const lastProject = () => db<string | undefined>('readonly', s => s.get('current'));
export const setLastProject = (id: string) => db('readwrite', s => s.put(id, 'current'));

/** Ubah daftar proyek dalam satu transaksi bersama perubahan datanya. */
const update = (change: (list: Meta[], s: IDBObjectStore) => Meta[]) => db('readwrite', s => {
  const req = s.get('projects');
  req.onsuccess = () => s.put(change(req.result ?? [], s), 'projects');
  return req;
});
export const writeProject = (meta: Meta, project: Project) => update((list, s) => {
  s.put(project, `project:${meta.id}`);
  return [meta, ...list.filter(m => m.id !== meta.id)];
});
export const renameProject = (id: string, name: string) => update(list => list.map(m => m.id === id ? { ...m, name } : m));
export const deleteProject = (id: string) => update((list, s) => {
  s.delete(`project:${id}`); s.delete(`versions:${id}`);
  return list.filter(m => m.id !== id);
});

/** Pindahkan autosave satu-slot versi lama menjadi proyek. Data lamanya dibiarkan sebagai cadangan. */
export async function migrate() {
  if (await db('readonly', s => s.get('projects'))) return;
  const old = await db<Project | undefined>('readonly', s => s.get('auto'));
  if (!old) return;
  const id = uid(), versions = await db('readonly', s => s.get('versions'));
  if (versions) await db('readwrite', s => s.put(versions, `versions:${id}`));
  await writeProject({ id, name: 'Proyek 1', updated: Date.now(), thumb: '' }, old);
  await setLastProject(id);
}

export interface Actions {
  current: () => string;
  open: (id: string) => Promise<unknown>;
  duplicate: (m: Meta) => Promise<unknown>;
  rename: (m: Meta, name: string) => Promise<unknown>;
  remove: (m: Meta) => Promise<unknown>;
  error: (e: unknown) => void;
}

export async function showProjects(a: Actions) {
  const dialog = document.querySelector<HTMLDialogElement>('#projects')!;
  const search = dialog.querySelector('input')!, box = dialog.querySelector('#project-list')!;
  const render = async () => {
    const list = (await listProjects()).filter(m => m.name.toLowerCase().includes(search.value.toLowerCase()));
    box.replaceChildren(...list.map(m => {
      const row = document.createElement('div'), img = new Image(), name = document.createElement('input'), info = document.createElement('small');
      if (m.thumb) img.src = m.thumb;
      name.value = m.name; name.title = 'Ganti nama';
      name.onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); name.blur(); } };
      name.onchange = () => { a.rename(m, name.value.trim() || m.name).then(render, a.error); };
      info.textContent = `${new Date(m.updated).toLocaleString('id-ID')}${m.id === a.current() ? ' · sedang dibuka' : ''}`;
      const button = (text: string, run: (b: HTMLButtonElement) => void) => {
        const b = document.createElement('button'); b.type = 'button'; b.textContent = text; b.onclick = () => run(b); return b;
      };
      row.append(img, name, info,
        button('Buka', () => { a.open(m.id).then(() => dialog.close(), a.error); }),
        button('Duplikat', () => { a.duplicate(m).then(render, a.error); }),
        button('Hapus', b => {
          if (b.textContent === 'Hapus') { b.textContent = 'Yakin hapus?'; return; }
          a.remove(m).then(render, a.error);
        }));
      return row;
    }));
    if (!list.length) box.textContent = 'Tidak ada proyek.';
  };
  search.value = ''; search.oninput = () => { render().catch(a.error); };
  await render();
  dialog.showModal();
}
