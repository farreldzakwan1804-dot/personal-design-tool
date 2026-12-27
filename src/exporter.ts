import { drawDoc } from './render';
import { toSVG } from './export';
import { vectorPDF } from './pdf';
import { download } from './io';
import { S, say, fail, $ } from './state';
import type { Doc } from './model';

export function render(d: Doc, scale: number, white: boolean) {
  const c = document.createElement('canvas'); c.width = d.w * scale; c.height = d.h * scale;
  const x = c.getContext('2d')!;
  if (white) { x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); }
  x.scale(scale, scale); drawDoc(x, d, scale);
  return c;
}

async function exportDoc(d: Doc, format: string, name: string, scale: number, quality: number): Promise<string> {
  if (format === 'svg') { download(new Blob([toSVG(d, S.assets)], { type: 'image/svg+xml' }), `${name}.svg`); return ''; }
  if (format === 'pdf') {
    const { blob, skipped } = await vectorPDF(toSVG(d, S.assets), d, S.assets);
    download(blob, `${name}.pdf`);
    const lost = d.objects.some(o => !o.hidden && (o.blur || o.shadow || o.blend));
    return [lost ? 'blur, bayangan, dan blend mode tidak ikut' : '', skipped.length ? `font ${skipped.join(', ')} diganti (hanya TTF)` : ''].filter(Boolean).join('; ');
  }
  const type = `image/${format}`;
  const blob = await new Promise<Blob | null>(ok => render(d, scale, format === 'jpeg').toBlob(ok, type, quality));
  if (!blob) throw new Error('kanvas terlalu besar, turunkan skalanya');
  if (blob.type !== type) throw new Error('browser ini tidak mendukung format tersebut');
  download(blob, `${name}.${format === 'jpeg' ? 'jpg' : format}`);
  return format === 'jpeg' && d.transparent ? 'area transparan diganti putih' : '';
}

export function showExport() {
  const dialog = $<HTMLDialogElement>('#export');
  const value = (n: string) => dialog.querySelector<HTMLInputElement>(`[name=${n}]`)!;
  value('name').value = S.projectName || 'desain';
  dialog.returnValue = '';
  dialog.onclose = () => {
    if (dialog.returnValue !== 'ok') return;
    S.pages[S.page] = S.doc;
    const docs = value('all').checked ? S.pages : [S.doc];
    const name = value('name').value.trim().replace(/[\\/:*?"<>|]/g, '-') || 'desain';
    (async () => {
      say('Mengekspor…');
      const notes = new Set<string>();
      for (const [i, d] of docs.entries())
        notes.add(await exportDoc(d, value('format').value, docs.length > 1 ? `${name}-${i + 1}` : name, +value('scale').value, +value('quality').value / 100));
      notes.delete('');
      say(notes.size ? `Diekspor, tapi ${[...notes].join('; ')}` : 'Diekspor');
    })().catch(fail('Export gagal'));
  };
  dialog.showModal();
}
