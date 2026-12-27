import { Obj } from './model';
import { S } from './state';

/** Empat sudut (resize) lalu satu pegangan rotasi, dalam koordinat lokal. */
export const handles = (o: Obj) => [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => [a * o.w / 2, b * o.h / 2])
  .concat([[0, -o.h / 2 - 28 / S.zoom]]);
/** Posisi lokal pegangan bezier milik titik ke-i. */
export function controls(o: Obj, i: number): number[][] {
  const p = o.points![i];
  return p.length < 6 ? [] : [2, 4].map(j => [(p[0] + p[j]) * o.w, (p[1] + p[j + 1]) * o.h]);
}
export function rotate(x: number, y: number, deg: number): [number, number] {
  const a = deg * Math.PI / 180, c = Math.cos(a), s = Math.sin(a);
  return [x * c - y * s, x * s + y * c];
}
/** Kotak sejajar sumbu yang membungkus objek, termasuk rotasinya. */
export function bounds(o: Obj) {
  const a = o.rot * Math.PI / 180, c = Math.abs(Math.cos(a)), s = Math.abs(Math.sin(a));
  const w = (o.w * c + o.h * s) / 2, h = (o.w * s + o.h * c) / 2;
  return { l: o.x - w, t: o.y - h, r: o.x + w, b: o.y + h };
}
