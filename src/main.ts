import { emptyDoc, History, parseProject, type Doc, type Kind, type Obj, type Project } from './model';
import { corners, drawDoc, images, measure, segments } from './render';
import { autosave, download, recover, saveVersions, versions, type Version } from './io';
import { toSVG } from './export';
import { vectorPDF } from './pdf';
import { addToLibrary, initLibrary } from './library';

const $ = <T extends HTMLElement>(s: string) => document.querySelector(s) as T;
const canvas = $<HTMLCanvasElement>('#view'), ctx = canvas.getContext('2d')!;
const file = $<HTMLInputElement>('#file'), status = $('#status');

let doc: Doc = emptyDoc(), assets: Project['assets'] = {}, sel: string[] = [], clip: Obj[] = [];
let zoom = 1, panX = 0, panY = 0, space = false, timer = 0, frame = 0;
let history = new History();
let pages: Doc[] = [doc], histories = [history], page = 0, pointsMode = false;
const UNITS = { px: 1, mm: 300 / 25.4, cm: 300 / 2.54 };
/** Titik pen dalam koordinat dokumen; null = pen tidak aktif. */
let pen: number[][] | null = null;
let unit: keyof typeof UNITS = 'px';
type Box = { l: number; t: number; r: number; b: number };
let marquee: Box | null = null;
const GRID = 50;
let grid = false, saved: Version[] = [];
let guides: { x?: number; y?: number } = {};
const PRESETS = [['Instagram post', 1080, 1080], ['Instagram potret', 1080, 1350], ['Story / Reels', 1080, 1920],
  ['Thumbnail YouTube', 1280, 720], ['Poster A4 300dpi', 2480, 3508], ['Poster A3 300dpi', 3508, 4961]] as const;
const picked = () => doc.objects.filter(o => sel.includes(o.id));
const current = () => sel.length === 1 ? picked()[0] : undefined;
const editable = () => picked().filter(o => !o.locked && !o.hidden);
const say = (m: string) => { status.textContent = m; };
const fail = (what: string) => (e: unknown) => say(`${what}: ${e instanceof Error ? e.message : String(e)}`);

function draw() {
  cancelAnimationFrame(frame);
  frame = requestAnimationFrame(() => {
    const r = devicePixelRatio;
    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.setTransform(r * zoom, 0, 0, r * zoom, r * panX, r * panY);
    ctx.strokeStyle = '#8a94a8'; ctx.lineWidth = 1 / zoom; ctx.strokeRect(0, 0, doc.w, doc.h);
    drawDoc(ctx, doc, r * zoom);
    if (grid) {
      ctx.strokeStyle = '#8a94a855'; ctx.lineWidth = 1 / zoom; ctx.beginPath();
      for (let x = GRID; x < doc.w; x += GRID) { ctx.moveTo(x, 0); ctx.lineTo(x, doc.h); }
      for (let y = GRID; y < doc.h; y += GRID) { ctx.moveTo(0, y); ctx.lineTo(doc.w, y); }
      ctx.stroke();
    }
    ctx.strokeStyle = '#00a3c4'; ctx.lineWidth = 1 / zoom; ctx.beginPath();
    for (const x of doc.guides?.x ?? []) { ctx.moveTo(x, 0); ctx.lineTo(x, doc.h); }
    for (const y of doc.guides?.y ?? []) { ctx.moveTo(0, y); ctx.lineTo(doc.w, y); }
    ctx.stroke();
    ctx.strokeStyle = '#e0218a'; ctx.lineWidth = 1 / zoom; ctx.beginPath();
    if (guides.x !== undefined) { ctx.moveTo(guides.x, 0); ctx.lineTo(guides.x, doc.h); }
    if (guides.y !== undefined) { ctx.moveTo(0, guides.y); ctx.lineTo(doc.w, guides.y); }
    ctx.stroke();
    const o = current();
    ctx.strokeStyle = '#2447d8'; ctx.lineWidth = 1.5 / zoom;
    if (marquee) ctx.strokeRect(marquee.l, marquee.t, marquee.r - marquee.l, marquee.b - marquee.t);
    if (pen) {
      ctx.beginPath();
      pen.forEach(([x, y, , , ], i) => {
        if (!i) return ctx.moveTo(x, y);
        const a = pen![i - 1], b = pen![i];
        ctx.bezierCurveTo(a[0] + a[4], a[1] + a[5], b[0] + b[2], b[1] + b[3], x, y);
      });
      ctx.stroke();
      for (const [x, y] of pen) ctx.fillRect(x - 4 / zoom, y - 4 / zoom, 8 / zoom, 8 / zoom);
      return;
    }
    const target = o ?? unionBox();
    if (!target || target.hidden) return;
    drawBox(target);
  });
}
function drawBox(o: Obj) {
    ctx.translate(o.x, o.y); ctx.rotate(o.rot * Math.PI / 180);
    ctx.strokeStyle = ctx.fillStyle = '#2447d8'; ctx.lineWidth = 1.5 / zoom;
    ctx.strokeRect(-o.w / 2, -o.h / 2, o.w, o.h);
    if (o.locked) return;
    const k = 10 / zoom;
    if (pointsMode && o.points) {
      const dot = (x: number, y: number, r: number) => { ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill(); };
      corners(o).forEach(([x, y], i) => {
        dot(x, y, k / 2);
        for (const [hx, hy] of controls(o, i)) { ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(hx, hy); ctx.stroke(); dot(hx, hy, k / 3); }
      });
      return;
    }
    for (const [x, y] of handles(o)) ctx.fillRect(x - k / 2, y - k / 2, k, k);
}
/** Kotak semu yang membungkus seleksi banyak objek. */
function unionBox(): Obj | undefined {
  const b = editable().map(bounds); if (b.length < 2) return;
  const l = Math.min(...b.map(v => v.l)), t = Math.min(...b.map(v => v.t)), w = Math.max(...b.map(v => v.r)) - l, h = Math.max(...b.map(v => v.b)) - t;
  return { x: l + w / 2, y: t + h / 2, w, h, rot: 0, locked: false, hidden: false } as Obj;
}
/** Skala (sudut) atau putar (pegangan atas) seluruh seleksi sebagai satu kesatuan. */
function transformMany(box: Obj, h: number) {
  const start = editable().map(o => ({ o, from: { ...o } })), [cx, cy] = handles(box)[h];
  const ax = box.x - cx, ay = box.y - cy;
  return (m: PointerEvent) => {
    const [x, y] = toDoc(m);
    for (const { o, from } of start) {
      if (h === 4) {
        let deg = Math.atan2(y - box.y, x - box.x) * 180 / Math.PI + 90;
        if (m.shiftKey) deg = Math.round(deg / 15) * 15;
        const [rx, ry] = rotate(from.x - box.x, from.y - box.y, deg);
        o.x = box.x + rx; o.y = box.y + ry; o.rot = from.rot + deg;
      } else {
        const k = Math.max(.05, (x - ax) * Math.sign(cx) / box.w, (y - ay) * Math.sign(cy) / box.h);
        o.x = ax + (from.x - ax) * k; o.y = ay + (from.y - ay) * k;
        o.w = from.w * k; o.h = from.h * k;
        if (from.radius) o.radius = from.radius * k;
        if (from.strokeW) o.strokeW = from.strokeW * k;
        if (o.kind === 'text') { o.size = from.size! * k; measure(ctx, o); }
      }
    }
  };
}
/** Empat sudut (resize) lalu satu pegangan rotasi, dalam koordinat lokal. */
const handles = (o: Obj) => [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => [a * o.w / 2, b * o.h / 2])
  .concat([[0, -o.h / 2 - 28 / zoom]]);

/** Posisi lokal pegangan bezier milik titik ke-i. */
function controls(o: Obj, i: number): number[][] {
  const p = o.points![i];
  return p.length < 6 ? [] : [2, 4].map(j => [(p[0] + p[j]) * o.w, (p[1] + p[j + 1]) * o.h]);
}
/** Shift+klik titik: sudut tajam <-> halus. */
function smooth(o: Obj, i: number) {
  const p = o.points!, n = p.length, a = p[(i + n - 1) % n], b = p[(i + 1) % n];
  if (p[i].length === 6) p[i].length = 2;
  else { const x = (b[0] - a[0]) / 6, y = (b[1] - a[1]) / 6; p[i].push(-x, -y, x, y); }
}
function finishPen(closed: boolean) {
  const pts = pen; pen = null;
  if (!pts || pts.length < 2) { draw(); return; }
  const all = pts.flatMap(([x, y, ix, iy, ox, oy]) => [[x, y], [x + ix, y + iy], [x + ox, y + oy]]);
  const xs = all.map(v => v[0]), ys = all.map(v => v[1]);
  const w = Math.max(1, Math.max(...xs) - Math.min(...xs)), h = Math.max(1, Math.max(...ys) - Math.min(...ys));
  const x = (Math.max(...xs) + Math.min(...xs)) / 2, y = (Math.max(...ys) + Math.min(...ys)) / 2;
  add('path', { x, y, w, h, open: !closed, name: 'path', strokeW: closed ? 0 : 6, stroke: '#1c2333',
    points: pts.map(([px, py, ix, iy, ox, oy]) => [(px - x) / w, (py - y) / h, ...(ix || iy || ox || oy ? [ix / w, iy / h, ox / w, oy / h] : [])]) });
}

function rotate(x: number, y: number, deg: number): [number, number] {
  const a = deg * Math.PI / 180, c = Math.cos(a), s = Math.sin(a);
  return [x * c - y * s, x * s + y * c];
}

/** Kotak sejajar sumbu yang membungkus objek, termasuk rotasinya. */
function bounds(o: Obj) {
  const a = o.rot * Math.PI / 180, c = Math.abs(Math.cos(a)), s = Math.abs(Math.sin(a));
  const w = (o.w * c + o.h * s) / 2, h = (o.w * s + o.h * c) / 2;
  return { l: o.x - w, t: o.y - h, r: o.x + w, b: o.y + h };
}
/** side: 0 = awal, .5 = tengah, 1 = akhir. Satu objek dirata ke kanvas, banyak objek ke seleksinya. */
function align(axis: 'x' | 'y', side: number) {
  const list = editable(); if (!list.length) return;
  const [lo, hi] = axis === 'x' ? ['l', 'r'] as const : ['t', 'b'] as const;
  const all = list.map(bounds);
  const min = list.length > 1 ? Math.min(...all.map(b => b[lo])) : 0;
  const max = list.length > 1 ? Math.max(...all.map(b => b[hi])) : axis === 'x' ? doc.w : doc.h;
  list.forEach((o, i) => { const b = all[i]; o[axis] += min + (max - min) * side - (b[lo] + (b[hi] - b[lo]) * side); });
  commit();
}

/** Tempelkan tepi/tengah seleksi ke tepi/tengah kanvas atau objek lain dalam jarak 6px layar. */
function snap(moving: Obj[]) {
  guides = {};
  const others = doc.objects.filter(o => !o.hidden && !moving.includes(o)).map(bounds);
  const mine = moving.map(bounds);
  for (const [axis, lo, hi, size] of [['x', 'l', 'r', doc.w], ['y', 't', 'b', doc.h]] as const) {
    const a = Math.min(...mine.map(b => b[lo])), z = Math.max(...mine.map(b => b[hi]));
    const targets = [0, size / 2, size, ...others.flatMap(b => [b[lo], (b[lo] + b[hi]) / 2, b[hi]])];
    targets.push(...doc.guides?.[axis] ?? []);
    if (grid) targets.push(...[a, (a + z) / 2, z].map(p => Math.round(p / GRID) * GRID));
    let best = 6 / zoom, delta = 0;
    for (const t of targets) for (const p of [a, (a + z) / 2, z])
      if (Math.abs(t - p) < best) { best = Math.abs(t - p); delta = t - p; guides[axis] = t; }
    for (const o of moving) o[axis] += delta;
  }
}

function snapshot(): Project {
  pages[page] = doc;
  const used: Project['assets'] = {};
  for (const d of pages) for (const o of [...d.objects, ...d.fonts ?? []]) if (o.asset) used[o.asset] = assets[o.asset];
  return { doc, assets: used, pages, page };
}
function boards() {
  const s = $<HTMLSelectElement>('#boards');
  s.replaceChildren(...pages.map((_, i) => new Option(`Artboard ${i + 1}`, String(i))));
  s.value = String(page);
}
/** Tiap artboard punya history sendiri. */
function show(i: number) {
  page = i; doc = pages[i]; history = histories[i]; sel = []; pointsMode = false; boards(); ui(); fit();
}
function install(list: Doc[], at: number) {
  pages = list; histories = list.map(d => { const h = new History(); h.reset(d); return h; }); show(at);
}

function persist() {
  say('Belum tersimpan…'); clearTimeout(timer);
  timer = window.setTimeout(() => {
    autosave(snapshot()).then(() => say('Tersimpan di browser'), fail('Autosave gagal'));
  }, 400);
}
function commit() { pages[page] = doc; if (history.push(doc)) persist(); ui(); }
function time(n: -1 | 1) { const d = history.step(n); if (d) { doc = pages[page] = d; persist(); ui(); } }

function add(kind: Kind, extra: Partial<Obj> = {}) {
  const o: Obj = { id: crypto.randomUUID(), kind, name: `${kind} ${doc.objects.length + 1}`, x: doc.w / 2, y: doc.h / 2,
    w: 300, h: 300, rot: 0, fill: '#2447d8', opacity: 1, hidden: false, locked: false, ...extra };
  if (kind === 'text') measure(ctx, o);
  doc.objects.push(o); sel = [o.id]; commit();
}
function remove() {
  const gone = new Set(editable().map(o => o.id)); if (!gone.size) return;
  doc.objects = doc.objects.filter(o => !gone.has(o.id)); sel = []; commit();
}
/** Lengkapi seleksi dengan seluruh anggota grupnya. */
function withGroup(ids: string[]) {
  const groups = new Set(doc.objects.filter(o => ids.includes(o.id)).map(o => o.group).filter(Boolean));
  return doc.objects.filter(o => ids.includes(o.id) || groups.has(o.group)).map(o => o.id);
}
function group(on: boolean) {
  const list = editable(); if (on && list.length < 2) return;
  const id = on ? crypto.randomUUID() : undefined;
  for (const o of list) o.group = id;
  commit();
}
function paste(list: Obj[] = clip) {
  if (!list.length) return;
  const renamed = new Map(list.map(o => [o.group, o.group && crypto.randomUUID()]));
  const copies = list.map(o => ({ ...o, group: renamed.get(o.group), id: crypto.randomUUID(), name: o.name + ' salinan', x: o.x + 20, y: o.y + 20, locked: false }));
  doc.objects.push(...copies); sel = copies.map(o => o.id); commit();
}
const copy = () => { clip = picked().map(o => ({ ...o })); };

function field(box: HTMLElement, label: string, type: string, value: string | number | boolean, set: (v: string, on: boolean) => void) {
  const l = document.createElement('label'), i = document.createElement(type === 'area' ? 'textarea' : 'input');
  if (i instanceof HTMLInputElement) i.type = type;
  if (type === 'checkbox') (i as HTMLInputElement).checked = !!value; else i.value = String(value);
  i.oninput = () => {
    if (type === 'number' && (i.value === '' || !Number.isFinite(+i.value))) return;
    set(i.value, (i as HTMLInputElement).checked); draw();
  };
  i.onchange = commit;
  l.append(label, i); box.append(l);
}
function len(box: HTMLElement, label: string, px: number, set: (px: number) => void) {
  const f = UNITS[unit];
  field(box, `${label} (${unit})`, 'number', Math.round(px / f * 100) / 100, v => set(+v * f));
}
function ui() {
  const box = $('#props'); box.replaceChildren();
  const o = current();
  const size = (v: string | number) => Math.min(8192, Math.max(1, Math.round(+v)));
  if (sel.length) {
    const row = document.createElement('div');
    ([['⇤', 'Rata kiri', 'x', 0], ['↔', 'Tengah horizontal', 'x', .5], ['⇥', 'Rata kanan', 'x', 1],
      ['⤒', 'Rata atas', 'y', 0], ['↕', 'Tengah vertikal', 'y', .5], ['⤓', 'Rata bawah', 'y', 1]] as const).forEach(([t, title, axis, side]) => {
      const b = document.createElement('button'); b.textContent = t; b.title = title; b.onclick = () => align(axis, side); row.append(b);
    });
    box.append(row);
  }
  if (!sel.length) {
    const s = document.createElement('select');
    s.append(new Option('Preset ukuran…', ''), ...PRESETS.map(([n, w, h], i) => new Option(`${n} (${w}×${h})`, String(i))));
    s.onchange = () => { const p = PRESETS[+s.value]; if (!p) return; [, doc.w, doc.h] = p; commit(); fit(); };
    box.append(s);
  }
  if (sel.length > 1) {
    for (const [t, on] of [['Group', true], ['Ungroup', false]] as const) {
      const b = document.createElement('button'); b.textContent = t; b.onclick = () => group(on); box.append(b);
    }
    box.append(` ${sel.length} objek dipilih`);
  }
  else if (!o) {
    len(box, 'Lebar kanvas', doc.w, v => doc.w = size(v));
    len(box, 'Tinggi kanvas', doc.h, v => doc.h = size(v));
    for (const a of ['x', 'y'] as const) field(box, `Guide ${a.toUpperCase()} (${unit})`, 'text', (doc.guides?.[a] ?? []).map(v => Math.round(v / UNITS[unit] * 100) / 100).join(' '), v => {
      (doc.guides ??= { x: [], y: [] })[a] = v.split(/[\s;]+/).filter(Boolean).map(n => +n.replace(',', '.') * UNITS[unit]).filter(Number.isFinite);
    });
    field(box, 'Latar', 'color', doc.bg, v => doc.bg = v);
    field(box, 'Transparan', 'checkbox', doc.transparent, (_, on) => doc.transparent = on);
  } else if (!o.locked) {
    field(box, 'Nama', 'text', o.name, v => o.name = v);
    len(box, 'X', o.x, v => o.x = v);
    len(box, 'Y', o.y, v => o.y = v);
    if (o.kind === 'text') {
      field(box, 'Teks', 'area', o.text!, v => { o.text = v; measure(ctx, o); });
      field(box, 'Ukuran', 'number', Math.round(o.size!), v => { o.size = size(v); measure(ctx, o); });
      field(box, 'Font', 'text', o.font!, v => { o.font = v || 'sans-serif'; measure(ctx, o); });
      field(box, 'Tebal', 'checkbox', !!o.bold, (_, on) => { o.bold = on; measure(ctx, o); });
      field(box, 'Miring', 'checkbox', !!o.italic, (_, on) => { o.italic = on; measure(ctx, o); });
      field(box, 'Spasi baris', 'number', o.line ?? 1.2, v => { o.line = Math.min(5, Math.max(.5, +v)); measure(ctx, o); });
      const a = document.createElement('select'); a.title = 'Rata teks';
      a.append(new Option('Rata tengah', 'center'), new Option('Rata kiri', 'left'), new Option('Rata kanan', 'right'));
      a.value = o.align ?? 'center'; a.onchange = () => { o.align = a.value as Obj['align']; commit(); };
      box.append(a);
    } else {
      len(box, 'Lebar', o.w, v => o.w = Math.max(1, v));
      len(box, 'Tinggi', o.h, v => o.h = Math.max(1, v));
    }
    if (o.kind === 'image') {
      ['kiri', 'atas', 'kanan', 'bawah'].forEach((n, i) => field(box, `Crop ${n} %`, 'number', Math.round((o.crop?.[i] ?? 0) * 100), v => {
        const c: NonNullable<Obj['crop']> = [...o.crop ?? [0, 0, 0, 0]], other = c[(i + 2) % 4];
        const next = Math.min(.95 - other, Math.max(0, +v / 100)), k = (1 - next - other) / (1 - c[i] - other);
        if (i % 2) o.h *= k; else o.w *= k;
        c[i] = next; o.crop = c;
      }));
      const s = document.createElement('select'); s.title = 'Masker';
      s.append(new Option('Tanpa masker', ''), new Option('Masker elips', 'ellipse'), new Option('Masker bintang', 'star'), new Option('Masker sudut bulat', 'rect'));
      s.value = o.mask ?? '';
      s.onchange = () => { o.mask = (s.value || undefined) as Obj['mask']; if (o.mask === 'rect') o.radius ||= 40; commit(); };
      box.append(s);
      if (o.mask === 'rect') field(box, 'Sudut bulat', 'number', o.radius ?? 0, v => o.radius = Math.max(0, +v));
    }
    if (o.kind === 'rect' || o.kind === 'ellipse' || o.kind === 'star' || o.kind === 'polygon' || o.kind === 'path') {
      const b = document.createElement('button');
      b.textContent = pointsMode ? 'Selesai edit titik' : 'Edit titik';
      b.onclick = () => {
        pointsMode = !pointsMode;
        if (pointsMode && o.kind !== 'path') {
          const pts = o.kind === 'rect' ? [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([x, y]) => [x * o.w / 2, y * o.h / 2])
            : corners(o.kind === 'ellipse' ? { ...o, kind: 'polygon', sides: 24 } : o);
          o.points = pts.map(([x, y]) => [x / o.w, y / o.h]); o.kind = 'path';
        }
        commit();
      };
      box.append(b);
      if (pointsMode) box.append('Geser titik. Klik ganda di garis: tambah. Alt+klik: hapus.');
    }
    field(box, 'Rotasi', 'number', Math.round(o.rot), v => o.rot = +v);
    if (o.kind === 'rect') field(box, 'Sudut bulat', 'number', o.radius ?? 0, v => o.radius = Math.max(0, +v));
    if (o.kind === 'star' || o.kind === 'polygon') field(box, 'Jumlah sisi', 'number', o.sides ?? 5, v => o.sides = Math.min(60, Math.max(3, Math.round(+v))));
    field(box, 'Outline', 'number', o.strokeW ?? 0, v => o.strokeW = Math.max(0, +v));
    field(box, 'Warna outline', 'color', o.stroke ?? '#000000', v => o.stroke = v);
    field(box, 'Bayangan', 'number', o.shadow ?? 0, v => o.shadow = Math.min(200, Math.max(0, +v)));
    if (o.kind === 'text' && doc.fonts?.length) {
      const f = document.createElement('select');
      f.append(new Option('Font impor…', ''), ...doc.fonts.map(x => new Option(x.name, x.name)));
      f.onchange = () => { if (!f.value) return; o.font = `"${f.value}"`; measure(ctx, o); commit(); };
      box.append(f);
    }
    if (o.kind !== 'image') {
      field(box, 'Warna', 'color', o.fill, v => o.fill = v);
      field(box, 'Gradient', 'checkbox', !!o.fill2, (_, on) => o.fill2 = on ? o.fill2 ?? '#e0218a' : undefined);
      field(box, 'Warna 2', 'color', o.fill2 ?? '#e0218a', v => o.fill2 = v);
      field(box, 'Sudut gradient', 'number', o.angle ?? 0, v => o.angle = +v);
    }
    field(box, 'Blur', 'number', o.blur ?? 0, v => o.blur = Math.min(100, Math.max(0, +v)));
    field(box, 'Opasitas %', 'number', Math.round(o.opacity * 100), v => o.opacity = Math.min(1, Math.max(0, +v / 100)));
  } else box.append('Objek terkunci. Buka kunci di daftar layer.');

  if (!sel.length && saved.length) {
    box.append('Versi tersimpan:');
    for (const v of saved) {
      const b = document.createElement('button'); b.textContent = new Date(v.time).toLocaleString('id-ID');
      b.onclick = () => restore(v.project).catch(fail('Gagal memulihkan versi'));
      box.append(b);
    }
  }

  $('#layers').replaceChildren(...[...doc.objects].reverse().map(o => {
    const li = document.createElement('li'); li.className = sel.includes(o.id) ? 'on' : '';
    const btn = (t: string, title: string, run: () => void) => {
      const b = document.createElement('button'); b.textContent = t; b.title = title; b.onclick = run; li.append(b);
      return b;
    };
    const move = (n: number) => {
      const units = new Map<string, Obj[]>();
      for (const q of doc.objects) { const key = q.group ?? q.id; units.set(key, [...units.get(key) ?? [], q]); }
      const list = [...units.values()], i = list.findIndex(u => u.includes(o)), j = i + n;
      if (j < 0 || j >= list.length) return;
      [list[i], list[j]] = [list[j], list[i]]; doc.objects = list.flat(); commit();
    };
    btn(o.name, 'Pilih (Shift: tambah)', () => {}).onclick = e => { sel = e.shiftKey ? toggle(o.id) : withGroup([o.id]); ui(); };
    btn(o.hidden ? '🚫' : '👁', 'Tampil/sembunyi', () => { o.hidden = !o.hidden; commit(); });
    btn(o.locked ? '🔒' : '🔓', 'Kunci', () => { o.locked = !o.locked; commit(); });
    btn('↑', 'Naikkan', () => move(1)); btn('↓', 'Turunkan', () => move(-1));
    return li;
  }));
  draw();
}

const toggle = (id: string) => {
  const ids = withGroup([id]);
  return sel.includes(id) ? sel.filter(i => !ids.includes(i)) : [...sel, ...ids];
};
const toDoc = (e: MouseEvent) => [(e.offsetX - panX) / zoom, (e.offsetY - panY) / zoom];
const local = (o: Obj, x: number, y: number) => rotate(x - o.x, y - o.y, -o.rot);
let drag: ((e: PointerEvent) => void) | null = null;

canvas.onpointerdown = e => {
  (document.activeElement as HTMLElement)?.blur();
  canvas.setPointerCapture(e.pointerId);
  if (e.button === 1 || space) {
    const sx = e.clientX - panX, sy = e.clientY - panY;
    drag = m => { panX = m.clientX - sx; panY = m.clientY - sy; }; return;
  }
  if (e.button !== 0) return;
  const [px, py] = toDoc(e);
  if (pen) {
    if (pen.length > 2 && Math.hypot(px - pen[0][0], py - pen[0][1]) < 10 / zoom) return finishPen(true);
    const last = pen[pen.length - 1];
    if (last && Math.hypot(px - last[0], py - last[1]) < 4 / zoom) return finishPen(false);
    const node = [px, py, 0, 0, 0, 0]; pen.push(node); draw();
    drag = m => { const [x, y] = toDoc(m); node[4] = x - px; node[5] = y - py; node[2] = -node[4]; node[3] = -node[5]; };
    return;
  }
  let o = current();
  if (pointsMode && o?.points && !o.locked) {
    const t = o, [lx, ly] = local(t, px, py), i = corners(t).findIndex(([x, y]) => Math.hypot(lx - x, ly - y) < 10 / zoom);
    for (let n = 0; n < t.points!.length; n++) {
      const j = controls(t, n).findIndex(([x, y]) => Math.hypot(lx - x, ly - y) < 8 / zoom);
      if (j < 0) continue;
      drag = m => {
        const [x, y] = local(t, ...toDoc(m) as [number, number]), p = t.points![n];
        const dx = x / t.w - p[0], dy = y / t.h - p[1], a = j ? 4 : 2, b = j ? 2 : 4;
        p[a] = dx; p[a + 1] = dy; if (!m.altKey) { p[b] = -dx; p[b + 1] = -dy; }
      };
      return;
    }
    if (i >= 0) {
      if (e.shiftKey) { smooth(t, i); fitPoints(t); commit(); return; }
      if (e.altKey) { if (t.points!.length > (t.open ? 2 : 3)) { t.points!.splice(i, 1); fitPoints(t); commit(); } return; }
      drag = m => { const [x, y] = local(t, ...toDoc(m) as [number, number]); t.points![i].splice(0, 2, x / t.w, y / t.h); };
      return;
    }
  }
  if (o && !o.locked && !o.hidden && !(pointsMode && o.points)) {
    const [lx, ly] = local(o, px, py);
    const h = handles(o).findIndex(([x, y]) => Math.hypot(lx - x, ly - y) < 10 / zoom);
    const t = o;
    if (h === 4) { drag = m => { const [x, y] = toDoc(m), a = Math.atan2(y - t.y, x - t.x) * 180 / Math.PI + 90; t.rot = m.shiftKey ? Math.round(a / 15) * 15 : a; }; return; }
    if (h >= 0) {
      const [cx, cy] = handles(t)[h], [ax, ay] = rotate(-cx, -cy, t.rot), anchor = [t.x + ax, t.y + ay];
      const sx = Math.sign(cx), sy = Math.sign(cy), { w: w0, h: h0, size: s0 } = t;
      drag = m => {
        const [x, y] = toDoc(m), [dx, dy] = rotate(x - anchor[0], y - anchor[1], -t.rot);
        let w = Math.max(5, dx * sx), hh = Math.max(5, dy * sy);
        if (m.shiftKey || t.kind === 'text' || t.kind === 'image') { const k = Math.max(w / w0, hh / h0); w = w0 * k; hh = h0 * k; }
        if (t.kind === 'text') { t.size = s0! * hh / h0; measure(ctx, t); } else { t.w = w; t.h = hh; }
        const [ox, oy] = rotate(sx * t.w / 2, sy * t.h / 2, t.rot);
        t.x = anchor[0] + ox; t.y = anchor[1] + oy;
      }; return;
    }
  }
  const box = !e.shiftKey && !o && unionBox();
  if (box) {
    const [lx, ly] = local(box, px, py), h = handles(box).findIndex(([x, y]) => Math.hypot(lx - x, ly - y) < 10 / zoom);
    if (h >= 0) { drag = transformMany(box, h); return; }
  }
  o = [...doc.objects].reverse().find(q => {
    const [x, y] = local(q, px, py);
    // Saat edit titik, klik tepat di garis tepi tidak boleh melepas seleksi.
    const pad = pointsMode && sel.includes(q.id) ? 8 / zoom : 0;
    return !q.hidden && !q.locked && Math.abs(x) <= q.w / 2 + pad && Math.abs(y) <= q.h / 2 + pad;
  });
  if (e.shiftKey) { if (o) sel = toggle(o.id); ui(); return; }
  if (!o) sel = []; else if (!sel.includes(o.id)) sel = withGroup([o.id]);
  ui();
  if (!o) {
    drag = m => {
      const [x, y] = toDoc(m), q = marquee = { l: Math.min(px, x), t: Math.min(py, y), r: Math.max(px, x), b: Math.max(py, y) };
      sel = withGroup(doc.objects.filter(t => { const b = bounds(t); return !t.hidden && !t.locked && b.l < q.r && b.r > q.l && b.t < q.b && b.b > q.t; }).map(t => t.id));
    };
  } else {
    const start = editable().map(t => ({ t, x: t.x - px, y: t.y - py }));
    drag = m => { const [x, y] = toDoc(m); for (const s of start) { s.t.x = x + s.x; s.t.y = y + s.y; }
      if (m.altKey || !start.length) guides = {}; else snap(start.map(s => s.t));
    };
  }
};
/** Hitung ulang kotak objek setelah titiknya berubah. */
function fitPoints(o: Obj, oldW = o.w, oldH = o.h) {
  const p = corners(o), all: number[][] = [...p, ...p.flatMap((_, i) => controls(o, i))], xs = all.map(v => v[0]), ys = all.map(v => v[1]);
  const cx = (Math.min(...xs) + Math.max(...xs)) / 2, cy = (Math.min(...ys) + Math.max(...ys)) / 2;
  const [dx, dy] = rotate(cx, cy, o.rot);
  o.w = Math.max(1, Math.max(...xs) - Math.min(...xs)); o.h = Math.max(1, Math.max(...ys) - Math.min(...ys));
  o.x += dx; o.y += dy;
  const sx = o.points!.map((q, i) => [(p[i][0] - cx) / o.w, (p[i][1] - cy) / o.h, ...q.slice(2)]);
  // Pegangan relatif ikut diskalakan ke ukuran kotak yang baru.
  for (const q of sx) for (let j = 2; j < q.length; j++) q[j] *= (j % 2 ? oldH / o.h : oldW / o.w);
  o.points = sx;
}
canvas.ondblclick = e => {
  const o = current(); if (!pointsMode || !o?.points || o.locked) return;
  const [x, y] = local(o, ...toDoc(e) as [number, number]), p = corners(o);
  const mix = (a: number[], b: number[], t: number) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
  for (const [i, v] of segments(o).entries()) for (let s = 1; s < 50; s++) {
    const t = s / 50, c = [p[i], [v[0], v[1]], [v[2], v[3]], [v[4], v[5]]];
    // de Casteljau: membelah kurva tanpa mengubah bentuknya.
    const q = [0, 1, 2].map(n => mix(c[n], c[n + 1], t)), r = [0, 1].map(n => mix(q[n], q[n + 1], t)), m = mix(r[0], r[1], t);
    if (Math.hypot(x - m[0], y - m[1]) > 8 / zoom) continue;
    const a = o.points[i], b = o.points[(i + 1) % o.points.length];
    const rel = (h: number[], at: number[]) => [(h[0] - at[0]) / o.w, (h[1] - at[1]) / o.h];
    const node = [m[0] / o.w, m[1] / o.h];
    if (a.length === 6 || b.length === 6) {
      if (a.length < 6) a.push(0, 0, 0, 0);
      if (b.length < 6) b.push(0, 0, 0, 0);
      [a[4], a[5]] = rel(q[0], p[i]); [b[2], b[3]] = rel(q[2], c[3]);
      node.push(...rel(r[0], m), ...rel(r[1], m));
    }
    o.points.splice(i + 1, 0, node); commit(); return;
  }
};
canvas.onpointermove = e => { if (drag) { drag(e); draw(); } };
canvas.onpointerup = canvas.onpointercancel = () => { if (drag && pen) { drag = null; draw(); return; }
  if (drag) { drag = null; const q = current(); if (pointsMode && q?.points) fitPoints(q); marquee = null; guides = {}; commit(); } };
canvas.onwheel = e => {
  e.preventDefault();
  const [x, y] = toDoc(e);
  zoom = Math.min(16, Math.max(.05, zoom * Math.exp(-e.deltaY * .0015)));
  panX = e.offsetX - x * zoom; panY = e.offsetY - y * zoom; draw();
};
function fit() {
  zoom = Math.max(.05, Math.min((canvas.clientWidth - 60) / doc.w, (canvas.clientHeight - 60) / doc.h));
  panX = (canvas.clientWidth - doc.w * zoom) / 2; panY = (canvas.clientHeight - doc.h * zoom) / 2; draw();
}
new ResizeObserver(() => { canvas.width = canvas.clientWidth * devicePixelRatio; canvas.height = canvas.clientHeight * devicePixelRatio; draw(); }).observe(canvas);

const read = (f: File) => new Promise<string>((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result as string); r.onerror = () => no(r.error); r.readAsDataURL(f); });
async function loadImage(id: string, src: string) {
  const i = new Image(); i.src = src; await i.decode(); images.set(id, i); return i;
}
async function loadFont(name: string, src: string) {
  document.fonts.add(await new FontFace(name, `url(${src})`).load());
}
/** Pasang aset proyek tanpa mengganti dokumen aktif. */
async function loadAssets(p: Project) {
  const fonts = new Map((p.pages ?? [p.doc]).flatMap(d => d.fonts ?? []).map(f => [f.asset, f.name]));
  await Promise.all(Object.entries(p.assets).map(([id, src]) => fonts.has(id) ? loadFont(fonts.get(id)!, src) : loadImage(id, src)));
}
async function load(p: Project) {
  await loadAssets(p);
  assets = p.assets; clip = []; install(p.pages ?? [p.doc], p.page ?? 0);
}
async function restore(p: Project) {
  await loadAssets(p);
  await saveVersion();
  const c = structuredClone(p);
  Object.assign(assets, c.assets); install(c.pages ?? [c.doc], c.page ?? 0); persist();
  say('Versi dipulihkan; kondisi sebelumnya disimpan sebagai versi');
}
async function saveVersion() {
  const next = [{ time: Date.now(), project: structuredClone(snapshot()) }, ...saved].slice(0, 10);
  await saveVersions(next); saved = next; sel = []; ui(); say('Versi disimpan (maksimal 10)');
}
function pick(accept: string, run: (f: File) => Promise<void>) {
  file.accept = accept; file.multiple = false; file.value = '';
  file.onchange = () => { const f = file.files?.[0]; if (f) run(f).catch(fail('Impor gagal')); };
  file.click();
}
/** Taruh gambar di kanvas. Penempatan berulang berbagi satu aset. */
async function place(id: string, src: string, name: string, offset = 0) {
  const i = images.get(id) ?? await loadImage(id, src);
  const w = i.naturalWidth || 300, h = i.naturalHeight || 300, k = Math.min(1, doc.w * .8 / w, doc.h * .8 / h);
  assets[id] = src;
  add('image', { asset: id, name, w: w * k, h: h * k, x: doc.w / 2 + offset, y: doc.h / 2 + offset });
}
function askTarget() {
  const d = $<HTMLDialogElement>('#ask'); d.returnValue = ''; d.showModal();
  return new Promise<string>(ok => d.addEventListener('close', () => ok(d.returnValue), { once: true }));
}
async function importImages(files: File[]) {
  const target = files.length ? await askTarget() : '';
  if (!target) return;
  for (const [n, f] of files.entries()) {
    const src = await read(f);
    await loadImage('cek', src); images.delete('cek'); // tolak file rusak sebelum disimpan
    const id = target === 'canvas' ? crypto.randomUUID() : (await addToLibrary(f, src)).id;
    if (target !== 'library') await place(id, src, f.name, n * 30);
  }
  if (target !== 'canvas') say('Tersimpan di Pustaka Elemen');
}

function render(white: boolean) {
  const c = document.createElement('canvas'); c.width = doc.w; c.height = doc.h;
  const x = c.getContext('2d')!;
  if (white) { x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); }
  drawDoc(x, doc);
  return c;
}
function exportImage(type: 'png' | 'jpeg') {
  const c = render(type === 'jpeg');
  c.toBlob(b => {
    if (!b) return say('Export gagal: kanvas terlalu besar');
    download(b, `desain.${type === 'png' ? 'png' : 'jpg'}`);
    say(type === 'jpeg' && doc.transparent ? 'JPG diekspor: transparan diganti putih' : 'Gambar diekspor');
  }, `image/${type}`, .92);
}

const actions: Record<string, () => void> = {
  new: () => { doc = emptyDoc(doc.w, doc.h); sel = []; commit(); fit(); say('Dokumen baru (Undo untuk kembali)'); },
  pen: () => { pen = []; sel = []; pointsMode = false; ui(); say('Pen: klik = titik, tarik = kurva, klik titik awal = tutup, Enter = selesai, Esc = batal'); },
  rect: () => add('rect'), ellipse: () => add('ellipse'), star: () => add('star'), polygon: () => add('polygon', { sides: 6 }),
  line: () => add('rect', { w: 500, h: 8, name: 'garis' }),
  font: () => pick('.ttf,.otf,.woff,.woff2', async f => {
    const id = crypto.randomUUID(), src = await read(f), name = f.name.replace(/\.\w+$/, '').replace(/["\\]/g, '');
    await loadFont(name, src);
    assets[id] = src; (doc.fonts ??= []).push({ name, asset: id });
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
  open: () => pick('.json', async f => { await load(parseProject(JSON.parse(await f.text()))); persist(); }),
  save: () => download(new Blob([JSON.stringify(snapshot())], { type: 'application/json' }), 'proyek.json'),
  board: () => {
    const d: Doc = { ...emptyDoc(doc.w, doc.h), fonts: doc.fonts?.slice() }, h = new History();
    h.reset(d); pages.push(d); histories.push(h); show(pages.length - 1); persist();
  },
  delboard: () => {
    if (pages.length < 2) return say('Minimal satu artboard');
    saveVersion().then(() => { pages.splice(page, 1); histories.splice(page, 1); show(Math.max(0, page - 1)); persist(); say('Artboard dihapus; cadangan ada di versi'); }).catch(fail('Gagal menghapus'));
  },
  unit: () => {
    unit = unit === 'px' ? 'mm' : unit === 'mm' ? 'cm' : 'px';
    $('[data-a=unit]').textContent = `Satuan: ${unit}`; ui();
  },
  grid: () => { grid = !grid; draw(); },
  version: () => { saveVersion().catch(fail('Gagal menyimpan versi')); },
  svg: () => download(new Blob([toSVG(doc, assets)], { type: 'image/svg+xml' }), 'desain.svg'),
  pdf: () => {
    say('Membuat PDF…');
    vectorPDF(toSVG(doc, assets), doc, assets).then(({ blob, skipped }) => {
      download(blob, 'desain.pdf');
      say(skipped.length ? `PDF jadi, tapi font ${skipped.join(', ')} diganti (hanya TTF)` : 'PDF vektor jadi (blur & bayangan tidak ikut)');
    }).catch(fail('Export PDF gagal'));
  },
  png: () => exportImage('png'), jpg: () => exportImage('jpeg'),
};
document.querySelectorAll<HTMLButtonElement>('[data-a]').forEach(b => b.onclick = () => actions[b.dataset.a!]());

onkeydown = e => {
  if (/INPUT|TEXTAREA/.test((e.target as HTMLElement).tagName)) return;
  const mod = e.ctrlKey || e.metaKey, k = e.key.toLowerCase(), list = editable();
  const arrow = ({ arrowleft: [-1, 0], arrowright: [1, 0], arrowup: [0, -1], arrowdown: [0, 1] } as Record<string, number[]>)[k];
  if (k === ' ') space = true;
  else if (pen && (k === 'enter' || k === 'escape')) { if (k === 'escape') pen = null; finishPen(false); }
  else if (mod && k === 'z') time(e.shiftKey ? 1 : -1);
  else if (mod && k === 'd') paste(picked());
  else if (mod && k === 'g') group(!e.shiftKey);
  else if (mod && k === 'c') copy();
  else if (mod && k === 'x') { copy(); remove(); }
  else if (mod && k === 'v') paste();
  else if (mod && k === 'a') { sel = doc.objects.filter(o => !o.hidden && !o.locked).map(o => o.id); ui(); }
  else if (k === 'escape') { sel = []; ui(); }
  else if (k === 'delete' || k === 'backspace') remove();
  else if (arrow && list.length) { const n = e.shiftKey ? 10 : 1; for (const o of list) { o.x += arrow[0] * n; o.y += arrow[1] * n; } draw(); }
  else return;
  e.preventDefault();
};
// Tombol panah ditahan = satu entri history.
onkeyup = e => { if (e.key === ' ') space = false; else if (e.key.startsWith('Arrow')) commit(); };

history.reset(doc); boards(); ui(); requestAnimationFrame(fit);
$<HTMLSelectElement>('#boards').onchange = e => show(+(e.target as HTMLSelectElement).value);
initLibrary(item => { place(item.id, item.src, item.name).catch(fail('Gagal menaruh elemen')); }, fail('Pustaka gagal')).catch(fail('Gagal membaca pustaka'));
versions().then(v => { saved = v; ui(); }).catch(fail('Gagal membaca versi'));
recover().then(p => p && load(parseProject(p)).then(() => say('Proyek terakhir dipulihkan'))).catch(fail('Pemulihan gagal'));
