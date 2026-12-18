import { heartPath } from './shapes';

export interface LangDef {
  text: string;
  family: string;
  style?: string;
  weight?: number;
  rtl?: boolean;
  scale?: number;
}

export interface LabelData {
  /** Particle targets as x,y pairs relative to the label centre. */
  pts: Float32Array;
  /** 1 where the particle belongs to the drawn heart. */
  heart: Uint8Array;
  /** Pre-rendered soft glowing version of the words. */
  glyph: HTMLCanvasElement;
  gw: number;
  gh: number;
}

const SERIF = '"Cormorant Garamond", "Noto Serif", Georgia, serif';
const NASKH = '"Noto Naskh Arabic", "Noto Serif", serif';

export const LANGS: LangDef[] = [
  { text: 'I’m Sorry', family: SERIF, style: 'italic', weight: 600 },
  { text: 'ببخشید', family: NASKH, weight: 500, rtl: true, scale: 0.92 },
  { text: 'متأسفم', family: NASKH, weight: 500, rtl: true, scale: 0.92 },
  { text: 'Je suis désolé', family: SERIF, style: 'italic', weight: 600 },
  { text: 'Lo siento', family: SERIF, style: 'italic', weight: 600 },
  { text: 'Es tut mir leid', family: SERIF, style: 'italic', weight: 600 },
  { text: 'ごめんなさい', family: '"Noto Serif JP", serif', weight: 500, scale: 0.74 },
  { text: 'ごめんね', family: '"Noto Serif JP", serif', weight: 500, scale: 0.8 },
  { text: '对不起', family: '"Noto Serif SC", serif', weight: 500, scale: 0.82 },
  { text: 'Συγγνώμη', family: '"Noto Serif", serif', style: 'italic', weight: 400, scale: 0.8 },
  { text: 'Scusa', family: SERIF, style: 'italic', weight: 600 },
  { text: 'Desculpe', family: SERIF, style: 'italic', weight: 600 },
];

export const FINAL: LangDef = { text: 'I’m Sorry', family: SERIF, style: 'italic', weight: 600 };

const fontStr = (d: LangDef, px: number) => `${d.style ?? 'normal'} ${d.weight ?? 400} ${px}px ${d.family}`;

/** Ask the browser for exactly the glyph subsets we need, with a time limit. */
export async function loadFonts(): Promise<void> {
  if (!('fonts' in document)) return;
  const loads = [...LANGS, FINAL].map((d) => document.fonts.load(fontStr(d, 48), d.text));
  await Promise.race([Promise.allSettled(loads), new Promise((r) => setTimeout(r, 6000))]);
}

function collect(g: CanvasRenderingContext2D, w: number, h: number, ox: number, oy: number): number[] {
  const data = g.getImageData(0, 0, w, h).data;
  const out: number[] = [];
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (data[(y * w + x) * 4 + 3] > 128) out.push(x - ox, y - oy);
    }
  }
  return out;
}

/** Choose k random points from a flat xy list (repeating with jitter if short). */
function pick(src: number[], k: number, into: Float32Array, offset: number) {
  const count = src.length / 2;
  if (count === 0) {
    for (let i = 0; i < k; i++) {
      into[(offset + i) * 2] = (Math.random() - 0.5) * 40;
      into[(offset + i) * 2 + 1] = (Math.random() - 0.5) * 10;
    }
    return;
  }
  const idx = Array.from({ length: count }, (_, i) => i);
  for (let i = 0; i < k; i++) {
    const o = (offset + i) * 2;
    if (i < count) {
      const r = i + Math.floor(Math.random() * (count - i));
      [idx[i], idx[r]] = [idx[r], idx[i]];
      into[o] = src[idx[i] * 2];
      into[o + 1] = src[idx[i] * 2 + 1];
    } else {
      const j = idx[i % count];
      into[o] = src[j * 2] + (Math.random() - 0.5) * 0.8;
      into[o + 1] = src[j * 2 + 1] + (Math.random() - 0.5) * 0.8;
    }
  }
}

export function buildLabel(def: LangDef, fontPx: number, maxW: number, n: number, dpr: number, withHeart = false): LabelData {
  const probe = document.createElement('canvas').getContext('2d')!;
  let px = fontPx * (def.scale ?? 1);
  probe.font = fontStr(def, px);
  probe.direction = def.rtl ? 'rtl' : 'ltr';
  let tw = probe.measureText(def.text).width;
  const extra = (p: number) => (withHeart ? p * 0.95 : 0); // gap + heart width
  if (tw + extra(px) > maxW) {
    const k = maxW / (tw + extra(px));
    px *= k;
    tw *= k;
  }
  const hw = withHeart ? px * 0.62 : 0;
  const total = tw + extra(px);
  const pad = Math.ceil(px * 0.6);
  const cw = Math.ceil(total + pad * 2);
  const ch = Math.ceil(px * 1.5 + pad * 2);
  const ox = cw / 2;
  const oy = ch / 2;
  const textCx = ox - extra(px) / 2;
  const heartCx = ox + total / 2 - hw / 2;

  const paintText = (g: CanvasRenderingContext2D) => {
    g.font = fontStr(def, px);
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.direction = def.rtl ? 'rtl' : 'ltr';
    g.fillText(def.text, textCx, oy);
  };
  const paintHeart = (g: CanvasRenderingContext2D) => {
    g.save();
    g.translate(heartCx, oy + px * 0.04);
    heartPath(g, hw * 0.5);
    g.fill();
    g.restore();
  };

  // Sample the glyph pixels that particles will settle onto.
  const sc = document.createElement('canvas');
  sc.width = cw;
  sc.height = ch;
  const sg = sc.getContext('2d', { willReadFrequently: true })!;
  sg.fillStyle = '#fff';
  paintText(sg);
  const textPts = collect(sg, cw, ch, ox, oy);
  let heartPts: number[] = [];
  if (withHeart) {
    sg.clearRect(0, 0, cw, ch);
    paintHeart(sg);
    heartPts = collect(sg, cw, ch, ox, oy);
  }

  const tc = textPts.length / 2;
  const hc = heartPts.length / 2;
  const nh = withHeart ? Math.round(n * Math.max(0.16, hc / (tc + hc || 1))) : 0;
  const pts = new Float32Array(n * 2);
  const heart = new Uint8Array(n);
  pick(textPts, n - nh, pts, 0);
  if (nh) {
    pick(heartPts, nh, pts, n - nh);
    heart.fill(1, n - nh);
  }

  // Soft glowing render of the same words, laid under the particles.
  const glyph = document.createElement('canvas');
  glyph.width = Math.ceil(cw * dpr);
  glyph.height = Math.ceil(ch * dpr);
  const gg = glyph.getContext('2d')!;
  gg.scale(dpr, dpr);
  gg.shadowColor = 'rgba(255,120,150,0.85)';
  gg.shadowBlur = px * 0.35 * dpr;
  gg.fillStyle = 'rgba(255,210,200,0.55)';
  paintText(gg);
  gg.shadowBlur = 0;
  gg.fillStyle = 'rgba(255,242,236,0.7)';
  paintText(gg);
  if (withHeart) {
    gg.shadowColor = 'rgba(255,60,100,0.9)';
    gg.shadowBlur = px * 0.4 * dpr;
    gg.fillStyle = 'rgba(255,80,115,0.75)';
    paintHeart(gg);
  }

  return { pts, heart, glyph, gw: cw, gh: ch };
}
