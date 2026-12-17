// Reward cards, shop stock and Fusion/Ritual bundles.
// Reward cards come from the template decks (character + meta decks): 2 from the 2 templates most similar
// to the run deck, 1 from a random template ranked 3-6. Before the first pick, templates are random.
// Template names are never shown to the player.

import type { BundleOffer, JourneyData, Offer, RewardSource, RunCard, TemplateDeck, Tier } from './types.ts';
import type { Rng } from './rng.ts';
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
    return !!c && !isExtraDeck(c) && !isToken(c) && !avoid.has(ruleId(data, id)) && canGetAnyMod(data, id);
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
 * (Blood Pact gives tier-A cards).
 */
export function rewardOffers(
  data: JourneyData,
  deck: RunCard[],
  picks: number,
  source: RewardSource,
  rng: Rng,
  forcedTier?: Tier,
  floor = 1,
): Offer[] {
  const templates = rewardTemplates(data, deck, picks, rng);
  const avoid = new Set<number>();
  const out: Offer[] = [];
  for (const tpl of templates) {
    const tier = forcedTier ?? rollTier(data, source, rng, floor);
    const offer =
      linkedOffer(data, deck, tier, avoid, rng) ?? makeOffer(data, tpl, tier, avoid, rng) ?? anyTemplateOffer(data, tier, avoid, rng);
    if (offer) out.push(offer);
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
    return !!c && !isExtraDeck(c) && !isToken(c) && canGetAnyMod(data, id);
  });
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
export function shopStock(data: JourneyData, deck: RunCard[], picks: number, rng: Rng): Offer[] {
  const shop = data.economy.shop;
  const ranked = picks === 0 ? rng.shuffle(data.templates) : rankTemplates(data, deck, rng);
  const pool = ranked.slice(0, Math.max(1, data.economy.reward_slots.random_rank_range[1]));
  const avoid = new Set<number>();
  const out: Offer[] = [];
  for (let i = 0; i < shop.cards_offered; i++) {
    let tier = rollTier(data, 'event', rng);
    if (tier === 'S' && !shop.sells_tier_s) tier = 'A';
    const o =
      linkedOffer(data, deck, tier, avoid, rng) ?? makeOffer(data, rng.pick(pool), tier, avoid, rng) ?? anyTemplateOffer(data, tier, avoid, rng);
    if (!o) continue;
    if (o.tier === 'S' && !shop.sells_tier_s) continue;
    o.price = shop.card_price[o.tier] ?? shop.card_price.A ?? 0;
    out.push(o);
  }
  // Polymerization used to be sold by the Fusion shop only: with all materials of a Fusion in the deck,
  // any shop may sell it too (the Fusion itself waits in the virtual Fusion pool)
  const poly = data.bundles.fusion.find((b) => b.spells.length)?.spells[0];
  if (poly !== undefined && canFuse(data, deck) && rng.next() < (shop.poly_chance ?? 0)) {
    const card: RunCard = { base: poly, mods: [] };
    let tier = rollTier(data, 'event', rng);
    if (tier === 'S' && !shop.sells_tier_s) tier = 'A';
    const mod = rollNewMod(data, card, tier, rng);
    if (mod) card.mods.push(mod);
    const t = cardTier(data, card);
    out.push({ card, tier: t, price: shop.card_price[t] ?? shop.card_price.A ?? 0, sold: false });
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
