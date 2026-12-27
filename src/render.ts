import { distorted, quadOf } from './distort';
import { fontOf, layout } from './text';
import { FILTERS, type FilterName, Doc, Obj } from './model';
export const images = new Map<string, HTMLImageElement>();


/** Pecah baris per kata; kata yang lebih lebar dari kotak dipecah per huruf. */
function wrap(ctx: CanvasRenderingContext2D, text: string, width: number) {
  const fits = (s: string) => ctx.measureText(s).width <= width;
  return text.split('\n').flatMap(paragraph => {
    const out: string[] = []; let line = '';
    for (const word of paragraph.split(' ')) {
      const next = line ? `${line} ${word}` : word;
      if (fits(next)) { line = next; continue; }
      if (line) out.push(line);
      line = '';
      for (const ch of word) { if (line && !fits(line + ch)) { out.push(line); line = ''; } line += ch; }
    }
    return [...out, line];
  }).join('\n');
}
export function measure(ctx: CanvasRenderingContext2D, o: Obj) {
  ctx.font = fontOf(o);
  ctx.letterSpacing = `${o.spacing ?? 0}px`;
  const text = o.upper ? (o.text ?? '').toUpperCase() : o.text ?? '';
  o.wrapped = o.box ? wrap(ctx, text, o.box) : o.upper ? text : undefined;
  const lines = (o.wrapped ?? o.text ?? '').split('\n');
  if (o.chars) { const l = layout(ctx, o); o.w = l.width; o.h = l.height; return; }
  o.w = o.box ?? Math.max(10, ...lines.map(l => ctx.measureText(l).width));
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
/** String filter CSS untuk gambar; kosong bila semua nilai netral. */
export function filterCss(o: Obj) {
  return (Object.keys(FILTERS) as FilterName[]).filter(n => (o.filters?.[n] ?? FILTERS[n]) !== FILTERS[n])
    .map(n => n === 'hue' ? `hue-rotate(${o.filters![n]}deg)` : `${n}(${o.filters![n]}%)`).join(' ');
}
/** Gambar yang sudah dipotong (crop + masker) dan difilter, pusatnya di (0,0). */
export function drawImagePart(ctx: CanvasRenderingContext2D, o: Obj, i: HTMLImageElement, blur: string) {
  const [l, t, r, b] = o.crop ?? [0, 0, 0, 0], W = i.naturalWidth, H = i.naturalHeight;
  ctx.save(); path(ctx, { ...o, kind: o.mask ?? 'rect' }); ctx.clip();
  ctx.filter = [blur, filterCss(o)].join(' ').trim() || 'none';
  ctx.drawImage(i, l * W, t * H, (1 - l - r) * W, (1 - t - b) * H, -o.w / 2, -o.h / 2, o.w, o.h);
  ctx.restore();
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

/** Outline, lalu tebal ekstra (garis sewarna isi), lalu isi. */
function paintText(ctx: CanvasRenderingContext2D, o: Obj, text: string, x: number, y: number, boost: number) {
  if (o.strokeW) { ctx.lineWidth = o.strokeW + boost; ctx.strokeText(text, x, y); }
  if (boost) { ctx.save(); ctx.setLineDash([]); ctx.strokeStyle = ctx.fillStyle; ctx.lineWidth = boost; ctx.strokeText(text, x, y); ctx.restore(); }
  ctx.fillText(text, x, y);
}
/** scale: piksel layar per unit dokumen, karena bayangan canvas tidak ikut transformasi. */
export function drawDoc(ctx: CanvasRenderingContext2D, d: Doc, scale = 1) {
  if (!d.transparent) { ctx.fillStyle = d.bg; ctx.fillRect(0, 0, d.w, d.h); }
  for (const o of d.objects) {
    if (o.hidden) continue;
    ctx.save();
    ctx.translate(o.x, o.y); ctx.rotate(o.rot * Math.PI / 180); ctx.scale(o.flipX ? -1 : 1, o.flipY ? -1 : 1);
    ctx.globalAlpha = o.opacity; ctx.fillStyle = o.fill; ctx.globalCompositeOperation = o.blend ?? 'source-over';
    if (o.fill2) {
      const g = ctx.createLinearGradient(...gradientLine(o));
      g.addColorStop(0, o.fill); g.addColorStop(1, o.fill2); ctx.fillStyle = g;
    }
    if (o.blur) ctx.filter = `blur(${o.blur * scale}px)`;
    if (o.shadow) { ctx.shadowColor = '#0008'; ctx.shadowBlur = o.shadow * scale; ctx.shadowOffsetY = o.shadow * scale / 2; }
    ctx.strokeStyle = o.stroke ?? '#000000'; ctx.lineWidth = o.strokeW ?? 0; ctx.lineJoin = 'round';
    if (o.dash) ctx.setLineDash([ctx.lineWidth * 3, ctx.lineWidth * 2]);
    if (o.kind === 'image') {
      const i = images.get(o.asset!);
      if (i?.complete && i.naturalWidth) {
        const blur = o.blur ? `blur(${o.blur * scale}px)` : '';
        if (o.quad) { const d = distorted(o, i, blur, scale); ctx.drawImage(d.canvas, d.x, d.y, d.w, d.h); }
        else if (!o.shadow) drawImagePart(ctx, o, i, blur);
        else {
          // Digambar ke lapisan terpisah dulu agar bayangan mengikuti bagian transparan gambar.
          const layer = document.createElement('canvas');
          layer.width = Math.max(1, o.w * scale); layer.height = Math.max(1, o.h * scale);
          const x = layer.getContext('2d')!;
          x.scale(scale, scale); x.translate(o.w / 2, o.h / 2); drawImagePart(x, o, i, '');
          ctx.drawImage(layer, -o.w / 2, -o.h / 2, o.w, o.h);
        }
        ctx.shadowColor = 'transparent';
      }
      if (o.quad) { ctx.beginPath(); for (const [x, y] of quadOf(o)) ctx.lineTo(x, y); ctx.closePath(); }
      else path(ctx, { ...o, kind: o.mask ?? 'rect' });
      if (o.strokeW) ctx.stroke();
    } else if (o.kind === 'text' && o.chars) {
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      for (const g of layout(ctx, o).glyphs) {
        ctx.save(); ctx.translate(g.x, g.y); ctx.rotate((g.style?.rot ?? 0) * Math.PI / 180);
        ctx.font = fontOf(o, g.style); ctx.letterSpacing = '0px';
        if (g.style?.fill) ctx.fillStyle = g.style.fill;
        paintText(ctx, o, g.ch, 0, 0, g.style?.boost ?? o.boost ?? 0);
        ctx.restore();
      }
    } else if (o.kind === 'text') {
      ctx.font = fontOf(o); ctx.letterSpacing = `${o.spacing ?? 0}px`; ctx.textAlign = o.align ?? 'center'; ctx.textBaseline = 'middle';
      const x = o.align === 'left' ? -o.w / 2 : o.align === 'right' ? o.w / 2 : 0;
      (o.wrapped ?? o.text ?? '').split('\n').forEach((l, n) => {
        const y = -o.h / 2 + (n + .5) * o.size! * (o.line ?? 1.2);
        paintText(ctx, o, l, x, y, o.boost ?? 0);
      });
    } else {
      path(ctx, o); if (!o.open) { ctx.fill(); ctx.shadowColor = 'transparent'; }
      if (o.strokeW) ctx.stroke();
    }
    ctx.restore();
  }
}
