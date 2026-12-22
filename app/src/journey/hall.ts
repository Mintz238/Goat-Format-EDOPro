// The hall of won decks: every won run leaves its deck there, and the arena lets one of them fight boss after boss.
// docs/journey/AI_MODIFY.md, "Hall and arena".

import type { JourneyMeta } from './meta.ts';
import type { HallEntry, JourneyData, JourneyRun, RunCard } from './types.ts';

export const HALL_SIZE = 12;
/** Every fifth round the Shadow comes with another deck of the hall. */
export const SHADOW_ROUND = 5;

/** The decks of the hall, newest first. Saves from before the hall only know the last won one. */
export function hallOf(meta: Pick<JourneyMeta, 'hall' | 'lastWin'>): HallEntry[] {
  if (meta.hall?.length) return meta.hall;
  const w = meta.lastWin;
  return w ? [{ id: `old@${w.at}`, at: w.at, chapter: '', level: 0, soul: w.soul, deck: w.deck, env: w.env, relics: [], maxLp: 0 }] : [];
}

export const hallEntry = (run: JourneyRun): HallEntry => ({
  id: `${run.seed}@${run.endedAt ?? run.startedAt}`,
  at: run.endedAt ?? run.startedAt,
  chapter: run.rules?.chapter ?? 'classic',
  level: run.rules?.level ?? 0,
  soul: run.rules?.soul ?? 'yugi',
  deck: run.deck,
  env: run.env,
  relics: (run.relics ?? []).map((r) => r.id),
  maxLp: run.maxLp,
  ...(run.packPicks?.length ? { packs: run.packPicks } : {}),
});

/** Puts a deck into the hall. A full one lets go of the deck that did worst in the arena, the oldest first, never the new one. */
export function keepInHall(hall: readonly HallEntry[], entry: HallEntry): HallEntry[] {
  const rest = hall.filter((e) => e.id !== entry.id);
  while (rest.length >= HALL_SIZE) {
    const worst = Math.min(...rest.map((e) => e.best ?? 0));
    let i = rest.length - 1;
    while ((rest[i].best ?? 0) !== worst) i--;
    rest.splice(i, 1);
  }
  return [entry, ...rest];
}

/** The deck the Shadow brings against `mine`: another one of the hall, or the same one when there is no other. */
export function shadowOf(hall: readonly HallEntry[], mine: HallEntry, seed: number): HallEntry {
  const others = hall.filter((e) => e.id !== mine.id);
  return others.length ? others[Math.abs(seed) % others.length] : mine;
}

/** The cards that stand for a deck: most mods first, then the strongest monsters. */
export function acesOf(data: JourneyData, deck: readonly RunCard[], n: number): RunCard[] {
  const worth = (c: RunCard) => c.mods.length * 10000 + (data.cards.get(c.base)?.atk ?? 0);
  const seen = new Set<number>();
  return [...deck]
    .filter((c) => data.cards.has(c.base))
    .sort((a, b) => worth(b) - worth(a))
    .filter((c) => !seen.has(c.base) && !!seen.add(c.base))
    .slice(0, n);
}
