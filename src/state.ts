import { emptyDoc, History, type Doc, type Obj, type Project } from "./model";
import type { Version } from "./io";

/** Seluruh keadaan editor yang bisa berubah. */
export const S = (() => {
  const doc: Doc = emptyDoc(), history = new History();
  return {
    doc, history, pages: [doc], histories: [history], page: 0,
    assets: {} as Project['assets'], sel: [] as string[], clip: [] as Obj[], saved: [] as Version[],
    warp: false, ruler: false, zoom: 1, panX: 0, panY: 0, space: false, grid: false, pointsMode: false, unit: 'px' as 'px' | 'mm' | 'cm',
    pen: null as number[][] | null, marquee: null as Box | null, guides: {} as { x?: number; y?: number },
    drag: null as ((e: PointerEvent) => void) | null, timer: 0, frame: 0,
    projectId: '', projectName: '', dirty: false, writing: Promise.resolve() as Promise<unknown>,
  };
})();

export const $ = <T extends HTMLElement>(s: string) => document.querySelector(s) as T;
export const canvas = $<HTMLCanvasElement>('#view'), ctx = canvas.getContext('2d')!;
export const file = $<HTMLInputElement>('#file'), status = $('#status');
export const UNITS = { px: 1, mm: 300 / 25.4, cm: 300 / 2.54 };
export type Box = { l: number; t: number; r: number; b: number };
export const GRID = 50;
export const PRESETS = [['Instagram post', 1080, 1080], ['Instagram potret', 1080, 1350], ['Story / Reels', 1080, 1920],
  ['Thumbnail YouTube', 1280, 720], ['Poster A4 300dpi', 2480, 3508], ['Poster A3 300dpi', 3508, 4961]] as const;
export const picked = () => S.doc.objects.filter(o => S.sel.includes(o.id));
export const current = () => S.sel.length === 1 ? picked()[0] : undefined;
export const editable = () => picked().filter(o => !o.locked && !o.hidden);
export const say = (m: string) => { status.textContent = m; };
export const fail = (what: string) => (e: unknown) => say(`${what}: ${e instanceof Error ? e.message : String(e)}`);

/** Radius pegangan; lebih besar untuk jari. */
export const HIT = matchMedia('(pointer:coarse)').matches ? 22 : 10;
