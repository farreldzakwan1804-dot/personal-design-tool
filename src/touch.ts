import { S, canvas, say } from './state';
import { draw } from './view';
import { commit, finishPen } from './edit';
import { toDoc } from './pointer';

/** Cubit dua jari (zoom + geser) dan gambar bebas. Dipasang di fase capture agar mendahului pointer.ts. */
const fingers = new Map<number, [number, number]>();
let pinching = false, free = false;
export const startFreehand = () => { free = true; S.sel = []; draw(); say('Gambar bebas: tarik di kanvas'); };

const pair = () => {
  const [a, b] = [...fingers.values()];
  return { x: (a[0] + b[0]) / 2, y: (a[1] + b[1]) / 2, d: Math.hypot(a[0] - b[0], a[1] - b[1]) || 1 };
};
canvas.addEventListener('pointerdown', e => {
  fingers.set(e.pointerId, [e.offsetX, e.offsetY]);
  if (fingers.size === 2) {
    pinching = true; e.stopImmediatePropagation();
    if (free) S.pen = null; else if (S.drag) commit();
    S.drag = null; S.marquee = null; S.guides = {}; draw();
  } else if (free && !pinching) {
    e.stopImmediatePropagation(); canvas.setPointerCapture(e.pointerId);
    const [x, y] = toDoc(e); S.pen = [[x, y, 0, 0, 0, 0]];
  }
}, true);
canvas.addEventListener('pointermove', e => {
  if (!fingers.has(e.pointerId)) return;
  if (pinching) {
    e.stopImmediatePropagation();
    if (fingers.size !== 2) return;
    const a = pair(); fingers.set(e.pointerId, [e.offsetX, e.offsetY]); const b = pair();
    const zoom = Math.min(16, Math.max(.05, S.zoom * b.d / a.d)), k = zoom / S.zoom;
    S.panX = b.x - (a.x - S.panX) * k; S.panY = b.y - (a.y - S.panY) * k; S.zoom = zoom; draw();
  } else if (free && S.pen) {
    e.stopImmediatePropagation();
    const [x, y] = toDoc(e), last = S.pen[S.pen.length - 1];
    if (Math.hypot(x - last[0], y - last[1]) > 4 / S.zoom) { S.pen.push([x, y, 0, 0, 0, 0]); draw(); }
  }
}, true);
const up = (e: PointerEvent) => {
  fingers.delete(e.pointerId);
  if (pinching) { e.stopImmediatePropagation(); pinching = fingers.size > 0; }
  else if (free && S.pen) { e.stopImmediatePropagation(); free = false; finishPen(false); }
};
canvas.addEventListener('pointerup', up, true);
canvas.addEventListener('pointercancel', up, true);
