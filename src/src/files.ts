import { uid } from './uid';
import { images } from './render';
import { Project } from './model';
import { S, say, file, fail, $ } from './state';
import { install, persist, snapshot } from './session';
import { saveVersions } from './io';
import { ui } from './panel';
import { add } from './edit';
import { addToLibrary } from './library';

export const read = (f: File) => new Promise<string>((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result as string); r.onerror = () => no(r.error); r.readAsDataURL(f); });
export async function loadImage(id: string, src: string) {
  const i = new Image(); i.src = src; await i.decode(); images.set(id, i); return i;
}
export async function loadFont(name: string, src: string) {
  // Font variabel (punya tabel fvar) didaftarkan dengan rentang ketebalan penuh.
  const variable = atob(src.split(',')[1].slice(0, 2000)).includes('fvar');
  document.fonts.add(await new FontFace(name, `url(${src})`, variable ? { weight: '100 900' } : {}).load());
}
/** Pasang aset proyek tanpa mengganti dokumen aktif. */
export async function loadAssets(p: Project) {
  const fonts = new Map((p.pages ?? [p.doc]).flatMap(d => d.fonts ?? []).map(f => [f.asset, f.name]));
  await Promise.all(Object.entries(p.assets).map(([id, src]) => fonts.has(id) ? loadFont(fonts.get(id)!, src) : loadImage(id, src)));
}
export async function load(p: Project) {
  await loadAssets(p);
  S.assets = p.assets; S.clip = []; install(p.pages ?? [p.doc], p.page ?? 0);
}
export async function restore(p: Project) {
  await loadAssets(p);
  await saveVersion();
  const c = structuredClone(p);
  Object.assign(S.assets, c.assets); install(c.pages ?? [c.doc], c.page ?? 0); persist();
  say('Versi dipulihkan; kondisi sebelumnya disimpan sebagai versi');
}
export async function saveVersion() {
  const next = [{ time: Date.now(), project: structuredClone(snapshot()) }, ...S.saved].slice(0, 10);
  await saveVersions(S.projectId, next); S.saved = next; S.sel = []; ui(); say('Versi disimpan (maksimal 10)');
}
export function pick(accept: string, run: (f: File) => Promise<void>) {
  file.accept = accept; file.multiple = false; file.value = '';
  file.onchange = () => { const f = file.files?.[0]; if (f) run(f).catch(fail('Impor gagal')); };
  file.click();
}
/** Taruh gambar di kanvas. Penempatan berulang berbagi satu aset. */
export async function place(id: string, src: string, name: string, offset = 0, at = [S.doc.w / 2, S.doc.h / 2]) {
  const i = images.get(id) ?? await loadImage(id, src);
  const w = i.naturalWidth || 300, h = i.naturalHeight || 300, k = Math.min(1, S.doc.w * .8 / w, S.doc.h * .8 / h);
  S.assets[id] = src;
  add('image', { asset: id, name, w: w * k, h: h * k, x: at[0] + offset, y: at[1] + offset });
}
export function askTarget() {
  const d = $<HTMLDialogElement>('#ask'); d.returnValue = ''; d.showModal();
  return new Promise<string>(ok => d.addEventListener('close', () => ok(d.returnValue), { once: true }));
}
export async function importImages(files: File[], at?: number[]) {
  const target = files.length ? await askTarget() : '';
  if (!target) return;
  for (const [n, f] of files.entries()) {
    const src = await read(f);
    await loadImage('cek', src); images.delete('cek'); // tolak file rusak sebelum disimpan
    const id = target === 'canvas' ? uid() : (await addToLibrary(f, src)).id;
    if (target !== 'library') await place(id, src, f.name, n * 30, at);
  }
  if (target !== 'canvas') say('Tersimpan di Pustaka Elemen');
}
