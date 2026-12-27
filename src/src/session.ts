import { uid } from './uid';
import { Project, Doc, History, SCHEMA, parseProject, emptyDoc } from './model';
import { S, $, say, fail } from './state';
import { ui } from './panel';
import { fit } from './view';
import { drawDoc } from './render';
import { writeProject, listProjects, readProject, setLastProject, Meta, renameProject, deleteProject, migrate, lastProject } from './projects';
import { versions } from './io';
import { load } from './files';

export function snapshot(): Project {
  S.pages[S.page] = S.doc;
  const used: Project['assets'] = {};
  for (const d of S.pages) for (const o of [...d.objects, ...d.fonts ?? []]) if (o.asset) used[o.asset] = S.assets[o.asset];
  return { doc: S.doc, assets: used, pages: S.pages, page: S.page };
}
export function boards() {
  const s = $<HTMLSelectElement>('#boards');
  s.replaceChildren(...S.pages.map((_, i) => new Option(`Artboard ${i + 1}`, String(i))));
  s.value = String(S.page);
}
/** Tiap artboard punya history sendiri. */
export function show(i: number) {
  S.page = i; S.doc = S.pages[i]; S.history = S.histories[i]; S.sel = []; S.pointsMode = false; boards(); ui(); fit();
}
export function install(list: Doc[], at: number) {
  S.pages = list; S.histories = list.map(d => { const h = new History(); h.reset(d); return h; }); show(at);
}
export function thumbnail() {
  const d = S.pages[0], k = 112 / Math.max(d.w, d.h), c = document.createElement('canvas');
  c.width = Math.max(1, d.w * k); c.height = Math.max(1, d.h * k);
  const x = c.getContext('2d')!; x.scale(k, k); drawDoc(x, d, k);
  return c.toDataURL('image/png');
}
export function persist() {
  if (!S.projectId) return;
  S.dirty = true; say('Belum tersimpan…'); clearTimeout(S.timer);
  S.timer = window.setTimeout(flush, 400);
}
/** Tulis perubahan yang tertunda. Antrean menjaga urutan penulisan. */
export function flush() {
  clearTimeout(S.timer);
  if (!S.dirty) return S.writing;
  S.dirty = false;
  const project = structuredClone({ ...snapshot(), version: SCHEMA });
  const meta = { id: S.projectId, name: S.projectName, updated: Date.now(), thumb: thumbnail() };
  S.writing = S.writing.then(() => writeProject(meta, project))
    .then(() => say('Tersimpan di browser'), e => { S.dirty = true; fail('Autosave gagal')(e); });
  return S.writing;
}
export function setName(name: string) { S.projectName = name; document.title = `${name} · Personal Design Tool`; }
export async function openProject(id: string) {
  await flush();
  if (S.dirty) throw new Error('Proyek aktif belum tersimpan, batal pindah');
  const meta = (await listProjects()).find(m => m.id === id), data = await readProject(id);
  if (!meta || !data) throw new Error('Proyek tidak ditemukan');
  const list = await versions(id);
  await load(parseProject(data));
  S.projectId = id; S.saved = list; setName(meta.name); ui();
  await setLastProject(id);
  say(`Membuka ${meta.name}`);
}
/** Selalu membuat slot baru, sehingga proyek lain tidak tertimpa. */
export async function createProject(p: Project, name?: string) {
  await flush();
  if (S.dirty) throw new Error('Proyek aktif belum tersimpan, batal membuat proyek');
  const id = uid();
  name ??= `Proyek ${(await listProjects()).length + 1}`;
  await writeProject({ id, name, updated: Date.now(), thumb: '' }, { ...p, version: SCHEMA });
  await openProject(id);
}
export const projectActions = {
  current: () => S.projectId,
  open: openProject,
  duplicate: async (m: Meta) => {
    await flush();
    const data = await readProject(m.id); if (!data) throw new Error('Proyek tidak ditemukan');
    await writeProject({ ...m, id: uid(), name: `${m.name} salinan`, updated: Date.now() }, data);
  },
  rename: async (m: Meta, name: string) => {
    await flush(); await renameProject(m.id, name);
    if (m.id === S.projectId) setName(name);
  },
  remove: async (m: Meta) => {
    await flush();
    const active = m.id === S.projectId;
    if (active) { S.projectId = ''; S.dirty = false; }
    await deleteProject(m.id);
    if (!active) return;
    const next = (await listProjects())[0];
    if (next) await openProject(next.id); else await createProject({ doc: emptyDoc(), assets: {} });
  },
  error: (e: unknown) => fail('Proyek')(e),
};
export async function boot() {
  await migrate();
  const list = await listProjects(), last = await lastProject();
  if (!list.length) return createProject({ doc: S.doc, assets: {} });
  await openProject(list.some(m => m.id === last) ? last! : list[0].id);
}
