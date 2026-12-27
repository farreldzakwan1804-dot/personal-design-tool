import { uid } from './uid';
import { db } from './io';

export type Kind = 'png' | 'svg' | 'lain';
export interface Item { id: string; name: string; kind: Kind; src: string }

const TABS: [Kind, string][] = [['png', 'PNG'], ['svg', 'SVG'], ['lain', 'JPG/lain']];
let items: Item[] = [], tab: Kind = 'png', onUse: (item: Item) => void = () => {}, onError: (e: unknown) => void = () => {};

const kindOf = (f: File): Kind => f.type === 'image/png' ? 'png' : f.type === 'image/svg+xml' ? 'svg' : 'lain';
const save = (next: Item[]) => db('readwrite', s => s.put(next, 'library')).then(() => { items = next; });

/** Simpan ke pustaka. Gambar yang isinya sama tidak digandakan. */
export async function addToLibrary(file: File, src: string): Promise<Item> {
  const found = items.find(i => i.src === src);
  const item = found ?? { id: uid(), name: file.name, kind: kindOf(file), src };
  if (!found) await save([item, ...items]);
  tab = item.kind; render();
  return item;
}

function render() {
  const tabs = document.querySelector('#lib-tabs')!, grid = document.querySelector('#lib-grid')!;
  tabs.replaceChildren(...TABS.map(([kind, label]) => {
    const b = document.createElement('button');
    b.textContent = `${label} (${items.filter(i => i.kind === kind).length})`;
    b.className = kind === tab ? 'on' : '';
    b.onclick = () => { tab = kind; render(); };
    return b;
  }));
  grid.replaceChildren(...items.filter(i => i.kind === tab).map(item => {
    const cell = document.createElement('div'), use = document.createElement('button'), img = new Image(), del = document.createElement('button');
    img.src = item.src; img.alt = item.name; use.title = `Taruh ${item.name}`; use.append(img);
    use.onclick = () => onUse(item);
    del.textContent = '×'; del.title = 'Hapus dari pustaka'; del.className = 'del';
    // Klik pertama meminta konfirmasi, klik kedua menghapus.
    del.onclick = () => {
      if (del.textContent === '×') { del.textContent = 'Hapus?'; return; }
      save(items.filter(i => i.id !== item.id)).then(render, onError);
    };
    cell.append(use, del);
    return cell;
  }));
  if (!grid.children.length) grid.textContent = 'Belum ada elemen.';
}

export async function initLibrary(use: typeof onUse, error: typeof onError) {
  onUse = use; onError = error;
  items = await db<Item[] | undefined>('readonly', s => s.get('library')) ?? [];
  render();
}
