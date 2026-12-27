import { distorted } from './distort';
import type { Doc, Obj, Project } from './model';
import { layout, weightOf } from './text';
import { corners, filterCss, gradientLine, images, segments } from './render';

/** Filter gambar dipanggang ke piksel, supaya SVG dan PDF sama dengan kanvas. */
function source(o: Obj, assets: Project['assets']) {
  const css = filterCss(o), i = images.get(o.asset!);
  if (!css || !i?.naturalWidth) return assets[o.asset!];
  const c = document.createElement('canvas'); c.width = i.naturalWidth; c.height = i.naturalHeight;
  const x = c.getContext('2d')!; x.filter = css; x.drawImage(i, 0, 0);
  return c.toDataURL('image/png');
}

const esc = (s: unknown) => String(s).replace(/[&<>"]/g, c => `&#${c.charCodeAt(0)};`);

export function toSVG(d: Doc, assets: Project['assets']): string {
  const defs: string[] = (d.fonts ?? []).map(f => `<style>@font-face{font-family:"${esc(f.name)}";src:url(${assets[f.asset]})}</style>`);
  const body = d.objects.map((o: Obj, n) => {
    if (o.hidden) return '';
    const w = o.w / 2, h = o.h / 2;
    let fill = o.fill;
    if (o.fill2) {
      const [x1, y1, x2, y2] = gradientLine(o);
      defs.push(`<linearGradient id="g${n}" gradientUnits="userSpaceOnUse" x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}"><stop offset="0" stop-color="${esc(o.fill)}"/><stop offset="1" stop-color="${esc(o.fill2)}"/></linearGradient>`);
      fill = `url(#g${n})`;
    }
    const blend = o.blend ? `mix-blend-mode:${o.blend};` : '';
    const fx = [o.blur ? `blur(${+o.blur}px)` : '', o.shadow ? `drop-shadow(0 ${o.shadow / 2}px ${o.shadow / 2}px #0008)` : ''].join(' ').trim();
    const paint = `fill="${esc(fill)}"${o.strokeW ? ` stroke="${esc(o.stroke ?? '#000000')}" stroke-width="${+o.strokeW}" stroke-linejoin="round"${o.dash ? ` stroke-dasharray="${o.strokeW * 3} ${o.strokeW * 2}"` : ''}` : ''}`;
    let el: string;
    if (o.kind === 'image' && o.quad && images.get(o.asset!)?.naturalWidth) {
      const i = images.get(o.asset!)!, d2 = distorted(o, i, '', Math.min(4, Math.max(1, i.naturalWidth / o.w)));
      el = `<image href="${d2.canvas.toDataURL('image/png')}" x="${d2.x}" y="${d2.y}" width="${d2.w}" height="${d2.h}" preserveAspectRatio="none"/>`;
    } else if (o.kind === 'image') {
      const [l, t, r, b] = o.crop ?? [0, 0, 0, 0];
      const shape = (attr: string) => o.mask === 'ellipse' ? `<ellipse rx="${w}" ry="${h}" ${attr}/>`
        : o.mask === 'star' ? `<polygon points="${corners({ ...o, kind: 'star' }).join(' ')}" ${attr}/>`
        : `<rect x="${-w}" y="${-h}" width="${o.w}" height="${o.h}" rx="${o.mask ? Math.min(o.radius ?? 0, w, h) : 0}" ${attr}/>`;
      defs.push(`<clipPath id="c${n}">${shape('')}</clipPath>`);
      el = `<g clip-path="url(#c${n})"><svg x="${-w}" y="${-h}" width="${o.w}" height="${o.h}" viewBox="${l} ${t} ${1 - l - r} ${1 - t - b}" preserveAspectRatio="none"><image href="${source(o, assets)}" width="1" height="1" preserveAspectRatio="none"/></svg></g>` +
        (o.strokeW ? shape(paint.replace(/fill="[^"]*"/, 'fill="none"')) : '');
    }
    else if (o.kind === 'ellipse') el = `<ellipse rx="${w}" ry="${h}" ${paint}/>`;
    else if (o.kind === 'rect') el = `<rect x="${-w}" y="${-h}" width="${o.w}" height="${o.h}" rx="${Math.min(o.radius ?? 0, w, h)}" ${paint}/>`;
    else if (o.kind === 'text' && (o.chars || o.boost)) {
      // Per huruf: tiap huruf jadi elemen teks sendiri.
      const ctx = document.createElement('canvas').getContext('2d')!;
      el = layout(ctx, o).glyphs.map(g => {
        const s = g.style, color = s?.fill ?? fill, size = o.size! * (s?.size ?? 100) / 100, boost = s?.boost ?? o.boost ?? 0;
        const text = (paintAttr: string) => `<text transform="translate(${g.x} ${g.y}) rotate(${s?.rot ?? 0})" y="${size * .35}" text-anchor="middle" font-family="${esc(o.font)}" font-size="${size}" font-weight="${weightOf(o, s)}"${s?.italic ?? o.italic ? ' font-style="italic"' : ''} ${paintAttr}>${esc(g.ch)}</text>`;
        return (o.strokeW ? text(`fill="none" stroke="${esc(o.stroke ?? '#000000')}" stroke-width="${o.strokeW + boost}" stroke-linejoin="round"`) : '') +
          text(`fill="${esc(color)}"${boost ? ` stroke="${esc(color)}" stroke-width="${boost}" stroke-linejoin="round"` : ''}`);
      }).join('');
    } else if (o.kind === 'text') {
      const x = o.align === 'left' ? -w : o.align === 'right' ? w : 0, anchor = o.align === 'left' ? 'start' : o.align === 'right' ? 'end' : 'middle';
      el = `<text font-family="${esc(o.font)}" font-size="${o.size}" letter-spacing="${+(o.spacing ?? 0)}" text-anchor="${anchor}" xml:space="preserve" font-weight="${weightOf(o)}"${o.italic ? ' font-style="italic"' : ''} paint-order="stroke" ${paint}>` +
        (o.wrapped ?? o.text ?? '').split('\n').map((l, i) => `<tspan x="${x}" y="${-h + (i + .5) * o.size! * (o.line ?? 1.2) + o.size! * .35}">${esc(l)}</tspan>`).join('') + '</text>';
    } else if (o.kind === 'path') {
      const d0 = corners(o)[0], curve = segments(o).map(v => `C${v.join(' ')}`).join('');
      el = `<path d="M${d0.join(' ')}${curve}${o.open ? '' : 'Z'}" ${o.open ? paint.replace(/fill="[^"]*"/, 'fill="none"') : paint}/>`;
    } else el = `<polygon points="${corners(o).join(' ')}" ${paint}/>`;
    return `<g transform="translate(${o.x} ${o.y}) rotate(${o.rot}) scale(${o.flipX ? -1 : 1} ${o.flipY ? -1 : 1})" opacity="${o.opacity}"${fx || blend ? ` style="${blend}${fx ? `filter:${fx}` : ''}"` : ''}>${el}</g>`;
  }).join('');
  const bg = d.transparent ? '' : `<rect width="${d.w}" height="${d.h}" fill="${esc(d.bg)}"/>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${d.w}" height="${d.h}" viewBox="0 0 ${d.w} ${d.h}"><defs>${defs.join('')}</defs>${bg}${body}</svg>`;
}

