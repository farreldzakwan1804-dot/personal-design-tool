import { quadOf } from './distort';
import { HIT } from './state';
import { drawRuler } from './ruler';
import { S, ctx, canvas, GRID, current, editable } from './state';
import { drawDoc, corners } from './render';
import { Obj } from './model';
import { controls, handles, bounds } from './geometry';

export function draw() {
  cancelAnimationFrame(S.frame);
  S.frame = requestAnimationFrame(() => {
    if (S.ruler) queueMicrotask(drawRuler);
    const r = devicePixelRatio;
    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.setTransform(r * S.zoom, 0, 0, r * S.zoom, r * S.panX, r * S.panY);
    ctx.strokeStyle = '#8a94a8'; ctx.lineWidth = 1 / S.zoom; ctx.strokeRect(0, 0, S.doc.w, S.doc.h);
    // Alas transparansi selalu terang, supaya tema tidak mengubah tampilan desain.
    if (S.doc.transparent) {
      ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, S.doc.w, S.doc.h); ctx.fillStyle = '#e4e4e4';
      const t = Math.max(20, 12 / S.zoom);
      for (let y = 0; y < S.doc.h; y += t) for (let x = (y / t) % 2 * t; x < S.doc.w; x += t * 2) ctx.fillRect(x, y, Math.min(t, S.doc.w - x), Math.min(t, S.doc.h - y));
    }
    // Bagian objek di luar kanvas dipotong, sama seperti hasil export.
    ctx.save(); ctx.beginPath(); ctx.rect(0, 0, S.doc.w, S.doc.h); ctx.clip();
    drawDoc(ctx, S.doc, r * S.zoom);
    ctx.restore();
    if (S.grid) {
      ctx.strokeStyle = '#8a94a855'; ctx.lineWidth = 1 / S.zoom; ctx.beginPath();
      for (let x = GRID; x < S.doc.w; x += GRID) { ctx.moveTo(x, 0); ctx.lineTo(x, S.doc.h); }
      for (let y = GRID; y < S.doc.h; y += GRID) { ctx.moveTo(0, y); ctx.lineTo(S.doc.w, y); }
      ctx.stroke();
    }
    ctx.strokeStyle = '#00a3c4'; ctx.lineWidth = 1 / S.zoom; ctx.beginPath();
    for (const x of S.doc.guides?.x ?? []) { ctx.moveTo(x, 0); ctx.lineTo(x, S.doc.h); }
    for (const y of S.doc.guides?.y ?? []) { ctx.moveTo(0, y); ctx.lineTo(S.doc.w, y); }
    ctx.stroke();
    ctx.strokeStyle = '#e0218a'; ctx.lineWidth = 1 / S.zoom; ctx.beginPath();
    if (S.guides.x !== undefined) { ctx.moveTo(S.guides.x, 0); ctx.lineTo(S.guides.x, S.doc.h); }
    if (S.guides.y !== undefined) { ctx.moveTo(0, S.guides.y); ctx.lineTo(S.doc.w, S.guides.y); }
    ctx.stroke();
    const o = current();
    ctx.strokeStyle = '#f26b1d'; ctx.lineWidth = 1.5 / S.zoom;
    if (S.marquee) ctx.strokeRect(S.marquee.l, S.marquee.t, S.marquee.r - S.marquee.l, S.marquee.b - S.marquee.t);
    if (S.pen) {
      ctx.beginPath();
      S.pen.forEach(([x, y, , , ], i) => {
        if (!i) return ctx.moveTo(x, y);
        const a = S.pen![i - 1], b = S.pen![i];
        ctx.bezierCurveTo(a[0] + a[4], a[1] + a[5], b[0] + b[2], b[1] + b[3], x, y);
      });
      ctx.stroke();
      for (const [x, y] of S.pen) ctx.fillRect(x - 4 / S.zoom, y - 4 / S.zoom, 8 / S.zoom, 8 / S.zoom);
      return;
    }
    const target = o ?? unionBox();
    if (!target || target.hidden) return;
    drawBox(target);
  });
}
export function drawBox(o: Obj) {
    ctx.translate(o.x, o.y); ctx.rotate(o.rot * Math.PI / 180);
    ctx.strokeStyle = ctx.fillStyle = '#f26b1d'; ctx.lineWidth = 1.5 / S.zoom;
    ctx.strokeRect(-o.w / 2, -o.h / 2, o.w, o.h);
    if (o.locked) return;
    const k = HIT / S.zoom;
    if (S.warp && o.kind === 'image') {
      const q = quadOf(o).map(([x, y]) => [o.flipX ? -x : x, o.flipY ? -y : y]);
      ctx.beginPath(); for (const [x, y] of q) ctx.lineTo(x, y); ctx.closePath(); ctx.stroke();
      for (const [x, y] of q) { ctx.beginPath(); ctx.arc(x, y, k * .7, 0, Math.PI * 2); ctx.fill(); }
      return;
    }
    if (S.pointsMode && o.points) {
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
export function unionBox(): Obj | undefined {
  const b = editable().map(bounds); if (b.length < 2) return;
  const l = Math.min(...b.map(v => v.l)), t = Math.min(...b.map(v => v.t)), w = Math.max(...b.map(v => v.r)) - l, h = Math.max(...b.map(v => v.b)) - t;
  return { x: l + w / 2, y: t + h / 2, w, h, rot: 0, locked: false, hidden: false } as Obj;
}
export function fit() {
  S.zoom = Math.max(.05, Math.min((canvas.clientWidth - 60) / S.doc.w, (canvas.clientHeight - 60) / S.doc.h));
  S.panX = (canvas.clientWidth - S.doc.w * S.zoom) / 2; S.panY = (canvas.clientHeight - S.doc.h * S.zoom) / 2; draw();
}
