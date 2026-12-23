/**
 * The draft table (docs/journey/AI_MODIFY.md): eight duelists sit around a table, everybody opens a pack of 16, takes
 * two cards and passes the rest on. After three packs each builds a deck of what they took, and the eight fight a
 * knockout cup with exactly those decks. So a card you pass on may be the card that beats you in the semi-final.
 *
 * Pure: no React, no files. A cup is a plain object that is saved with the profile; `seed` and the picks decide everything.
 */

import { derivedRng, makeRng, type Rng } from '../journey/rng.ts';
import type { Talk } from './talk.ts';

export type CubeGroup = 'm' | 'h' | 's' | 't';
export interface CubeCard {
  id: number;
  /** level 1-4, level 5+, Spell, Trap */
  g: CubeGroup;
  /** what it is worth in any deck, 1-100 */
  p: number;
  /** copies that may be in one cup */
  n: number;
  race: number;
  attr: number;
}
export interface Taste {
  race: Record<string, number>;
  attr: Record<string, number>;
  traps: number;
  own: number[];
}
export interface Cube {
  cards: Map<number, CubeCard>;
  extra: number[];
  tastes: Record<string, Taste>;
}
/** data/draft/cube.json (tools/build_draft_cube.py) */
export interface RawCube {
  cards: Record<string, [CubeGroup, number, number]>;
  extra: number[];
  tastes: Record<string, Taste>;
}

export type CupLevel = 0 | 1 | 2;
export interface Seat {
  /** '' is the player */
  id: string;
  /** campaign rank: how well they duel */
  rank: number;
  pool: number[];
}
export interface Match {
  a: number;
  b: number;
  /** the seat that won; missing: not played yet */
  win?: number;
  turns?: number;
}
export interface DraftCup {
  v: 1;
  seed: number;
  level: CupLevel;
  at: string;
  phase: 'draft' | 'deck' | 'cup' | 'over';
  /** seat 0 is the player */
  seats: Seat[];
  /** the pack in front of every seat */
  packs: number[][];
  /** packs of the next rounds, [round][seat] */
  later: number[][][];
  round: number;
  /** picks made in this round */
  pick: number;
  /** cards that went through the player's hands and were passed on */
  passed: number[];
  talk?: Talk;
  /** by seat: the cards they complained about */
  sore?: Record<number, number[]>;
  /** places in the player's pool that are in the deck */
  deck: number[];
  bracket: Match[][];
}

export const SEATS = 8;
export const PACK_SIZE = 16;
export const TAKE = 2;
export const ROUNDS = 3;
export const DECK_MIN = 40;
/** what one pack holds */
export const PACK_MIX: Record<CubeGroup, number> = { m: 7, h: 2, s: 4, t: 3 };
export const PICKS = PACK_SIZE / TAKE;

export interface LevelDef {
  id: CupLevel;
  fee: number;
  /** DP for a loss in the quarter-final, semi-final, final, and for the cup */
  dp: [number, number, number, number];
  /** cards of the draft that may be kept, by duels won */
  keep: [number, number, number, number];
  /** highest rarity that may be kept */
  rarity: 'A' | 'SS' | 'SSS';
  /** how much the opponents miss while drafting */
  noise: number;
  /** the three tables are the three modes of the bots (utils/botMode.ts) */
  difficulty: number;
  /** campaign ranks that sit at this table */
  ranks: [number, number];
}
export const LEVELS: LevelDef[] = [
  { id: 0, fee: 0, dp: [30, 120, 250, 500], keep: [0, 1, 2, 3], rarity: 'A', noise: 26, difficulty: 2, ranks: [1, 5] },
  { id: 1, fee: 250, dp: [60, 300, 650, 1300], keep: [0, 1, 2, 4], rarity: 'SS', noise: 12, difficulty: 6, ranks: [2, 8] },
  { id: 2, fee: 600, dp: [100, 600, 1400, 3000], keep: [0, 1, 3, 5], rarity: 'SSS', noise: 4, difficulty: 10, ranks: [4, 99] },
];

export function buildCube(raw: RawCube, cards: Iterable<{ id: number; race: number; attribute: number }>): Cube {
  const out = new Map<number, CubeCard>();
  for (const c of cards) {
    const r = raw.cards[String(c.id)];
    if (r) out.set(c.id, { id: c.id, g: r[0], p: r[1], n: r[2], race: c.race, attr: c.attribute });
  }
  return { cards: out, extra: raw.extra, tastes: raw.tastes };
}

const NO_TASTE: Taste = { race: {}, attr: {}, traps: 0.15, own: [] };
export const tasteOf = (cube: Cube, id: string): Taste => cube.tastes[id] ?? NO_TASTE;
const card = (cube: Cube, id: number): CubeCard => cube.cards.get(id) ?? { id, g: 'm', p: 20, n: 1, race: 0, attr: 0 };
export const isMonster = (c: CubeCard) => c.g === 'm' || c.g === 'h';

// ---------------------------------------------------------------- the packs

/** Deals the packs of one cup: every group on its own, the best cards of the cube nearly always in. */
function dealPacks(cube: Cube, rng: Rng): number[][] {
  const count = SEATS * ROUNDS;
  const packs: number[][] = Array.from({ length: count }, () => []);
  for (const g of ['h', 't', 's', 'm'] as CubeGroup[]) {
    const all = [...cube.cards.values()].filter((c) => c.g === g).flatMap((c) => Array.from({ length: c.n }, () => c));
    const need = PACK_MIX[g] * count;
    // a random order in which strong cards come early: what is left over stays in the box this time
    const order = all.map((c) => ({ c, k: rng.next() * 100 + c.p * 0.9 })).sort((a, b) => b.k - a.k);
    const mixed = rng.shuffle(order.slice(0, need).map((x) => x.c.id));
    // twins first, side by side: while every pack still has room they land in different ones
    const copies = (id: number) => mixed.filter((x) => x === id).length;
    const used = [...new Set(mixed)].filter((id) => copies(id) > 1).flatMap((id) => Array<number>(copies(id)).fill(id));
    used.push(...mixed.filter((id) => copies(id) === 1));
    for (let i = 0; i < used.length; i++) {
      // two copies of a card never sit in the same pack if it can be helped
      const room = packs.map((_, k) => packs[(i + k) % count]).filter((p) => p.filter((x) => card(cube, x).g === g).length < PACK_MIX[g]);
      (room.find((p) => !p.includes(used[i])) ?? room[0]).push(used[i]);
    }
  }
  return packs.map((p) => sortPack(cube, p));
}
const GROUP_ORDER: Record<CubeGroup, number> = { m: 0, h: 1, s: 2, t: 3 };
export const sortPack = (cube: Cube, ids: number[]): number[] =>
  [...ids].sort((a, b) => GROUP_ORDER[card(cube, a).g] - GROUP_ORDER[card(cube, b).g] || card(cube, b).p - card(cube, a).p || a - b);

export interface Foe {
  id: string;
  rank: number;
}
export function newCup(cube: Cube, o: { seed: number; level: CupLevel; now: string; foes: Foe[] }): DraftCup {
  const rng = derivedRng(o.seed, 'cup');
  const { ranks } = LEVELS[o.level];
  const fit = rng.shuffle(o.foes.filter((f) => f.rank >= ranks[0] && f.rank <= ranks[1]));
  const rest = rng.shuffle(o.foes.filter((f) => !fit.includes(f)));
  // nobody sits at the table twice (kaiba and kaiba_master)
  const person = (id: string) => id.replace(/_master$/, '');
  const foes = [...fit, ...rest].filter((f, i, all) => all.findIndex((x) => person(x.id) === person(f.id)) === i).slice(0, SEATS - 1);
  if (foes.length < SEATS - 1) throw new Error('Draft: not enough duelists');
  const all = dealPacks(cube, rng);
  const rounds = Array.from({ length: ROUNDS }, (_, r) => all.slice(r * SEATS, (r + 1) * SEATS));
  return {
    v: 1, seed: o.seed, level: o.level, at: o.now, phase: 'draft',
    seats: [{ id: '', rank: 0, pool: [] }, ...foes.map((f) => ({ id: f.id, rank: f.rank, pool: [] }))],
    packs: rounds[0], later: rounds.slice(1), round: 0, pick: 0, passed: [], deck: [], bracket: [],
  };
}

// ---------------------------------------------------------------- choosing cards

/** What `id` is worth to somebody with this pool and taste. */
export function valueOf(cube: Cube, id: number, pool: number[], taste: Taste = NO_TASTE): number {
  const c = card(cube, id);
  let v = c.p;
  const mine = pool.map((x) => card(cube, x));
  const monsters = mine.filter(isMonster);
  if (isMonster(c)) {
    v += (taste.race[c.race] ?? 0) * 16 + (taste.attr[c.attr] ?? 0) * 6;
    // cards of one kind like each other's company
    v += Math.min(6, monsters.filter((x) => x.race === c.race).length * 0.8);
    if (c.g === 'h') v -= Math.max(0, mine.filter((x) => x.g === 'h').length - 4) * 7;
  } else if (c.g === 't') v += (taste.traps - 0.14) * 60;
  if (taste.own.includes(id)) v += 12;
  if (mine.length >= 6) {
    // 23 monsters and 17 others are a deck
    const share = monsters.length / mine.length;
    v += isMonster(c) ? (0.58 - share) * 45 : (share - 0.58) * 45;
  }
  return v;
}

/** The two best cards of a pack for a seat, as places in the pack. */
function choose(cube: Cube, pack: number[], pool: number[], taste: Taste, noise: number, rng: Rng): number[] {
  const left = pack.map((id, i) => ({ id, i, v: valueOf(cube, id, pool, taste) + (rng.next() - 0.5) * 2 * noise }));
  left.sort((a, b) => b.v - a.v);
  return left.slice(0, TAKE).map((x) => x.i);
}
/** What a careful friend would take for the player. */
export function hint(cup: DraftCup, cube: Cube): number[] {
  return choose(cube, cup.packs[0], cup.seats[0].pool, NO_TASTE, 0, makeRng(1));
}

/** Packs go to the left in the first and third round, to the right in the second. */
export const direction = (round: number) => (round % 2 === 0 ? 1 : -1);
export const nextSeat = (round: number, seat = 0) => (seat + direction(round) + SEATS) % SEATS;

/** Something happened at the table that somebody may talk about (talk.ts makes words of it). */
function gossip(cup: DraftCup, cube: Cube, packs: number[][], taken: number[][], rng: Rng): Talk | undefined {
  const to = nextSeat(cup.round);
  const foe = cup.seats[to];
  const taste = tasteOf(cube, foe.id);
  const wish = (id: number) => valueOf(cube, id, foe.pool, taste);
  const before = [...packs[0]].sort((a, b) => wish(b) - wish(a));
  const lost = taken[0].find((id) => id === before[0] && (card(cube, id).p >= 70 || taste.own.includes(id)));
  if (lost !== undefined && rng.next() < 0.75) return { who: to, k: 'stolen', card: lost, n: cup.sore?.[to]?.length ?? 0 };
  const rest = packs[0].filter((id) => !taken[0].includes(id));
  const gift = rest.find((id) => card(cube, id).p >= 82);
  if (gift !== undefined && rng.next() < 0.8) return { who: to, k: 'gift', card: gift };
  const seats = rng.shuffle(cup.seats.map((_, i) => i).slice(1));
  for (const s of seats) {
    const own = taken[s].find((id) => tasteOf(cube, cup.seats[s].id).own.includes(id) && card(cube, id).g === 'h');
    if (own !== undefined && rng.next() < 0.5) return { who: s, k: 'mine', card: own };
  }
  for (const s of seats) if (taken[s].some((id) => card(cube, id).p >= 90) && rng.next() < 0.35) return { who: s, k: 'bomb' };
  if (packs[0].length <= 4 && rng.next() < 0.35) return { who: to, k: 'scraps' };
  return rng.next() < 0.1 ? { who: seats[0], k: 'idle' } : undefined;
}

/** The player takes two cards of the pack; everybody else does the same, and the packs move on. */
export function take(src: DraftCup, cube: Cube, places: number[]): DraftCup {
  if (src.phase !== 'draft') throw new Error('Draft: nothing to take');
  const pack = src.packs[0];
  if (places.length !== TAKE || new Set(places).size !== TAKE || places.some((i) => pack[i] === undefined)) throw new Error('Draft: take two cards of the pack');
  const cup: DraftCup = structuredClone(src);
  const rng = derivedRng(cup.seed, 'pick', cup.round, cup.pick);
  const { noise } = LEVELS[cup.level];
  const picks = cup.packs.map((p, s) => (s === 0 ? places : choose(cube, p, cup.seats[s].pool, tasteOf(cube, cup.seats[s].id), noise, rng)));
  const taken = picks.map((ix, s) => ix.map((i) => cup.packs[s][i]));
  cup.talk = gossip(cup, cube, cup.packs, taken, rng);
  if (!cup.talk) delete cup.talk;
  else if (cup.talk.k === 'stolen') cup.sore = { ...cup.sore, [cup.talk.who]: [...(cup.sore?.[cup.talk.who] ?? []), cup.talk.card!] };
  cup.seats.forEach((seat, s) => seat.pool.push(...taken[s]));
  const rest = cup.packs.map((p, s) => p.filter((_, i) => !picks[s].includes(i)));
  cup.passed.push(...rest[0]);
  cup.pick++;
  if (cup.pick < PICKS) {
    const d = direction(cup.round);
    cup.packs = rest.map((_, s) => rest[(s - d + SEATS) % SEATS]);
  } else if (cup.later.length) {
    cup.packs = cup.later.shift()!;
    cup.round++;
    cup.pick = 0;
  } else {
    cup.packs = [];
    cup.phase = 'deck';
    cup.deck = autoDeck(cube, cup.seats[0].pool);
  }
  return cup;
}

// ---------------------------------------------------------------- decks

/** The best 40 of a pool, as places in it. */
export function autoDeck(cube: Cube, pool: number[], taste: Taste = NO_TASTE): number[] {
  const all = pool.map((id, i) => ({ i, c: card(cube, id), v: card(cube, id).p + (taste.own.includes(id) ? 8 : 0) })).sort((a, b) => b.v - a.v || a.i - b.i);
  const others = all.filter((x) => !isMonster(x.c));
  const high = all.filter((x) => x.c.g === 'h');
  const low = all.filter((x) => x.c.g === 'm');
  const st = others.slice(0, Math.max(14, Math.min(18, others.filter((x) => x.v >= 38).length)));
  const big = high.slice(0, Math.min(5, DECK_MIN - st.length));
  const deck = [...st, ...big, ...low.slice(0, DECK_MIN - st.length - big.length)];
  for (const x of [...others, ...high]) if (deck.length < DECK_MIN && !deck.includes(x)) deck.push(x);
  return deck.map((x) => x.i).sort((a, b) => a - b);
}
export function setDeck(src: DraftCup, places: number[]): DraftCup {
  if (src.phase !== 'deck' && src.phase !== 'cup') throw new Error('Draft: no deck to build');
  const pool = src.seats[0].pool;
  return { ...src, deck: [...new Set(places)].filter((i) => pool[i] !== undefined).sort((a, b) => a - b) };
}
/** The main deck of a seat as card ids. */
export function deckOf(cup: DraftCup, cube: Cube, seat: number): number[] {
  const { pool, id } = cup.seats[seat];
  const places = seat === 0 ? cup.deck : autoDeck(cube, pool, tasteOf(cube, id));
  return sortPack(cube, places.map((i) => pool[i]));
}
/** How good a deck is, about 40-75: the mean of its cards, less for a clumsy mix. */
export function strength(cube: Cube, deck: number[]): number {
  if (!deck.length) return 0;
  const cs = deck.map((id) => card(cube, id));
  const mean = cs.reduce((a, c) => a + c.p, 0) / cs.length;
  const share = cs.filter(isMonster).length / cs.length;
  return mean - Math.max(0, cs.filter((c) => c.g === 'h').length - 6) * 1.2 - Math.max(0, Math.abs(share - 0.57) - 0.08) * 40;
}

// ---------------------------------------------------------------- the cup

/** Everybody shows their deck: the quarter-finals. The seats 1 and 5 wait in the semi-final, the others in the final. */
export function startCup(src: DraftCup): DraftCup {
  if (src.phase !== 'deck') throw new Error('Draft: the cup cannot start');
  if (src.deck.length < DECK_MIN) throw new Error('Draft: 40 cards are needed');
  // back from changing the deck between two duels
  if (src.bracket.length) return { ...src, phase: 'cup' };
  return { ...src, phase: 'cup', bracket: [[[0, 4], [1, 5], [2, 6], [3, 7]].map(([a, b]) => ({ a, b }))] };
}
/** The duel that waits for the player. */
export function myMatch(cup: DraftCup): { round: number; foe: number } | null {
  if (cup.phase !== 'cup') return null;
  const round = cup.bracket.length - 1;
  const m = cup.bracket[round].find((x) => (x.a === 0 || x.b === 0) && x.win === undefined);
  return m ? { round, foe: m.a === 0 ? m.b : m.a } : null;
}
/** Chance of seat a against seat b when nobody watches. */
export function odds(cup: DraftCup, cube: Cube, a: number, b: number): number {
  const s = (x: number) => strength(cube, deckOf(cup, cube, x)) + cup.seats[x].rank * 0.7;
  return 1 / (1 + Math.exp((s(b) - s(a)) / 5));
}
function playOthers(cup: DraftCup, cube: Cube) {
  const round = cup.bracket.length - 1;
  cup.bracket[round].forEach((m, i) => {
    if (m.win !== undefined) return;
    const rng = derivedRng(cup.seed, 'match', round, i);
    m.win = rng.next() < odds(cup, cube, m.a, m.b) ? m.a : m.b;
    m.turns = rng.int(6, 22);
  });
}
/** The player's duel is over (a draw is played again, so it never comes here); the other duels of the round are played too. */
export function settleMatch(src: DraftCup, cube: Cube, won: boolean, turns: number): DraftCup {
  const at = myMatch(src);
  if (!at) throw new Error('Draft: no duel to settle');
  const cup: DraftCup = structuredClone(src);
  const mine = cup.bracket[at.round].find((x) => x.a === 0 || x.b === 0)!;
  mine.win = won ? 0 : at.foe;
  mine.turns = turns;
  for (;;) {
    playOthers(cup, cube);
    const last = cup.bracket[cup.bracket.length - 1];
    if (last.length === 1) break;
    cup.bracket.push(Array.from({ length: last.length / 2 }, (_, i) => ({ a: last[2 * i].win!, b: last[2 * i + 1].win! })));
    if (won) return cup;
  }
  cup.phase = 'over';
  return cup;
}
export const champion = (cup: DraftCup): number | undefined => (cup.phase === 'over' ? cup.bracket[cup.bracket.length - 1][0].win : undefined);
/** Cards of a seat that went through the player's hands: what they surely know about that deck. */
export function seenIn(cup: DraftCup, cube: Cube, seat: number): number[] {
  const left = [...cup.passed];
  const deck = deckOf(cup, cube, seat);
  return deck
    .filter((id) => {
      const i = left.indexOf(id);
      if (i >= 0) left.splice(i, 1);
      return i >= 0;
    })
    .sort((a, b) => card(cube, b).p - card(cube, a).p);
}
/** Duels the player won in this cup, 0-3. */
export const winsOf = (cup: DraftCup) => cup.bracket.filter((r) => r.some((m) => m.win === 0)).length;

// ---------------------------------------------------------------- what it brings

export interface DraftStats {
  cups: number;
  /** cups won at each table */
  won: [number, number, number];
  /** duels won */
  duels: number;
}
export const emptyStats = (): DraftStats => ({ cups: 0, won: [0, 0, 0], duels: 0 });
export interface DraftProfile {
  cup?: DraftCup | null;
  stats: DraftStats;
}
export interface Prize {
  dp: number;
  keep: number;
  wins: number;
}
export function prizeOf(cup: DraftCup): Prize {
  const wins = winsOf(cup);
  const l = LEVELS[cup.level];
  return { dp: l.dp[wins], keep: l.keep[wins], wins };
}
/** The cup is over and its prize taken. */
export function closeCup(p: DraftProfile): DraftProfile {
  const cup = p.cup;
  if (!cup || cup.phase !== 'over') return p;
  const wins = winsOf(cup);
  const won = [...p.stats.won] as DraftStats['won'];
  if (wins === 3) won[cup.level]++;
  return { cup: null, stats: { cups: p.stats.cups + 1, won, duels: p.stats.duels + wins } };
}
/** A saved cup of another version, or with cards that left the cube, cannot go on. */
export function loadCup(cup: DraftCup | null | undefined, cube: Cube): DraftCup | null {
  if (!cup || cup.v !== 1 || !Array.isArray(cup.seats) || cup.seats.length !== SEATS) return null;
  return [...cup.seats.flatMap((s) => s.pool), ...cup.packs.flat(), ...cup.later.flat(2)].every((id) => cube.cards.has(id)) ? cup : null;
}
