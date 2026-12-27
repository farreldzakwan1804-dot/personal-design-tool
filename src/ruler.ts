import { S, ctx, canvas, UNITS } from './state';

export function drawRuler() {
  const w = canvas.clientWidth, h = canvas.clientHeight, f = UNITS[S.unit], size = 18;
  // Jarak angka "bulat" (1, 2, 5 × 10ⁿ) yang minimal 50px di layar.
  const min = 50 / (S.zoom * f), pow = 10 ** Math.floor(Math.log10(min)), step = [1, 2, 5, 10].find(n => n * pow >= min)! * pow;
  ctx.save(); ctx.setTransform(devicePixelRatio, 0, 0, devicePixelRatio, 0, 0);
  const css = getComputedStyle(document.documentElement);
  ctx.fillStyle = css.getPropertyValue('--panel'); ctx.fillRect(0, 0, w, size); ctx.fillRect(0, 0, size, h);
  ctx.fillStyle = ctx.strokeStyle = css.getPropertyValue('--muted'); ctx.lineWidth = 1; ctx.font = '9px system-ui'; ctx.textBaseline = 'top';
  for (const [pan, length, vertical] of [[S.panX, w, false], [S.panY, h, true]] as const) {
    const px = step * f * S.zoom;
    for (let n = Math.ceil((size - pan) / px); pan + n * px < length; n++) {
      const at = pan + n * px, label = String(Math.round(n * step * 100) / 100);
      ctx.save(); ctx.translate(vertical ? 0 : at, vertical ? at : 0); if (vertical) ctx.rotate(-Math.PI / 2);
      ctx.fillRect(0, vertical ? 12 : 10, 1, 8); ctx.fillText(label, vertical ? -ctx.measureText(label).width - 2 : 2, 1); ctx.restore();
    }
  }
  ctx.restore();
}
