import { S, canvas, picked, $ } from './state';
import { copy, paste, remove, flip, group, toFront } from './edit';

/** Menu klik kanan (atau tombol Menu di HP). */
export function showMenu(x: number, y: number) {
  const menu = $('#menu');
  const items: [string, () => void, boolean?][] = [
    ['Duplikat', () => paste(picked())], ['Copy', copy], ['Cut', () => { copy(); remove(); }], ['Paste', () => paste(), !S.clip.length],
    ['Paling depan', () => toFront(true)], ['Paling belakang', () => toFront(false)],
    ['Flip ↔', () => flip('x')], ['Flip ↕', () => flip('y')], ['Group', () => group(true)], ['Ungroup', () => group(false)], ['Hapus', remove],
  ];
  menu.replaceChildren(...items.map(([text, run, off]) => {
    const b = document.createElement('button'); b.textContent = text;
    b.disabled = off ?? (text !== 'Paste' && !S.sel.length);
    b.onclick = () => { menu.hidden = true; run(); };
    return b;
  }));
  menu.hidden = false;
  menu.style.left = `${Math.max(4, Math.min(x, innerWidth - menu.offsetWidth - 4))}px`;
  menu.style.top = `${Math.max(4, Math.min(y, innerHeight - menu.offsetHeight - 4))}px`;
}
canvas.oncontextmenu = e => { e.preventDefault(); showMenu(e.clientX, e.clientY); };
addEventListener('pointerdown', e => { if (!$('#menu').contains(e.target as Node)) $('#menu').hidden = true; });
