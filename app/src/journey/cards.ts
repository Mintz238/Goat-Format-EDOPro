// Card and modifier rules: which mods fit a card, tiers, upgrades, displayed stats and MODIFY lines.

import type { JCard, JourneyData, Lang, ModDef, ModInst, RunCard, Tier } from './types.ts';
import { TIERS } from './types.ts';
import type { Rng } from './rng.ts';

const TYPE_MONSTER = 0x1;
const TYPE_SPELL = 0x2;
const TYPE_TRAP = 0x4;
const TYPE_FUSION = 0x40;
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
  let groupOk = false;
  switch (mod.group) {
    case 'monster':
      groupOk = isMonster(c);
      break;
    case 'spelltrap':
      groupOk = isSpellTrap(c);
      break;
    case 'persistent':
      groupOk = isSpellTrap(c) && tags.includes('persistent');
      break;
    case 'equip':
      groupOk = isSpellTrap(c) && tags.includes('equip');
      break;
  }
  return groupOk && !mod.exclude.some((t) => tags.includes(t));
}

export function modsForCard(data: JourneyData, id: number): ModDef[] {
  return data.modifiers.modifiers.filter((m) => modFits(data, m, id));
}

/** Highest level index this card may reach for `mod`. -1 = none. */
export function maxLevelFor(data: JourneyData, mod: ModDef, id: number): number {
  const c = cardOf(data, id);
  let max = mod.levels.length - 1;
  if (mod.spirit_max_tier && tagsOf(data, id).includes('spirit')) {
    while (max >= 0 && tierRank(mod.levels[max].tier) > tierRank(mod.spirit_max_tier)) max--;
  }
  if (mod.id === 'lighten') {
    while (max >= 0 && c.level - mod.levels[max].v < 1) max--;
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

/** Tier of a card = its best mod (C for a card without mods). */
export function cardTier(data: JourneyData, card: RunCard): Tier {
  return card.mods.reduce<Tier>((t, m) => maxTier(t, modTier(data, card.base, m)), 'C');
}

function sCount(data: JourneyData, card: RunCard): number {
  return card.mods.filter((m) => modTier(data, card.base, m) === 'S').length;
}

/** Would adding/raising `inst` keep the card within the "at most N tier-S mods" rule? */
function sRuleOk(data: JourneyData, card: RunCard, inst: ModInst, replacing: number | null): boolean {
  const limit = data.modifiers.rules.max_s_mods_per_card;
  const others = card.mods.filter((_, i) => i !== replacing);
  const count = sCount(data, { base: card.base, mods: others }) + (modTier(data, card.base, inst) === 'S' ? 1 : 0);
  return count <= limit;
}

/** Every (mod, level) that could be given to this card as a new mod with exactly `tier`. */
export function newModCandidates(data: JourneyData, card: RunCard, tier: Tier): ModInst[] {
  const out: ModInst[] = [];
  for (const mod of modsForCard(data, card.base)) {
    if (card.mods.some((m) => m.id === mod.id)) continue;
    const max = maxLevelFor(data, mod, card.base);
    for (let lv = 0; lv <= max; lv++) {
      const inst = { id: mod.id, lv };
      if (modTier(data, card.base, inst) !== tier) continue;
      if (!sRuleOk(data, card, inst, null)) continue;
      out.push(inst);
      break; // lowest level with that tier
    }
  }
  return out;
}

/**
 * A new mod of `tier` for the card. When nothing fits that tier, the nearest lower tier is tried
 * first, then higher ones. Returns null when the card cannot get any new mod.
 */
export function rollNewMod(data: JourneyData, card: RunCard, tier: Tier, rng: Rng): ModInst | null {
  const r = tierRank(tier);
  const order: Tier[] = [tier];
  for (let i = r - 1; i >= 0; i--) order.push(TIERS[i]);
  for (let i = r + 1; i < TIERS.length; i++) order.push(TIERS[i]);
  for (const t of order) {
    const cands = newModCandidates(data, card, t);
    if (cands.length) return rng.pick(cands);
  }
  return null;
}

export function canGetAnyMod(data: JourneyData, id: number): boolean {
  return modsForCard(data, id).length > 0;
}

// ---------------------------------------------------------------- upgrades

export type UpgradeOption =
  | { kind: 'step'; index: number; result: RunCard; tier: Tier }
  | { kind: 'new'; mod: ModInst; result: RunCard; tier: Tier };

/**
 * Ways to upgrade a card by one step: raise one existing mod one level, or add one new mod
 * (lowest tier available, normally C). The new mod is chosen with `rng`, so pass a derived RNG
 * when the same preview must be shown again later.
 */
export function upgradeOptions(data: JourneyData, card: RunCard, rng: Rng): UpgradeOption[] {
  const out: UpgradeOption[] = [];
  card.mods.forEach((m, i) => {
    const mod = data.mods.get(m.id);
    if (!mod) return;
    if (m.lv + 1 > maxLevelFor(data, mod, card.base)) return;
    const inst = { id: m.id, lv: m.lv + 1 };
    if (!sRuleOk(data, card, inst, i)) return;
    const result = { base: card.base, mods: card.mods.map((x, j) => (j === i ? inst : { ...x })) };
    out.push({ kind: 'step', index: i, result, tier: modTier(data, card.base, inst) });
  });
  const fresh = rollNewMod(data, card, data.economy.rest.unmodded_gets_random_tier, rng);
  if (fresh) {
    out.push({
      kind: 'new',
      mod: fresh,
      result: { base: card.base, mods: [...card.mods.map((x) => ({ ...x })), fresh] },
      tier: modTier(data, card.base, fresh),
    });
  }
  return out;
}

// ---------------------------------------------------------------- display

export interface CardView {
  atk: number;
  def: number;
  level: number;
  /** "MODIFY: ..." lines, one per mod in order */
  lines: string[];
  tier: Tier;
}

export function modValue(data: JourneyData, inst: ModInst): number {
  return data.mods.get(inst.id)!.levels[inst.lv].v;
}

export function modifyLine(data: JourneyData, inst: ModInst, lang: Lang): string {
  const mod = data.mods.get(inst.id)!;
  const v = mod.levels[inst.lv].v;
  const name = lang === 'en' ? mod.name_en : mod.name_vi;
  const text = (lang === 'en' ? mod.text_en : mod.text_vi).split('{v}').join(String(v));
  return `${data.modifiers.rules.modify_prefix} ${name} — ${text}`;
}

/** Stats after mods, matching what Java writes into run.cdb (ATK/DEF "?" stay as they are). */
export function cardView(data: JourneyData, card: RunCard, lang: Lang): CardView {
  const c = cardOf(data, card.base);
  let atk = c.atk;
  let def = c.def;
  let level = c.level;
  for (const m of card.mods) {
    const v = modValue(data, m);
    if (m.id === 'power' && atk >= 0) atk += v;
    else if (m.id === 'armor' && def >= 0) def += v;
    else if (m.id === 'lighten') level = Math.max(1, level - v);
  }
  return { atk, def, level, lines: card.mods.map((m) => modifyLine(data, m, lang)), tier: cardTier(data, card) };
}

/** Identity of a variant: same base + same mods in the same order. */
export function variantKey(card: RunCard): string {
  return card.base + '|' + card.mods.map((m) => `${m.id}:${m.lv}`).join(',');
}

export function cloneCard(card: RunCard): RunCard {
  return { base: card.base, mods: card.mods.map((m) => ({ ...m })) };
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
