import { mix, rgba, type RGB } from './math';

const WHITE: RGB = [255, 255, 255];

/**
 * Pre-rendered radial glow. Drawing these with `lighter` compositing is far
 * cheaper than shadowBlur and is what gives every light its soft bloom.
 */
export function makeSprite(color: RGB, hard = false, size = 64): HTMLCanvasElement {
  const cv = document.createElement('canvas');
  cv.width = cv.height = size;
  const g = cv.getContext('2d')!;
  const r = size / 2;
  const grd = g.createRadialGradient(r, r, 0, r, r, r);
  const core = mix(color, WHITE, 0.65);
  if (hard) {
    grd.addColorStop(0, rgba(core, 1));
    grd.addColorStop(0.18, rgba(color, 0.9));
    grd.addColorStop(0.42, rgba(color, 0.22));
    grd.addColorStop(1, rgba(color, 0));
  } else {
    grd.addColorStop(0, rgba(core, 1));
    grd.addColorStop(0.1, rgba(color, 0.75));
    grd.addColorStop(0.32, rgba(color, 0.24));
    grd.addColorStop(0.65, rgba(color, 0.06));
    grd.addColorStop(1, rgba(color, 0));
  }
  g.fillStyle = grd;
  g.fillRect(0, 0, size, size);
  return cv;
}
