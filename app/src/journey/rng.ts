// Seeded RNG for Journey runs. The state is a single uint32 stored in the run, so a run
// that is saved and reloaded continues with exactly the same random sequence.

export interface Rng {
  /** float in [0, 1) */
  next(): number;
  /** integer in [lo, hi] (inclusive) */
  int(lo: number, hi: number): number;
  pick<T>(arr: readonly T[]): T;
  shuffle<T>(arr: readonly T[]): T[];
  /** key of `weights` chosen with probability weight / sum; null when every weight is 0 */
  weighted<K extends string>(weights: Partial<Record<K, number>>): K | null;
  /** current state, to store back into the run */
  state(): number;
}

export function makeRng(seed: number): Rng {
  let s = seed >>> 0;
  const next = () => {
    // mulberry32
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const int = (lo: number, hi: number) => lo + Math.floor(next() * (hi - lo + 1));
  return {
    next,
    int,
    pick: (arr) => {
      if (arr.length === 0) throw new Error('pick from empty array');
      return arr[int(0, arr.length - 1)];
    },
    shuffle: (arr) => {
      const out = arr.slice();
      for (let i = out.length - 1; i > 0; i--) {
        const j = int(0, i);
        [out[i], out[j]] = [out[j], out[i]];
      }
      return out;
    },
    weighted: (weights) => {
      const entries = Object.entries(weights).filter(([, w]) => (w as number) > 0) as [string, number][];
      const total = entries.reduce((a, [, w]) => a + w, 0);
      if (total <= 0) return null;
      let r = next() * total;
      for (const [k, w] of entries) {
        r -= w;
        if (r < 0) return k as never;
      }
      return entries[entries.length - 1][0] as never;
    },
    state: () => s,
  };
}

/** Stateless RNG derived from a seed and some keys: the same keys always give the same sequence. */
export function derivedRng(seed: number, ...keys: (string | number)[]): Rng {
  let h = (seed ^ 0x9e3779b9) >>> 0;
  for (const k of keys) {
    const str = String(k);
    for (let i = 0; i < str.length; i++) {
      h = Math.imul(h ^ str.charCodeAt(i), 0x01000193) >>> 0;
    }
    h = Math.imul(h ^ 0x7c, 0x01000193) >>> 0;
  }
  return makeRng(h);
}

export function newSeed(): number {
  return (Math.floor(Math.random() * 4294967296) ^ Date.now()) >>> 0;
}
