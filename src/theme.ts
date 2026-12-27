import { $ } from './state';
import { draw } from './view';

const P: Record<string, string> = {
  folder: 'M3 6h6l2 2h10v11H3z', plus: 'M12 5v14M5 12h14', eye: 'M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12zM12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6z',
  off: 'M3 3l18 18M6 7c-3 2-4 5-4 5s4 7 10 7c2 0 3-.5 4-1M10 5h2c6 0 10 7 10 7l-2 3', frame: 'M7 3v18M17 3v18M3 7h18M3 17h18',
  menu: 'M4 7h16M4 12h16M4 17h16', undo: 'M9 14L4 9l5-5M4 9h10a6 6 0 0 1 0 12h-3', redo: 'M15 14l5-5-5-5M20 9H10a6 6 0 0 0 0 12h3', export: 'M12 16V4m-5 5l5-5 5 5M4 20h16',
  text: 'M5 6V4h14v2M12 4v16M9 20h6', image: 'M4 5h16v14H4zM4 17l5-5 4 4 3-3 4 4M15 9h.01', rect: 'M5 5h14v14H5z', ellipse: 'M12 4a8 8 0 1 0 0 16 8 8 0 0 0 0-16z',
  line: 'M4 20L20 4', arrow: 'M4 12h16m-6-6l6 6-6 6', star: 'M12 3l3 6 6 1-4.500 4.500 1 6.500-5.500-3-5.500 3 1-6.500L3 10l6-1z', polygon: 'M12 3l8 5v8l-8 5-8-5V8z',
  pen: 'M12 19l7-7-7-9-7 9zM12 3v9M12 12v.01M8 21h8', free: 'M3 17c4-8 6-9 7-6s-2 8 2 7 4-9 9-9', font: 'M4 19L10 5l6 14M6 15h8M19 11v8',
  lock: 'M6 11h12v10H6zM8 11V8a4 4 0 0 1 8 0v3', unlock: 'M6 11h12v10H6zM8 11V8a4 4 0 0 1 8-1', up: 'M12 19V5m-6 6l6-6 6 6', down: 'M12 5v14m-6-6l6 6 6-6',
  left: 'M4 3v18M8 8h12M8 16h7', center: 'M12 3v18M5 8h14M8 16h8', right: 'M20 3v18M4 8h12M9 16h7', top: 'M3 4h18M8 8v12M16 8v7', middle: 'M3 12h18M8 5v14M16 8v8', bottom: 'M3 20h18M8 4v12M16 9v7',
  sun: 'M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM12 2v2M12 20v2M2 12h2M20 12h2M5 5l1.500 1.500M17.500 17.500L19 19M19 5l-1.500 1.500M6.500 17.500L5 19', moon: 'M20 14A8 8 0 0 1 10 4a8 8 0 1 0 10 10z',
};
const icon = (name: string) => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${P[name]}"/></svg>`;
/** Tombol yang isinya hanya simbol, diganti ikon. */
const GLYPH: Record<string, string> = { '👁': 'eye', '🚫': 'off', '🔒': 'lock', '🔓': 'unlock', '↑': 'up', '↓': 'down', '⇤': 'left', '↔': 'center', '⇥': 'right', '⤒': 'top', '↕': 'middle', '⤓': 'bottom' };
const MENU: Record<string, string> = { Proyek: 'folder', Tambah: 'plus', Tampilan: 'eye', Artboard: 'frame' };

function decorate() {
  for (const el of document.querySelectorAll<HTMLElement>('header [data-a], header summary, #layers button, #props button')) {
    if (el.querySelector('svg')) continue;
    const text = el.textContent ?? '', only = GLYPH[text];
    if (only) { el.setAttribute('aria-label', el.title); el.innerHTML = icon(only); continue; }
    const name = el.dataset.a && P[el.dataset.a] ? el.dataset.a : el.tagName === 'SUMMARY' ? MENU[text] : '';
    if (name) el.insertAdjacentHTML('afterbegin', icon(name));
  }
}

/** Tema hanya mengubah antarmuka; isi dokumen digambar dengan warnanya sendiri. */
function apply(dark: boolean) {
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
  $('#theme').innerHTML = icon(dark ? 'sun' : 'moon');
  $('#theme').title = dark ? 'Mode terang' : 'Mode gelap';
  draw();
}
export function initTheme() {
  let saved: string | null = null;
  try { saved = localStorage.getItem('pdt-theme'); } catch { /* ikut pengaturan sistem */ }
  apply(saved ? saved === 'dark' : matchMedia('(prefers-color-scheme: dark)').matches);
  $('#theme').onclick = () => {
    const dark = document.documentElement.dataset.theme !== 'dark';
    try { localStorage.setItem('pdt-theme', dark ? 'dark' : 'light'); } catch { /* tidak tersimpan */ }
    apply(dark);
  };
  decorate();
  new MutationObserver(decorate).observe(document.body, { childList: true, subtree: true });
}
