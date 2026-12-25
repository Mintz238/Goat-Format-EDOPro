// Card and modifier rules: which mods fit a card, tiers, adding mods, displayed stats and modifier lines.

import { lpNum } from '../utils/num.ts';
import { leftWords, modCap, modScaled, sharesOfLeft } from './abyss.ts';
import type { JCard, JourneyData, Lang, ModDef, ModInst, ModKind, ModOffer, RunCard, Tier } from './types.ts';
import { TIERS } from './types.ts';
import type { Rng } from './rng.ts';

const TYPE_MONSTER = 0x1;
const TYPE_SPELL = 0x2;
const TYPE_TRAP = 0x4;
const TYPE_NORMAL = 0x10;
const TYPE_FUSION = 0x40;
const TYPE_RITUAL = 0x80;
const TYPE_SPIRIT = 0x200;
const TYPE_QUICKPLAY = 0x10000;
const TYPE_CONTINUOUS = 0x20000;
const TYPE_FIELD = 0x80000;
const TYPE_FLIP = 0x200000;
const TYPE_SYNCHRO = 0x2000;
const TYPE_TOKEN = 0x4000;
const TYPE_XYZ = 0x800000;
const TYPE_LINK = 0x4000000;
const EXTRA_TYPES = TYPE_FUSION | TYPE_SYNCHRO | TYPE_XYZ | TYPE_LINK;

export const tierRank = (t: Tier) => TIERS.indexOf(t);
export const maxTier = (a: Tier, b: Tier): Tier => (tierRank(a) >= tierRank(b) ? a : b);

export function cardOf(data: JourneyData, id: number): JCard {
  const c = data.cards.get(id);
  if (!c) throw new Error(`Journey: card ${id} is not in the catalog`);
  return c;
}

export const isMonster = (c: JCard) => (c.type & TYPE_MONSTER) !== 0;
export const isSpellTrap = (c: JCard) => (c.type & (TYPE_SPELL | TYPE_TRAP)) !== 0;
export const isExtraDeck = (c: JCard) => (c.type & TYPE_MONSTER) !== 0 && (c.type & EXTRA_TYPES) !== 0;
export const isToken = (c: JCard) => (c.type & TYPE_TOKEN) !== 0;

export function tagsOf(data: JourneyData, id: number): string[] {
  return data.tags[String(id)] ?? [];
}

/** Same card for deck similarity (alternate artworks share rule_alias). */
export function ruleId(data: JourneyData, id: number): number {
  return data.cards.get(id)?.rule_alias || id;
}

export function modFits(data: JourneyData, mod: ModDef, id: number): boolean {
  const c = cardOf(data, id);
  const tags = tagsOf(data, id);
  const has = (bits: number) => (c.type & bits) !== 0;
  let groupOk = false;
  switch (mod.group) {
    case 'monster':
      groupOk = isMonster(c);
      break;
    case 'spelltrap':
      groupOk = isSpellTrap(c);
      break;
    case 'tribute_monster':
      // Tributed for: Level 5+ and not a monster that can only be Special Summoned
      groupOk = isMonster(c) && c.level >= 5 && !tags.includes('special_summon_only') && !has(TYPE_RITUAL);
      break;
    case 'persistent':
      groupOk = isSpellTrap(c) && tags.includes('persistent');
      break;
    case 'equip':
      groupOk = isSpellTrap(c) && tags.includes('equip');
      break;
    case 'continuous':
      groupOk = isSpellTrap(c) && has(TYPE_CONTINUOUS);
      break;
    case 'field':
      groupOk = has(TYPE_SPELL) && has(TYPE_FIELD);
      break;
    case 'quick': // cards that can be activated as Chain Link 2 or higher
      groupOk = has(TYPE_TRAP) || (has(TYPE_SPELL) && has(TYPE_QUICKPLAY));
      break;
    case 'normal_monster':
      groupOk = isMonster(c) && has(TYPE_NORMAL);
      break;
    case 'flip_monster':
      groupOk = isMonster(c) && has(TYPE_FLIP);
      break;
    case 'ritual_monster':
      groupOk = isMonster(c) && has(TYPE_RITUAL);
      break;
    case 'fusion_monster':
      groupOk = isMonster(c) && has(TYPE_FUSION);
      break;
    case 'spirit_monster':
      groupOk = isMonster(c) && has(TYPE_SPIRIT);
      break;
    case 'any':
      groupOk = isMonster(c) || isSpellTrap(c);
      break;
  }
  if (mod.require && !mod.require.some((t) => tags.includes(t))) return false;
  // summoned to the opponent's field (Lava Golem): most buffs would only help them
  if (mod.kind === 'buff' && !mod.for_owner && isMonster(c) && tags.includes('given_away')) return false;
  return groupOk && !mod.exclude.some((t) => tags.includes(t));
}

export const isDebuff = (data: JourneyData, inst: ModInst) => data.mods.get(inst.id)?.kind === 'debuff';
export const hasDebuff = (data: JourneyData, card: RunCard) => card.mods.some((m) => isDebuff(data, m));

/** Mods of one kind (buffs by default: everything the player can earn) that fit this card. `enemy`: without player-only mods. */
export function modsForCard(data: JourneyData, id: number, kind: ModKind = 'buff', enemy = false): ModDef[] {
  return data.modifiers.modifiers.filter((m) => m.kind === kind && !(enemy && m.player_only) && modFits(data, m, id));
}

/** Highest level index this card may reach for `mod`. -1 = none. */
export function maxLevelFor(data: JourneyData, mod: ModDef, id: number): number {
  const c = cardOf(data, id);
  let max = mod.levels.length - 1;
  if (mod.spirit_max_tier && tagsOf(data, id).includes('spirit')) {
    while (max >= 0 && tierRank(mod.levels[max].tier) > tierRank(mod.spirit_max_tier)) max--;
  }
  if (mod.impl === 'level_down') {
    while (max >= 0 && c.level - mod.levels[max].v < 1) max--;
  }
  if (mod.impl === 'level_up') {
    while (max >= 0 && c.level + mod.levels[max].v > 12) max--;
  }
  return max;
}

function tributes(level: number): number {
  return level >= 7 ? 2 : level >= 5 ? 1 : 0;
}

/** Tier of one mod level on one card (lighten becomes A when it lowers the tribute count). */
export function modTier(data: JourneyData, id: number, inst: ModInst): Tier {
  const mod = data.mods.get(inst.id);
  if (!mod) throw new Error(`Journey: unknown modifier ${inst.id}`);
  const base = mod.levels[inst.lv].tier;
  if (mod.tier_rule === 'A_if_fewer_tributes') {
    const lvl = cardOf(data, id).level;
    if (tributes(lvl - mod.levels[inst.lv].v) < tributes(lvl)) return maxTier(base, 'A');
  }
  return base;
}

/** Tier of a card = its best buff (C for a card without buffs). Debuffs do not count. */
export function cardTier(data: JourneyData, card: RunCard): Tier {
  return card.mods.reduce<Tier>((t, m) => (isDebuff(data, m) ? t : maxTier(t, modTier(data, card.base, m))), 'C');
}

function sCount(data: JourneyData, card: RunCard): number {
  return card.mods.filter((m) => modTier(data, card.base, m) === 'S').length;
}

/** Would adding `inst` keep the card within the "at most N tier-S mods" rule? */
function sRuleOk(data: JourneyData, card: RunCard, inst: ModInst): boolean {
  const limit = data.modifiers.rules.max_s_mods_per_card;
  return sCount(data, card) + (modTier(data, card.base, inst) === 'S' ? 1 : 0) <= limit;
}

/** Lightened and a Tribute Summon mod on one card: once it needs no Tribute, the other one would do nothing. */
function losesTribute(data: JourneyData, card: RunCard, inst: ModInst): boolean {
  const defs = [...card.mods, inst].map((m) => ({ mod: data.mods.get(m.id)!, v: modValue(data, m) }));
  const last = defs[defs.length - 1].mod;
  if (last.impl !== 'level_down' && last.group !== 'tribute_monster') return false;
  if (!defs.some(({ mod }) => mod.group === 'tribute_monster')) return false;
  const level = defs.reduce((l, { mod, v }) => (mod.impl === 'level_down' ? l - Number(v) : l), cardOf(data, card.base).level);
  return level < 5;
}

/** Every (mod, level) that could be given to this card as a new mod with exactly `tier`. */
export function newModCandidates(data: JourneyData, card: RunCard, tier: Tier, enemy = false): ModInst[] {
  const out: ModInst[] = [];
  for (const mod of modsForCard(data, card.base, 'buff', enemy)) {
    if (mod.once && card.mods.some((m) => m.id === mod.id)) continue;
    const max = maxLevelFor(data, mod, card.base);
    for (let lv = 0; lv <= max; lv++) {
      const inst = { id: mod.id, lv };
      if (modTier(data, card.base, inst) !== tier) continue;
      if (!sRuleOk(data, card, inst) || losesTribute(data, card, inst)) continue;
      out.push(inst);
      break; // lowest level with that tier
    }
  }
  return out;
}

/**
 * A new mod of `tier` for the card. When nothing fits that tier, the nearest lower tier is tried
 * first, then higher ones. Mods in `avoid` are only used when nothing else fits.
 * Returns null when the card cannot get any new mod.
 */
export function rollNewMod(
  data: JourneyData,
  card: RunCard,
  tier: Tier,
  rng: Rng,
  avoid: ReadonlySet<string> = new Set(),
  enemy = false,
): ModInst | null {
  const r = tierRank(tier);
  const order: Tier[] = [tier];
  for (let i = r - 1; i >= 0; i--) order.push(TIERS[i]);
  for (let i = r + 1; i < TIERS.length; i++) order.push(TIERS[i]);
  for (const strict of [true, false]) {
    for (const t of order) {
      const cands = newModCandidates(data, card, t, enemy).filter((m) => !strict || !avoid.has(m.id));
      if (cands.length) return rng.pick(cands);
    }
  }
  return null;
}

/** Could `card` take `inst` as a new mod (fits, level allowed, S rule; a `once` mod only if it is not on it yet)? */
export function canTakeMod(data: JourneyData, card: RunCard, inst: ModInst): boolean {
  const mod = data.mods.get(inst.id);
  if (!mod || mod.kind !== 'buff' || !modFits(data, mod, card.base)) return false;
  if (mod.once && card.mods.some((m) => m.id === inst.id)) return false;
  return inst.lv <= maxLevelFor(data, mod, card.base) && sRuleOk(data, card, inst) && !losesTribute(data, card, inst);
}

/**
 * One new mod that every card of `cards` can take (copies that will all get it), of `tier` or, when nothing fits,
 * the nearest lower tier, then higher ones up to `maxTier`. Null when none fits.
 */
export function rollSharedMod(data: JourneyData, cards: readonly RunCard[], tier: Tier, rng: Rng, top: Tier = 'S'): ModInst | null {
  if (!cards.length) return null;
  const r = Math.min(tierRank(tier), tierRank(top));
  const order: Tier[] = [];
  for (let i = r; i >= 0; i--) order.push(TIERS[i]);
  for (let i = r + 1; i <= tierRank(top); i++) order.push(TIERS[i]);
  for (const t of order) {
    const cands = newModCandidates(data, cards[0], t).filter(
      (m) => !data.mods.get(m.id)?.no_grant && cards.every((c) => canTakeMod(data, c, m)),
    );
    if (cands.length) return rng.pick(cands);
  }
  return null;
}

export function canGetAnyMod(data: JourneyData, id: number): boolean {
  return modsForCard(data, id).length > 0;
}

// ---------------------------------------------------------------- adding mods

/** Can this card (with its current mods) still get at least one new mod? */
/** One random debuff (any level) that fits the card and is not on it yet; null if none. */
export function rollDebuff(data: JourneyData, card: RunCard, rng: Rng): ModInst | null {
  const cands: ModInst[] = [];
  for (const mod of modsForCard(data, card.base, 'debuff')) {
    if (card.mods.some((m) => m.id === mod.id)) continue;
    const max = maxLevelFor(data, mod, card.base);
    for (let lv = 0; lv <= max; lv++) cands.push({ id: mod.id, lv });
  }
  return cands.length ? rng.pick(cands) : null;
}

export function canAddMod(data: JourneyData, card: RunCard): boolean {
  return TIERS.some((t) => newModCandidates(data, card, t).length > 0);
}

/**
 * "Add a mod" offers (rest, shop, events): `count` different cards of the deck (different variants),
 * each with one new mod of a tier rolled from `rates`. Mods are never raised or removed afterwards.
 */
export function modOffers(data: JourneyData, deck: RunCard[], count: number, rates: Record<Tier, number>, rng: Rng): ModOffer[] {
  const groups = groupDeck(deck).filter((g) => canAddMod(data, g.card));
  const out: ModOffer[] = [];
  for (const g of rng.shuffle(groups)) {
    if (out.length >= count) break;
    const tier = (rng.weighted(rates) ?? 'C') as Tier;
    // the offers show different mods when the cards allow it
    const mod = rollNewMod(data, g.card, tier, rng, new Set(out.map((o) => o.mod.id)));
    if (!mod) continue;
    const result = { ...cloneCard(g.card), mods: [...g.card.mods.map((m) => ({ ...m })), mod] };
    out.push({ index: rng.pick(g.indices), key: variantKey(g.card), mod, result, tier: modTier(data, g.card.base, mod) });
  }
  return out;
}

// ---------------------------------------------------------------- display

export interface CardView {
  atk: number;
  def: number;
  level: number;
  /** Effect text of each mod, in order */
  lines: string[];
  tier: Tier;
}

export function modValue(data: JourneyData, inst: ModInst): number {
  const mod = data.mods.get(inst.id)!;
  return modScaled(data, mod, mod.levels[inst.lv].v);
}

/** Gold above this counts for nothing in a duel: in the endless chapters a purse grows without end. */
export const GOLD_COUNTS = 1000;
export const countedGold = (gold: number) => Math.min(GOLD_COUNTS, Math.max(0, gold));
/** Total of a per-100-gold value for `gold`. */
export const goldTotal = (per100: number, gold: number) => Math.floor(countedGold(gold) / 100) * per100;
/** Mods whose value counts per 100 gold held when the duel starts. */
export const isGoldMod = (data: JourneyData, inst: ModInst) => data.mods.get(inst.id)?.impl === 'atk_per_100_gold';

/** Value a duel gets for the mod: per-gold mods get their total for `gold`. */
export function duelModValue(data: JourneyData, inst: ModInst, gold: number): number {
  const v = modValue(data, inst);
  return isGoldMod(data, inst) ? goldTotal(v, gold) : v;
}

export function modifyLine(data: JourneyData, inst: ModInst, lang: Lang): string {
  const mod = data.mods.get(inst.id)!;
  const v = modValue(data, inst);
  const text = lang === 'en' ? mod.text_en : mod.text_vi;
  return (sharesOfLeft(data) ? leftWords(text, lang) : text).split('{v}').join(typeof v === 'number' ? lpNum(v) : String(v)).split('{n}').join(lpNum(inst.n ?? 0)).split('{c}').join(lpNum(modCap(data, mod) ?? 0))
    // "draw 1 card(s)" → "draw 1 card"
    .replace(/\b(\d[\d,]*)((?: [\w/-]+){0,3}?) (\w+)\(s\)/g, (_, k: string, mid: string, what: string) => `${k}${mid} ${what}${k === '1' ? '' : 's'}`);
}

/** First character of a modifier's or sigil's text in a duel: U+E000 + tier, 4 more when it is harmful (the engine draws its gem). */
export const duelMark = (tier: number, harm: boolean): string => String.fromCharCode(0xe000 + tier + (harm ? 4 : 0));

/** Line written into the card text of a duel: the mark, then "name: effect". */
export function duelModLine(data: JourneyData, id: number, inst: ModInst, lang: Lang, gold?: number): string {
  const mod = data.mods.get(inst.id)!;
  let line = `${lang === 'en' ? mod.name_en : mod.name_vi}: ${modifyLine(data, inst, lang)}`;
  if (gold !== undefined && isGoldMod(data, inst)) line += ` (${lang === 'en' ? 'now' : 'hiện'} +${duelModValue(data, inst, gold)} ATK)`;
  return duelMark(tierRank(modTier(data, id, inst)), isDebuff(data, inst)) + line;
}

/** ATK, DEF and LP are 32-bit numbers in the duel engine: what a card has collected (journey_mods.lua MOST) and its numbers stay far below that. */
export const MOST_GROWN = 500_000_000;
export const grownBy = (n: number | undefined, more: number): number => Math.min(MOST_GROWN, (n ?? 0) + more);

/** Stats after mods, matching what Java writes into run.cdb (ATK/DEF "?" stay as they are). */
export function cardView(data: JourneyData, card: RunCard, lang: Lang): CardView {
  const c = cardOf(data, card.base);
  let atk = c.atk;
  let def = c.def;
  let level = c.level;
  // what the card (and other cards for it) collected during the run
  const give = (a: number, d: number) => {
    if (atk >= 0) atk = Math.max(0, atk + a);
    if (def >= 0) def = Math.max(0, def + d);
  };
  if (card.grow) give(card.grow.atk, card.grow.def);
  for (const m of card.mods) {
    const v = modValue(data, m);
    const grow = data.mods.get(m.id)!.grow;
    if (grow === 'atk' || grow === 'both') give(m.n ?? 0, grow === 'both' ? (m.n ?? 0) : 0);
    switch (data.mods.get(m.id)!.impl) {
      case 'stat_atk':
        if (atk >= 0) atk += v;
        break;
      case 'stat_atk_down':
        if (atk >= 0) atk = Math.max(0, atk - v);
        break;
      case 'stat_def':
        if (def >= 0) def += v;
        break;
      case 'stat_def_down':
        if (def >= 0) def = Math.max(0, def - v);
        break;
      case 'stat_both':
        if (atk >= 0) atk += v;
        if (def >= 0) def += v;
        break;
      case 'level_down':
        level = Math.max(1, level - v);
        break;
      case 'level_up':
        level = Math.min(12, level + v);
        break;
    }
  }
  return { atk: Math.min(atk, 2 * MOST_GROWN), def: Math.min(def, 2 * MOST_GROWN), level, lines: card.mods.map((m) => modifyLine(data, m, lang)), tier: cardTier(data, card) };
}

/** Is this copy exactly the printed card (no modifier, nothing collected)? */
export const isPlain = (card: RunCard) => card.mods.length === 0 && !card.grow;

/** Identity of a variant: same base + same mods in the same order + the same growth. */
export function variantKey(card: RunCard): string {
  const g = card.grow ? `|${card.grow.atk}/${card.grow.def}` : '';
  return card.base + '|' + card.mods.map((m) => `${m.id}:${m.lv}${m.n ? `+${m.n}` : ''}`).join(',') + g + (card.parcel ? '|parcel' : '');
}

export function cloneCard(card: RunCard): RunCard {
  return { base: card.base, mods: card.mods.map((m) => ({ ...m })), ...(card.grow ? { grow: { ...card.grow } } : {}), ...(card.parcel ? { parcel: true as const } : {}) };
}

/** Deck grouped for display: one entry per variant with its copy count and the index of each copy. */
export function groupDeck(deck: RunCard[]): { card: RunCard; count: number; indices: number[] }[] {
  const map = new Map<string, { card: RunCard; count: number; indices: number[] }>();
  deck.forEach((c, i) => {
    const k = variantKey(c);
    const g = map.get(k);
    if (g) {
      g.count++;
      g.indices.push(i);
    } else map.set(k, { card: c, count: 1, indices: [i] });
  });
  return [...map.values()];
}
