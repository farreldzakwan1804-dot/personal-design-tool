import type { Doc, Project } from './model';

/** PDF vektor dari SVG. Library dimuat hanya saat dipakai. Mengembalikan juga font yang tidak bisa ditanam. */
export async function vectorPDF(svg: string, d: Doc, assets: Project['assets']) {
  const [{ jsPDF }, { svg2pdf }] = await Promise.all([import('jspdf'), import('svg2pdf.js')]);
  const w = d.w * 72 / 300, h = d.h * 72 / 300, skipped: string[] = [];
  const pdf = new jsPDF({ unit: 'pt', format: [w, h], orientation: w > h ? 'l' : 'p' });
  for (const f of d.fonts ?? []) {
    const data = assets[f.asset].split(',')[1];
    if (!data.startsWith('AAEAA')) { skipped.push(f.name); continue; } // hanya TrueType
    pdf.addFileToVFS(`${f.name}.ttf`, data);
    for (const style of ['normal', 'bold', 'italic', 'bolditalic']) pdf.addFont(`${f.name}.ttf`, f.name, style);
  }
  const el = document.importNode(new DOMParser().parseFromString(svg, 'image/svg+xml').documentElement, true) as unknown as SVGElement;
  el.querySelectorAll('style').forEach(s => s.remove());
  const holder = document.createElement('div');
  holder.style.cssText = 'position:fixed;left:-99999px';
  holder.append(el); document.body.append(holder);
  try { await svg2pdf(el, pdf, { x: 0, y: 0, width: w, height: h }); } finally { holder.remove(); }
  return { blob: pdf.output('blob'), skipped };
}
