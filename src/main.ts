import { initTheme } from './theme';
import { uid } from './uid';
import { flush, projectActions, createProject, snapshot, show, persist, boards, boot } from './session';
import { canvas, fail, S, say, current, ctx, file, $, editable, picked } from './state';
import { draw, fit } from './view';
import { showProjects } from './projects';
import { emptyDoc, parseProject, SCHEMA, Doc, History } from './model';
import { ui } from './panel';
import { add, commit, time, finishPen, paste, group, copy, remove, flip } from './edit';
import { pick, read, loadFont, importImages, loadAssets, saveVersion, place } from './files';
import { measure } from './render';
import { download } from './io';
import { showExport } from './exporter';
import { initLibrary, addToLibrary } from './library';
import './pointer';
import { initSites } from './sites';
import './warp';
import { initSvgSearch } from './svgsearch';
import { startFreehand } from './touch';
import { showMenu } from './menu';

onpagehide = () => { flush(); };
document.onvisibilitychange = () => { if (document.hidden) flush(); };
new ResizeObserver(() => { canvas.width = canvas.clientWidth * devicePixelRatio; canvas.height = canvas.clientHeight * devicePixelRatio; draw(); }).observe(canvas);
export const actions: Record<string, () => void> = {
  projects: () => { flush().then(() => showProjects(projectActions)).catch(fail('Daftar proyek gagal')); },
  new: () => { createProject({ doc: emptyDoc(S.doc.w, S.doc.h), assets: {} }).catch(fail('Gagal membuat proyek')); },
  pen: () => { S.pen = []; S.sel = []; S.pointsMode = false; ui(); say('Pen: klik = titik, tarik = kurva, klik titik awal = tutup, Enter = selesai, Esc = batal'); },
  rect: () => add('rect'), ellipse: () => add('ellipse'), star: () => add('star'), polygon: () => add('polygon', { sides: 6 }),
  line: () => add('rect', { w: 500, h: 8, name: 'garis' }),
  font: () => pick('.ttf,.otf,.woff,.woff2', async f => {
    const id = uid(), src = await read(f), name = f.name.replace(/\.\w+$/, '').replace(/["\\]/g, '');
    await loadFont(name, src);
    S.assets[id] = src; (S.doc.fonts ??= []).push({ name, asset: id });
    const t = current();
    if (t?.kind === 'text' && !t.locked) { t.font = `"${name}"`; measure(ctx, t); }
    commit(); say(`Font ${name} siap dipakai`);
  }),
  text: () => add('text', { text: 'Teks baru', size: 80, font: 'sans-serif', fill: '#1c2333' }),
  image: () => {
    file.accept = 'image/png,image/svg+xml,image/jpeg,image/webp'; file.multiple = true; file.value = '';
    file.onchange = () => { importImages([...file.files ?? []]).catch(fail('Impor gagal')); };
    file.click();
  },
  undo: () => time(-1), redo: () => time(1), fit,
  open: () => pick('.json', async f => {
    const p = parseProject(JSON.parse(await f.text()));
    await loadAssets(p); // gagal di sini = tidak ada proyek rusak yang dibuat
    await createProject(p, f.name.replace(/\.json$/i, ''));
  }),
  save: () => download(new Blob([JSON.stringify({ ...snapshot(), version: SCHEMA })], { type: 'application/json' }), `${S.projectName || 'proyek'}.json`),
  board: () => {
    const d: Doc = { ...emptyDoc(S.doc.w, S.doc.h), fonts: S.doc.fonts?.slice() }, h = new History();
    h.reset(d); S.pages.push(d); S.histories.push(h); show(S.pages.length - 1); persist();
  },
  delboard: () => {
    if (S.pages.length < 2) return say('Minimal satu artboard');
    saveVersion().then(() => { S.pages.splice(S.page, 1); S.histories.splice(S.page, 1); show(Math.max(0, S.page - 1)); persist(); say('Artboard dihapus; cadangan ada di versi'); }).catch(fail('Gagal menghapus'));
  },
  unit: () => {
    S.unit = S.unit === 'px' ? 'mm' : S.unit === 'mm' ? 'cm' : 'px';
    $('[data-a=unit]').textContent = `Satuan: ${S.unit}`; ui();
  },
  grid: () => { S.grid = !S.grid; draw(); },
  version: () => { saveVersion().catch(fail('Gagal menyimpan versi')); },
  export: showExport,
  free: startFreehand,
  arrow: () => add('path', { name: 'panah', w: 400, h: 160, points: [[-.5, -.18], [.1, -.18], [.1, -.5], [.5, 0], [.1, .5], [.1, .18], [-.5, .18]] }),
  ruler: () => { S.ruler = !S.ruler; draw(); },
  menu: () => showMenu(8, 48),
};
document.querySelectorAll<HTMLButtonElement>('[data-a]').forEach(b => b.onclick = () => actions[b.dataset.a!]());
onkeydown = e => {
  if (/INPUT|TEXTAREA/.test((e.target as HTMLElement).tagName)) return;
  const mod = e.ctrlKey || e.metaKey, k = e.key.toLowerCase(), list = editable();
  const arrow = ({ arrowleft: [-1, 0], arrowright: [1, 0], arrowup: [0, -1], arrowdown: [0, 1] } as Record<string, number[]>)[k];
  if (k === ' ') S.space = true;
  else if (S.pen && (k === 'enter' || k === 'escape')) { if (k === 'escape') S.pen = null; finishPen(false); }
  else if (!mod && e.shiftKey && (k === 'h' || k === 'v')) flip(k === 'h' ? 'x' : 'y');
  else if (mod && k === 'z') time(e.shiftKey ? 1 : -1);
  else if (mod && k === 'd') paste(picked());
  else if (mod && k === 'g') group(!e.shiftKey);
  else if (mod && k === 'c') copy();
  else if (mod && k === 'x') { copy(); remove(); }
  else if (mod && k === 'v') paste();
  else if (mod && k === 'a') { S.sel = S.doc.objects.filter(o => !o.hidden && !o.locked).map(o => o.id); ui(); }
  else if (k === 'escape') { S.sel = []; ui(); }
  else if (k === 'delete' || k === 'backspace') remove();
  else if (arrow && list.length) { const n = e.shiftKey ? 10 : 1; for (const o of list) { o.x += arrow[0] * n; o.y += arrow[1] * n; } draw(); }
  else return;
  e.preventDefault();
};
// Tombol panah ditahan = satu entri history.
onkeyup = e => { if (e.key === ' ') S.space = false; else if (e.key.startsWith('Arrow')) commit(); };
S.history.reset(S.doc);
 boards();
 ui();
 requestAnimationFrame(fit);
$<HTMLSelectElement>('#boards').onchange = e => show(+(e.target as HTMLSelectElement).value);
initLibrary(item => { place(item.id, item.src, item.name).catch(fail('Gagal menaruh elemen')); }, fail('Pustaka gagal')).catch(fail('Gagal membaca pustaka'));
boot().catch(fail('Gagal membuka proyek'));

// Tarik gambar dari folder ke kanvas. Di luar kanvas, cegah browser membuka filenya.
ondragover = e => { if (e.dataTransfer?.types.includes('Files')) e.preventDefault(); };
ondrop = e => {
  if (!e.dataTransfer?.files.length) return;
  e.preventDefault();
  // Dijatuhkan di panel Pustaka: simpan saja.
  if ((e.target as HTMLElement).closest('#lib-tabs, #lib-grid')) {
    for (const f of e.dataTransfer.files) if (f.type.startsWith('image/')) read(f).then(src => addToLibrary(f, src)).catch(fail('Gagal menyimpan'));
    return;
  }
  if (e.target !== canvas) return;
  const images = [...e.dataTransfer.files].filter(f => /^image\/(png|jpeg|webp|svg\+xml)$/.test(f.type));
  if (!images.length) return say('Hanya PNG, JPG, WebP, dan SVG');
  importImages(images, [(e.offsetX - S.panX) / S.zoom, (e.offsetY - S.panY) / S.zoom]).catch(fail('Impor gagal'));
};

if (import.meta.env.PROD) navigator.serviceWorker?.register('sw.js').catch(fail('Mode offline gagal'));

initSvgSearch();
// Menu atas: hanya satu yang terbuka, dan menutup setelah dipakai.
addEventListener('click', e => {
  const t = e.target as HTMLElement;
  for (const d of document.querySelectorAll<HTMLDetailsElement>('header .drop')) if (!d.contains(t) || t.tagName === 'BUTTON') d.open = false;
});
initTheme();
declare const __BUILD__: string;
$('#build').textContent = `Versi ${__BUILD__} UTC`;
initSites();
