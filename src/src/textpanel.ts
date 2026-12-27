import type { CharStyle, Obj } from './model';
import { measure } from './render';
import { ctx } from './state';
import { commit } from './edit';
import { draw } from './view';
import { weightOf } from './text';

export function slider(box: HTMLElement, label: string, min: number, max: number, value: number, set: (v: number) => void) {
  const l = document.createElement('label'), i = document.createElement('input');
  i.type = 'range'; i.min = String(min); i.max = String(max); i.value = String(value);
  i.oninput = () => { set(+i.value); draw(); };
  i.onchange = commit;
  l.append(label, i); box.append(l);
}

let owner = '', picked = new Set<number>();
export function letterPanel(box: HTMLElement, o: Obj) {
  if (owner !== o.id) { owner = o.id; picked = new Set(); }
  const panel = document.createElement('div'); panel.className = 'letters';
  const row = document.createElement('div');
  const chars = Array.from(o.text ?? '');
  chars.forEach((ch, i) => {
    if (!ch.trim()) return;
    const b = document.createElement('button'); b.textContent = ch; b.className = picked.has(i) ? 'on' : '';
    b.onclick = () => { if (!picked.delete(i)) picked.add(i); b.classList.toggle('on'); controls(); };
    row.append(b);
  });
  const tools = document.createElement('div');
  const apply = (change: CharStyle) => {
    o.chars ??= {};
    for (const i of picked) o.chars[i] = { ...o.chars[i], ...change };
    measure(ctx, o);
  };
  function controls() {
    tools.replaceChildren();
    const first = [...picked].find(i => i < chars.length);
    if (first === undefined) return tools.append('Klik huruf yang mau diubah.');
    const s = o.chars?.[first];
    const color = document.createElement('input'), l = document.createElement('label');
    color.type = 'color'; color.value = s?.fill ?? o.fill; color.oninput = () => { apply({ fill: color.value }); draw(); }; color.onchange = commit;
    l.append('Warna huruf', color); tools.append(l);
    slider(tools, 'Besar huruf %', 30, 300, s?.size ?? 100, v => apply({ size: v }));
    slider(tools, 'Ketebalan huruf', 100, 900, weightOf(o, s), v => apply({ weight: v }));
    slider(tools, 'Tebal ekstra huruf', 0, 40, s?.boost ?? o.boost ?? 0, v => apply({ boost: v }));
    slider(tools, 'Naik / turun', -200, 200, s?.dy ?? 0, v => apply({ dy: v }));
    slider(tools, 'Putar huruf', -180, 180, s?.rot ?? 0, v => apply({ rot: v }));
    const reset = document.createElement('button'); reset.textContent = 'Reset huruf terpilih';
    reset.onclick = () => {
      for (const i of picked) delete o.chars?.[i];
      if (o.chars && !Object.keys(o.chars).length) o.chars = undefined;
      measure(ctx, o); commit();
    };
    tools.append(reset);
  }
  controls(); panel.append(row, tools); box.append(panel);
}
