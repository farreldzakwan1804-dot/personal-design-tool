import type { Doc, Obj } from './model';
export const images = new Map<string, HTMLImageElement>();

const fontOf = (o: Obj) => `${o.italic ? 'italic ' : ''}${o.bold ? 'bold ' : ''}${o.size}px ${o.font}`;

export function measure(ctx: CanvasRenderingContext2D, o: Obj) {
  ctx.font = fontOf(o);
  const lines = (o.text ?? '').split('\n');
  o.w = Math.max(10, ...lines.map(l => ctx.measureText(l).width));
  o.h = lines.length * o.size! * (o.line ?? 1.2);
}

export function corners(o: Obj): [number, number][] {
  if (o.points) return o.points.map(p => [p[0] * o.w, p[1] * o.h]);
  const star = o.kind === 'star', n = (o.sides ?? 5) * (star ? 2 : 1);
  return Array.from({ length: n }, (_, i) => {
    const a = i / n * Math.PI * 2 - Math.PI / 2, r = star && i % 2 ? .45 : 1;
    return [Math.cos(a) * o.w / 2 * r, Math.sin(a) * o.h / 2 * r];
  });
}
/** Segmen bezier [c1x,c1y,c2x,c2y,x,y]. Titik: [x,y] atau [x,y,masukX,masukY,keluarX,keluarY] relatif ke titik. */
export function segments(o: Obj): number[][] {
  const p = o.points!;
  return p.slice(0, o.open ? -1 : undefined).map((a, i) => {
    const b = p[(i + 1) % p.length];
    return [(a[0] + (a[4] ?? 0)) * o.w, (a[1] + (a[5] ?? 0)) * o.h, (b[0] + (b[2] ?? 0)) * o.w, (b[1] + (b[3] ?? 0)) * o.h, b[0] * o.w, b[1] * o.h];
  });
}
export function gradientLine(o: Obj): [number, number, number, number] {
  const a = (o.angle ?? 0) * Math.PI / 180, c = Math.cos(a), s = Math.sin(a), r = (Math.abs(c) * o.w + Math.abs(s) * o.h) / 2;
  return [-c * r, -s * r, c * r, s * r];
}

function path(ctx: CanvasRenderingContext2D, o: Obj) {
  const w = o.w / 2, h = o.h / 2;
  ctx.beginPath();
  if (o.kind === 'ellipse') ctx.ellipse(0, 0, w, h, 0, 0, Math.PI * 2);
  else if (o.kind === 'star' || o.kind === 'polygon') {
    for (const [x, y] of corners(o)) ctx.lineTo(x, y);
    ctx.closePath();
  } else if (o.kind === 'path') {
    const [x, y] = corners(o)[0]; ctx.moveTo(x, y);
    for (const [a, b, c, d, e, f] of segments(o)) ctx.bezierCurveTo(a, b, c, d, e, f);
    if (!o.open) ctx.closePath();
  } else ctx.roundRect(-w, -h, o.w, o.h, o.radius ?? 0);
}

/** scale: piksel layar per unit dokumen, karena bayangan canvas tidak ikut transformasi. */
export function drawDoc(ctx: CanvasRenderingContext2D, d: Doc, scale = 1) {
  if (!d.transparent) { ctx.fillStyle = d.bg; ctx.fillRect(0, 0, d.w, d.h); }
  for (const o of d.objects) {
    if (o.hidden) continue;
    ctx.save();
    ctx.translate(o.x, o.y); ctx.rotate(o.rot * Math.PI / 180);
    ctx.globalAlpha = o.opacity; ctx.fillStyle = o.fill;
    if (o.fill2) {
      const g = ctx.createLinearGradient(...gradientLine(o));
      g.addColorStop(0, o.fill); g.addColorStop(1, o.fill2); ctx.fillStyle = g;
    }
    if (o.blur) ctx.filter = `blur(${o.blur * scale}px)`;
    if (o.shadow) { ctx.shadowColor = '#0008'; ctx.shadowBlur = o.shadow * scale; ctx.shadowOffsetY = o.shadow * scale / 2; }
    ctx.strokeStyle = o.stroke ?? '#000000'; ctx.lineWidth = o.strokeW ?? 0; ctx.lineJoin = 'round';
    if (o.kind === 'image') {
      const i = images.get(o.asset!);
      const shape: Obj = { ...o, kind: o.mask ?? 'rect' };
      path(ctx, shape);
      // Isi dulu bentuknya agar bayangan mengikuti masker (clip memotong bayangan).
      if (o.shadow) { ctx.fillStyle = '#000'; ctx.fill(); ctx.shadowColor = 'transparent'; }
      if (i?.complete && i.naturalWidth) {
        const [l, t, r, b] = o.crop ?? [0, 0, 0, 0], W = i.naturalWidth, H = i.naturalHeight;
        ctx.save(); ctx.clip();
        ctx.drawImage(i, l * W, t * H, (1 - l - r) * W, (1 - t - b) * H, -o.w / 2, -o.h / 2, o.w, o.h);
        ctx.restore();
      }
      if (o.strokeW) ctx.stroke();
    } else if (o.kind === 'text') {
      ctx.font = fontOf(o); ctx.textAlign = o.align ?? 'center'; ctx.textBaseline = 'middle';
      const x = o.align === 'left' ? -o.w / 2 : o.align === 'right' ? o.w / 2 : 0;
      (o.text ?? '').split('\n').forEach((l, n) => {
        const y = -o.h / 2 + (n + .5) * o.size! * (o.line ?? 1.2);
        if (o.strokeW) ctx.strokeText(l, x, y);
        ctx.fillText(l, x, y);
      });
    } else {
      path(ctx, o); if (!o.open) { ctx.fill(); ctx.shadowColor = 'transparent'; }
      if (o.strokeW) ctx.stroke();
    }
    ctx.restore();
  }
}
