import { useEffect, useState } from 'react';

/**
 * Finds where a card picture "has detail" (bright highlights, sharp local contrast) so the foil can
 * glint exactly there: `mask` is an alpha PNG (data URL) that gates the sweep, `glints` are star spots.
 * Results are cached per picture; analysis runs one picture at a time to keep lists smooth.
 */
export type HighlightRegion = 'art' | 'card';

export interface Glint {
  x: number; // 0..100 (% of the region)
  y: number;
  s: number; // 0..1 strength -> star size
}
export interface CardHighlights {
  mask: string; // css url(...) value
  glints: Glint[];
}

// the picture window the small art box shows, as a fraction of the full card image
const ART_REGION = { x: 0.125, y: 0.184, w: 0.75, h: 0.514 };

const cache = new Map<string, CardHighlights | null>();
const waiters = new Map<string, Set<(r: CardHighlights | null) => void>>();
let queue: (() => Promise<void>)[] = [];
let running = false;

function pump() {
  if (running) return;
  const job = queue.shift();
  if (!job) return;
  running = true;
  job().finally(() => {
    running = false;
    setTimeout(pump, 0);
  });
}

function smooth(v: number, a: number, b: number) {
  const t = Math.min(1, Math.max(0, (v - a) / (b - a)));
  return t * t * (3 - 2 * t);
}

function boxBlur(src: Float32Array, w: number, h: number, r: number): Float32Array {
  const out = new Float32Array(w * h);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      let sum = 0;
      let n = 0;
      for (let dy = -r; dy <= r; dy++) {
        const yy = y + dy;
        if (yy < 0 || yy >= h) continue;
        for (let dx = -r; dx <= r; dx++) {
          const xx = x + dx;
          if (xx < 0 || xx >= w) continue;
          sum += src[yy * w + xx];
          n++;
        }
      }
      out[y * w + x] = sum / n;
    }
  }
  return out;
}

/**
 * Loads the card picture as something drawable. An <img> first: the Android WebView only routes
 * goat:// through shouldInterceptRequest for page loads like <img>, while fetch() rejects the
 * custom scheme outright. fetch() stays as the fallback for hosts that support it.
 */
async function loadPicture(artId: number): Promise<{ src: CanvasImageSource; width: number; height: number; done: () => void } | null> {
  const url = `goat://pics/${artId}.jpg`;
  const img = await new Promise<HTMLImageElement | null>((resolve) => {
    const el = new Image();
    el.crossOrigin = 'anonymous'; // without it the canvas is tainted and getImageData throws
    el.decoding = 'async';
    el.onload = () => resolve(el.naturalWidth > 0 ? el : null);
    el.onerror = () => resolve(null);
    el.src = url;
  });
  if (img) return { src: img, width: img.naturalWidth, height: img.naturalHeight, done: () => {} };
  try {
    const resp = await fetch(url);
    if (!resp.ok) return null;
    const bmp = await createImageBitmap(await resp.blob());
    return { src: bmp, width: bmp.width, height: bmp.height, done: () => bmp.close?.() };
  } catch {
    return null;
  }
}

async function analyze(artId: number, region: HighlightRegion): Promise<CardHighlights | null> {
  try {
    const bmp = await loadPicture(artId);
    if (!bmp) return null;
    const r = region === 'art' ? ART_REGION : { x: 0, y: 0, w: 1, h: 1 };
    const sx = bmp.width * r.x;
    const sy = bmp.height * r.y;
    const sw = bmp.width * r.w;
    const sh = bmp.height * r.h;
    const W = 64;
    const H = Math.max(16, Math.round((W * sh) / sw));
    const cv = document.createElement('canvas');
    cv.width = W;
    cv.height = H;
    const ctx = cv.getContext('2d', { willReadFrequently: true });
    if (!ctx) return null;
    ctx.drawImage(bmp.src, sx, sy, sw, sh, 0, 0, W, H);
    bmp.done();
    const px = ctx.getImageData(0, 0, W, H).data;

    const lum = new Float32Array(W * H);
    for (let i = 0; i < W * H; i++) {
      lum[i] = (0.2126 * px[i * 4] + 0.7152 * px[i * 4 + 1] + 0.0722 * px[i * 4 + 2]) / 255;
    }
    const base = boxBlur(lum, W, H, 3);
    const score = new Float32Array(W * H);
    for (let i = 0; i < W * H; i++) {
      const bright = smooth(lum[i], 0.5, 0.92);
      const peak = Math.max(0, lum[i] - base[i]) * 3.2;
      score[i] = Math.min(1, bright * 0.75 + peak);
    }
    const soft = boxBlur(score, W, H, 1);

    // alpha mask
    const mc = document.createElement('canvas');
    mc.width = W;
    mc.height = H;
    const mctx = mc.getContext('2d');
    if (!mctx) return null;
    const out = mctx.createImageData(W, H);
    for (let i = 0; i < W * H; i++) {
      out.data[i * 4] = 255;
      out.data[i * 4 + 1] = 255;
      out.data[i * 4 + 2] = 255;
      out.data[i * 4 + 3] = Math.round(Math.min(1, soft[i] * 1.7) * 255);
    }
    mctx.putImageData(out, 0, 0);
    const mask = `url(${mc.toDataURL('image/png')})`;

    // star spots: greedy local maxima of the blurred score, kept apart from each other
    const big = boxBlur(score, W, H, 2);
    const cand: Glint[] = [];
    const edge = 4;
    for (let y = edge; y < H - edge; y++) {
      for (let x = edge; x < W - edge; x++) {
        const v = big[y * W + x];
        if (v < 0.22) continue;
        let isMax = true;
        for (let dy = -2; dy <= 2 && isMax; dy++) {
          for (let dx = -2; dx <= 2; dx++) {
            if ((dx || dy) && big[(y + dy) * W + x + dx] > v) {
              isMax = false;
              break;
            }
          }
        }
        if (isMax) cand.push({ x: (x / W) * 100, y: (y / H) * 100, s: Math.min(1, v * 1.4) });
      }
    }
    cand.sort((a, b) => b.s - a.s);
    const glints: Glint[] = [];
    for (const c of cand) {
      if (glints.every((g) => Math.hypot(g.x - c.x, g.y - c.y) > 17)) glints.push(c);
      if (glints.length >= 6) break;
    }
    // dark pictures: pad with a few fixed spots so the card never looks dead
    const pad: Glint[] = [
      { x: 28, y: 30, s: 0.4 },
      { x: 72, y: 62, s: 0.35 },
      { x: 60, y: 22, s: 0.3 },
    ];
    for (const p of pad) if (glints.length < 3) glints.push(p);
    return { mask, glints };
  } catch {
    return null;
  }
}

export function useCardHighlights(artId: number, region: HighlightRegion, enabled: boolean): CardHighlights | null {
  const key = `${artId}:${region}`;
  const [res, setRes] = useState<CardHighlights | null>(() => (enabled ? cache.get(key) ?? null : null));

  useEffect(() => {
    if (!enabled) {
      setRes(null);
      return;
    }
    if (cache.has(key)) {
      setRes(cache.get(key) ?? null);
      return;
    }
    setRes(null);
    let alive = true;
    const cb = (r: CardHighlights | null) => {
      if (alive) setRes(r);
    };
    let set = waiters.get(key);
    if (!set) {
      set = new Set();
      waiters.set(key, set);
      const s = set;
      queue.push(async () => {
        const r = await analyze(artId, region);
        cache.set(key, r);
        waiters.delete(key);
        s.forEach((f) => f(r));
      });
      pump();
    }
    set.add(cb);
    return () => {
      alive = false;
      set?.delete(cb);
    };
  }, [key, enabled, artId, region]);

  return res;
}
