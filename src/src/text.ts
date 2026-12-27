import type { CharStyle, Obj } from './model';

export const weightOf = (o: Obj, s?: CharStyle) => s?.weight ?? o.weight ?? (o.bold ? 700 : 400);
export const fontOf = (o: Obj, s?: CharStyle) => `${s?.italic ?? o.italic ? 'italic ' : ''}${weightOf(o, s)} ${o.size! * (s?.size ?? 100) / 100}px ${o.font}`;

/** Posisi tiap huruf, relatif ke tengah objek. Dipakai bila ada gaya per huruf. */
export function layout(ctx: CanvasRenderingContext2D, o: Obj) {
  const source = Array.from(o.text ?? ''); let from = 0;
  ctx.save(); ctx.letterSpacing = '0px';
  const lines = (o.wrapped ?? o.text ?? '').split('\n').map(line => {
    const glyphs = Array.from(line).map(ch => {
      const i = source.findIndex((c, n) => n >= from && c.toLowerCase() === ch.toLowerCase());
      if (i >= 0) from = i + 1;
      const style = o.chars?.[i];
      ctx.font = fontOf(o, style);
      return { ch, style, w: ctx.measureText(ch).width + (o.spacing ?? 0) };
    });
    const size = Math.max(o.size!, ...glyphs.map(g => o.size! * (g.style?.size ?? 100) / 100));
    return { glyphs, width: glyphs.reduce((n, g) => n + g.w, 0), height: size * (o.line ?? 1.2) };
  });
  ctx.restore();
  const width = o.box ?? Math.max(10, ...lines.map(l => l.width)), height = lines.reduce((n, l) => n + l.height, 0);
  let top = -height / 2;
  const glyphs = lines.flatMap(l => {
    let x = o.align === 'left' ? -width / 2 : o.align === 'right' ? width / 2 - l.width : -l.width / 2;
    const y = top + l.height / 2; top += l.height;
    return l.glyphs.map(g => { const at = { ...g, x: x + g.w / 2, y: y + (g.style?.dy ?? 0) }; x += g.w; return at; });
  });
  return { width, height, glyphs };
}

/** Pertahankan gaya huruf yang tidak berubah saat teks diedit. */
export function remap(before: string, after: string, chars: NonNullable<Obj['chars']>) {
  const a = Array.from(before), b = Array.from(after); let head = 0, tail = 0;
  while (head < a.length && a[head] === b[head]) head++;
  while (tail < a.length - head && tail < b.length - head && a[a.length - 1 - tail] === b[b.length - 1 - tail]) tail++;
  return Object.fromEntries(Object.entries(chars).flatMap(([k, v]): [string | number, typeof v][] => +k < head ? [[k, v]] : +k >= a.length - tail ? [[+k + b.length - a.length, v]] : []));
}
