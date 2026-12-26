// The endless chapters past the depth of a finished journey (docs/journey/AI_MODIFY.md, "Endless growth"): how fast the
// enemies grow there, and how the fixed numbers of the sigils of both sides follow. Pure numbers; tune.ts turns it on.

import type { EnvDef, FightKind, JourneyData, ModDef } from './types.ts';

/** Past depth `from`, every floor multiplies the LP of the enemies by `lp`, and their monsters gain `atk` × (`grow` ^ floors − 1)
 * ATK and DEF (the sigil PRESSURE). Knobs.abyss is the share of a floor that counts.
 * Sigils: with `sigil` ATK of pressure the enemies count as twice as strong; the player's sigils follow that, and the LP of the
 * enemies, to the power `follow` (below 1: many sigils add up, and the road has to win in the end). Modifiers, which work only
 * while their card is there, keep up better: `mod_atk` and `mod_hit`. `slow` per floor is for what hits the player (their LP
 * grow in a line, not in powers), `harm` the power for sigils that take ATK from the player. `share`: what is left of a % that comes back turn after turn (scale 'share'), because duels
 * are longer there. */
export const ABYSS = { from: 20, lp: 1.03, atk: 450, grow: 1.05, max: 1_000_000, sigil: 1500, follow: 0.65, mod_atk: 0.8, mod_hit: 0.85, harm: 0.5, slow: 0.04, share: 0.45 };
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

/** How the numbers in the hands of the player follow the enemies of the present land (Knobs.sigilDepth): `atk` their ATK, `hit`
 * their LP, `slow` what is measured on the player's own LP; `lp` is how much more LP the enemies have. All 1 up to ABYSS.from. */
function follow(data: JourneyData, atk: number = ABYSS.follow, hit: number = ABYSS.follow) {
  const depth = data.knobs?.sigilDepth ?? 0;
  const floors = abyssFloors(data, depth);
  if (floors <= 0) return { atk: 1, hit: 1, slow: 1, lp: 1, share: 1 };
  const lp = enemyLp(data, 'fight', depth) / enemyLp(data, 'fight', ABYSS.from);
  return { atk: (1 + pressureAt(data, depth) / ABYSS.sigil) ** atk, hit: lp ** hit, slow: 1 + ABYSS.slow * floors, lp, share: ABYSS.share };
}
/** Three digits that can be read are enough. */
const round = (x: number) => (x < 100 ? Math.round(x) : x < 10_000 ? Math.round(x / 10) * 10 : Math.round(x / 100) * 100);
const times = (v: number, f: number) => (f === 1 ? v : Math.max(Math.sign(v), round(v * f)));

/** What the fixed number of a sigil (EnvDef.scale) is multiplied with in the land the player is in. */
export function sigilFactor(data: JourneyData, def: EnvDef, owner: 'player' | 'enemy', scale = def.scale): number {
  if (!scale || scale === 'limit') return 1;
  const f = follow(data, def.kind === 'harm' ? ABYSS.harm : ABYSS.follow);
  if (scale === 'share') return f.share;
  if (scale === 'heal') return owner === 'enemy' ? f.lp : f.slow;
  if (def.kind === 'harm' && scale === 'atk') return f.atk;
  if (owner === 'enemy' || def.kind === 'harm') return f.slow;
  return scale === 'atk' ? f.atk : def.field ? f.slow : f.hit;
}

/** A sigil's number `v` in the present land: a limit on the ATK of an enemy monster rises with their pressure. */
export function scaled(data: JourneyData, def: EnvDef, v: number, owner: 'player' | 'enemy'): number {
  // 0 (any ATK) and 9999 (no limit) stay
  if (def.scale === 'limit') return v === 0 || v >= 9999 ? v : v + pressureAt(data, data.knobs?.sigilDepth ?? 0);
  return def.forever !== undefined && v >= def.forever ? v : times(v, sigilFactor(data, def, owner));
}
/** Its second number (EnvDef.fixed), or undefined. */
export const fixedNumber = (data: JourneyData, def: EnvDef, owner: 'player' | 'enemy'): number | undefined =>
  def.fixed === undefined ? undefined : times(def.fixed, sigilFactor(data, def, owner, def.fixed_scale ?? 'atk'));

/** A modifier's number `v` in the present land. One factor for the cards of both sides: they can hold the very same one. */
export function modScaled(data: JourneyData, def: ModDef, v: number): number {
  if (!def.scale || def.scale === 'cap') return v;
  const f = follow(data, ABYSS.mod_atk, ABYSS.mod_hit);
  return times(v, def.scale === 'atk' || def.scale === 'harm' ? f.atk : def.scale === 'hit' ? f.hit : def.scale === 'share' ? f.share : f.slow);
}
/** The most of it that counts (ModDef.cap); it follows the ATK of the enemies when it is damage (scale 'cap'). */
export const modCap = (data: JourneyData, def: ModDef): number | undefined =>
  def.cap === undefined ? undefined : def.scale === 'cap' ? times(def.cap, follow(data).atk) : def.cap;

/** Damage in % counts from the LP still left in the endless chapters, so no pile of sigils ends a duel in one blow. */
export const sharesOfLeft = (data: JourneyData) => (data.knobs?.abyss ?? 0) > 0;
/** The words for it (coming back to life keeps the starting LP). */
export function leftWords(text: string, lang: 'vi' | 'en'): string {
  if (lang === 'vi') return text.replace(/(mất [^.]*?% )LP lúc vào trận/g, '$1LP đang còn');
  return text.includes('comes back') ? text : text.replace(/% of starting LP/g, '% of the remaining LP').replace(/starting LP/g, 'remaining LP');
}
