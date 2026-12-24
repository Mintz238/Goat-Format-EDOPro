// Reward cards, shop stock and Fusion/Ritual bundles.
// Reward cards come from the template decks (character + meta decks): 2 from the 2 templates most similar
// to the run deck, 1 from a random template ranked 3-6. Before the first pick, templates are random.
// The first card (and some others, economy.json fit_chance) is one the deck needs: it works with its cards, does a job
// the deck lacks, or belongs to a formula of the opened packs (synergy.ts).
// Template names are never shown to the player.

import type { BundleOffer, JourneyData, Offer, RewardSource, RunCard, TemplateDeck, Tier } from './types.ts';
import type { Rng } from './rng.ts';
import { bridgeCards, deckCheck, fitScore } from './synergy.ts';
import { canGetAnyMod, cardTier, isExtraDeck, isToken, rollNewMod, ruleId } from './cards.ts';

/** Share of the template's cards that the run deck also has (copies counted, alternate arts merged). */
export function similarity(data: JourneyData, deck: RunCard[], tpl: TemplateDeck): number {
  const have = new Map<number, number>();
  for (const c of deck) {
    const id = ruleId(data, c.base);
    have.set(id, (have.get(id) ?? 0) + 1);
  }
  const need = new Map<number, number>();
  const cards = [...tpl.main, ...tpl.extra];
  for (const id of cards) {
    const r = ruleId(data, id);
    need.set(r, (need.get(r) ?? 0) + 1);
  }
  let overlap = 0;
  for (const [id, n] of need) overlap += Math.min(n, have.get(id) ?? 0);
  return cards.length ? overlap / cards.length : 0;
}

/** Templates from most to least similar; ties are broken randomly. */
export function rankTemplates(data: JourneyData, deck: RunCard[], rng: Rng): TemplateDeck[] {
  return rng
    .shuffle(data.templates)
    .map((t) => ({ t, s: similarity(data, deck, t) }))
    .sort((x, y) => y.s - x.s)
    .map((x) => x.t);
}

/** One template per reward slot. */
export function rewardTemplates(data: JourneyData, deck: RunCard[], picks: number, rng: Rng): TemplateDeck[] {
  const n = data.economy.reward_choices;
  if (picks === 0) return rng.shuffle(data.templates).slice(0, n);
  const ranked = rankTemplates(data, deck, rng);
  const top = data.economy.reward_slots.top_similar;
  const out = ranked.slice(0, Math.min(top, n));
  const [lo, hi] = data.economy.reward_slots.random_rank_range;
  const pool = ranked.slice(lo - 1, hi).filter((t) => !out.includes(t));
  while (out.length < n) {
    const left = pool.length ? pool : ranked.filter((t) => !out.includes(t));
    if (!left.length) break;
    const t = rng.pick(left);
    out.push(t);
    pool.splice(pool.indexOf(t), 1);
  }
  return out;
}

export function rollTier(data: JourneyData, source: RewardSource, rng: Rng, floor = 1): Tier {
  const late = data.economy.tier_rates_late;
  const rates = source === 'fight' && floor >= late.from_floor ? late.fight : data.economy.tier_rates[source];
  return (rng.weighted(rates) ?? 'C') as Tier;
}

/** A main-deck card from the template that can carry a mod and is not in `avoid`. */
function pickTemplateCard(data: JourneyData, tpl: TemplateDeck, avoid: Set<number>, rng: Rng): number | null {
  const pool = [...new Set(tpl.main)].filter((id) => {
    const c = data.cards.get(id);
    // Polymerization only comes from polyOffer (the deck must be able to fuse)
    return !!c && !isExtraDeck(c) && !isToken(c) && !isPoly(data, id) && !avoid.has(ruleId(data, id)) && canGetAnyMod(data, id);
  });
  return pool.length ? rng.pick(pool) : null;
}

/** A modded card of `tier` (or the nearest tier the card allows) from the template. */
function makeOffer(data: JourneyData, tpl: TemplateDeck, tier: Tier, avoid: Set<number>, rng: Rng, price = 0): Offer | null {
  const id = pickTemplateCard(data, tpl, avoid, rng);
  if (id === null) return null;
  const card: RunCard = { base: id, mods: [] };
  const mod = rollNewMod(data, card, tier, rng);
  if (!mod) return null;
  card.mods.push(mod);
  avoid.add(ruleId(data, id));
  return { card, tier: cardTier(data, card), price, sold: false };
}

/**
 * The cards offered after a win (or by an event). `forcedTier` replaces the tier roll
 * (Blood Pact gives tier-A cards). `polySkips` (run.polySkips) lets Polymerization take the place of one offer
 * (polyOffer); without it, as for events, it never shows up.
 */
export function rewardOffers(
  data: JourneyData,
  deck: RunCard[],
  picks: number,
  source: RewardSource,
  rng: Rng,
  forcedTier?: Tier,
  floor = 1,
  polySkips?: number,
  /** packs opened in the draft */
  opened: readonly string[] = [],
): Offer[] {
  const templates = rewardTemplates(data, deck, picks, rng);
  const avoid = new Set<number>();
  const out: Offer[] = [];
  for (const tpl of templates) {
    const tier = forcedTier ?? rollTier(data, source, rng, floor);
    const offer =
      fitOffer(data, deck, opened, out.length === 0, tier, avoid, rng) ??
      linkedOffer(data, deck, tier, avoid, rng) ??
      makeOffer(data, tpl, tier, avoid, rng) ??
      anyTemplateOffer(data, tier, avoid, rng);
    if (offer) out.push(offer);
  }
  if (polySkips !== undefined && out.length > 0 && rng.next() < polyChance(data, deck, polySkips)) {
    const i = rng.int(0, out.length - 1);
    const poly = polyOffer(data, out[i].tier, rng);
    if (poly) out[i] = poly;
  }
  return out;
}

/**
 * Cards linked by name to the deck: a card whose text names a card of the deck (Lord of D. in the deck:
 * The Flute of Summoning Dragon), or a card named by one (the Flute: Lord of D.). Only cards rewards can
 * give anyway (template decks and packs).
 */
export function linkedCards(data: JourneyData, deck: RunCard[]): number[] {
  const have = new Set(deck.map((c) => ruleId(data, c.base)));
  const pool = new Set<number>();
  for (const t of data.templates) t.main.forEach((id) => pool.add(id));
  for (const p of data.packs) p.cards.forEach((id) => pool.add(id));
  const out = new Set<number>();
  for (const id of pool) {
    if (have.has(ruleId(data, id))) continue;
    if ((data.links[String(id)] ?? []).some((n) => have.has(ruleId(data, n)))) out.add(id);
  }
  for (const c of deck) {
    for (const n of data.links[String(c.base)] ?? []) if (pool.has(n) && !have.has(ruleId(data, n))) out.add(n);
  }
  return [...out].filter((id) => {
    const c = data.cards.get(id);
    return !!c && !isExtraDeck(c) && !isToken(c) && !isPoly(data, id) && canGetAnyMod(data, id);
  });
}

/** Cards rewards and shops may offer because the deck needs them, with the number of template decks that play each. */
const fitPools = new WeakMap<object, Map<number, number>>();
function fitPool(data: JourneyData): Map<number, number> {
  let pool = fitPools.get(data.synergy);
  if (!pool) {
    pool = new Map();
    for (const t of data.templates) for (const id of new Set(t.main)) pool.set(id, (pool.get(id) ?? 0) + 1);
    for (const list of [...data.packs, ...data.synergy.formulas]) for (const id of list.cards) if (!pool.has(id)) pool.set(id, 0);
    for (const id of [...pool.keys()]) {
      const c = data.cards.get(id);
      if (!c || isExtraDeck(c) || isToken(c) || isPoly(data, id) || !canGetAnyMod(data, id)) pool.delete(id);
    }
    fitPools.set(data.synergy, pool);
  }
  return pool;
}
/** A deck needs this much help from a card (fitScore) before it is offered for that. */
const FIT_MIN = 4;

/** With chance fit_chance, a modded card the deck needs: the more it helps and the more decks play it, the likelier. */
function fitOffer(data: JourneyData, deck: RunCard[], opened: readonly string[], first: boolean, tier: Tier, avoid: Set<number>, rng: Rng, price = 0): Offer | null {
  if (rng.next() >= data.economy.fit_chance[first ? 'first' : 'other']) return null;
  const check = deckCheck(data, deck);
  const bridge = bridgeCards(data, opened);
  const weights: Record<string, number> = {};
  for (const [id, decks] of fitPool(data)) {
    if (avoid.has(ruleId(data, id))) continue;
    const score = fitScore(data, deck, check, bridge, id);
    if (score >= FIT_MIN) weights[id] = (score - FIT_MIN + 1) * (1 + Math.min(decks, 10) / 4);
  }
  const pick = rng.weighted(weights);
  if (pick === null) return null;
  const card: RunCard = { base: Number(pick), mods: [] };
  const mod = rollNewMod(data, card, tier, rng);
  if (!mod) return null;
  card.mods.push(mod);
  avoid.add(ruleId(data, card.base));
  return { card, tier: cardTier(data, card), price, sold: false };
}

/** With chance link_chance, a modded card linked by name to the deck (linkedCards). */
function linkedOffer(data: JourneyData, deck: RunCard[], tier: Tier, avoid: Set<number>, rng: Rng, price = 0): Offer | null {
  if (rng.next() >= (data.economy.link_chance ?? 0)) return null;
  const ids = linkedCards(data, deck).filter((id) => !avoid.has(ruleId(data, id)));
  if (!ids.length) return null;
  const id = rng.pick(ids);
  const card: RunCard = { base: id, mods: [] };
  const mod = rollNewMod(data, card, tier, rng);
  if (!mod) return null;
  card.mods.push(mod);
  avoid.add(ruleId(data, id));
  return { card, tier: cardTier(data, card), price, sold: false };
}

/** The card id of Polymerization (the spell the Fusion bundles need), if any. */
export function polyId(data: JourneyData): number | undefined {
  return data.bundles.fusion.find((b) => b.spells.length)?.spells[0];
}

/** Is `base` Polymerization (any alternate art)? */
export function isPoly(data: JourneyData, base: number): boolean {
  const p = polyId(data);
  return p !== undefined && ruleId(data, base) === ruleId(data, p);
}

/**
 * Chance that a shop or a fight reward carries Polymerization: 0 unless the deck can fuse (canFuse); with the
 * card already in the deck `poly.chance_owned`, else `poly.chance`, halved (skip_factor) for every time it was
 * offered and not taken (run.polySkips).
 */
export function polyChance(data: JourneyData, deck: RunCard[], skips: number): number {
  const p = data.economy.poly;
  if (!canFuse(data, deck)) return 0;
  const owned = deck.some((c) => isPoly(data, c.base));
  return (owned ? p.chance_owned : p.chance) * Math.pow(p.skip_factor, Math.max(0, skips));
}

/** Polymerization with a mod of `tier` (or the nearest tier it can take); null if it cannot carry a mod. */
export function polyOffer(data: JourneyData, tier: Tier, rng: Rng, price = 0): Offer | null {
  const base = polyId(data);
  if (base === undefined || !data.cards.has(base)) return null;
  const card: RunCard = { base, mods: [] };
  const mod = rollNewMod(data, card, tier, rng);
  if (!mod) return null;
  card.mods.push(mod);
  return { card, tier: cardTier(data, card), price, sold: false, poly: true };
}

/** The deck holds every material of at least one Fusion that Polymerization summons. */
export function canFuse(data: JourneyData, deck: RunCard[]): boolean {
  const have = new Map<number, number>();
  for (const c of deck) {
    const id = ruleId(data, c.base);
    have.set(id, (have.get(id) ?? 0) + 1);
  }
  return data.bundles.fusion.some((b) => {
    if (!b.spells.length) return false;
    const need = new Map<number, number>();
    for (const m of b.materials) need.set(ruleId(data, m), (need.get(ruleId(data, m)) ?? 0) + 1);
    return [...need].every(([id, n]) => (have.get(id) ?? 0) >= n);
  });
}

function anyTemplateOffer(data: JourneyData, tier: Tier, avoid: Set<number>, rng: Rng, price = 0): Offer | null {
  for (const tpl of rng.shuffle(data.templates)) {
    const o = makeOffer(data, tpl, tier, avoid, rng, price);
    if (o) return o;
  }
  return null;
}

/** One random card on the deck's theme (Forgotten Grave): a top-6 template, tier rolled like an event. */
export function randomThemedCard(data: JourneyData, deck: RunCard[], picks: number, rng: Rng): RunCard | null {
  const ranked = picks === 0 ? rng.shuffle(data.templates) : rankTemplates(data, deck, rng);
  const tpl = rng.pick(ranked.slice(0, Math.max(1, data.economy.reward_slots.random_rank_range[1])));
  const tier = rollTier(data, 'event', rng);
  const o = makeOffer(data, tpl, tier, new Set(), rng) ?? anyTemplateOffer(data, tier, new Set(), rng);
  return o ? o.card : null;
}

/**
 * Shop stock: `cards_offered` cards from the 6 most similar templates (random templates before the
 * first pick). Tiers use the event rates; tier S is never sold (sells_tier_s = false).
 */
export function shopStock(data: JourneyData, deck: RunCard[], picks: number, rng: Rng, polySkips = 0, opened: readonly string[] = []): Offer[] {
  const shop = data.economy.shop;
  const ranked = picks === 0 ? rng.shuffle(data.templates) : rankTemplates(data, deck, rng);
  const pool = ranked.slice(0, Math.max(1, data.economy.reward_slots.random_rank_range[1]));
  const avoid = new Set<number>();
  const out: Offer[] = [];
  for (let i = 0; i < shop.cards_offered; i++) {
    let tier = rollTier(data, 'event', rng);
    if (tier === 'S' && !shop.sells_tier_s) tier = 'A';
    const o =
      fitOffer(data, deck, opened, i === 0, tier, avoid, rng) ??
      linkedOffer(data, deck, tier, avoid, rng) ??
      makeOffer(data, rng.pick(pool), tier, avoid, rng) ??
      anyTemplateOffer(data, tier, avoid, rng);
    if (!o) continue;
    if (o.tier === 'S' && !shop.sells_tier_s) continue;
    o.price = shop.card_price[o.tier] ?? shop.card_price.A ?? 0;
    out.push(o);
  }
  // Polymerization used to be sold by the Fusion shop only: with all materials of a Fusion in the deck,
  // any shop may sell it too (the Fusion itself waits in the virtual Fusion pool). Chance: polyChance.
  if (rng.next() < polyChance(data, deck, polySkips)) {
    let tier = rollTier(data, 'event', rng);
    if (tier === 'S' && !shop.sells_tier_s) tier = 'A';
    const o = polyOffer(data, tier, rng);
    if (o && !(o.tier === 'S' && !shop.sells_tier_s)) {
      o.price = shop.card_price[o.tier] ?? shop.card_price.A ?? 0;
      out.push(o);
    }
  }
  return out;
}

export function bundleStock(data: JourneyData, rng: Rng): BundleOffer[] {
  const fs = data.economy.fusion_shop;
  const all: BundleOffer[] = [
    ...data.bundles.fusion.map((b) => ({ kind: 'fusion' as const, id: b.id, price: fs.fusion_price, sold: false })),
    ...data.bundles.ritual.map((b) => ({ kind: 'ritual' as const, id: b.id, price: fs.ritual_price, sold: false })),
  ];
  return rng.shuffle(all).slice(0, fs.bundles_offered);
}

/** Cards a bundle adds: materials, the Fusion/Ritual monster and its Spell, one copy each, no mods. */
export function bundleCards(data: JourneyData, offer: Pick<BundleOffer, 'kind' | 'id'>): RunCard[] {
  const list = offer.kind === 'fusion' ? data.bundles.fusion : data.bundles.ritual;
  const b = list.find((x) => x.id === offer.id);
  if (!b) throw new Error(`Journey: unknown ${offer.kind} bundle ${offer.id}`);
  return [...b.materials, b.id, ...b.spells].map((base) => ({ base, mods: [] }));
}
