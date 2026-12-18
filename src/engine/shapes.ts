type Ctx = CanvasRenderingContext2D;

/** Heart centred roughly on the origin; `s` is about half its width. */
export function heartPath(c: Ctx, s: number) {
  c.beginPath();
  c.moveTo(0, s * 0.9);
  c.bezierCurveTo(-s * 1.55, -s * 0.1, -s * 0.85, -s * 1.3, 0, -s * 0.45);
  c.bezierCurveTo(s * 0.85, -s * 1.3, s * 1.55, -s * 0.1, 0, s * 0.9);
  c.closePath();
}

/** Petal growing from the origin towards -y, with a soft notch at the tip. */
export function petalPath(c: Ctx, len: number, wid: number) {
  c.beginPath();
  c.moveTo(0, 0);
  c.bezierCurveTo(-wid * 0.9, -len * 0.18, -wid * 1.08, -len * 0.74, -wid * 0.22, -len * 0.98);
  c.quadraticCurveTo(0, -len * 0.9, wid * 0.22, -len * 0.98);
  c.bezierCurveTo(wid * 1.08, -len * 0.74, wid * 0.9, -len * 0.18, 0, 0);
  c.closePath();
}

/** Asymmetric leaf growing from the origin towards -y. */
export function leafPath(c: Ctx, len: number, wid: number) {
  c.beginPath();
  c.moveTo(0, 0);
  c.bezierCurveTo(wid * 1.15, -len * 0.18, wid * 0.85, -len * 0.74, 0, -len);
  c.bezierCurveTo(-wid * 0.55, -len * 0.7, -wid * 0.95, -len * 0.22, 0, 0);
  c.closePath();
}
