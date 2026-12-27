import { addToLibrary } from './library';
import { $, say } from './state';

/** Cari ikon SVG di Iconify (butuh internet) lalu simpan ke Pustaka Elemen. */
const API = 'https://api.iconify.design';
const get = async (url: string) => { const r = await fetch(url); if (!r.ok) throw new Error(`server membalas ${r.status}`); return r; };

export function initSvgSearch() {
  const dialog = $<HTMLDialogElement>('#svg'), query = dialog.querySelector('input')!, grid = $('#svg-grid'), note = $('#svg-note');
  const fail = (e: unknown) => { note.textContent = `Gagal: ${e instanceof Error ? e.message : e}. Cek internet.`; };
  async function search() {
    if (!query.value.trim()) return;
    note.textContent = 'Mencari…'; grid.replaceChildren();
    const data = await (await get(`${API}/search?limit=64&query=${encodeURIComponent(query.value)}`)).json() as
      { icons: string[]; collections: Record<string, { license?: { title?: string } }> };
    grid.replaceChildren(...data.icons.map(id => {
      const [set, name] = id.split(':'), url = `${API}/${set}/${name}.svg?height=512`;
      const b = document.createElement('button'), img = new Image();
      b.type = 'button'; b.title = `${id} · lisensi ${data.collections[set]?.license?.title ?? 'tidak diketahui'}`; img.src = url; img.alt = id; b.append(img);
      b.onclick = () => {
        (async () => {
          const svg = await (await get(url)).text();
          const file = new File([svg], `${name}.svg`, { type: 'image/svg+xml' });
          await addToLibrary(file, `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`);
          note.textContent = `${b.title}: masuk Pustaka Elemen`; say('Ikon masuk Pustaka Elemen');
        })().catch(fail);
      };
      return b;
    }));
    note.textContent = data.icons.length ? 'Klik ikon untuk menyimpannya. Arahkan kursor untuk lihat lisensi.' : 'Tidak ketemu. Coba kata bahasa Inggris.';
  }
  query.onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); search().catch(fail); } };
  $('#svg-go').onclick = () => { search().catch(fail); };
  $('#svg-open').onclick = () => dialog.showModal();
}
