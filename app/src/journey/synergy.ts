// How the cards of a run work together (data/journey/synergy.json, made by tools/pack_synergy.py): what a card gives and
// needs, which jobs a deck still lacks, and the formulas two packs make. The draft, rewards, shops and screens use it.
// Pure.

import type { DeckStyle, JourneyData, PackDef, PackFormula, RunCard, SynergyCard, SynergyNeed } from './types.ts';
import type { Rng } from './rng.ts';
import { ruleId } from './cards.ts';

const NONE: SynergyCard = {};
const idOf = (c: RunCard | number) => (typeof c === 'number' ? c : c.base);
/** synergyOf by card: a draft asks hundreds of thousands of times. */
const known = new WeakMap<object, Map<number, SynergyCard>>();
/** Jobs, gives and needs of a card (any artwork); an unknown card has none. */
export function synergyOf(data: JourneyData, id: number): SynergyCard {
  let cards = known.get(data.synergy);
  if (!cards) known.set(data.synergy, (cards = new Map()));
  let card = cards.get(id);
  if (!card) cards.set(id, (card = data.synergy.cards[String(id)] ?? data.synergy.cards[String(ruleId(data, id))] ?? NONE));
  return card;
}

/** Does card `id` answer the need? */
export function meets(data: JourneyData, need: SynergyNeed, id: number): boolean {
  if (need.t) return synergyOf(data, id).g?.includes(need.t) ?? false;
  const c = data.cards.get(id);
  if (!c || !(c.type & 0x1) || (need.cap !== undefined && c.atk > need.cap)) return false;
  return need.r ? ((c.race ?? 0) & need.r) !== 0 : ((c.attribute ?? 0) & (need.a ?? 0)) !== 0;
}

/** The two cards work together: one of them has something the other needs. */
export const works = (data: JourneyData, a: number, b: number): boolean =>
  (synergyOf(data, a).n ?? []).some((n) => meets(data, n, b)) || (synergyOf(data, b).n ?? []).some((n) => meets(data, n, a));

/** Places in the deck of the cards `id` works with; copies of the card itself do not count. */
export function linksIn(data: JourneyData, id: number, deck: readonly (RunCard | number)[]): number[] {
  const own = ruleId(data, id);
  const out: number[] = [];
  deck.forEach((c, i) => {
    const other = idOf(c);
    if (ruleId(data, other) !== own && works(data, id, other)) out.push(i);
  });
  return out;
}

/** Links that make a card at home in a deck of this size: 1 in the first cards, 3 in the full draft and later. */
const enoughLinks = (size: number) => Math.max(1, Math.min(3, Math.round(size / 10)));

/** How many cards of a pack are at home in the deck. */
export function packFit(data: JourneyData, pack: PackDef, deck: readonly RunCard[]): { fits: number; of: number } {
  const need = enoughLinks(deck.length);
  return { fits: pack.cards.filter((id) => linksIn(data, id, deck).length >= need).length, of: pack.cards.length };
}

// ---------------------------------------------------------------- formulas

/** The formulas whose two packs are both among `opened` (pack ids). */
export function formulasDone(data: JourneyData, opened: Iterable<string>): PackFormula[] {
  const have = new Set(opened);
  return data.synergy.formulas.filter((f) => f.packs.every((p) => have.has(p)));
}
/** The formulas that opening `pack` would complete now. */
export function formulasWith(data: JourneyData, opened: Iterable<string>, pack: string): PackFormula[] {
  const have = new Set(opened);
  if (have.has(pack)) return [];
  return data.synergy.formulas.filter((f) => f.packs.includes(pack) && f.packs.some((p) => p !== pack && have.has(p)));
}

// ---------------------------------------------------------------- the deck as a whole

export interface RoleCheck {
  id: string;
  have: number;
  /** cards a deck of this size wants (0: no matter) */
  want: number;
  low: boolean;
}
export interface DeckCheck {
  style: DeckStyle;
  roles: RoleCheck[];
  /** the jobs with too few cards, the worst first */
  lacks: string[];
  /** Level 5+ monsters: enough of them (one more does not help), and more than their Tributes allow */
  big: number;
  bigFull: boolean;
  tooBig: boolean;
}

/** What 30 cards that clearly play one way score in it (measured on drafts of a single pack). */
const STYLE_FULL: Record<DeckStyle, number> = { aggro: 5.5, big: 6, control: 13, burn: 8 };
/** The way to play most of the cards agree on. */
function styleOf(data: JourneyData, deck: readonly RunCard[]): DeckStyle {
  const n: Record<DeckStyle, number> = { aggro: 0, big: 0, control: 0, burn: 0 };
  for (const c of deck) {
    const s = synergyOf(data, c.base);
    const g = new Set(s.g ?? []);
    const r = new Set(s.r ?? []);
    if (g.has('hitter')) n.aggro += 1;
    if (g.has('equip')) n.aggro += 1;
    if ((s.n ?? []).some((x) => x.t === 'hitter' || x.t === 'equip')) n.aggro += 0.5;
    if (g.has('big')) n.big += 1;
    if (g.has('fodder')) n.big += 0.4;
    if (r.has('burn')) n.burn += 1;
    if (g.has('stall')) n.burn += 0.4;
    if (g.has('flip')) n.control += 1.2;
    if (r.has('kill')) n.control += 0.5;
    if (r.has('plus')) n.control += 0.4;
    if (g.has('stall')) n.control += 0.3;
  }
  const full = (k: DeckStyle) => n[k] / STYLE_FULL[k];
  return (Object.keys(n) as DeckStyle[]).reduce((best, k) => (full(k) > full(best) ? k : best), 'aggro');
}

/** The check-up of a deck: how it plays, and which jobs have too few cards for its size. */
export function deckCheck(data: JourneyData, deck: readonly RunCard[]): DeckCheck {
  const style = styleOf(data, deck);
  const count = (role: string) => deck.filter((c) => synergyOf(data, c.base).r?.includes(role)).length;
  const gives = (tag: string) => deck.filter((c) => synergyOf(data, c.base).g?.includes(tag)).length;
  const size = deck.length;
  const roles = data.synergy.roles.map((r) => {
    // a burn deck wins without big attackers, everybody else needs no burn
    const base = style === 'burn' ? (r.id === 'threat' ? 2 : r.id === 'burn' ? 8 : r.id === 'guard' ? 4 : r.want) : style === 'control' && r.id === 'plus' ? r.want + 1 : r.want;
    const want = Math.round((base * Math.min(size, 40)) / 30);
    const have = count(r.id);
    return { id: r.id, have, want, low: have < want };
  });
  const lacks = roles
    .filter((r) => r.low)
    .sort((a, b) => a.have / a.want - b.have / b.want)
    .map((r) => r.id);
  const big = gives('big');
  return { style, roles, lacks, big, bigFull: size >= 10 && big >= size * 0.18, tooBig: size >= 10 && big > size * 0.2 && big > gives('fodder') };
}

// ---------------------------------------------------------------- why a card fits

/** Why a card is worth taking, the strongest reason only. */
export type Why = { k: 'formula'; id: string } | { k: 'role'; role: string } | { k: 'links'; n: number } | { k: 'family'; trait: string } | { k: 'heavy' };

/** The reason to show under a card on offer, or null when it does nothing special for this deck. */
export function whyFits(data: JourneyData, deck: readonly RunCard[], id: number, opened: Iterable<string> = []): Why | null {
  const own = ruleId(data, id);
  const f = formulasDone(data, opened).find((x) => x.cards.some((c) => ruleId(data, c) === own));
  if (f) return { k: 'formula', id: f.id };
  const check = deckCheck(data, deck);
  if (check.bigFull && isBig(data, id)) return { k: 'heavy' };
  const roles = synergyOf(data, id).r ?? [];
  const lack = check.lacks.find((r) => roles.includes(r));
  if (lack) return { k: 'role', role: lack };
  const n = linksIn(data, id, deck).length;
  return n >= Math.max(2, enoughLinks(deck.length)) ? { k: 'links', n } : null;
}

/** How much a card helps the deck: links, a job that is missing, a formula of its packs. A big monster too many helps nothing. */
export function fitScore(data: JourneyData, deck: readonly RunCard[], check: DeckCheck, bridge: ReadonlySet<number>, id: number): number {
  const s = synergyOf(data, id);
  if (check.bigFull && isBig(data, id) && !bridge.has(ruleId(data, id))) return 0;
  const missing = check.lacks.findIndex((r) => s.r?.includes(r));
  return Math.min(8, linksIn(data, id, deck).length) + (missing < 0 ? 0 : 6 - Math.min(2, missing)) + (bridge.has(ruleId(data, id)) ? 5 : 0);
}

/** Bridge cards of the formulas the opened packs made, any artwork. */
export const bridgeCards = (data: JourneyData, opened: Iterable<string>): Set<number> =>
  new Set(formulasDone(data, opened).flatMap((f) => f.cards.map((c) => ruleId(data, c))));

/** Cards a link card may be: every card of a pack, a family or a formula. */
const linkPools = new WeakMap<object, number[]>();
function linkPool(data: JourneyData): number[] {
  let pool = linkPools.get(data.synergy);
  if (!pool) {
    const ids = [...data.packs.flatMap((p) => p.cards), ...data.traits.flatMap((t) => t.cards), ...data.synergy.formulas.flatMap((f) => f.cards)];
    linkPools.set(data.synergy, (pool = [...new Set(ids)].filter((id) => data.cards.has(id))));
  }
  return pool;
}

export interface LinkOffer {
  id: number;
  why: Why;
}
/**
 * `n` different link cards for a pack just opened. `formula`: the bridge cards of a formula it completed. Else one card
 * for the job the deck lacks most, one that works with the most cards, and one of the family it follows (`family`).
 */
export function linkOffers(data: JourneyData, deck: readonly RunCard[], drawn: readonly number[], n: number, rng: Rng, formula?: PackFormula, family?: { id: string; cards: readonly number[] }): LinkOffer[] {
  const out: LinkOffer[] = [];
  const copies = (id: number) => deck.filter((c) => ruleId(data, c.base) === ruleId(data, id)).length;
  const taken = new Set(drawn.map((id) => ruleId(data, id)));
  const add = (id: number | undefined, why: Why) => {
    if (id === undefined || out.length >= n || taken.has(ruleId(data, id))) return;
    taken.add(ruleId(data, id));
    out.push({ id, why });
  };
  if (formula) for (const id of rng.shuffle(formula.cards)) add(id, { k: 'formula', id: formula.id });
  const { lacks } = deckCheck(data, deck);
  const scored = rng
    .shuffle(linkPool(data).filter((id) => copies(id) < 2 && !isBig(data, id)))
    .map((id) => ({ id, n: linksIn(data, id, deck).length }))
    .sort((a, b) => b.n - a.n);
  // a random one of the best few, so two drafts alike do not end alike
  const some = (list: { id: number; n: number }[], of: number) => rng.shuffle(list.filter((x) => !taken.has(ruleId(data, x.id))).slice(0, of))[0];
  const lack = lacks[0];
  if (lack) add(some(scored.filter((x) => synergyOf(data, x.id).r?.includes(lack)), 6)?.id, { k: 'role', role: lack });
  const near = some(scored, 8);
  if (near && near.n > 0) add(near.id, { k: 'links', n: near.n });
  if (family) add(rng.shuffle(family.cards.filter((id) => data.cards.has(id) && !taken.has(ruleId(data, id))))[0], { k: 'family', trait: family.id });
  while (out.length < n) {
    const next = some(scored, 12);
    if (!next) break;
    add(next.id, { k: 'links', n: next.n });
  }
  return out;
}
const isBig = (data: JourneyData, id: number) => synergyOf(data, id).g?.includes('big') ?? false;

/** Swaps cards just drawn from a pack so that each job of `want` is there, when the pack has a card for it. */
export function ensureJobs(data: JourneyData, pack: PackDef, drawn: number[], want: readonly string[], rng: Rng): number[] {
  const out = [...drawn];
  const has = (id: number, role: string) => synergyOf(data, id).r?.includes(role) ?? false;
  const kept = new Set<number>();
  for (const role of want) {
    const have = out.find((id) => has(id, role));
    if (have !== undefined) {
      kept.add(have);
      continue;
    }
    const get = rng.shuffle(pack.cards.filter((id) => !out.includes(id) && has(id, role)))[0];
    if (get === undefined) continue;
    // the card that does the least leaves
    const free = out.map((id, i) => ({ id, i })).filter((x) => !kept.has(x.id));
    if (!free.length) break;
    const least = Math.min(...free.map((x) => synergyOf(data, x.id).r?.length ?? 0));
    const drop = rng.pick(free.filter((x) => (synergyOf(data, x.id).r?.length ?? 0) === least));
    out[drop.i] = get;
    kept.add(get);
  }
  return out;
}
