// Environment buffs (docs/journey/ENVIRONMENT_PLAN.md): rolling, combining duplicates and the
// rule cards a duel needs. A tier is 0..3 (common, rare, epic, legendary).

import type { EnvDef, EnvInst, FightKind, FloorRates, JourneyData, Lang } from './types.ts';
import type { Rng } from './rng.ts';

/** Codes of the rule cards of a duel: RULE_BASE + 1, + 2, ... */
export const RULE_BASE = 1_950_000_000;

export function envDef(data: JourneyData, id: string): EnvDef {
  const d = data.envDefs.get(id);
  if (!d) throw new Error(`Journey: unknown environment ${id}`);
  return d;
}

export const poolIds = (data: JourneyData) => data.env.defs.filter((d) => d.kind === 'pool' && !d.retired).map((d) => d.id);
export const harmIds = (data: JourneyData) => data.env.defs.filter((d) => d.kind === 'harm' && !d.retired).map((d) => d.id);
/** Pool buffs that help any deck: what enemies and random gifts roll from. */
export const broadPoolIds = (data: JourneyData) => data.env.defs.filter((d) => d.kind === 'pool' && !d.narrow && !d.retired).map((d) => d.id);

/** An enemy's own buff: its signature one, or the core of a special enemy. */
export function signatureOf(data: JourneyData, enemyId: string): EnvDef {
  const d = data.env.defs.find((x) => (x.kind === 'signature' || x.kind === 'core') && x.enemy === enemyId);
  if (!d) throw new Error(`Journey: enemy ${enemyId} has no environment`);
  return d;
}

export function ratesOn(table: FloorRates[], floor: number): number[] {
  return (table.find((r) => floor <= r.to_floor) ?? table[table.length - 1]).rates;
}

/** A tier rolled with `rates`, restricted to minTier and above (the highest tier if none of those has a rate). */
export function rollEnvTier(rates: number[], rng: Rng, minTier = 0): number {
  const total = rates.reduce((a, r, i) => a + (i >= minTier ? r : 0), 0);
  if (total <= 0) return rates.length - 1;
  let x = rng.next() * total;
  for (let i = minTier; i < rates.length; i++) {
    x -= rates[i];
    if (x < 0 && rates[i] > 0) return i;
  }
  return rates.length - 1;
}

/** `count` buffs from `ids`, all different, each with its own tier roll. */
export function rollEnvs(ids: string[], count: number, rates: number[], rng: Rng, minTier = 0): EnvInst[] {
  return rng
    .shuffle(ids)
    .slice(0, count)
    .map((id) => ({ id, tier: rollEnvTier(rates, rng, minTier) }));
}

/** An enemy's buffs: its signature one, then `extra` random ones from the shared pool. */
export function enemyEnv(data: JourneyData, enemyId: string, kind: FightKind, floor: number, rng: Rng, extra = data.env.enemy_extra[kind]): EnvInst[] {
  const rates = ratesOn(data.env.rates.enemy, floor);
  const own = signatureOf(data, enemyId);
  // a core has one strength: always the top tier
  const sig = { id: own.id, tier: own.kind === 'core' ? own.values.length - 1 : rollEnvTier(rates, rng) };
  return [sig, ...rollEnvs(broadPoolIds(data), extra, rates, rng)];
}

export interface CombinedEnv {
  id: string;
  /** all duplicates together */
  value: number;
  /** highest tier owned */
  tier: number;
  count: number;
}

/**
 * Duplicates of one buff become one line: flat numbers add up, percentages multiply
 * (two 30% reductions leave 0.7 × 0.7 = 49% of the damage).
 */
export function combineEnv(data: JourneyData, list: readonly EnvInst[]): CombinedEnv[] {
  const groups = new Map<string, EnvInst[]>();
  for (const e of list) groups.set(e.id, [...(groups.get(e.id) ?? []), e]);
  return [...groups].map(([id, insts]) => {
    const def = envDef(data, id);
    const values = insts.map((e) => def.values[e.tier]);
    let value: number;
    if (def.combine === 'reduce') value = Math.round(100 * (1 - values.reduce((a, v) => a * (1 - v / 100), 1)));
    else if (def.combine === 'increase') value = Math.round(100 * (values.reduce((a, v) => a * (1 + v / 100), 1) - 1));
    else value = values.reduce((a, v) => a + v, 0);
    if (def.forever) value = Math.min(def.forever, value);
    if (id === 'B12') value = Math.min(data.env.hand_cap.more, value);
    if (id === 'H04') value = Math.min(data.env.hand_cap.fewer, value);
    return { id, value, tier: Math.max(...insts.map((e) => e.tier)), count: insts.length };
  });
}

/** Cards added to (or removed from) a side's opening hand. */
export function handBonus(data: JourneyData, list: readonly EnvInst[]): number {
  const value = (id: string) => combineEnv(data, list).find((c) => c.id === id)?.value ?? 0;
  return value('B12') - value('H04');
}

const WORDS: Record<Lang, Record<'player' | 'enemy', Record<string, string>>> = {
  vi: {
    player: { me: 'bạn', foe: 'địch', my: 'bạn', their: 'địch' },
    enemy: { me: 'địch', foe: 'bạn', my: 'địch', their: 'bạn' },
  },
  en: {
    player: { me: 'you', foe: 'the enemy', my: 'your', their: "the enemy's" },
    enemy: { me: 'the enemy', foe: 'you', my: "the enemy's", their: 'your' },
  },
};

/** Name and effect text of a buff, worded for its owner as seen by the player. */
export function envText(data: JourneyData, env: { id: string; value: number }, owner: 'player' | 'enemy', lang: Lang) {
  const def = envDef(data, env.id);
  const forever = def.forever !== undefined && env.value >= def.forever;
  const template = (lang === 'en' ? (forever ? def.text_en_forever : def.text_en) : forever ? def.text_vi_forever : def.text_vi)!;
  const words = WORDS[lang][owner];
  const text = template
    .replace(/\{v\}/g, String(env.value))
    .replace(/\{(me|foe|my|their)\}/gi, (_, key: string) => {
      const word = words[key.toLowerCase()];
      return key[0] === key[0].toUpperCase() ? word[0].toUpperCase() + word.slice(1) : word;
    });
  return { name: lang === 'en' ? def.name_en : def.name_vi, text };
}

/** Text of one owned or offered buff (before any combining). */
export function instText(data: JourneyData, inst: EnvInst, owner: 'player' | 'enemy', lang: Lang) {
  return envText(data, { id: inst.id, value: envDef(data, inst.id).values[inst.tier] }, owner, lang);
}

export interface RuleCard {
  code: number;
  env: string;
  value: number;
  name: string;
  /** starts with U+E000 + tier: the duel's card panel colours the name with it */
  text: string;
}

/** The rule cards of one side of a duel; codes start after `used` (the other side's cards). */
export function ruleCards(data: JourneyData, list: readonly EnvInst[], owner: 'player' | 'enemy', lang: Lang, used = 0): RuleCard[] {
  return combineEnv(data, list).map((c, i) => {
    const { name, text } = envText(data, c, owner, lang);
    return { code: RULE_BASE + used + i + 1, env: c.id, value: c.value, name, text: String.fromCharCode(0xe000 + c.tier) + text };
  });
}
