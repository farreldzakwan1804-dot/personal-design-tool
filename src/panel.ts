import { showFonts } from './fonts';
import { draw, fit } from './view';
import { commit, align, flip, distribute, group, toggle, withGroup } from './edit';
import { UNITS, S, $, current, PRESETS, ctx, fail } from './state';
import { measure, corners } from './render';
import { slider, letterPanel } from './textpanel';
import { remap, weightOf } from './text';
import { organize } from './sections';
import { Obj, FILTERS, type FilterName } from './model';
import { restore } from './files';

export function field(box: HTMLElement, label: string, type: string, value: string | number | boolean, set: (v: string, on: boolean) => void) {
  const l = document.createElement('label'), i = document.createElement(type === 'area' ? 'textarea' : 'input');
  if (i instanceof HTMLInputElement) i.type = type;
  if (type === 'checkbox') (i as HTMLInputElement).checked = !!value; else i.value = String(value);
  i.oninput = () => {
    if (type === 'number' && (i.value === '' || !Number.isFinite(+i.value))) return;
    set(i.value, (i as HTMLInputElement).checked); draw();
  };
  i.onchange = commit;
  l.append(label, i); box.append(l);
}
export function len(box: HTMLElement, label: string, px: number, set: (px: number) => void) {
  const f = UNITS[S.unit];
  field(box, `${label} (${S.unit})`, 'number', Math.round(px / f * 100) / 100, v => set(+v * f));
}
export function ui() {
  const box = $('#props'); box.replaceChildren();
  const o = current();
  const size = (v: string | number) => Math.min(8192, Math.max(1, Math.round(+v)));
  if (S.sel.length) {
    const row = document.createElement('div');
    ([['⇤', 'Rata kiri', 'x', 0], ['↔', 'Tengah horizontal', 'x', .5], ['⇥', 'Rata kanan', 'x', 1],
      ['⤒', 'Rata atas', 'y', 0], ['↕', 'Tengah vertikal', 'y', .5], ['⤓', 'Rata bawah', 'y', 1]] as const).forEach(([t, title, axis, side]) => {
      const b = document.createElement('button'); b.textContent = t; b.title = title; b.onclick = () => align(axis, side); row.append(b);
    });
    box.append(row);
  }
  if (!S.sel.length) {
    const s = document.createElement('select');
    s.append(new Option('Preset ukuran…', ''), ...PRESETS.map(([n, w, h], i) => new Option(`${n} (${w}×${h})`, String(i))));
    s.onchange = () => { const p = PRESETS[+s.value]; if (!p) return; [, S.doc.w, S.doc.h] = p; commit(); fit(); };
    box.append(s);
  }
  if (S.sel.length) {
    const actions: [string, () => void][] = [['Flip ↔', () => flip('x')], ['Flip ↕', () => flip('y')]];
    if (S.sel.length > 2) actions.push(['Sebar ↔', () => distribute('x')], ['Sebar ↕', () => distribute('y')]);
    for (const [text, run] of actions) { const b = document.createElement('button'); b.textContent = text; b.onclick = run; box.append(b); }
  }
  if (S.sel.length > 1) {
    for (const [t, on] of [['Group', true], ['Ungroup', false]] as const) {
      const b = document.createElement('button'); b.textContent = t; b.onclick = () => group(on); box.append(b);
    }
    box.append(` ${S.sel.length} objek dipilih`);
  }
  else if (!o) {
    len(box, 'Lebar kanvas', S.doc.w, v => S.doc.w = size(v));
    len(box, 'Tinggi kanvas', S.doc.h, v => S.doc.h = size(v));
    for (const a of ['x', 'y'] as const) field(box, `Guide ${a.toUpperCase()} (${S.unit})`, 'text', (S.doc.guides?.[a] ?? []).map(v => Math.round(v / UNITS[S.unit] * 100) / 100).join(' '), v => {
      (S.doc.guides ??= { x: [], y: [] })[a] = v.split(/[\s;]+/).filter(Boolean).map(n => +n.replace(',', '.') * UNITS[S.unit]).filter(Number.isFinite);
    });
    field(box, 'Latar', 'color', S.doc.bg, v => S.doc.bg = v);
    field(box, 'Transparan', 'checkbox', S.doc.transparent, (_, on) => S.doc.transparent = on);
  } else if (!o.locked) {
    field(box, 'Nama', 'text', o.name, v => o.name = v);
    len(box, 'X', o.x, v => o.x = v);
    len(box, 'Y', o.y, v => o.y = v);
    if (o.kind === 'text') {
      field(box, 'Teks', 'area', o.text!, v => { if (o.chars) o.chars = remap(o.text!, v, o.chars); o.text = v; measure(ctx, o); });
      field(box, 'Ukuran', 'number', Math.round(o.size!), v => { o.size = size(v); measure(ctx, o); });
      const pick = document.createElement('button');
      pick.textContent = `Font: ${o.font!.replace(/"/g, '')} ▾`; pick.onclick = () => showFonts(o); box.append(pick);
      slider(box, 'Ketebalan', 100, 900, weightOf(o), v => { o.weight = v; measure(ctx, o); });
      slider(box, 'Tebal ekstra', 0, 40, o.boost ?? 0, v => o.boost = v);
      letterPanel(box, o);
      field(box, 'Miring', 'checkbox', !!o.italic, (_, on) => { o.italic = on; measure(ctx, o); });
      field(box, 'Text box', 'checkbox', !!o.box, (_, on) => { o.box = on ? o.w : undefined; measure(ctx, o); });
      if (o.box) len(box, 'Lebar box', o.box, v => { o.box = Math.max(10, v); measure(ctx, o); });
      field(box, 'Jarak huruf', 'number', o.spacing ?? 0, v => { o.spacing = +v; measure(ctx, o); });
      field(box, 'Huruf besar', 'checkbox', !!o.upper, (_, on) => { o.upper = on; measure(ctx, o); });
      field(box, 'Spasi baris', 'number', o.line ?? 1.2, v => { o.line = Math.min(5, Math.max(.5, +v)); measure(ctx, o); });
      const a = document.createElement('select'); a.title = 'Rata teks';
      a.append(new Option('Rata tengah', 'center'), new Option('Rata kiri', 'left'), new Option('Rata kanan', 'right'));
      a.value = o.align ?? 'center'; a.onchange = () => { o.align = a.value as Obj['align']; commit(); };
      box.append(a);
    } else {
      len(box, 'Lebar', o.w, v => o.w = Math.max(1, v));
      len(box, 'Tinggi', o.h, v => o.h = Math.max(1, v));
    }
    if (o.kind === 'image') {
      ['kiri', 'atas', 'kanan', 'bawah'].forEach((n, i) => field(box, `Crop ${n} %`, 'number', Math.round((o.crop?.[i] ?? 0) * 100), v => {
        const c: NonNullable<Obj['crop']> = [...o.crop ?? [0, 0, 0, 0]], other = c[(i + 2) % 4];
        const next = Math.min(.95 - other, Math.max(0, +v / 100)), k = (1 - next - other) / (1 - c[i] - other);
        if (i % 2) o.h *= k; else o.w *= k;
        c[i] = next; o.crop = c;
      }));
      const s = document.createElement('select'); s.title = 'Masker';
      s.append(new Option('Tanpa masker', ''), new Option('Masker elips', 'ellipse'), new Option('Masker bintang', 'star'), new Option('Masker sudut bulat', 'rect'));
      s.value = o.mask ?? '';
      s.onchange = () => { o.mask = (s.value || undefined) as Obj['mask']; if (o.mask === 'rect') o.radius ||= 40; commit(); };
      box.append(s);
      if (o.mask === 'rect') field(box, 'Sudut bulat', 'number', o.radius ?? 0, v => o.radius = Math.max(0, +v));
    }
    if (o.kind === 'rect' || o.kind === 'ellipse' || o.kind === 'star' || o.kind === 'polygon' || o.kind === 'path') {
      const b = document.createElement('button');
      b.textContent = S.pointsMode ? 'Selesai edit titik' : 'Edit titik';
      b.onclick = () => {
        S.pointsMode = !S.pointsMode;
        if (S.pointsMode && o.kind !== 'path') {
          const pts = o.kind === 'rect' ? [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([x, y]) => [x * o.w / 2, y * o.h / 2])
            : corners(o.kind === 'ellipse' ? { ...o, kind: 'polygon', sides: 24 } : o);
          o.points = pts.map(([x, y]) => [x / o.w, y / o.h]); o.kind = 'path';
        }
        commit();
      };
      box.append(b);
      if (S.pointsMode) box.append('Geser titik. Klik ganda di garis: tambah. Alt+klik: hapus.');
    }
    field(box, 'Rotasi', 'number', Math.round(o.rot), v => o.rot = +v);
    if (o.kind === 'rect') field(box, 'Sudut bulat', 'number', o.radius ?? 0, v => o.radius = Math.max(0, +v));
    if (o.kind === 'star' || o.kind === 'polygon') field(box, 'Jumlah sisi', 'number', o.sides ?? 5, v => o.sides = Math.min(60, Math.max(3, Math.round(+v))));
    field(box, 'Outline', 'number', o.strokeW ?? 0, v => o.strokeW = Math.max(0, +v));
    field(box, 'Warna outline', 'color', o.stroke ?? '#000000', v => o.stroke = v);
    field(box, 'Garis putus', 'checkbox', !!o.dash, (_, on) => o.dash = on);
    field(box, 'Bayangan', 'number', o.shadow ?? 0, v => o.shadow = Math.min(200, Math.max(0, +v)));
    if (o.kind === 'text' && S.doc.fonts?.length) {
      const f = document.createElement('select');
      f.append(new Option('Font impor…', ''), ...S.doc.fonts.map(x => new Option(x.name, x.name)));
      f.onchange = () => { if (!f.value) return; o.font = `"${f.value}"`; measure(ctx, o); commit(); };
      box.append(f);
    }
    if (o.kind !== 'image') {
      field(box, 'Warna', 'color', o.fill, v => o.fill = v);
      field(box, 'Gradient', 'checkbox', !!o.fill2, (_, on) => o.fill2 = on ? o.fill2 ?? '#e0218a' : undefined);
      field(box, 'Warna 2', 'color', o.fill2 ?? '#e0218a', v => o.fill2 = v);
      field(box, 'Sudut gradient', 'number', o.angle ?? 0, v => o.angle = +v);
    }
    field(box, 'Blur', 'number', o.blur ?? 0, v => o.blur = Math.min(100, Math.max(0, +v)));
    const blend = document.createElement('select'); blend.title = 'Blend mode';
    blend.append(new Option('Blend: normal', ''), ...['multiply', 'screen', 'overlay', 'soft-light', 'hard-light', 'darken', 'lighten', 'color-dodge', 'color-burn', 'difference', 'exclusion', 'hue', 'saturation', 'color', 'luminosity'].map(n => new Option(`Blend: ${n}`, n)));
    blend.value = o.blend ?? '';
    blend.onchange = () => { o.blend = (blend.value || undefined) as Obj['blend']; commit(); };
    box.append(blend);
    if (o.kind === 'image') {
      const toggle = document.createElement('button');
      toggle.textContent = S.warp ? 'Selesai ubah sudut' : 'Ubah sudut bebas';
      toggle.onclick = () => { S.warp = !S.warp; ui(); };
      box.append(toggle);
      if (o.quad) { const reset = document.createElement('button'); reset.textContent = 'Reset sudut'; reset.onclick = () => { o.quad = undefined; commit(); }; box.append(reset); }
      const labels: Record<FilterName, string> = { brightness: 'Kecerahan %', contrast: 'Kontras %', saturate: 'Saturasi %', hue: 'Hue °', grayscale: 'Hitam-putih %', sepia: 'Sepia %', invert: 'Invert %' };
      for (const n of Object.keys(FILTERS) as FilterName[])
        field(box, labels[n], 'number', o.filters?.[n] ?? FILTERS[n], v => (o.filters = { ...o.filters, [n]: Math.max(0, +v) }));
    }
    field(box, 'Opasitas %', 'number', Math.round(o.opacity * 100), v => o.opacity = Math.min(1, Math.max(0, +v / 100)));
  } else box.append('Objek terkunci. Buka kunci di daftar layer.');

  if (!S.sel.length && S.saved.length) {
    box.append('Versi tersimpan:');
    for (const v of S.saved) {
      const b = document.createElement('button'); b.textContent = new Date(v.time).toLocaleString('id-ID');
      b.onclick = () => restore(v.project).catch(fail('Gagal memulihkan versi'));
      box.append(b);
    }
  }

  if (S.sel.length) organize(box);

  $('#layers').replaceChildren(...[...S.doc.objects].reverse().map(o => {
    const li = document.createElement('li'); li.className = S.sel.includes(o.id) ? 'on' : '';
    // Seret untuk mengurutkan (mouse); di HP pakai tombol panah atau menu.
    li.draggable = true;
    li.ondragstart = e => e.dataTransfer!.setData('text/layer', o.id);
    li.ondragover = e => e.preventDefault();
    li.ondrop = e => {
      e.preventDefault();
      const list = S.doc.objects, from = list.findIndex(q => q.id === e.dataTransfer!.getData('text/layer')), to = list.indexOf(o);
      if (from < 0 || from === to) return;
      list.splice(to, 0, ...list.splice(from, 1)); commit();
    };
    const btn = (t: string, title: string, run: () => void) => {
      const b = document.createElement('button'); b.textContent = t; b.title = title; b.onclick = run; li.append(b);
      return b;
    };
    const move = (n: number) => {
      const units = new Map<string, Obj[]>();
      for (const q of S.doc.objects) { const key = q.group ?? q.id; units.set(key, [...units.get(key) ?? [], q]); }
      const list = [...units.values()], i = list.findIndex(u => u.includes(o)), j = i + n;
      if (j < 0 || j >= list.length) return;
      [list[i], list[j]] = [list[j], list[i]]; S.doc.objects = list.flat(); commit();
    };
    btn(o.name, 'Pilih (Shift: tambah)', () => {}).onclick = e => { S.sel = e.shiftKey ? toggle(o.id) : withGroup([o.id]); ui(); };
    btn(o.hidden ? '🚫' : '👁', 'Tampil/sembunyi', () => { o.hidden = !o.hidden; commit(); });
    btn(o.locked ? '🔒' : '🔓', 'Kunci', () => { o.locked = !o.locked; commit(); });
    btn('↑', 'Naikkan', () => move(1)); btn('↓', 'Turunkan', () => move(-1));
    return li;
  }));
  draw();
}
