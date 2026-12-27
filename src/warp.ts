import { S, canvas, current, HIT } from './state';
import { quadOf } from './distort';
import { rotate, handles } from './geometry';
import { toDoc, local } from './pointer';

/** Mode "Ubah sudut": tarik tiap sudut gambar ke mana saja. */
const target = () => { const o = current(); return S.warp && o?.kind === 'image' && !o.locked ? o : undefined; };

canvas.addEventListener('pointerdown', e => {
  const o = target(); if (!o || e.button !== 0 || S.space) return;
  const [lx, ly] = local(o, ...toDoc(e) as [number, number]), fx = o.flipX ? -1 : 1, fy = o.flipY ? -1 : 1;
  const near = (x: number, y: number) => Math.hypot(lx - x, ly - y) < HIT / S.zoom;
  const i = quadOf(o).findIndex(([x, y]) => near(x * fx, y * fy));
  if (i < 0) { if (handles(o).some(([x, y]) => near(x, y))) e.stopImmediatePropagation(); return; }
  e.stopImmediatePropagation(); canvas.setPointerCapture(e.pointerId);
  o.quad ??= [[-.5, -.5], [.5, -.5], [.5, .5], [-.5, .5]];
  S.drag = m => { const [x, y] = local(o, ...toDoc(m) as [number, number]); o.quad![i] = [x * fx / o.w, y * fy / o.h]; };
}, true);

// Setelah ditarik, kotak objek dipaskan ke bentuk barunya agar tetap bisa diklik dan dirata.
canvas.addEventListener('pointerup', () => {
  const o = target(); if (!o?.quad || !S.drag) return;
  const q = quadOf(o), xs = q.map(p => p[0]), ys = q.map(p => p[1]);
  const cx = (Math.min(...xs) + Math.max(...xs)) / 2, cy = (Math.min(...ys) + Math.max(...ys)) / 2;
  const [dx, dy] = rotate(cx * (o.flipX ? -1 : 1), cy * (o.flipY ? -1 : 1), o.rot);
  o.w = Math.max(1, Math.max(...xs) - Math.min(...xs)); o.h = Math.max(1, Math.max(...ys) - Math.min(...ys));
  o.x += dx; o.y += dy; o.quad = q.map(([x, y]) => [(x - cx) / o.w, (y - cy) / o.h]);
}, true);
