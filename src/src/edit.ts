import { uid } from './uid';
import { Obj, Kind } from './model';
import { S, editable, GRID, ctx, picked } from './state';
import { draw } from './view';
import { bounds, controls, rotate } from './geometry';
import { persist } from './session';
import { ui } from './panel';
import { measure, corners } from './render';

/** Shift+klik titik: sudut tajam <-> halus. */
export function smooth(o: Obj, i: number) {
  const p = o.points!, n = p.length, a = p[(i + n - 1) % n], b = p[(i + 1) % n];
  if (p[i].length === 6) p[i].length = 2;
  else { const x = (b[0] - a[0]) / 6, y = (b[1] - a[1]) / 6; p[i].push(-x, -y, x, y); }
}
export function finishPen(closed: boolean) {
  const pts = S.pen; S.pen = null;
  if (!pts || pts.length < 2) { draw(); return; }
  const all = pts.flatMap(([x, y, ix, iy, ox, oy]) => [[x, y], [x + ix, y + iy], [x + ox, y + oy]]);
  const xs = all.map(v => v[0]), ys = all.map(v => v[1]);
  const w = Math.max(1, Math.max(...xs) - Math.min(...xs)), h = Math.max(1, Math.max(...ys) - Math.min(...ys));
  const x = (Math.max(...xs) + Math.min(...xs)) / 2, y = (Math.max(...ys) + Math.min(...ys)) / 2;
  add('path', { x, y, w, h, open: !closed, name: 'path', strokeW: closed ? 0 : 6, stroke: '#1c2333',
    points: pts.map(([px, py, ix, iy, ox, oy]) => [(px - x) / w, (py - y) / h, ...(ix || iy || ox || oy ? [ix / w, iy / h, ox / w, oy / h] : [])]) });
}
/** side: 0 = awal, .5 = tengah, 1 = akhir. Satu objek dirata ke kanvas, banyak objek ke seleksinya. */
export function align(axis: 'x' | 'y', side: number) {
  const list = editable(); if (!list.length) return;
  const [lo, hi] = axis === 'x' ? ['l', 'r'] as const : ['t', 'b'] as const;
  const all = list.map(bounds);
  const min = list.length > 1 ? Math.min(...all.map(b => b[lo])) : 0;
  const max = list.length > 1 ? Math.max(...all.map(b => b[hi])) : axis === 'x' ? S.doc.w : S.doc.h;
  list.forEach((o, i) => { const b = all[i]; o[axis] += min + (max - min) * side - (b[lo] + (b[hi] - b[lo]) * side); });
  commit();
}
/** Tempelkan tepi/tengah seleksi ke tepi/tengah kanvas atau objek lain dalam jarak 6px layar. */
export function snap(moving: Obj[]) {
  S.guides = {};
  const others = S.doc.objects.filter(o => !o.hidden && !moving.includes(o)).map(bounds);
  const mine = moving.map(bounds);
  for (const [axis, lo, hi, size] of [['x', 'l', 'r', S.doc.w], ['y', 't', 'b', S.doc.h]] as const) {
    const a = Math.min(...mine.map(b => b[lo])), z = Math.max(...mine.map(b => b[hi]));
    const targets = [0, size / 2, size, ...others.flatMap(b => [b[lo], (b[lo] + b[hi]) / 2, b[hi]])];
    targets.push(...S.doc.guides?.[axis] ?? []);
    if (S.grid) targets.push(...[a, (a + z) / 2, z].map(p => Math.round(p / GRID) * GRID));
    let best = 6 / S.zoom, delta = 0;
    for (const t of targets) for (const p of [a, (a + z) / 2, z])
      if (Math.abs(t - p) < best) { best = Math.abs(t - p); delta = t - p; S.guides[axis] = t; }
    for (const o of moving) o[axis] += delta;
  }
}
export function commit() { S.pages[S.page] = S.doc; if (S.history.push(S.doc)) persist(); ui(); }
export function time(n: -1 | 1) { const d = S.history.step(n); if (d) { S.doc = S.pages[S.page] = d; persist(); ui(); } }
export function add(kind: Kind, extra: Partial<Obj> = {}) {
  const o: Obj = { id: uid(), kind, name: `${kind} ${S.doc.objects.length + 1}`, x: S.doc.w / 2, y: S.doc.h / 2,
    w: 300, h: 300, rot: 0, fill: '#2447d8', opacity: 1, hidden: false, locked: false, ...extra };
  if (kind === 'text') measure(ctx, o);
  S.doc.objects.push(o); S.sel = [o.id]; commit();
}
export function remove() {
  const gone = new Set(editable().map(o => o.id)); if (!gone.size) return;
  S.doc.objects = S.doc.objects.filter(o => !gone.has(o.id)); S.sel = []; commit();
}
/** Lengkapi seleksi dengan seluruh anggota grupnya. */
export function withGroup(ids: string[]) {
  const groups = new Set(S.doc.objects.filter(o => ids.includes(o.id)).map(o => o.group).filter(Boolean));
  return S.doc.objects.filter(o => ids.includes(o.id) || groups.has(o.group)).map(o => o.id);
}
/** Cermin seluruh seleksi terhadap tengahnya. */
export function flip(axis: 'x' | 'y') {
  const list = editable(); if (!list.length) return;
  const all = list.map(bounds), [lo, hi] = axis === 'x' ? ['l', 'r'] as const : ['t', 'b'] as const;
  const mid = (Math.min(...all.map(b => b[lo])) + Math.max(...all.map(b => b[hi]))) / 2;
  for (const o of list) {
    o[axis] = 2 * mid - o[axis]; o.rot = -o.rot;
    // Path dicerminkan titiknya, supaya edit titik tetap cocok dengan tampilan.
    if (o.points) for (const p of o.points) for (let i = axis === 'x' ? 0 : 1; i < p.length; i += 2) p[i] = -p[i];
    else if (axis === 'x') o.flipX = !o.flipX; else o.flipY = !o.flipY;
  }
  commit();
}
/** Samakan jarak antarobjek. Satu grup dihitung sebagai satu benda. */
export function distribute(axis: 'x' | 'y') {
  const units = new Map<string, Obj[]>();
  for (const o of editable()) units.set(o.group ?? o.id, [...units.get(o.group ?? o.id) ?? [], o]);
  if (units.size < 3) return;
  const [lo, hi] = axis === 'x' ? ['l', 'r'] as const : ['t', 'b'] as const;
  const boxes = [...units.values()].map(list => {
    const b = list.map(bounds), start = Math.min(...b.map(v => v[lo])), end = Math.max(...b.map(v => v[hi]));
    return { list, start, size: end - start, end };
  }).sort((a, b) => a.start + a.end - b.start - b.end);
  const from = boxes[0].start, to = boxes[boxes.length - 1].end;
  const gap = (to - from - boxes.reduce((n, b) => n + b.size, 0)) / (boxes.length - 1);
  let at = from;
  for (const b of boxes) { for (const o of b.list) o[axis] += at - b.start; at += b.size + gap; }
  commit();
}
export function toFront(front: boolean) {
  const ids = new Set(withGroup(editable().map(o => o.id))); if (!ids.size) return;
  const moved = S.doc.objects.filter(o => ids.has(o.id)), rest = S.doc.objects.filter(o => !ids.has(o.id));
  S.doc.objects = front ? [...rest, ...moved] : [...moved, ...rest]; commit();
}
export function group(on: boolean) {
  const list = editable(); if (on && list.length < 2) return;
  const id = on ? uid() : undefined;
  for (const o of list) o.group = id;
  commit();
}
export function paste(list: Obj[] = S.clip) {
  if (!list.length) return;
  const renamed = new Map(list.map(o => [o.group, o.group && uid()]));
  const copies = list.map(o => ({ ...o, group: renamed.get(o.group), id: uid(), name: o.name + ' salinan', x: o.x + 20, y: o.y + 20, locked: false }));
  S.doc.objects.push(...copies); S.sel = copies.map(o => o.id); commit();
}
export const copy = () => { S.clip = picked().map(o => ({ ...o })); };
export const toggle = (id: string) => {
  const ids = withGroup([id]);
  return S.sel.includes(id) ? S.sel.filter(i => !ids.includes(i)) : [...S.sel, ...ids];
};
/** Hitung ulang kotak objek setelah titiknya berubah. */
export function fitPoints(o: Obj, oldW = o.w, oldH = o.h) {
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
