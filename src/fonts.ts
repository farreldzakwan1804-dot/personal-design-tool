import { S, ctx, say, fail } from './state';
import { measure } from './render';
import { commit } from './edit';
import { loadFont } from './files';
import { uid } from './uid';
import type { Obj } from './model';

/** Font gratis dari Fontsource (koleksi Google Fonts), diunduh saat dipilih. */
const CDN = 'https://cdn.jsdelivr.net/fontsource/fonts';
const LIST: Record<string, string> = {
  'Sans (bersih)': 'Inter|Roboto|Open Sans|Lato|Montserrat|Poppins|Nunito|Raleway|Work Sans|DM Sans|Manrope|Rubik|Karla|Mulish|Quicksand|Josefin Sans|Barlow|Outfit|Plus Jakarta Sans|Figtree|Space Grotesk|Urbanist|Lexend|Sora|Kanit|Exo 2|Cabin|Fira Sans|Ubuntu|PT Sans|Source Sans 3|Noto Sans|Jost|Onest|Albert Sans',
  'Serif (klasik)': 'Playfair Display|Merriweather|Lora|PT Serif|Libre Baskerville|EB Garamond|Cormorant Garamond|Crimson Text|Bitter|Zilla Slab|Arvo|DM Serif Display|Fraunces|Cardo|Spectral|Noto Serif|Source Serif 4|Domine|Vollkorn|Prata|Cinzel|Marcellus|Alegreya|Roboto Slab|Bodoni Moda|Instrument Serif',
  'Judul tebal': 'Bebas Neue|Anton|Oswald|Archivo Black|Alfa Slab One|Abril Fatface|Righteous|Fjalla One|Passion One|Russo One|Titan One|Bungee|Black Ops One|Bowlby One|Staatliches|Teko|League Gothic|Big Shoulders Display|Rowdies|Lilita One|Luckiest Guy|Bangers|Fugaz One|Secular One|Climate Crisis|Dela Gothic One|Ultra|Shrikhand|Monoton|Rubik Mono One',
  'Futuristik': 'Orbitron|Audiowide|Exo|Rajdhani|Chakra Petch|Michroma|Oxanium|Syncopate|Electrolize|Aldrich|Quantico|Saira|Jura|Turret Road|Zen Dots|Wallpoet|Major Mono Display|Share Tech Mono|VT323|Press Start 2P',
  'Tulisan tangan & script': 'Dancing Script|Pacifico|Caveat|Great Vibes|Lobster|Satisfy|Kaushan Script|Sacramento|Allura|Parisienne|Courgette|Yellowtail|Cookie|Damion|Indie Flower|Shadows Into Light|Amatic SC|Permanent Marker|Gloria Hallelujah|Patrick Hand|Kalam|Architects Daughter|Rock Salt|Homemade Apple|Alex Brush|Tangerine|Marck Script|Gochi Hand|Handlee|Mr Dafoe',
  'Unik & dekoratif': 'Creepster|Nosifer|Rubik Glitch|Rubik Wet Paint|Fredoka|Baloo 2|Comfortaa|Chewy|Sniglet|Bubblegum Sans|Boogaloo|Fascinate|Frijole|Butcherman|Eater|Metal Mania|New Rocker|Pirata One|UnifrakturMaguntia|MedievalSharp|Uncial Antiqua|Rye|Sancreek|Ewert|Faster One|Special Elite|Cutive Mono|Silkscreen',
  'Mono (kode)': 'Roboto Mono|Fira Code|JetBrains Mono|Source Code Pro|Space Mono|IBM Plex Mono|Inconsolata|Courier Prime',
};
const slug = (name: string) => name.toLowerCase().replace(/ /g, '-');

async function use(o: Obj, name: string, remote: boolean) {
  if (remote) {
    const known = S.pages.flatMap(d => d.fonts ?? []).find(f => f.name === name);
    let asset = known?.asset;
    if (!asset) {
      say(`Mengunduh ${name}…`);
      const response = await fetch(`${CDN}/${slug(name)}@latest/latin-400-normal.ttf`);
      if (!response.ok) throw new Error(`font tidak tersedia (${response.status})`);
      const blob = await response.blob();
      const src = await new Promise<string>((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result as string); r.onerror = () => no(r.error); r.readAsDataURL(blob); });
      await loadFont(name, src);
      asset = uid(); S.assets[asset] = src;
    }
    if (!S.doc.fonts?.some(f => f.name === name)) (S.doc.fonts ??= []).push({ name, asset });
  }
  o.font = remote ? `"${name}"` : name;
  measure(ctx, o); commit(); say(`Font: ${name}`);
}

const previews = new Set<string>();
export function showFonts(o: Obj) {
  const dialog = document.createElement('dialog');
  dialog.id = 'fonts';
  dialog.innerHTML = '<form method="dialog"><strong>Pilih font</strong><input type="search" placeholder="Cari nama font"><div id="font-list"></div><button>Tutup</button></form>';
  document.body.append(dialog);
  dialog.onclose = () => dialog.remove();
  const search = dialog.querySelector('input')!, box = dialog.querySelector('#font-list')!;
  const button = (name: string, remote: boolean) => {
    const b = document.createElement('button'); b.type = 'button'; b.textContent = name;
    if (remote) {
      // Contoh bentuk: browser baru mengunduhnya saat tombolnya terlihat.
      if (!previews.has(name)) { document.fonts.add(new FontFace(`pv ${name}`, `url(${CDN}/${slug(name)}@latest/latin-400-normal.woff2)`)); previews.add(name); }
      b.style.fontFamily = `"pv ${name}", sans-serif`;
    } else b.style.fontFamily = name;
    b.onclick = () => { use(o, name, remote).then(() => dialog.close(), fail('Gagal memasang font (perlu internet)')); };
    return b;
  };
  const render = () => {
    const q = search.value.trim().toLowerCase();
    const groups: [string, string[], boolean][] = [['Bawaan perangkat (offline)', ['sans-serif', 'serif', 'monospace', 'cursive'], false],
      ...Object.entries(LIST).map(([title, names]): [string, string[], boolean] => [title, names.split('|'), true])];
    box.replaceChildren(...groups.flatMap(([title, names, remote], i) => {
      const found = names.filter(n => n.toLowerCase().includes(q));
      if (!found.length) return [];
      const d = document.createElement('details'), head = document.createElement('summary'), grid = document.createElement('div');
      head.textContent = `${title} (${found.length})`; d.open = !!q || i === 1; d.append(head, grid);
      // Isi dibuat saat kategori dibuka, supaya contoh font tidak diunduh sekaligus.
      const fill = () => { if (d.open && !grid.children.length) grid.append(...found.map(n => button(n, remote))); };
      d.ontoggle = fill; fill();
      return [d];
    }));
    if (!box.children.length) box.textContent = 'Tidak ketemu.';
  };
  search.oninput = render;
  search.onkeydown = e => { if (e.key === 'Enter') e.preventDefault(); };
  render(); dialog.showModal();
}
