// The page of the day: the same chapter, soul, enemies and mutations for everyone on that date. No perks count.

import { makeRng } from './rng.ts';
import type { RunRules } from './types.ts';
import { MUTATIONS } from './world.ts';
import { SOULS } from './heroes.ts';

export interface Daily {
  date: string;
  seed: number;
  rules: RunRules;
}

/** Local date as yyyy-mm-dd. */
export const dayKey = (d = new Date()): string => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

export function dailyOf(date: string): Daily {
  // FNV-1a of the date
  let h = 0x811c9dc5;
  for (const c of `torn-book ${date}`) h = Math.imul(h ^ c.charCodeAt(0), 0x01000193) >>> 0;
  const rng = makeRng(h);
  const chapter = rng.pick(['kingdom', 'academy', 'battle_city', 'kingdom', 'academy']);
  const soul = rng.pick(SOULS.filter((s) => s.id !== 'phantom_duelist')).id;
  const level = rng.int(0, 5);
  const mutations = rng.shuffle(MUTATIONS).slice(0, 2);
  return { date, seed: rng.int(1, 0x7fffffff), rules: { chapter, level, soul, perks: {}, daily: date, mutations } };
}
