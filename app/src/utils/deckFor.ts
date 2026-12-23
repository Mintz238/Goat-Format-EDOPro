/**
 * "Nhờ xếp bài" (ui/DeckFriend.tsx): a duelist builds a deck out of the player's own cards, after their own taste.
 * The values of the cards and the tastes are those of the draft table (draft/cup.ts). Pure.
 */

import type { Cube, CubeCard, CubeGroup, Taste } from '../draft/cup.ts';

export interface OwnedCard {
  /** artwork the player owns, and the card the rules know */
  art: number;
  id: number;
  copies: number;
  type: number;
  level: number;
  atk: number;
  def: number;
  race: number;
  attribute: number;
}
export interface BuiltDeck {
  main: number[];
  extra: number[];
  /** the best card in it that shows the builder's hand */
  star?: number;
}

const SIZE = 40;
const FUSION = 0x40;
const RITUAL = 0x80;
const SPECIAL = 0x2000000;
/** Envoys and sorcerers of chaos: worth nothing without light and darkness in the Graveyard. */
const CHAOS = [72989439, 82301904, 9596126];
const LIGHT = 16;
const DARK = 32;
/** Field Spells: +200/+200 for these types; the ocean is for WATER. */
const FIELDS: { id: number; races?: number; attr?: number }[] = [
  { id: 295517, attr: 2 },
  { id: 22702055, attr: 2 },
  { id: 86318356, races: 0x1 | 0x8000 },
  { id: 59197169, races: 0x2 | 0x8 },
  { id: 50913601, races: 0x2000 | 0x200 | 0x1000 },
  { id: 87430998, races: 0x800 | 0x400 | 0x4000 | 0x8000 },
  { id: 23424603, races: 0x10000 | 0x10 | 0x100 },
];

const groupOf = (c: OwnedCard): CubeGroup => (c.type & 2 ? 's' : c.type & 4 ? 't' : c.level <= 4 ? 'm' : 'h');

/** A value for a card the draft table does not know: only the stats speak for it. */
function worth(c: OwnedCard): number {
  if (!(c.type & 1)) return 6;
  // an effect nobody rated is more often a burden than a help
  const eff = c.type & 0x20 ? -5 : 0;
  if (c.level <= 4) {
    const v = c.atk >= 1900 ? 52 : c.atk >= 1800 ? 48 : c.atk >= 1700 ? 43 : c.atk >= 1600 ? 37 : c.atk >= 1500 ? 31 : c.atk >= 1400 ? 26 : 8 + c.atk / 100;
    return Math.max(v, c.def >= 2000 ? 36 : c.def >= 1800 ? 28 : 0) + eff;
  }
  if (c.level <= 6) return (c.atk >= 2400 ? 46 : c.atk >= 2300 ? 41 : c.atk >= 2200 ? 36 : c.atk >= 2000 ? 28 : 14) + eff;
  return (c.atk >= 2800 ? 38 : c.atk >= 2600 ? 32 : 14) + eff;
}

export function buildFor(cube: Cube, taste: Taste, owned: readonly OwnedCard[]): BuiltDeck {
  const cards = new Map<number, CubeCard>();
  const byId = new Map<number, OwnedCard[]>();
  for (const c of owned) {
    if (c.copies <= 0 || c.type & (FUSION | RITUAL)) continue;
    const known = cube.cards.get(c.id);
    if (!known && c.type & SPECIAL) continue;
    cards.set(c.id, known ?? { id: c.id, g: groupOf(c), p: worth(c), n: 3, race: c.race, attr: c.attribute });
    byId.set(c.id, [...(byId.get(c.id) ?? []), c]);
  }
  const left = new Map([...byId].map(([id, list]) => [id, Math.min(3, Math.max(...list.map((c) => c.copies)))]));
  const isM = (c: CubeCard) => c.g === 'm' || c.g === 'h';
  // some duelists love a type, some an attribute
  const byType = Math.max(0, ...Object.values(taste.race)) >= 0.4;
  const love = (c: CubeCard) => (taste.race[c.race] ?? 0) * 34 + (taste.attr[c.attr] ?? 0) * (byType ? 10 : 30);
  const base = (c: CubeCard) =>
    // a strong monster is welcome, but the builder's hand should show: at the table one takes what comes, here one chooses
    isM(c) ? 45 + (c.p - 45) * 0.5 + love(c) : c.p + (c.g === 't' ? (taste.traps - 0.14) * 60 : 0) + (taste.own.includes(c.id) ? 6 : 0);
  const ranked = [...cards.values()].sort((a, b) => base(b) - base(a) || a.id - b.id);
  // far more than enough to choose from
  const some = [...ranked.filter(isM).slice(0, 90), ...ranked.filter((c) => !isM(c)).slice(0, 70)];

  const fill = (deck: number[], not: Set<number>) => {
    while (deck.length < SIZE) {
      const mine = deck.map((id) => cards.get(id)!);
      const share = mine.length < 6 ? 0.58 : mine.filter(isM).length / mine.length;
      const high = mine.filter((c) => c.g === 'h').length;
      const loved = mine.filter((c) => isM(c) && love(c) >= 15).length;
      let best: CubeCard | null = null;
      let top = -Infinity;
      for (const c of some) {
        const used = deck.filter((x) => x === c.id).length;
        if (not.has(c.id) || used >= left.get(c.id)!) continue;
        let v = base(c) - used * 2 + (isM(c) ? 1 : -1) * (0.58 - share) * 90;
        if (c.g === 'h') v -= Math.max(0, high - 2) * 8;
        // the last places belong to whoever is simply good
        if (isM(c) && loved >= 16) v -= love(c) * 0.7;
        if (v > top) {
          top = v;
          best = c;
        }
      }
      if (!best) break;
      deck.push(best.id);
    }
    return deck;
  };
  const not = new Set<number>();
  let deck = fill([], not);
  const monsters = () => deck.map((id) => cards.get(id)!).filter(isM);
  if (deck.some((id) => CHAOS.includes(id)) && (monsters().filter((c) => c.attr === LIGHT).length < 5 || monsters().filter((c) => c.attr === DARK).length < 5)) {
    CHAOS.forEach((id) => not.add(id));
    deck = fill(deck.filter((id) => !not.has(id)), not);
  }
  // the ground they like to stand on, in place of the weakest other card
  const field = FIELDS.find((f) => left.has(f.id) && monsters().filter((c) => (f.races ? c.race & f.races : c.attr === f.attr)).length >= 13);
  if (field && !deck.includes(field.id)) {
    const weakest = [...deck].filter((id) => !isM(cards.get(id)!)).sort((a, b) => cards.get(a)!.p - cards.get(b)!.p)[0];
    if (weakest !== undefined) deck[deck.indexOf(weakest)] = field.id;
  }

  const order: Record<CubeGroup, number> = { m: 0, h: 1, s: 2, t: 3 };
  deck.sort((a, b) => order[cards.get(a)!.g] - order[cards.get(b)!.g] || cards.get(b)!.p - cards.get(a)!.p || a - b);
  const art = (id: number) => [...byId.get(id)!].sort((a, b) => b.copies - a.copies || a.art - b.art)[0].art;
  // Fusions only wait for a Metamorphosis here
  const extra = deck.includes(46411259)
    ? owned.filter((c) => c.type & FUSION && c.copies > 0).sort((a, b) => b.level - a.level || b.atk - a.atk).filter((c, i, all) => all.findIndex((x) => x.id === c.id) === i).slice(0, 15).map((c) => c.art)
    : [];
  const liked = (c: CubeCard) => c.p * 0.4 + love(c) + (c.g === 'h' ? 10 : 0) + (taste.own.includes(c.id) ? 8 : 0);
  const star = monsters().sort((a, b) => liked(b) - liked(a))[0]?.id;
  return { main: deck.map(art), extra, ...(star === undefined ? {} : { star: art(star) }) };
}
