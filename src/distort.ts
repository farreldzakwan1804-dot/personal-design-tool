import type { Obj } from './model';
import { drawImagePart } from './render';

type Point = [number, number];
/** Sudut gambar (kiri-atas, kanan-atas, kanan-bawah, kiri-bawah) dalam koordinat lokal. */
export const quadOf = (o: Obj): Point[] => (o.quad ?? [[-.5, -.5], [.5, -.5], [.5, .5], [-.5, .5]]).map(p => [p[0] * o.w, p[1] * o.h]);

/** Pemetaan perspektif dari persegi satuan ke empat titik. */
function project([[x0, y0], [x1, y1], [x2, y2], [x3, y3]]: Point[]) {
  const dx1 = x1 - x2, dx2 = x3 - x2, dy1 = y1 - y2, dy2 = y3 - y2, sx = x0 - x1 + x2 - x3, sy = y0 - y1 + y2 - y3;
  const det = dx1 * dy2 - dx2 * dy1 || 1, g = (sx * dy2 - dx2 * sy) / det, h = (dx1 * sy - sx * dy1) / det;
  return (u: number, v: number): Point => {
    const k = g * u + h * v + 1;
    return [((x1 - x0 + g * x1) * u + (x3 - x0 + h * x3) * v + x0) / k, ((y1 - y0 + g * y1) * u + (y3 - y0 + h * y3) * v + y0) / k];
  };
}

/** Gambar yang sudah dibentuk ulang, beserta letaknya relatif ke tengah objek. */
export function distorted(o: Obj, image: HTMLImageElement, blur: string, scale: number) {
  const source = document.createElement('canvas');
  source.width = Math.max(1, o.w * scale); source.height = Math.max(1, o.h * scale);
  const s = source.getContext('2d')!;
  s.scale(scale, scale); s.translate(o.w / 2, o.h / 2); drawImagePart(s, o, image, blur);
  const quad = quadOf(o), xs = quad.map(p => p[0]), ys = quad.map(p => p[1]);
  const x = Math.min(...xs), y = Math.min(...ys), w = Math.max(1, Math.max(...xs) - x), h = Math.max(1, Math.max(...ys) - y);
  const canvas = document.createElement('canvas'); canvas.width = w * scale; canvas.height = h * scale;
  const ctx = canvas.getContext('2d')!, map = project(quad), N = 16, sw = source.width, sh = source.height;
  // Perspektif didekati dengan banyak segitiga kecil, masing-masing transformasi affine.
  const triangle = (uv: Point[]) => {
    const [a, b, c] = uv.map(([u, v]) => { const [px, py] = map(u, v); return [(px - x) * scale, (py - y) * scale]; });
    const [p, q, r] = uv.map(([u, v]) => [u * sw, v * sh]);
    const det = (q[0] - p[0]) * (r[1] - p[1]) - (r[0] - p[0]) * (q[1] - p[1]);
    const m = [0, 1].map(i => {
      const m1 = ((b[i] - a[i]) * (r[1] - p[1]) - (c[i] - a[i]) * (q[1] - p[1])) / det;
      const m2 = ((c[i] - a[i]) * (q[0] - p[0]) - (b[i] - a[i]) * (r[0] - p[0])) / det;
      return [m1, m2, a[i] - m1 * p[0] - m2 * p[1]];
    });
    const cx = (a[0] + b[0] + c[0]) / 3, cy = (a[1] + b[1] + c[1]) / 3;
    ctx.save(); ctx.beginPath();
    for (const [px, py] of [a, b, c]) { const d = Math.hypot(px - cx, py - cy) || 1; ctx.lineTo(px + 1.8 * (px - cx) / d, py + 1.8 * (py - cy) / d); }
    ctx.clip(); ctx.setTransform(m[0][0], m[1][0], m[0][1], m[1][1], m[0][2], m[1][2]); ctx.drawImage(source, 0, 0); ctx.restore();
  };
  // Lintasan kedua di belakang menutup celah tipis antar segitiga.
  for (const mode of ["source-over", "destination-over"] as const) for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) {
    ctx.globalCompositeOperation = mode;
    const u = i / N, v = j / N, U = (i + 1) / N, V = (j + 1) / N;
    triangle([[u, v], [U, v], [U, V]]); triangle([[u, v], [U, V], [u, V]]);
  }
  return { canvas, x, y, w, h };
}
