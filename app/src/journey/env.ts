// Environment buffs (docs/journey/ENVIRONMENT_PLAN.md): rolling, combining duplicates and the
// rule cards a duel needs. A tier is 0..3 (common, rare, epic, legendary).

import type { EnvDef, EnvInst, FightKind, FloorRates, JourneyData, Lang } from './types.ts';
import { lpNum } from '../utils/num.ts';
import { countedGold, duelMark, goldTotal } from './cards.ts';
import type { Rng } from './rng.ts';
import { realmTier } from './world.ts';
import { fixedNumber, leftWords, scaled, sharesOfLeft } from './abyss.ts';

/** Codes of the rule cards of a duel: RULE_BASE + 1, + 2, ... */
export const RULE_BASE = 1_950_000_000;

export function envDef(data: JourneyData, id: string): EnvDef {
  const d = data.envDefs.get(id);
  if (!d) throw new Error(`Journey: unknown environment ${id}`);
  return d;
}

const livePool = (data: JourneyData) => data.env.defs.filter((d) => d.kind === 'pool' && !d.retired);
/** Every pool buff still in use, of any group (tests, fuzzing). */
export const poolIds = (data: JourneyData) => livePool(data).map((d) => d.id);
export const harmIds = (data: JourneyData) => data.env.defs.filter((d) => d.kind === 'harm' && !d.retired).map((d) => d.id);
/** What enemies roll from: pool buffs that help any deck (field ones too), never the player-only ones. */
export const broadPoolIds = (data: JourneyData) => livePool(data).filter((d) => !d.narrow && !d.player_only).map((d) => d.id);
/** Field buffs: the player gets them only from the field event. */
export const fieldIds = (data: JourneyData) => livePool(data).filter((d) => d.field).map((d) => d.id);
/** What the player is offered (start, elites, shop, altar, events): no field buffs, no combo-only tribe sigils,
 * nothing unique already owned. */
export function playerPoolIds(data: JourneyData, owned: readonly EnvInst[] = []): string[] {
  const have = new Set(owned.map((e) => e.id));
  return livePool(data)
    .filter((d) => !d.field && !d.combo && !(d.unique && have.has(d.id)))
    .map((d) => d.id);
}
/** Random gifts to the player (event gains, the special enemy's reward): the player's pool without narrow buffs. */
export const giftPoolIds = (data: JourneyData, owned: readonly EnvInst[] = []) =>
  playerPoolIds(data, owned).filter((id) => !envDef(data, id).narrow);

/** May the safety nets of the enemies on this floor turn a duel? The player's LP go from duel to duel, so on an easy road or
 * early on one lost lead can end the run: there the enemies only have small ones. */
const hardAt = (data: JourneyData, floor: number) => floor >= data.env.enemy_rage.strong;
/** The tier an enemy on `floor` may have of a sigil. */
export function tierAt(data: JourneyData, id: string, tier: number, floor: number): number {
  const from = envDef(data, id).hard_tier;
  return from === undefined || hardAt(data, floor) ? tier : Math.min(tier, Math.max(0, from - 1));
}

/** Sigils only enemies have. */
export const enemyOnlyIds = (data: JourneyData, floor = 99) =>
  data.env.defs
    .filter((d) => d.kind === 'enemy' && !d.retired && floor >= (d.from_floor ?? 1) && (d.hard_tier !== 0 || hardAt(data, floor)))
    .map((d) => d.id);

/** Value of a sigil at `tier` for its owner. */
export const envValueAt = (d: EnvDef, tier: number, owner: 'player' | 'enemy') => (owner === 'enemy' ? (d.values_enemy ?? d.values) : d.values)[tier];

/** Its value in the present land: the fixed numbers grow in the endless chapters (abyss.ts). */
export const envValue = (data: JourneyData, d: EnvDef, tier: number, owner: 'player' | 'enemy') => scaled(data, d, envValueAt(d, tier, owner), owner);

/** Roll weight: narrow buffs weigh less, rare single-tier ones more. */
export function envWeight(data: JourneyData, d: EnvDef): number {
  return d.weight ?? (d.narrow ? data.env.narrow_weight : 1);
}
/** Can this buff be offered at `tier`? Not at a tier that gives the same as the one below it. */
export const fitsTier = (d: EnvDef, tier: number) =>
  d.only_tier !== undefined ? d.only_tier === tier : tier === 0 || d.values[tier] !== d.values[tier - 1];

/** The next tier at which this buff really gets stronger, or null. */
export function nextTier(d: EnvDef, tier: number): number | null {
  if (d.only_tier !== undefined) return null;
  for (let t = tier + 1; t < d.values.length; t++) if (d.values[t] !== d.values[tier]) return t;
  return null;
}

/** Sigils that do the same as `id` under another name (an enemy's own one and one of the pool), itself included. */
export const twinIds = (data: JourneyData, id: string) => data.env.defs.filter((d) => d.text_vi === envDef(data, id).text_vi).map((d) => d.id);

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

/** One buff of `ids` (weighted) that exists at `tier`, or null. */
export function pickEnvAt(data: JourneyData, ids: readonly string[], tier: number, rng: Rng, weight = envWeight): string | null {
  const weights: Record<string, number> = {};
  for (const id of ids) {
    const d = envDef(data, id);
    if (fitsTier(d, tier)) weights[id] = weight(data, d);
  }
  return rng.weighted(weights);
}

/**
 * `count` buffs from `ids`, all different: each slot rolls its tier, then a buff (weighted) that exists at that
 * tier. A buff that exists at one tier only is offered at that tier.
 */
export function rollEnvs(
  data: JourneyData,
  ids: readonly string[],
  count: number,
  rates: number[],
  rng: Rng,
  minTier = 0,
  weight = envWeight,
): EnvInst[] {
  const left = [...ids];
  const out: EnvInst[] = [];
  while (out.length < count && left.length) {
    const tier = rollEnvTier(rates, rng, minTier);
    let id = pickEnvAt(data, left, tier, rng, weight);
    if (id === null) id = rng.pick(left);
    left.splice(left.indexOf(id), 1);
    out.push({ id, tier: envDef(data, id).only_tier ?? tier });
  }
  return out;
}

/** What fills the slots of an enemy after its own sigil (and the power of a boss), in this order: a sigil of the
 * shared pool, a trick only enemies know, or what they do when their LP get low (rage). */
type Filler = 'pool' | 'trick' | 'rage';
const FILL: Record<FightKind, Filler[]> = {
  fight: ['pool', 'trick', 'pool', 'trick', 'pool'],
  elite: ['rage', 'pool', 'trick', 'pool', 'trick', 'pool'],
  boss: ['rage', 'trick', 'pool', 'pool', 'trick', 'pool'],
};

/**
 * An enemy's sigils: its own one, then `slots` more (enemySlots, FILL) and `moreTricks` tricks on top. An enemy
 * with few of them gets the ones with short texts (enemy_simple), so a newcomer has little to read. A field sigil
 * helps the player too: an enemy with several sigils and a field one gets one more (once).
 */
export function enemyEnv(
  data: JourneyData,
  enemyId: string,
  kind: FightKind,
  floor: number,
  rng: Rng,
  slots = enemySlots(data, kind, floor),
  fit: readonly string[] = [],
  rage: readonly number[] = [],
  moreTricks = 0,
): EnvInst[] {
  const rates = ratesOn(data.env.rates.enemy, floor);
  const own = signatureOf(data, enemyId);
  // a core has one strength: always the top tier
  const sig = { id: own.id, tier: own.kind === 'core' ? own.values.length - 1 : rollEnvTier(rates, rng) };
  const list: EnvInst[] = [sig];
  const taken = new Set(twinIds(data, sig.id));
  const simple = data.env.enemy_simple;
  const easy = (ids: readonly string[]) => {
    if (slots > simple.slots) return ids;
    const short = ids.filter((id) => envDef(data, id).text_vi.length <= simple.chars && !envDef(data, id).field);
    return short.length ? short : ids;
  };
  // a slot of the pool: a sigil that fits the enemy's deck (enemyFitIds), else any broad one
  const pool = () => {
    const chosen = easy(fit).filter((id) => !taken.has(id));
    let e: EnvInst | undefined;
    if (chosen.length && rng.next() < data.env.enemy_fit.chance) {
      const id = rng.pick(chosen);
      e = { id, tier: envDef(data, id).only_tier ?? rollEnvTier(rates, rng) };
    } else e = rollEnvs(data, easy(broadPoolIds(data)).filter((id) => !taken.has(id)), 1, rates, rng)[0];
    if (!e) return;
    list.push(e);
    taken.add(e.id);
  };
  // tricks only enemies know; the ones that suit the character come up more often
  let tricks = moreTricks;
  let raging = false;
  const fill = FILL[kind].filter((f) => f !== 'rage' || rage.length > 0);
  for (const f of fill.slice(0, slots)) {
    if (f === 'pool') pool();
    else if (f === 'trick') tricks++;
    else raging = true;
  }
  if (slots > simple.slots && list.some((e) => envDef(data, e.id).field)) pool();
  const weight = (_: JourneyData, d: EnvDef) => (d.weight ?? 1) * (d.suits?.includes(enemyId) ? 5 : 1);
  list.push(...rollEnvs(data, enemyOnlyIds(data, floor), tricks, rates, rng, 0, weight));
  // elites and bosses do not go down quietly
  if (raging) list.push(rageOf(data, kind, floor, rng, rage, own));
  return list.map((e) => ({ ...e, tier: tierAt(data, e.id, e.tier, floor) }));
}

/** What an elite or a boss does when its LP run low: a small thing (not the same as its own sigil) on easy roads, else it calls
 * its cards. */
function rageOf(data: JourneyData, kind: FightKind, floor: number, rng: Rng, cards: readonly number[], own: EnvDef): EnvInst {
  if (!hardAt(data, floor)) {
    const mild = data.env.defs.filter((d) => d.kind === 'rage' && d.mild && !d.retired && d.fx !== own.fx);
    return { id: rng.pick(mild).id, tier: realmTier(floor) };
  }
  const tier = rollEnvTier(ratesOn(data.env.rates.enemy, floor), rng);
  if (kind === 'boss' && floor >= data.env.enemy_rage.wrath) return { id: 'R02', tier, cards: cards.slice(0, 2) };
  return { id: 'R01', tier, cards: [(kind === 'boss' || floor <= 8 ? cards[0] : cards[1]) ?? cards[0]] };
}

/** Sigils (besides its own and the power of a boss) an enemy of `kind` gets on `floor`. */
export function enemySlots(data: JourneyData, kind: FightKind, floor: number): number {
  const t = data.env.enemy_slots;
  return (t.find((r) => floor <= r.to_floor) ?? t[t.length - 1])[kind];
}

/**
 * Sigils that suit an enemy's deck (card ids): the ones of a tribe or an Attribute most monsters belong to,
 * Level 5+ sigils for a deck of big monsters, Spell/Trap sigils for a Spell/Trap heavy one, and low-Level
 * ones for a deck of small monsters. Combo sigils only when marked enemy_ok.
 */
export function enemyFitIds(data: JourneyData, deck: readonly number[]): string[] {
  const spec = data.env.enemy_fit;
  const cards = deck.map((id) => data.cards.get(id)).filter((c): c is NonNullable<typeof c> => !!c);
  const monsters = cards.filter((c) => c.type & 0x1);
  const out = new Set<string>();
  const shareOf = (test: (c: (typeof cards)[number]) => boolean) => (monsters.length ? monsters.filter(test).length / monsters.length : 0);
  for (const d of livePool(data)) {
    if (d.combo && !d.enemy_ok) continue;
    if (d.race !== undefined && shareOf((c) => ((c.race ?? 0) & d.race!) !== 0) >= spec.race_share) out.add(d.id);
    if (d.attribute !== undefined && shareOf((c) => ((c.attribute ?? 0) & d.attribute!) !== 0) >= spec.attribute_share) out.add(d.id);
  }
  const counts = {
    big: monsters.filter((c) => c.level >= 5).length,
    spell: cards.filter((c) => c.type & 0x2).length,
    trap: cards.filter((c) => c.type & 0x4).length,
  };
  const low = shareOf((c) => c.level <= 4);
  for (const r of spec.rules) {
    const have = r.count ? counts[r.count] : r.share === 'low' ? low : 0;
    if (have >= r.min) r.ids.forEach((id) => data.envDefs.has(id) && out.add(id));
  }
  return [...out];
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
    const values = insts.map((e) => envValue(data, def, e.tier, 'player'));
    let value: number;
    if (def.combine === 'reduce') value = Math.round(100 * (1 - values.reduce((a, v) => a * (1 - v / 100), 1)));
    else if (def.combine === 'increase') value = Math.round(100 * (values.reduce((a, v) => a * (1 + v / 100), 1) - 1));
    else if (def.combine === 'max') value = Math.max(...values);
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

const cardName = (data: JourneyData, id: number | undefined, lang: Lang) => {
  const c = id === undefined ? undefined : data.cards.get(id);
  return c ? (lang === 'en' ? c.name_en : c.name_vi || c.name_en) : '?';
};

const VERBS = 'activate add attack become call come control copy deal destroy discard draw drop flip forbid gain have hold lay leave lose pay put recover return rise send solve summon take use'.split(' ');
const third = (v: string) => (v === 'have' ? 'has' : v.endsWith('y') && v !== 'lay' && v !== 'pay' && v !== 'destroy' ? `${v.slice(0, -1)}ies` : `${v}s`);
const BASE = new Map(VERBS.map((v) => [third(v), v]));
/** One English template serves both sides: "{Me} gains" must read "You gain" and "The enemy gains". A side after of/to/by... is not the subject. */
const smooth = (text: string) =>
  text
    .replace(/(\w+ )?\b(you|the enemy) (\w+)(?:\(s\))?/gi, (all, before: string | undefined, who: string, verb: string) => {
      if (/^(of|to|by|for|on|at|from|against|with|costs?|makes?|lets?) $/i.test(before ?? '')) return all;
      const base = BASE.get(verb) ?? (VERBS.includes(verb) ? verb : undefined);
      const next = base && (who.toLowerCase() === 'you' ? base : third(base));
      return next ? `${before ?? ''}${who} ${next}` : all;
    })
    .replace(/\b(you|the enemy) ((?:Tribute or )?(?:Special |Normal |Tribute )?Summon)(?:\(s\)|s)?(?=[ ,.:])/gi, (_, who: string, what: string) => `${who} ${what}${who.toLowerCase() === 'you' ? '' : 's'}`)
    .replace(/\b(\w+)\(s\)(?= )/g, (all, verb: string, at: number, whole: string) => {
      const who = whole.slice(0, at).match(/you|the enemy/gi)?.pop()?.toLowerCase();
      return who && VERBS.includes(verb) ? (who === 'you' ? verb : third(verb)) : all;
    })
    .replace(/\bthe (field|side) of you\b/g, 'your $1')
    .replace(/\bthe (starting|remaining) LP of you\b/g, 'your $1 LP')
    .replace(/\bof you\b/g, 'of yours')
    .replace(/\bone of your by\b/g, 'one of yours by')
    .replace(/\b(\d+)((?: [\w/-]+){0,3}?) (\w+)\(s\)/g, (_, n: string, mid: string, what: string) => `${n}${mid} ${what}${n === '1' ? '' : 's'}`);

/** Name and effect text of a buff, worded for its owner as seen by the player. */
/** `gold`: text for a duel, where a per-gold buff shows its total for that much gold (env.value is still per 100 gold). */
export function envText(data: JourneyData, env: { id: string; value: number; n?: number; cards?: number[] }, owner: 'player' | 'enemy', lang: Lang, gold?: number) {
  const def = envDef(data, env.id);
  const forever = def.forever !== undefined && env.value >= def.forever;
  let template = (lang === 'en' ? (forever ? def.text_en_forever : def.text_en) : forever ? def.text_vi_forever : def.text_vi)!;
  if (gold !== undefined && def.per_gold) {
    template = (lang === 'en' ? def.text_en_duel : def.text_vi_duel) ?? template;
    template = template.replace(/\{g\}/g, lpNum(countedGold(gold)));
    env = { ...env, value: goldTotal(env.value, gold) };
  }
  if (sharesOfLeft(data)) template = leftWords(template, lang) + (def.deep_vi ? ` ${lang === 'en' ? def.deep_en : def.deep_vi}` : '');
  const words = WORDS[lang][owner];
  const rung = def.tier_value ? data.env.tiers[env.value - 1] : undefined;
  const shown = rung ? rung[lang] : lpNum(env.value);
  const text = template
    .replace(/\{v\}/g, shown)
    .replace(/\{n\}/g, lpNum(env.n ?? 0))
    .replace(/\{a\}/g, lpNum(fixedNumber(data, def, owner) ?? 0))
    .replace(/\{c([12])\}/g, (_, i: string) => cardName(data, env.cards?.[Number(i) - 1], lang))
    .replace(/\{(me|foe|my|their)\}/gi, (_, key: string) => {
      const word = words[key.toLowerCase()];
      return key[0] === key[0].toUpperCase() ? word[0].toUpperCase() + word.slice(1) : word;
    });
  return { name: lang === 'en' ? def.name_en : def.name_vi, text: lang === 'en' ? smooth(text) : text };
}

/** Text of one owned or offered buff (before any combining). */
export function instText(data: JourneyData, inst: EnvInst, owner: 'player' | 'enemy', lang: Lang) {
  return envText(data, { ...inst, value: envValue(data, envDef(data, inst.id), inst.tier, owner) }, owner, lang);
}

export interface RuleCard {
  code: number;
  env: string;
  value: number;
  name: string;
  /** starts with U+E000 + tier: the duel's card panel colours the name with it */
  text: string;
  /** extra numbers for the rule's script (B50/B51: the modifiers they hand out, see run.ts runtimeModData; rage: its cards) */
  data?: number[];
  /** what a growing sigil has collected before this duel, or the second number of a sigil (EnvDef.fixed) */
  n?: number;
  /** kind of its cut-in (EnvDef.fx) */
  fx?: string;
  /** the two answers of a sigil that makes the player choose */
  choice1?: string;
  choice2?: string;
}

/** The rule cards of one side of a duel; codes start after `used` (the other side's cards). */
const choiceTexts = ([a, b]: [string, string], v: number) => ({ choice1: a.replace('{v}', String(v)), choice2: b.replace('{v}', String(v)) });

/** `gold`: the player's gold; per-gold buffs then send their total for it. */
export function ruleCards(data: JourneyData, list: readonly EnvInst[], owner: 'player' | 'enemy', lang: Lang, used = 0, gold?: number): RuleCard[] {
  // one rule card per sigil owned: two of a kind are two sigils, both act and both are shown
  return list.map((e, i) => {
    const def = envDef(data, e.id);
    const base = envValue(data, def, e.tier, owner);
    const { name, text } = envText(data, { ...e, value: base }, owner, lang, gold);
    const value = gold !== undefined && def.per_gold ? goldTotal(base, gold) : base;
    return {
      code: RULE_BASE + used + i + 1,
      env: e.id,
      value,
      name,
      text: duelMark(e.tier, def.kind === 'harm') + text,
      ...(def.fx ? { fx: def.fx } : {}),
      ...(def.choice_vi && def.choice_en ? choiceTexts(lang === 'en' ? def.choice_en : def.choice_vi, value) : {}),
      ...(def.grow ? { n: e.n ?? 0 } : def.fixed !== undefined ? { n: fixedNumber(data, def, owner) } : {}),
      ...(e.cards ? { data: [...e.cards] } : {}),
    };
  });
}
