import type { Doc, Obj, Project } from './model';
import { corners, gradientLine, segments } from './render';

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
    const fx = [o.blur ? `blur(${+o.blur}px)` : '', o.shadow ? `drop-shadow(0 ${o.shadow / 2}px ${o.shadow / 2}px #0008)` : ''].join(' ').trim();
    const paint = `fill="${esc(fill)}"${o.strokeW ? ` stroke="${esc(o.stroke ?? '#000000')}" stroke-width="${+o.strokeW}" stroke-linejoin="round"` : ''}`;
    let el: string;
    if (o.kind === 'image') {
      const [l, t, r, b] = o.crop ?? [0, 0, 0, 0];
      const shape = (attr: string) => o.mask === 'ellipse' ? `<ellipse rx="${w}" ry="${h}" ${attr}/>`
        : o.mask === 'star' ? `<polygon points="${corners({ ...o, kind: 'star' }).join(' ')}" ${attr}/>`
        : `<rect x="${-w}" y="${-h}" width="${o.w}" height="${o.h}" rx="${o.mask ? Math.min(o.radius ?? 0, w, h) : 0}" ${attr}/>`;
      defs.push(`<clipPath id="c${n}">${shape('')}</clipPath>`);
      el = `<g clip-path="url(#c${n})"><svg x="${-w}" y="${-h}" width="${o.w}" height="${o.h}" viewBox="${l} ${t} ${1 - l - r} ${1 - t - b}" preserveAspectRatio="none"><image href="${assets[o.asset!]}" width="1" height="1" preserveAspectRatio="none"/></svg></g>` +
        (o.strokeW ? shape(paint.replace(/fill="[^"]*"/, 'fill="none"')) : '');
    }
    else if (o.kind === 'ellipse') el = `<ellipse rx="${w}" ry="${h}" ${paint}/>`;
    else if (o.kind === 'rect') el = `<rect x="${-w}" y="${-h}" width="${o.w}" height="${o.h}" rx="${Math.min(o.radius ?? 0, w, h)}" ${paint}/>`;
    else if (o.kind === 'text') {
      const x = o.align === 'left' ? -w : o.align === 'right' ? w : 0, anchor = o.align === 'left' ? 'start' : o.align === 'right' ? 'end' : 'middle';
      el = `<text font-family="${esc(o.font)}" font-size="${o.size}" text-anchor="${anchor}" xml:space="preserve"${o.bold ? ' font-weight="bold"' : ''}${o.italic ? ' font-style="italic"' : ''} paint-order="stroke" ${paint}>` +
        (o.text ?? '').split('\n').map((l, i) => `<tspan x="${x}" y="${-h + (i + .5) * o.size! * (o.line ?? 1.2) + o.size! * .35}">${esc(l)}</tspan>`).join('') + '</text>';
    } else if (o.kind === 'path') {
      const d0 = corners(o)[0], curve = segments(o).map(v => `C${v.join(' ')}`).join('');
      el = `<path d="M${d0.join(' ')}${curve}${o.open ? '' : 'Z'}" ${o.open ? paint.replace(/fill="[^"]*"/, 'fill="none"') : paint}/>`;
    } else el = `<polygon points="${corners(o).join(' ')}" ${paint}/>`;
    return `<g transform="translate(${o.x} ${o.y}) rotate(${o.rot})" opacity="${o.opacity}"${fx ? ` style="filter:${fx}"` : ''}>${el}</g>`;
  }).join('');
  const bg = d.transparent ? '' : `<rect width="${d.w}" height="${d.h}" fill="${esc(d.bg)}"/>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${d.w}" height="${d.h}" viewBox="0 0 ${d.w} ${d.h}"><defs>${defs.join('')}</defs>${bg}${body}</svg>`;
}

