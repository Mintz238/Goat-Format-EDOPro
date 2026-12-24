// The endless chapters past the depth of a finished journey (docs/journey/AI_MODIFY.md, "Endless growth"): how fast the
// enemies grow there, and how the fixed numbers of the sigils of both sides follow. Pure numbers; tune.ts turns it on.

import type { EnvDef, FightKind, JourneyData } from './types.ts';

/** Past depth `from`, every floor multiplies the LP of the enemies by `lp`, and their monsters gain `atk` × (`grow` ^ floors − 1)
 * ATK and DEF (the sigil PRESSURE). Knobs.abyss is the share of a floor that counts.
 * Sigils: with `sigil` ATK of pressure the enemies count as twice as strong; the player's sigils follow that, and the LP of the
 * enemies, to the power `follow` (below 1: many sigils add up, and the road has to win in the end). `slow` per floor is for
 * what hits the player (their LP grow in a line, not in powers). */
export const ABYSS = { from: 20, lp: 1.03, atk: 450, grow: 1.05, max: 1_000_000, sigil: 1500, follow: 0.65, slow: 0.04 };
export const PRESSURE = 'X24';

/** Floors past ABYSS.from that count at `depth`; 0 outside the endless chapters. */
export const abyssFloors = (data: JourneyData, depth: number) => Math.max(0, depth - ABYSS.from) * (data.knobs?.abyss ?? 0);

/** ATK and DEF every enemy monster gains at `depth` of this run; 0 outside the endless chapters. */
export function pressureAt(data: JourneyData, depth: number): number {
  const v = ABYSS.atk * (ABYSS.grow ** abyssFloors(data, depth) - 1);
  return Math.min(ABYSS.max, Math.round(v / 10) * 10);
}

/** base + per_floor × (floor − 1), × elite_mult / boss_mult, capped (data/journey/economy.json enemy_lp); more in the endless
 * chapters (ABYSS). */
export function enemyLp(data: JourneyData, kind: FightKind, floor: number): number {
  const e = data.economy.enemy_lp;
  // the elites and bosses of the first lands are not yet the walls the last ones are
  const grow = (last: number, first = last) => first + (last - first) * Math.min(1, floor / 20);
  const mult = kind === 'elite' ? grow(e.elite_mult, e.elite_first) : kind === 'boss' ? grow(e.boss_mult, e.boss_first) : 1;
  return Math.min(e.max, Math.round((e.base + e.per_floor * (floor - 1)) * mult * ABYSS.lp ** abyssFloors(data, floor)));
}

/** What the fixed number of a sigil (EnvDef.scale) is multiplied with in the land the player is in (Knobs.sigilDepth). */
export function sigilFactor(data: JourneyData, def: EnvDef, owner: 'player' | 'enemy'): number {
  const depth = data.knobs?.sigilDepth ?? 0;
  const floors = abyssFloors(data, depth);
  if (!def.scale || def.scale === 'limit' || floors <= 0) return 1;
  const slow = 1 + ABYSS.slow * floors;
  const lp = enemyLp(data, 'fight', depth) / enemyLp(data, 'fight', ABYSS.from);
  if (def.scale === 'heal') return owner === 'enemy' ? lp : slow;
  if (owner === 'enemy' || def.kind === 'harm') return slow;
  return def.scale === 'atk' ? (1 + pressureAt(data, depth) / ABYSS.sigil) ** ABYSS.follow : def.field ? slow : lp ** ABYSS.follow;
}

/** A sigil's number `v` in the present land: a limit on the ATK of an enemy monster rises with their pressure. */
export function scaled(data: JourneyData, def: EnvDef, v: number, owner: 'player' | 'enemy'): number {
  if (def.scale === 'limit') return v >= 9999 ? v : v + pressureAt(data, data.knobs?.sigilDepth ?? 0);
  const f = sigilFactor(data, def, owner);
  if (f === 1 || (def.forever !== undefined && v >= def.forever)) return v;
  const x = v * f;
  return x < 100 ? Math.round(x) : x < 10_000 ? Math.round(x / 10) * 10 : Math.round(x / 100) * 100;
}

/** Damage in % counts from the LP still left in the endless chapters, so no pile of sigils ends a duel in one blow. */
export const sharesOfLeft = (data: JourneyData) => (data.knobs?.abyss ?? 0) > 0;
/** The words for it (coming back to life keeps the starting LP). */
export function leftWords(text: string, lang: 'vi' | 'en'): string {
  if (lang === 'vi') return text.replace(/(mất [^.]*?% )LP lúc vào trận/g, '$1LP đang còn');
  return text.includes('comes back') ? text : text.replace(/% of starting LP/g, '% of the remaining LP').replace(/starting LP/g, 'remaining LP');
}
