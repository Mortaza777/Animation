import {
  TAU,
  bump,
  clamp,
  easeInCubic,
  easeInOutCubic,
  easeInOutSine,
  easeOutBack,
  easeOutCubic,
  lerp,
  mix,
  prog,
  rand,
  rgba,
  type RGB,
} from './math';
import { makeSprite } from './sprites';
import { heartPath, leafPath, petalPath } from './shapes';
import { FINAL, LANGS, buildLabel, loadFonts, type LabelData } from './text';

/* ───────────────────────── timeline (seconds) ───────────────────────── */

const POINT_IN: [number, number] = [0.3, 2.0];
const DRIFT: [number, number] = [1.6, 5.4];
const ABSORB: [number, number] = [4.8, 6.6];
const SEED: [number, number] = [6.6, 8.0];
const STEM: [number, number] = [7.8, 12.0];
const ROOTS: [number, number] = [7.8, 10.8];
const BUD: [number, number] = [10.8, 12.8];
const BLOOM: [number, number] = [12.2, 16.8];
const HEART: [number, number] = [15.8, 17.8];
const WARM: [number, number] = [6.5, 16.5];

const LANG_START = 18.6;
const LANG_DUR = 2.3;
const LANG_END = LANG_START + LANG_DUR * LANGS.length;
const FINAL_START = LANG_END + 2.6;
const DISSOLVE_START = FINAL_START + 32;
const CYCLE = DISSOLVE_START + 6;
const FINAL_IDX = LANGS.length;

/* ───────────────────────────── palette ───────────────────────────── */

const C = {
  white: [255, 246, 236] as RGB,
  cool: [170, 192, 255] as RGB,
  gold: [255, 198, 128] as RGB,
  rose: [255, 128, 164] as RGB,
  red: [255, 62, 98] as RGB,
  blush: [255, 188, 208] as RGB,
  green: [150, 255, 190] as RGB,
  fogCool: [60, 72, 160] as RGB,
  fogWarm: [190, 60, 100] as RGB,
};
type SpriteName = keyof typeof C;

const PETAL_COLORS: RGB[] = [
  [255, 176, 196],
  [238, 120, 152],
  [255, 212, 222],
];

const LAYERS = [
  { n: 8, len: 1.0, wid: 0.5, off: 0, budSpread: 0.9, budLen: 0.62, o: [0, 0.72], base: [105, 16, 48] as RGB, tip: [236, 128, 158] as RGB },
  { n: 8, len: 0.8, wid: 0.46, off: Math.PI / 8, budSpread: 0.7, budLen: 0.7, o: [0.12, 0.84], base: [135, 22, 58] as RGB, tip: [248, 158, 180] as RGB },
  { n: 6, len: 0.58, wid: 0.44, off: 0.35, budSpread: 0.5, budLen: 0.8, o: [0.26, 0.95], base: [165, 32, 68] as RGB, tip: [255, 186, 202] as RGB },
  { n: 5, len: 0.38, wid: 0.46, off: 0.9, budSpread: 0.35, budLen: 0.9, o: [0.42, 1], base: [192, 52, 84] as RGB, tip: [255, 212, 220] as RGB },
];

const LEAVES = [
  { u: 0.34, side: -1, len: 0.95, t0: 9.2, t1: 11.6 },
  { u: 0.56, side: 1, len: 0.8, t0: 10.0, t1: 12.3 },
  { u: 0.77, side: -1, len: 0.5, t0: 10.8, t1: 12.8 },
];

/* ───────────────────────────── entities ───────────────────────────── */

interface Dust { x: number; y: number; vx: number; vy: number; bx: number; by: number; s: number; z: number; ph: number; tw: number; warm: number }
interface Gatherer { a0: number; r0: number; appear: number; start: number; dur: number; spin: number; s: number; ph: number; tw: number }
interface TextP { x: number; y: number; vx: number; vy: number; delay: number; k: number; d: number; size: number; ph: number; col: number; li: number }
interface FPetal { x: number; y: number; vx: number; vy: number; rot: number; vr: number; flip: number; vf: number; s: number; age: number; max: number; z: number; col: RGB; ph: number }
interface Spark { x: number; y: number; vx: number; vy: number; age: number; max: number; s: number; spr: HTMLCanvasElement }
interface Root { dx: number; dy: number; cx: number; cy: number }
interface Fog { x: number; y: number; r: number; sp: number; ph: number }

export class ApologyEngine {
  private readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D;
  private W = 0;
  private H = 0;
  private dpr = 1;
  private readonly mobile: boolean;

  // layout
  private R = 0;
  private fx = 0;
  private fy = 0;
  private gy = 0;
  private fontPx = 40;
  private textY = 0;

  // time
  private t = 0;
  private clock = 0;
  private last = 0;
  private raf = 0;

  // caches
  private readonly soft = {} as Record<SpriteName, HTMLCanvasElement>;
  private readonly hard: HTMLCanvasElement[];
  private readonly hardRed: HTMLCanvasElement;
  private readonly bgCool = document.createElement('canvas');
  private readonly bgWarm = document.createElement('canvas');
  private readonly vignette = document.createElement('canvas');
  private labels: LabelData[] = [];

  // entities
  private dust: Dust[] = [];
  private gatherers: Gatherer[] = [];
  private readonly tps: TextP[] = [];
  private petals: FPetal[] = [];
  private sparks: Spark[] = [];
  private trail: number[] = [];
  private readonly roots: Root[] = [];
  private readonly fog: Fog[] = [];

  // per-frame state
  private warmth = 0;
  private fade = 1;
  private stemP = 0;
  private budP = 0;
  private bloomP = 0;
  private heartP = 0;
  private sway = 0;
  private swayP = 0;
  private heartKick = 0;
  private bloomKick = 0;
  private heartHover = 0;
  private dustA = 0;
  private petalTimer = 0;
  private sx0 = 0; private sy0 = 0; private sx1 = 0; private sy1 = 0;
  private sx2 = 0; private sy2 = 0; private sx3 = 0; private sy3 = 0;
  private hx = 0;
  private hy = 0;
  private px = 0;
  private py = 0;

  private readonly ptr = { x: -9999, y: -9999, active: false };
  private ptrK = 0;
  private resizeTimer = 0;

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d', { alpha: false })!;
    this.mobile = window.matchMedia('(pointer: coarse)').matches || Math.min(window.innerWidth, window.innerHeight) < 600;

    for (const k of Object.keys(C) as SpriteName[]) this.soft[k] = makeSprite(C[k]);
    this.hard = [makeSprite(C.white, true), makeSprite(C.gold, true), makeSprite(C.rose, true)];
    this.hardRed = makeSprite(C.red, true);

    const n = this.mobile ? 800 : 1300;
    for (let i = 0; i < n; i++) {
      const r = Math.random();
      this.tps.push({
        x: 0, y: 0, vx: 0, vy: 0,
        delay: rand(0, 0.45),
        k: rand(45, 80),
        d: rand(8.5, 11.5),
        size: rand(1.5, 3.0),
        ph: rand(0, TAU),
        col: r < 0.45 ? 0 : r < 0.75 ? 1 : 2,
        li: -1,
      });
    }
    for (let i = 0; i < 5; i++) {
      const a = rand(0.4, 2.7);
      const len = rand(0.25, 0.6);
      this.roots.push({ dx: Math.cos(a) * len, dy: Math.sin(a) * len, cx: rand(-0.15, 0.15), cy: rand(0.05, 0.2) });
    }
    for (let i = 0; i < 5; i++) this.fog.push({ x: rand(0, 1), y: rand(0, 1), r: rand(0.35, 0.6), sp: rand(0.02, 0.05), ph: rand(0, TAU) });

    this.layout();
    this.resetCycle();
    // `?t=30` starts the story 30 seconds in (handy for previewing a moment)
    const skip = Number(new URLSearchParams(window.location.search).get('t'));
    if (skip > 0 && skip < CYCLE) this.t = skip;
    for (const p of this.tps) {
      p.x = this.fx;
      p.y = this.fy;
    }
    if (import.meta.env.DEV) (window as unknown as { __apology: ApologyEngine }).__apology = this;

    window.addEventListener('resize', this.onResize);
    canvas.addEventListener('pointermove', this.onMove);
    canvas.addEventListener('pointerdown', this.onDown);
    canvas.addEventListener('pointerup', this.onUp);
    canvas.addEventListener('pointercancel', this.onUp);
    canvas.addEventListener('pointerleave', this.onLeave);

    loadFonts().then(() => this.raf && this.buildLabels());

    this.last = performance.now();
    this.raf = requestAnimationFrame(this.frame);
  }

  destroy() {
    cancelAnimationFrame(this.raf);
    this.raf = 0;
    clearTimeout(this.resizeTimer);
    window.removeEventListener('resize', this.onResize);
    this.canvas.removeEventListener('pointermove', this.onMove);
    this.canvas.removeEventListener('pointerdown', this.onDown);
    this.canvas.removeEventListener('pointerup', this.onUp);
    this.canvas.removeEventListener('pointercancel', this.onUp);
    this.canvas.removeEventListener('pointerleave', this.onLeave);
  }

  /* ───────────────────────────── setup ───────────────────────────── */

  private onResize = () => {
    clearTimeout(this.resizeTimer);
    this.resizeTimer = window.setTimeout(this.layout, 120);
  };

  private layout = () => {
    const W = window.innerWidth;
    const H = window.innerHeight;
    this.W = W;
    this.H = H;
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.canvas.width = Math.round(W * this.dpr);
    this.canvas.height = Math.round(H * this.dpr);

    this.R = Math.min(W * 0.2, H * 0.13);
    this.fx = W / 2;
    this.fy = H * 0.5;
    this.gy = Math.min(H * 0.88, this.fy + this.R * 3.3);
    this.fontPx = clamp(Math.min(W * 0.105, H * 0.09), 24, 80);
    this.textY = Math.min(H * 0.18 + this.fontPx * 0.5, this.fy - this.R * 1.3 - this.fontPx * 0.8);

    this.paintBackgrounds();
    if (!this.dust.length) this.initDust();
    this.buildLabels();
  };

  private paintBackgrounds() {
    const w = this.canvas.width;
    const h = this.canvas.height;
    const cx = w / 2;
    const cy = this.fy * this.dpr;
    const rad = Math.hypot(w, h) * 0.62;
    const paint = (cv: HTMLCanvasElement, stops: [number, string][]) => {
      cv.width = w;
      cv.height = h;
      const g = cv.getContext('2d')!;
      const grd = g.createRadialGradient(cx, cy, 0, cx, cy, rad);
      for (const [o, col] of stops) grd.addColorStop(o, col);
      g.fillStyle = grd;
      g.fillRect(0, 0, w, h);
    };
    paint(this.bgCool, [[0, '#111632'], [0.45, '#070918'], [1, '#020207']]);
    paint(this.bgWarm, [[0, '#3c1527'], [0.42, '#1a0a17'], [1, '#050207']]);
    paint(this.vignette, [[0, 'rgba(0,0,0,0)'], [0.55, 'rgba(0,0,0,0)'], [1, 'rgba(0,0,0,0.62)']]);
  }

  private initDust() {
    const n = this.mobile ? 60 : 110;
    for (let i = 0; i < n; i++) {
      const z = rand(0.4, 1.6);
      const bx = rand(-4, 4);
      const by = -rand(3, 12) * z;
      this.dust.push({ x: rand(0, this.W), y: rand(0, this.H), vx: bx, vy: by, bx, by, s: rand(0.6, 1.6), z, ph: rand(0, TAU), tw: rand(0.6, 2), warm: rand(0.1, 0.9) });
    }
  }

  private buildLabels() {
    const maxW = this.W * 0.86;
    const n = this.tps.length;
    const labels = LANGS.map((d) => buildLabel(d, this.fontPx, maxW, n, this.dpr));
    labels.push(buildLabel(FINAL, this.fontPx * 0.78, maxW, n, this.dpr, true));
    this.labels = labels;
  }

  private resetCycle() {
    this.t = 0;
    this.trail = [];
    this.gatherers = [];
    const n = this.mobile ? 100 : 160;
    const span = Math.min(this.W, this.H);
    for (let i = 0; i < n; i++) {
      this.gatherers.push({
        a0: rand(0, TAU),
        r0: rand(this.R * 1.1, span * 0.48),
        appear: rand(2.6, 4.6),
        start: rand(ABSORB[0] - 0.4, ABSORB[1] - 1.6),
        dur: rand(1.0, 1.6),
        spin: rand(1.6, 3.2),
        s: rand(0.6, 1.4),
        ph: rand(0, TAU),
        tw: rand(1.5, 4),
      });
    }
    for (const p of this.tps) p.li = -1;
  }

  /* ──────────────────────────── input ──────────────────────────── */

  private onMove = (e: PointerEvent) => {
    this.ptr.x = e.clientX;
    this.ptr.y = e.clientY;
    this.ptr.active = true;
  };

  private onDown = (e: PointerEvent) => {
    this.onMove(e);
    this.burst(e.clientX, e.clientY);
  };

  private onUp = (e: PointerEvent) => {
    if (e.pointerType !== 'mouse') this.ptr.active = false;
  };

  private onLeave = () => {
    this.ptr.active = false;
  };

  private burst(x: number, y: number) {
    const near = this.budP > 0.6 && Math.hypot(x - this.hx, y - this.hy) < this.R * 1.5;
    const m = this.mobile ? 0.7 : 1;
    const bx = near ? this.hx : x;
    const by = near ? this.hy : y;

    const ns = Math.round((near ? 70 : 34) * m);
    const sprs = [this.soft.gold, this.soft.rose, this.soft.white, this.soft.blush];
    for (let i = 0; i < ns; i++) {
      const a = rand(0, TAU);
      const sp = rand(30, near ? 340 : 220);
      this.sparks.push({ x: bx, y: by, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, age: 0, max: rand(0.8, 1.9), s: rand(5, 14), spr: sprs[(Math.random() * sprs.length) | 0] });
    }
    if (this.bloomP > 0.4) {
      const np = Math.round((near ? 22 : 9) * m);
      for (let i = 0; i < np; i++) {
        const a = rand(0, TAU);
        const sp = rand(50, near ? 220 : 150);
        this.spawnPetal(bx, by, Math.cos(a) * sp, Math.sin(a) * sp, rand(3, 5.5));
      }
    }
    if (near) {
      this.heartKick = 1;
      this.bloomKick = 1;
    }
    if (this.sparks.length > 600) this.sparks.splice(0, this.sparks.length - 600);

    // Push everything nearby outward; springs bring the words back.
    const push = (o: { x: number; y: number; vx: number; vy: number }, rad: number, f: number) => {
      const dx = o.x - x;
      const dy = o.y - y;
      const d = Math.hypot(dx, dy);
      if (d < rad && d > 0.1) {
        const k = (1 - d / rad) * f;
        o.vx += (dx / d) * k;
        o.vy += (dy / d) * k;
      }
    };
    for (const p of this.tps) push(p, 170, 420);
    for (const d of this.dust) push(d, 200, 160);
    for (const p of this.petals) push(p, 200, 160);
  }

  private spawnPetal(x: number, y: number, vx: number, vy: number, max: number) {
    if (this.petals.length > 130) return;
    this.petals.push({
      x, y, vx, vy,
      rot: rand(0, TAU), vr: rand(-1.6, 1.6),
      flip: rand(0, TAU), vf: rand(1, 3),
      s: this.R * rand(0.11, 0.18),
      age: 0, max,
      z: rand(0.6, 1.5),
      col: PETAL_COLORS[(Math.random() * PETAL_COLORS.length) | 0],
      ph: rand(0, TAU),
    });
  }

  /* ──────────────────────────── loop ──────────────────────────── */

  private frame = (now: number) => {
    const dt = Math.min(0.05, (now - this.last) / 1000);
    this.last = now;
    this.t += dt;
    this.clock += dt;
    if (this.t > CYCLE) this.resetCycle();
    this.update(dt);
    this.draw();
    this.raf = requestAnimationFrame(this.frame);
  };

  private labelAt(tt: number): number {
    if (tt < LANG_START) return -1;
    if (tt < LANG_END) return Math.floor((tt - LANG_START) / LANG_DUR);
    if (tt < FINAL_START) return -1;
    if (tt < DISSOLVE_START) return FINAL_IDX;
    return -2;
  }

  private stemPt(u: number): [number, number] {
    const m = 1 - u;
    const a = m * m * m;
    const b = 3 * m * m * u;
    const c = 3 * m * u * u;
    const d = u * u * u;
    return [a * this.sx0 + b * this.sx1 + c * this.sx2 + d * this.sx3, a * this.sy0 + b * this.sy1 + c * this.sy2 + d * this.sy3];
  }

  private stemAngle(u: number): number {
    const m = 1 - u;
    const dx = 3 * m * m * (this.sx1 - this.sx0) + 6 * m * u * (this.sx2 - this.sx1) + 3 * u * u * (this.sx3 - this.sx2);
    const dy = 3 * m * m * (this.sy1 - this.sy0) + 6 * m * u * (this.sy2 - this.sy1) + 3 * u * u * (this.sy3 - this.sy2);
    return Math.atan2(dy, dx);
  }

  /** Lub-dub heartbeat, roughly 40 bpm. */
  private beat(): number {
    const f = this.clock % 1.5;
    return 0.07 * bump(f, 0.12, 0.055) + 0.045 * bump(f, 0.34, 0.065);
  }

  private update(dt: number) {
    const t = this.t;
    const R = this.R;

    this.fade = 1 - easeInOutSine(prog(t, DISSOLVE_START, DISSOLVE_START + 4.5));
    this.warmth = easeInOutSine(prog(t, WARM[0], WARM[1])) * this.fade;
    this.stemP = easeInOutCubic(prog(t, STEM[0], STEM[1]));
    this.budP = easeOutCubic(prog(t, BUD[0], BUD[1]));
    this.bloomP = prog(t, BLOOM[0], BLOOM[1]);
    this.heartP = prog(t, HEART[0], HEART[1]);

    // pointer influence and flower sway
    this.ptrK += ((this.ptr.active ? 1 : 0) - this.ptrK) * Math.min(1, dt * 3);
    const targetSway = this.ptrK * clamp((this.ptr.x - this.fx) / (this.W * 0.5), -1, 1) * R * 0.22;
    this.swayP += (targetSway - this.swayP) * Math.min(1, dt * 1.5);
    this.sway = Math.sin(this.clock * 0.55) * R * 0.05 + Math.sin(this.clock * 0.23 + 1) * R * 0.03 + this.swayP;
    this.heartKick *= Math.exp(-dt * 3);
    this.bloomKick *= Math.exp(-dt * 2.5);

    const L = this.gy - this.fy;
    this.sx0 = this.fx; this.sy0 = this.gy;
    this.sx1 = this.fx + R * 0.5; this.sy1 = this.gy - L * 0.33;
    this.sx2 = this.fx - R * 0.4 + this.sway * 0.5; this.sy2 = this.gy - L * 0.7;
    this.sx3 = this.fx + this.sway; this.sy3 = this.fy;
    [this.hx, this.hy] = this.stemPt(this.stemP);

    const hd = Math.hypot(this.ptr.x - this.hx, this.ptr.y - this.hy);
    const hov = this.ptrK * clamp(1 - hd / (R * 0.8)) * (this.heartP > 0.5 ? 1 : 0);
    this.heartHover += (hov - this.heartHover) * Math.min(1, dt * 4);

    this.updatePoint();
    this.updateDust(dt);
    this.updateText(dt);
    this.updatePetals(dt);
    this.updateSparks(dt);
  }

  private updatePoint() {
    const t = this.t;
    const cx = this.W / 2;
    const cy = this.H / 2;
    const gx = this.fx;
    const gy = this.gy - this.R * 0.06;
    const s = easeInOutSine(prog(t, DRIFT[0], DRIFT[1]));
    const env = Math.sin(s * Math.PI);
    const amp = Math.min(this.W, this.H) * 0.17;
    this.px = lerp(cx, gx, s) + Math.sin(s * TAU) * amp * 1.1 * env + Math.sin(this.clock * 1.1) * 1.5;
    this.py = lerp(cy, gy, s) - Math.sin(s * Math.PI * 3) * amp * 0.35 * env + Math.cos(this.clock * 1.6) * 1.5;

    if (t > DRIFT[0] && t < DRIFT[1] + 0.2) {
      this.trail.push(this.px, this.py);
      if (this.trail.length > 160) this.trail.splice(0, 2);
    } else if (this.trail.length) {
      this.trail.splice(0, 4);
    }
  }

  private updateDust(dt: number) {
    const target = clamp(prog(this.t, 2.5, 6) * 0.55 + this.warmth * 0.45) * (0.4 + 0.6 * this.fade);
    this.dustA += (target - this.dustA) * Math.min(1, dt * 0.6);
    const { W, H } = this;
    for (const d of this.dust) {
      d.vx += (d.bx - d.vx) * dt * 0.6;
      d.vy += (d.by - d.vy) * dt * 0.6;
      if (this.ptrK > 0.02) {
        const dx = d.x - this.ptr.x;
        const dy = d.y - this.ptr.y;
        const d2 = dx * dx + dy * dy;
        if (d2 < 19600 && d2 > 1) {
          const dd = Math.sqrt(d2);
          const f = (1 - dd / 140) * 260 * dt * this.ptrK;
          d.vx += (dx / dd) * f - (dy / dd) * f * 0.6;
          d.vy += (dy / dd) * f + (dx / dd) * f * 0.6;
        }
      }
      d.x += d.vx * dt;
      d.y += d.vy * dt;
      if (d.y < -20) { d.y = H + 20; d.x = rand(0, W); }
      if (d.y > H + 20) d.y = -20;
      if (d.x < -20) d.x = W + 20;
      if (d.x > W + 20) d.x = -20;
    }
  }

  private updateText(dt: number) {
    const t = this.t;
    const labels = this.labels;
    const ptrOn = this.ptrK > 0.02;
    for (let i = 0; i < this.tps.length; i++) {
      const p = this.tps[i];
      const li = this.labelAt(t - p.delay);
      if (li !== p.li) {
        if (li !== -1 || p.li >= 0) {
          p.vx += rand(-60, 60);
          p.vy += rand(-70, 30);
        }
        p.li = li;
      }
      if (li === -2) {
        p.vy -= 16 * dt;
        p.vx += Math.sin(this.clock + p.ph) * 8 * dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        continue;
      }
      let tx: number;
      let ty: number;
      const lab = li >= 0 ? labels[li] : undefined;
      if (!lab) {
        tx = this.hx;
        ty = this.hy;
        if (t < LANG_START - 0.5) {
          // still asleep inside the flower; ride along invisibly
          p.x = tx; p.y = ty; p.vx = 0; p.vy = 0;
          continue;
        }
      } else {
        tx = this.fx + lab.pts[i * 2] + Math.sin(this.clock * 1.7 + p.ph) * 0.7;
        ty = this.textY + lab.pts[i * 2 + 1] + Math.cos(this.clock * 1.3 + p.ph) * 0.7;
      }
      const fin = li === FINAL_IDX;
      const k = fin ? p.k * 0.4 : p.k;
      p.vx += (tx - p.x) * k * dt;
      p.vy += (ty - p.y) * k * dt;
      const damp = Math.exp(-(fin ? p.d * 0.7 : p.d) * dt);
      p.vx *= damp;
      p.vy *= damp;
      if (ptrOn) {
        const dx = p.x - this.ptr.x;
        const dy = p.y - this.ptr.y;
        const d2 = dx * dx + dy * dy;
        if (d2 < 4900 && d2 > 0.5) {
          const dd = Math.sqrt(d2);
          const f = (1 - dd / 70) * 900 * dt * this.ptrK;
          p.vx += (dx / dd) * f;
          p.vy += (dy / dd) * f;
        }
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
    }
  }

  private updatePetals(dt: number) {
    const t = this.t;
    // ambient petals drifting off the open flower, many more while it dissolves
    if (this.bloomP > 0.85 || (t > DISSOLVE_START && t < DISSOLVE_START + 4)) {
      this.petalTimer -= dt;
      if (this.petalTimer <= 0) {
        const dissolving = t > DISSOLVE_START;
        this.petalTimer = dissolving ? 0.05 : rand(0.55, 1.2);
        const a = rand(0, TAU);
        const r = this.R * rand(0.2, dissolving ? 1 : 0.7);
        this.spawnPetal(this.hx + Math.cos(a) * r, this.hy + Math.sin(a) * r, Math.cos(a) * rand(10, 40), Math.sin(a) * rand(10, 30) - 8, rand(7, 11));
      }
    }
    for (const p of this.petals) {
      p.age += dt;
      const fall = 9 * p.z;
      p.vx += (Math.sin(this.clock * 0.7 + p.ph) * 14 - p.vx) * dt * 0.5;
      p.vy += (fall - p.vy) * dt * 0.5;
      if (this.ptrK > 0.02) {
        const dx = p.x - this.ptr.x;
        const dy = p.y - this.ptr.y;
        const d2 = dx * dx + dy * dy;
        if (d2 < 14400 && d2 > 1) {
          const dd = Math.sqrt(d2);
          const f = (1 - dd / 120) * 300 * dt * this.ptrK;
          p.vx += (dx / dd) * f;
          p.vy += (dy / dd) * f;
          p.vr += (Math.random() - 0.5) * f * 0.05;
        }
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.rot += p.vr * dt;
      p.flip += p.vf * dt;
    }
    this.petals = this.petals.filter((p) => p.age < p.max && p.y < this.H + 60);
  }

  private updateSparks(dt: number) {
    const drag = Math.exp(-2.2 * dt);
    for (const s of this.sparks) {
      s.age += dt;
      s.vx *= drag;
      s.vy = s.vy * drag - 12 * dt;
      s.x += s.vx * dt;
      s.y += s.vy * dt;
    }
    this.sparks = this.sparks.filter((s) => s.age < s.max);
  }

  /* ──────────────────────────── drawing ──────────────────────────── */

  private sprite(spr: HTMLCanvasElement, x: number, y: number, size: number, alpha: number) {
    if (alpha <= 0.003 || size <= 0) return;
    this.ctx.globalAlpha = alpha > 1 ? 1 : alpha;
    this.ctx.drawImage(spr, x - size / 2, y - size / 2, size, size);
  }

  private draw() {
    const c = this.ctx;
    const { W, H } = this;
    c.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    c.globalCompositeOperation = 'source-over';
    c.globalAlpha = 1;
    c.drawImage(this.bgCool, 0, 0, W, H);
    if (this.warmth > 0.003) {
      c.globalAlpha = this.warmth;
      c.drawImage(this.bgWarm, 0, 0, W, H);
    }

    c.globalCompositeOperation = 'lighter';
    this.drawFog();
    this.drawDust(false);
    this.drawGround();
    this.drawGatherers();
    this.drawTrail();
    this.drawPoint();
    this.drawOrbit(false);

    c.globalCompositeOperation = 'source-over';
    this.drawRoots();
    this.drawStem();
    this.drawLeaves();
    this.drawSeed();
    this.drawFlower();

    c.globalCompositeOperation = 'lighter';
    this.drawOrbit(true);
    this.drawText();

    c.globalCompositeOperation = 'source-over';
    this.drawPetals();
    c.globalCompositeOperation = 'lighter';
    this.drawSparks();
    this.drawDust(true);

    c.globalCompositeOperation = 'source-over';
    c.globalAlpha = 1;
    c.drawImage(this.vignette, 0, 0, W, H);
  }

  private drawFog() {
    const size = Math.max(this.W, this.H) * 0.9;
    const cool = 0.07 * (1 - this.warmth) * prog(this.t, 0, 4);
    const warm = 0.1 * this.warmth;
    for (const f of this.fog) {
      const x = (f.x + Math.sin(this.clock * f.sp + f.ph) * 0.15) * this.W;
      const y = (f.y + Math.cos(this.clock * f.sp * 0.8 + f.ph) * 0.12) * this.H;
      const s = size * f.r * 2;
      this.sprite(this.soft.fogCool, x, y, s, cool);
      this.sprite(this.soft.fogWarm, x, y, s, warm);
    }
  }

  private drawDust(near: boolean) {
    if (this.dustA < 0.01) return;
    for (const d of this.dust) {
      if (near !== d.z > 1.15) continue;
      const tw = 0.5 + 0.5 * Math.sin(this.clock * d.tw + d.ph);
      const a = this.dustA * (0.25 + 0.75 * tw) * (0.3 + 0.25 * d.z);
      const spr = this.warmth > d.warm ? (d.ph > Math.PI ? this.soft.gold : this.soft.rose) : d.ph > Math.PI ? this.soft.cool : this.soft.white;
      this.sprite(spr, d.x, d.y, d.s * d.z * 9, a);
    }
  }

  private drawGround() {
    const a = (0.08 * prog(this.t, 6, 8) + 0.16 * this.warmth) * this.fade;
    if (a <= 0) return;
    const c = this.ctx;
    const R = this.R;
    c.globalAlpha = a;
    c.drawImage(this.soft.rose, this.fx - R * 3.2, this.gy - R * 0.45, R * 6.4, R * 0.9);
    c.globalAlpha = a * 0.6;
    c.drawImage(this.soft.gold, this.fx - R * 1.6, this.gy - R * 0.25, R * 3.2, R * 0.5);
  }

  private drawGatherers() {
    const t = this.t;
    if (t < 2.5 || t > ABSORB[1] + 1) return;
    for (const g of this.gatherers) {
      if (t < g.appear) continue;
      const kk = prog(t, g.start, g.start + g.dur);
      if (kk >= 1) continue;
      const ain = prog(t, g.appear, g.appear + 1.2);
      const tw = 0.55 + 0.45 * Math.sin(this.clock * g.tw + g.ph);
      const at = (k: number): [number, number] => {
        const e = easeInCubic(k);
        const r = g.r0 * (1 - e) + (1 - e) * Math.sin(this.clock * 0.6 + g.ph) * 8;
        const a = g.a0 + this.clock * 0.05 + e * g.spin;
        return [this.px + Math.cos(a) * r, this.py + Math.sin(a) * r];
      };
      const alpha = ain * tw * (1 - prog(kk, 0.85, 1)) * 0.9;
      const spr = kk > 0.4 ? this.soft.gold : g.ph > Math.PI ? this.soft.cool : this.soft.white;
      const size = (5 + 4 * g.s) * (1 + kk * 0.6);
      const [x, y] = at(kk);
      this.sprite(spr, x, y, size, alpha);
      if (kk > 0) {
        for (let j = 1; j <= 3; j++) {
          const [tx, ty] = at(Math.max(0, kk - j * 0.035));
          this.sprite(spr, tx, ty, size * (1 - j * 0.2), alpha * (0.5 - j * 0.12));
        }
      }
    }
  }

  private drawTrail() {
    const tr = this.trail;
    const n = tr.length / 2;
    if (n < 2) return;
    const c = this.ctx;
    const w = prog(this.t, 3, 6.5);
    const col = mix(C.cool, C.gold, w);
    c.lineCap = 'round';
    for (let i = 1; i < n; i++) {
      const k = i / n;
      c.globalAlpha = 1;
      c.strokeStyle = rgba(col, k ** 1.5 * 0.75);
      c.lineWidth = 0.6 + k * 3.2;
      c.beginPath();
      c.moveTo(tr[i * 2 - 2], tr[i * 2 - 1]);
      c.lineTo(tr[i * 2], tr[i * 2 + 1]);
      c.stroke();
      if (i % 3 === 0) this.sprite(w > 0.5 ? this.soft.gold : this.soft.cool, tr[i * 2], tr[i * 2 + 1], 8 + k * 26, k * 0.3);
    }
  }

  private drawPoint() {
    const t = this.t;
    const pin = easeOutCubic(prog(t, POINT_IN[0], POINT_IN[1]));
    const pout = 1 - easeInOutCubic(prog(t, SEED[0], SEED[1] + 0.2));
    const a = pin * pout;
    if (a <= 0.002) return;
    const absorb = prog(t, ABSORB[0], ABSORB[1]);
    const flash = bump(t, ABSORB[1] + 0.1, 0.35);
    const breathe = 1 + 0.18 * Math.sin(this.clock * 2.4);
    const size = (24 + absorb * 18 + flash * 50) * breathe * pin * lerp(1, 0.5, prog(t, SEED[0], SEED[1]));
    const w = prog(t, 4, 7);
    this.sprite(this.soft.cool, this.px, this.py, size * 5, a * 0.5 * (1 - w));
    this.sprite(this.soft.gold, this.px, this.py, size * 5, a * 0.55 * w);
    this.sprite(this.soft.cool, this.px, this.py, size * 1.8, a * 0.6 * (1 - w));
    this.sprite(this.soft.gold, this.px, this.py, size * 1.8, a * 0.6 * w);
    this.sprite(this.soft.white, this.px, this.py, size * 0.8, a);
    this.sprite(this.soft.white, this.px, this.py, size * 0.35, a);
  }

  private drawRoots() {
    const rp = easeOutCubic(prog(this.t, ROOTS[0], ROOTS[1]));
    if (rp <= 0) return;
    const c = this.ctx;
    const R = this.R;
    c.globalAlpha = 1;
    c.strokeStyle = rgba([225, 175, 125], 0.26 * this.fade);
    c.lineWidth = 1;
    c.lineCap = 'round';
    for (const r of this.roots) {
      c.beginPath();
      c.moveTo(this.fx, this.gy);
      const steps = 10;
      for (let j = 1; j <= steps; j++) {
        const u = (j / steps) * rp;
        const m = 1 - u;
        const qx = 2 * m * u * r.cx * R + u * u * r.dx * R;
        const qy = 2 * m * u * r.cy * R + u * u * r.dy * R;
        c.lineTo(this.fx + qx, this.gy + qy);
      }
      c.stroke();
    }
  }

  private drawStem() {
    const sp = this.stemP;
    if (sp <= 0) return;
    const c = this.ctx;
    const R = this.R;
    const n = Math.max(2, Math.ceil(46 * sp));
    const pts: [number, number][] = [];
    for (let j = 0; j <= n; j++) pts.push(this.stemPt((sp * j) / n));

    c.globalCompositeOperation = 'lighter';
    c.globalAlpha = 1;
    c.strokeStyle = rgba(C.green, 0.05 * this.fade);
    c.lineWidth = R * 0.2;
    c.lineCap = 'round';
    c.beginPath();
    c.moveTo(pts[0][0], pts[0][1]);
    for (const p of pts) c.lineTo(p[0], p[1]);
    c.stroke();
    c.globalCompositeOperation = 'source-over';

    const lo: RGB = mix([36, 76, 58], [70, 66, 50], this.warmth * 0.3);
    const hi: RGB = mix([96, 152, 114], [150, 160, 110], this.warmth * 0.3);
    for (let j = 1; j <= n; j++) {
      const u = (sp * j) / n;
      c.strokeStyle = rgba(mix(lo, hi, u), this.fade);
      c.lineWidth = lerp(R * 0.07, R * 0.03, u);
      c.beginPath();
      c.moveTo(pts[j - 1][0], pts[j - 1][1]);
      c.lineTo(pts[j][0], pts[j][1]);
      c.stroke();
    }
    if (sp < 1) {
      c.globalCompositeOperation = 'lighter';
      this.sprite(this.soft.green, this.hx, this.hy, R * 0.7, 0.55 * (1 - this.budP));
      c.globalCompositeOperation = 'source-over';
    }
  }

  private drawLeaves() {
    const c = this.ctx;
    const R = this.R;
    for (const lf of LEAVES) {
      if (this.stemP < lf.u) continue;
      const lp = prog(this.t, lf.t0, lf.t1);
      if (lp <= 0) continue;
      const [bx, by] = this.stemPt(lf.u);
      const th = this.stemAngle(lf.u);
      const rot = lerp(th + lf.side * 0.1, th + lf.side * 0.95, easeOutBack(lp)) + Math.sin(this.clock * 1.2 + lf.u * 7) * 0.05;
      const len = R * lf.len * easeOutCubic(lp);
      const wid = len * 0.32;
      c.save();
      c.translate(bx, by);
      c.rotate(rot + Math.PI / 2);
      c.scale(lf.side, 1);
      const g = c.createLinearGradient(0, 0, 0, -len);
      const tint = this.warmth * 0.25;
      g.addColorStop(0, rgba(mix([30, 68, 50], [70, 60, 45], tint), 1));
      g.addColorStop(0.55, rgba(mix([68, 124, 86], [130, 130, 80], tint), 1));
      g.addColorStop(1, rgba(mix([128, 186, 136], [190, 190, 130], tint), 1));
      leafPath(c, len, wid);
      c.globalAlpha = this.fade;
      c.fillStyle = g;
      c.fill();
      c.strokeStyle = 'rgba(190,240,200,0.2)';
      c.lineWidth = 0.8;
      c.stroke();
      c.beginPath();
      c.moveTo(0, 0);
      c.quadraticCurveTo(wid * 0.18, -len * 0.5, 0, -len * 0.9);
      c.strokeStyle = 'rgba(215,245,220,0.3)';
      c.stroke();
      c.restore();
    }
  }

  private drawSeed() {
    const t = this.t;
    const sp = easeOutBack(prog(t, SEED[0], SEED[1]));
    if (sp <= 0) return;
    const c = this.ctx;
    const R = this.R;
    const x = this.fx;
    const y = this.gy;
    c.globalCompositeOperation = 'lighter';
    this.sprite(this.soft.gold, x, y, R * 1.3 * sp, (0.6 - 0.35 * this.stemP) * this.fade);
    c.globalCompositeOperation = 'source-over';
    const shake = Math.sin(this.clock * 9) * 0.08 * prog(t, 7.3, 7.8) * (1 - prog(t, 7.8, 8.3));
    c.save();
    c.translate(x, y);
    c.rotate(0.4 + shake);
    const rx = R * 0.07 * sp;
    const ry = R * 0.105 * sp;
    const g = c.createRadialGradient(-rx * 0.3, -ry * 0.35, 0, 0, 0, ry);
    g.addColorStop(0, 'rgba(255,232,185,1)');
    g.addColorStop(0.6, 'rgba(206,140,80,1)');
    g.addColorStop(1, 'rgba(120,70,40,1)');
    c.globalAlpha = this.fade;
    c.fillStyle = g;
    c.beginPath();
    c.ellipse(0, 0, Math.max(0.1, rx), Math.max(0.1, ry), 0, 0, TAU);
    c.fill();
    c.strokeStyle = 'rgba(255,236,200,0.45)';
    c.lineWidth = 0.8;
    c.stroke();
    c.restore();
  }

  private drawFlower() {
    const budP = this.budP;
    if (budP <= 0) return;
    const c = this.ctx;
    const t = this.t;
    const bloom = this.bloomP;
    const fade = this.fade;
    const R = this.R * budP * (1 + this.bloomKick * 0.05 * Math.sin(this.clock * 14) * this.bloomKick);
    const pulse = this.beat();

    c.save();
    c.translate(this.hx, this.hy);

    // atmospheric bloom behind the head
    c.globalCompositeOperation = 'lighter';
    this.sprite(this.soft.rose, 0, 0, R * 6, (0.05 + 0.2 * bloom + pulse * 0.6 * this.heartP) * fade);
    this.sprite(this.soft.gold, 0, 0, R * 3, 0.12 * bloom * fade);
    c.globalCompositeOperation = 'source-over';

    LAYERS.forEach((L, li) => {
      const o = easeInOutCubic(prog(bloom, L.o[0], L.o[1]));
      const len = R * L.len * lerp(L.budLen, 1, o);
      const wid = R * L.wid * lerp(0.55, 1, o);
      const g = c.createLinearGradient(0, 0, 0, -len);
      g.addColorStop(0, rgba(L.base, 0.96));
      g.addColorStop(0.5, rgba(mix(L.base, L.tip, 0.55), 0.93));
      g.addColorStop(1, rgba(L.tip, 0.9));
      c.fillStyle = g;
      c.strokeStyle = 'rgba(255,218,228,0.32)';
      c.lineWidth = Math.max(0.6, R * 0.008);
      for (let i = 0; i < L.n; i++) {
        const f = (i + 0.5) / L.n - 0.5;
        const aOpen = -Math.PI / 2 + f * TAU + L.off;
        const aBud = -Math.PI / 2 + f * L.budSpread;
        const a = lerp(aBud, aOpen, o) + Math.sin(this.clock * 0.9 + i * 1.7 + li) * 0.02 * o;
        const br = 1 + 0.02 * Math.sin(this.clock * 1.3 + i + li);
        c.save();
        c.rotate(a + Math.PI / 2);
        c.scale(br, br);
        petalPath(c, len, wid);
        c.globalAlpha = fade;
        c.fill();
        c.globalAlpha = 0.6 * fade;
        c.stroke();
        c.beginPath();
        c.moveTo(0, -len * 0.08);
        c.lineTo(0, -len * 0.62);
        c.globalAlpha = 0.12 * fade;
        c.stroke();
        c.restore();
      }
    });

    // inner light, stamens, then the heart
    c.globalCompositeOperation = 'lighter';
    this.sprite(this.soft.blush, 0, 0, R * 1.7, 0.35 * bloom * fade);
    const sk = prog(bloom, 0.55, 1) * (1 - 0.55 * this.heartP) * fade;
    if (sk > 0) {
      for (let j = 0; j < 16; j++) {
        const a = (j / 16) * TAU + this.clock * 0.05;
        const r = R * 0.24 * (0.88 + 0.12 * Math.sin(j * 3.1));
        this.sprite(this.soft.gold, Math.cos(a) * r, Math.sin(a) * r, R * 0.12, 0.75 * sk);
      }
    }

    const hp = this.heartP;
    if (hp > 0) {
      const absorb = bump(t, LANG_END + 1.4, 0.8);
      const scale = easeOutBack(hp) * (1 + pulse + this.heartKick * 0.22 + this.heartHover * 0.07 + absorb * 0.12);
      const s = this.R * 0.25 * scale;
      this.sprite(this.soft.red, 0, 0, s * 8, (0.5 + pulse * 2.5 + this.heartKick * 0.4 + absorb * 0.5 + this.heartHover * 0.2) * hp * fade);
      this.sprite(this.soft.white, 0, 0, s * 2.2, (0.22 + absorb * 0.3) * hp * fade);
      // faint ring released on each beat
      const f = this.clock % 1.5;
      c.strokeStyle = rgba(C.rose, 0.16 * (1 - f / 1.5) * hp * fade);
      c.lineWidth = 1.2;
      c.globalAlpha = 1;
      c.beginPath();
      c.arc(0, 0, s * (1.4 + f * 2.6), 0, TAU);
      c.stroke();

      c.globalCompositeOperation = 'source-over';
      c.translate(0, s * 0.08);
      const g = c.createRadialGradient(-s * 0.3, -s * 0.35, 0, 0, 0, s * 1.3);
      g.addColorStop(0, 'rgba(255,170,185,1)');
      g.addColorStop(0.45, 'rgba(240,60,98,1)');
      g.addColorStop(1, 'rgba(170,16,56,1)');
      heartPath(c, s);
      c.globalAlpha = clamp(hp * 1.5) * fade;
      c.fillStyle = g;
      c.fill();
      c.strokeStyle = 'rgba(255,205,215,0.55)';
      c.lineWidth = 0.9;
      c.stroke();
      c.globalAlpha = 0.28 * hp * fade;
      c.fillStyle = '#fff';
      c.beginPath();
      c.ellipse(-s * 0.42, -s * 0.5, s * 0.2, s * 0.11, -0.6, 0, TAU);
      c.fill();
    }
    c.restore();
    c.globalCompositeOperation = 'source-over';
  }

  private drawOrbit(front: boolean) {
    const t = this.t;
    if (t < LANG_START || t > LANG_END + 4 || !this.labels.length) return;
    const c = this.ctx;
    const n = LANGS.length;
    const rx = Math.min(this.W * 0.32, this.R * 3.2);
    const ry = rx * 0.3;
    const out = easeInOutSine(prog(t, LANG_END + 1.0, LANG_END + 3.8));
    for (let i = 0; i < n; i++) {
      const join = LANG_START + (i + 1) * LANG_DUR - 0.2;
      if (t < join) continue;
      const ain = easeOutCubic(prog(t, join, join + 1.4));
      const ang = this.clock * 0.2 + (i * TAU) / n;
      const z = Math.sin(ang);
      if (front !== z >= 0) continue;
      const shrink = 1 - out * 0.8;
      const ox = this.hx + Math.cos(ang) * rx * shrink;
      const oy = this.hy + z * ry * shrink;
      const x = lerp(this.fx, ox, ain);
      const y = lerp(this.textY, oy, ain);
      const sc = lerp(0.7, 0.27 + 0.07 * z, ain) * shrink;
      const a = (0.28 + 0.2 * z) * ain * (1 - out) * this.fade;
      const lab = this.labels[i];
      const w = lab.gw * sc;
      const h = lab.gh * sc;
      c.globalAlpha = clamp(a);
      c.drawImage(lab.glyph, x - w / 2, y - h / 2, w, h);
    }
  }

  private drawText() {
    const t = this.t;
    if (t < LANG_START - 0.5 || !this.labels.length) return;
    const c = this.ctx;

    // the softly glowing words, faded in once the particles have arrived
    let gi = -1;
    let ga = 0;
    if (t >= LANG_START && t < LANG_END) {
      gi = Math.floor((t - LANG_START) / LANG_DUR);
      const local = (t - LANG_START) % LANG_DUR;
      ga = 0.3 * prog(local, 0.8, 1.2) * (1 - prog(local, LANG_DUR - 0.45, LANG_DUR - 0.1));
    } else if (t >= FINAL_START) {
      gi = FINAL_IDX;
      ga = 0.3 * easeInOutSine(prog(t, FINAL_START + 1.2, FINAL_START + 4)) * this.fade;
    }
    if (gi >= 0 && ga > 0) {
      const lab = this.labels[gi];
      c.globalAlpha = ga;
      c.drawImage(lab.glyph, this.fx - lab.gw / 2, this.textY - lab.gh / 2, lab.gw, lab.gh);
    }

    const finalA = 0.8 * easeInOutSine(prog(t, FINAL_START, FINAL_START + 2.5));
    const R = this.R;
    const final = this.labels[FINAL_IDX];
    for (let i = 0; i < this.tps.length; i++) {
      const p = this.tps[i];
      const dh = Math.hypot(p.x - this.hx, p.y - this.hy);
      let a = clamp((dh - R * 0.12) / (R * 0.6)) * (0.72 + 0.28 * Math.sin(this.clock * 2.2 + p.ph * 3));
      let spr = this.hard[p.col];
      let size = p.size;
      if (p.li === FINAL_IDX || p.li === -2) {
        a *= p.li === -2 ? this.fade * 0.8 : finalA;
        size *= 0.85;
        if (final.heart[i]) spr = this.hardRed;
      }
      if (a < 0.02) continue;
      c.globalAlpha = a;
      c.drawImage(spr, p.x - size, p.y - size, size * 2, size * 2);
    }
  }

  private drawPetals() {
    const c = this.ctx;
    for (const p of this.petals) {
      const a = Math.min(1, p.age / 0.6, (p.max - p.age) / 1.8) * (p.z > 1.2 ? 0.55 : 0.85);
      if (a <= 0.01) continue;
      const s = p.s * p.z;
      c.save();
      c.translate(p.x, p.y);
      c.rotate(p.rot);
      c.scale(1, 0.3 + 0.7 * Math.abs(Math.sin(p.flip)));
      c.translate(0, s * 0.5);
      petalPath(c, s, s * 0.5);
      c.globalAlpha = a;
      c.fillStyle = rgba(p.col, 0.9);
      c.fill();
      c.strokeStyle = 'rgba(255,230,236,0.4)';
      c.lineWidth = 0.6;
      c.stroke();
      c.restore();
    }
  }

  private drawSparks() {
    for (const s of this.sparks) {
      const k = s.age / s.max;
      this.sprite(s.spr, s.x, s.y, s.s * (1 - k * 0.5), (1 - k) * (1 - k) * 0.9);
    }
  }
}
