export type Kind = 'rect' | 'ellipse' | 'star' | 'polygon' | 'path' | 'text' | 'image';
/** x,y = titik tengah objek; rot dalam derajat. Urutan array = urutan layer. */
/** Nilai netral tiap filter gambar. */
export const FILTERS = { brightness: 100, contrast: 100, saturate: 100, hue: 0, grayscale: 0, sepia: 0, invert: 0 };
export type FilterName = keyof typeof FILTERS;
export interface CharStyle { fill?: string; size?: number; weight?: number; italic?: boolean; boost?: number; dy?: number; rot?: number }
export interface Obj {
  id: string; kind: Kind; name: string; x: number; y: number; w: number; h: number; rot: number;
  fill: string; opacity: number; hidden: boolean; locked: boolean;
  text?: string; size?: number; font?: string; asset?: string;
  points?: number[][]; open?: boolean; crop?: [number, number, number, number]; mask?: 'ellipse' | 'star' | 'rect'; fill2?: string; angle?: number; blur?: number; stroke?: string; strokeW?: number; shadow?: number; radius?: number; sides?: number; filters?: Partial<Record<FilterName, number>>; blend?: GlobalCompositeOperation; weight?: number; boost?: number; chars?: Record<number, CharStyle>; quad?: [number, number][]; dash?: boolean; spacing?: number; upper?: boolean; box?: number; wrapped?: string; flipX?: boolean; flipY?: boolean; group?: string; bold?: boolean; italic?: boolean; align?: 'left' | 'center' | 'right'; line?: number;
}
export interface Doc { w: number; h: number; bg: string; transparent: boolean; objects: Obj[]; guides?: { x: number[]; y: number[] }; fonts?: { name: string; asset: string }[] }
export interface Project { doc: Doc; assets: Record<string, string>; pages?: Doc[]; page?: number; version?: number }
/** Versi struktur file proyek. Naikkan bila strukturnya berubah, lalu tambahkan migrasinya. */
export const SCHEMA = 2;

export const emptyDoc = (w = 1080, h = 1350): Doc => ({ w, h, bg: '#ffffff', transparent: false, objects: [] });

export function parseProject(v: unknown): Project {
  const p = v as Project;
  const d = p?.doc;
  if ((p?.version ?? 1) > SCHEMA) throw new Error('File dibuat dengan versi aplikasi yang lebih baru');
  const num = (n: unknown) => typeof n === 'number' && Number.isFinite(n);
  if (!d || !num(d.w) || !num(d.h) || d.w < 1 || d.h < 1 || d.w > 8192 || d.h > 8192 || !Array.isArray(d.objects) ||
    !d.objects.every(o => o && [o.x, o.y, o.w, o.h, o.rot].every(num)) || typeof p.assets !== 'object' || !p.assets)
    throw new Error('File bukan proyek yang valid');
  if (p.pages && (!Array.isArray(p.pages) || !p.pages[p.page ?? 0])) throw new Error('Daftar artboard rusak');
  p.pages?.forEach(x => parseProject({ doc: x, assets: p.assets }));
  return p;
}

export class History {
  private stack: string[] = []; private at = -1;
  constructor(private limit = 100) {}
  reset(d: Doc) { this.stack = [JSON.stringify(d)]; this.at = 0; }
  push(d: Doc): boolean {
    const s = JSON.stringify(d);
    if (s === this.stack[this.at]) return false;
    this.stack.length = this.at + 1; this.stack.push(s);
    if (this.stack.length > this.limit) this.stack.shift();
    this.at = this.stack.length - 1; return true;
  }
  step(n: -1 | 1): Doc | null {
    const s = this.stack[this.at + n];
    if (s === undefined) return null;
    this.at += n; return JSON.parse(s) as Doc;
  }
}
