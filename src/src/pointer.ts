import { HIT } from './state';
import { Obj } from './model';
import { editable, ctx, S, canvas, current } from './state';
import { handles, rotate, controls, bounds } from './geometry';
import { measure, corners, segments } from './render';
import { finishPen, smooth, fitPoints, commit, toggle, withGroup, snap } from './edit';
import { draw, unionBox } from './view';
import { ui } from './panel';

/** Skala (sudut) atau putar (pegangan atas) seluruh seleksi sebagai satu kesatuan. */
export function transformMany(box: Obj, h: number) {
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
        if (o.kind === 'text') { o.size = from.size! * k; if (from.box) o.box = from.box * k; measure(ctx, o); }
      }
    }
  };
}
export const toDoc = (e: MouseEvent) => [(e.offsetX - S.panX) / S.zoom, (e.offsetY - S.panY) / S.zoom];
export const local = (o: Obj, x: number, y: number) => rotate(x - o.x, y - o.y, -o.rot);
canvas.onpointerdown = e => {
  (document.activeElement as HTMLElement)?.blur();
  canvas.setPointerCapture(e.pointerId);
  if (e.button === 1 || S.space) {
    const sx = e.clientX - S.panX, sy = e.clientY - S.panY;
    S.drag = m => { S.panX = m.clientX - sx; S.panY = m.clientY - sy; }; return;
  }
  if (e.button !== 0) return;
  const [px, py] = toDoc(e);
  if (S.pen) {
    if (S.pen.length > 2 && Math.hypot(px - S.pen[0][0], py - S.pen[0][1]) < HIT / S.zoom) return finishPen(true);
    const last = S.pen[S.pen.length - 1];
    if (last && Math.hypot(px - last[0], py - last[1]) < 4 / S.zoom) return finishPen(false);
    const node = [px, py, 0, 0, 0, 0]; S.pen.push(node); draw();
    S.drag = m => { const [x, y] = toDoc(m); node[4] = x - px; node[5] = y - py; node[2] = -node[4]; node[3] = -node[5]; };
    return;
  }
  let o = current();
  if (S.pointsMode && o?.points && !o.locked) {
    const t = o, [lx, ly] = local(t, px, py), i = corners(t).findIndex(([x, y]) => Math.hypot(lx - x, ly - y) < HIT / S.zoom);
    for (let n = 0; n < t.points!.length; n++) {
      const j = controls(t, n).findIndex(([x, y]) => Math.hypot(lx - x, ly - y) < 8 / S.zoom);
      if (j < 0) continue;
      S.drag = m => {
        const [x, y] = local(t, ...toDoc(m) as [number, number]), p = t.points![n];
        const dx = x / t.w - p[0], dy = y / t.h - p[1], a = j ? 4 : 2, b = j ? 2 : 4;
        p[a] = dx; p[a + 1] = dy; if (!m.altKey) { p[b] = -dx; p[b + 1] = -dy; }
      };
      return;
    }
    if (i >= 0) {
      if (e.shiftKey) { smooth(t, i); fitPoints(t); commit(); return; }
      if (e.altKey) { if (t.points!.length > (t.open ? 2 : 3)) { t.points!.splice(i, 1); fitPoints(t); commit(); } return; }
      S.drag = m => { const [x, y] = local(t, ...toDoc(m) as [number, number]); t.points![i].splice(0, 2, x / t.w, y / t.h); };
      return;
    }
  }
  if (o && !o.locked && !o.hidden && !(S.pointsMode && o.points)) {
    const [lx, ly] = local(o, px, py);
    const h = handles(o).findIndex(([x, y]) => Math.hypot(lx - x, ly - y) < HIT / S.zoom);
    const t = o;
    if (h === 4) { S.drag = m => { const [x, y] = toDoc(m), a = Math.atan2(y - t.y, x - t.x) * 180 / Math.PI + 90; t.rot = m.shiftKey ? Math.round(a / 15) * 15 : a; }; return; }
    if (h >= 0) {
      const [cx, cy] = handles(t)[h], [ax, ay] = rotate(-cx, -cy, t.rot), anchor = [t.x + ax, t.y + ay];
      const sx = Math.sign(cx), sy = Math.sign(cy), { w: w0, h: h0, size: s0 } = t;
      S.drag = m => {
        const [x, y] = toDoc(m), [dx, dy] = rotate(x - anchor[0], y - anchor[1], -t.rot);
        let w = Math.max(5, dx * sx), hh = Math.max(5, dy * sy);
        if (m.shiftKey || (t.kind === 'text' && !t.box) || t.kind === 'image') { const k = Math.max(w / w0, hh / h0); w = w0 * k; hh = h0 * k; }
        // Text box: tarik sudut mengubah lebar bungkus, bukan ukuran huruf.
        if (t.kind === 'text') { if (t.box) t.box = Math.max(10, w); else t.size = s0! * hh / h0; measure(ctx, t); } else { t.w = w; t.h = hh; }
        const [ox, oy] = rotate(sx * t.w / 2, sy * t.h / 2, t.rot);
        t.x = anchor[0] + ox; t.y = anchor[1] + oy;
      }; return;
    }
  }
  const box = !e.shiftKey && !o && unionBox();
  if (box) {
    const [lx, ly] = local(box, px, py), h = handles(box).findIndex(([x, y]) => Math.hypot(lx - x, ly - y) < HIT / S.zoom);
    if (h >= 0) { S.drag = transformMany(box, h); return; }
  }
  o = [...S.doc.objects].reverse().find(q => {
    const [x, y] = local(q, px, py);
    // Saat edit titik, klik tepat di garis tepi tidak boleh melepas seleksi.
    const pad = S.pointsMode && S.sel.includes(q.id) ? 8 / S.zoom : 0;
    return !q.hidden && !q.locked && Math.abs(x) <= q.w / 2 + pad && Math.abs(y) <= q.h / 2 + pad;
  });
  if (e.shiftKey) { if (o) S.sel = toggle(o.id); ui(); return; }
  if (!o) S.sel = []; else if (!S.sel.includes(o.id)) S.sel = withGroup([o.id]);
  ui();
  if (!o) {
    S.drag = m => {
      const [x, y] = toDoc(m), q = S.marquee = { l: Math.min(px, x), t: Math.min(py, y), r: Math.max(px, x), b: Math.max(py, y) };
      S.sel = withGroup(S.doc.objects.filter(t => { const b = bounds(t); return !t.hidden && !t.locked && b.l < q.r && b.r > q.l && b.t < q.b && b.b > q.t; }).map(t => t.id));
    };
  } else {
    const start = editable().map(t => ({ t, x: t.x - px, y: t.y - py }));
    S.drag = m => { const [x, y] = toDoc(m); for (const s of start) { s.t.x = x + s.x; s.t.y = y + s.y; }
      if (m.altKey || !start.length) S.guides = {}; else snap(start.map(s => s.t));
    };
  }
};
canvas.ondblclick = e => {
  const o = current(); if (!S.pointsMode || !o?.points || o.locked) return;
  const [x, y] = local(o, ...toDoc(e) as [number, number]), p = corners(o);
  const mix = (a: number[], b: number[], t: number) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
  for (const [i, v] of segments(o).entries()) for (let s = 1; s < 50; s++) {
    const t = s / 50, c = [p[i], [v[0], v[1]], [v[2], v[3]], [v[4], v[5]]];
    // de Casteljau: membelah kurva tanpa mengubah bentuknya.
    const q = [0, 1, 2].map(n => mix(c[n], c[n + 1], t)), r = [0, 1].map(n => mix(q[n], q[n + 1], t)), m = mix(r[0], r[1], t);
    if (Math.hypot(x - m[0], y - m[1]) > 8 / S.zoom) continue;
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
canvas.onpointermove = e => { if (S.drag) { S.drag(e); draw(); } };
canvas.onpointerup = canvas.onpointercancel = () => { if (S.drag && S.pen) { S.drag = null; draw(); return; }
  if (S.drag) { S.drag = null; const q = current(); if (S.pointsMode && q?.points) fitPoints(q); S.marquee = null; S.guides = {}; commit(); } };
canvas.onwheel = e => {
  e.preventDefault();
  const [x, y] = toDoc(e);
  S.zoom = Math.min(16, Math.max(.05, S.zoom * Math.exp(-e.deltaY * .0015)));
  S.panX = e.offsetX - x * S.zoom; S.panY = e.offsetY - y * S.zoom; draw();
};
