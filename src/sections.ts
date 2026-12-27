/** Kelompokkan kontrol panel properti ke bagian yang bisa dibuka-tutup. */
const RULES: [string, RegExp][] = [
  ['Posisi & ukuran', /^(X|Y|Lebar \(|Tinggi|Rotasi|Edit titik|Selesai edit|Geser titik)/],
  ['Teks', /^(Teks|Ukuran|Font|Ketebalan|Tebal ekstra|Miring|Jarak huruf|Huruf besar|Text box|Lebar box|Spasi baris|Rata tengah)/],
  ['Gambar', /^(Ubah sudut|Selesai ubah|Reset sudut|Crop|Tanpa masker|Kecerahan|Kontras|Saturasi|Hue|Hitam|Sepia|Invert)/],
  ['Rata & susun', /^(⇤|Flip|Sebar|Group|Ungroup|\d| \d)/],
];
let open: string[] | '*' = ['Posisi & ukuran', 'Teks'];
try { const s = localStorage.getItem('pdt-open'); if (s) open = s === '*' ? '*' : JSON.parse(s); } catch { /* penyimpanan diblokir: pakai bawaan */ }

export function organize(box: HTMLElement) {
  const groups = new Map<string, Node[]>(), top: Node[] = [];
  for (const node of [...box.childNodes]) {
    const el = node instanceof HTMLElement ? node : null, text = node.textContent ?? '';
    if (text.startsWith('Nama')) top.push(node);
    else {
      const name = el?.className === 'letters' ? 'Edit per huruf' : RULES.find(r => r[1].test(text))?.[0] ?? 'Warna & efek';
      groups.set(name, [...groups.get(name) ?? [], node]);
    }
  }
  box.replaceChildren(...top, ...[...groups].map(([name, nodes]) => {
    const d = document.createElement('details'), s = document.createElement('summary');
    d.className = 'section'; s.textContent = name; d.append(s, ...nodes);
    d.open = open === '*' || open.includes(name);
    s.onclick = () => {
      const next = new Set(open === '*' ? [...groups.keys()] : open);
      if (d.open) next.delete(name); else next.add(name);
      open = [...next];
      try { localStorage.setItem('pdt-open', JSON.stringify(open)); } catch { /* tidak bisa disimpan */ }
    };
    return d;
  }));
}
