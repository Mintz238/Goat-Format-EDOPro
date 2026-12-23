// The nemesis: whoever ended the last run keeps the player's best card and comes back in a later run to play it.
// docs/journey/AI_MODIFY.md, "Nemesis".

import type { EnemyPlan, JourneyData, Nemesis, RunCard } from './types.ts';
import { TIERS } from './types.ts';
import { cardOf, cloneCard, isExtraDeck } from './cards.ts';
import type { Text } from './world.ts';

const T = (vi: string, en: string): Text => ({ vi, en });

/** Cards one nemesis can hold. */
export const NEMESIS_CARDS = 3;
/** More LP for every win over the player after the first, and the most it can become (percent). */
const LP_STEP = 10;
const LP_MAX = 40;
/** What an enemy who was spared takes off the LP of the next boss (percent). */
export const ALLY_PCT = 15;
/** Nobody holds a grudge against himself. */
const NEVER = ['shadow'];

export const canBeNemesis = (enemyId: string) => !NEVER.includes(enemyId);
export const nemesisLpPct = (wins: number) => Math.min(LP_MAX, LP_STEP * Math.max(0, wins - 1));
/** Copies of each stolen card in the nemesis's deck. */
export const nemesisCopies = (wins: number) => Math.min(3, 1 + wins);

/** The card a winner takes: the most and the best mods, then the highest ATK. Main Deck cards only, so it can be played. */
export function prizeCard(data: JourneyData, deck: readonly RunCard[], not: readonly number[] = []): RunCard | null {
  const score = (c: RunCard) =>
    c.mods.reduce((a, m) => {
      const def = data.mods.get(m.id);
      return !def || def.kind === 'debuff' ? a : a + 10 + TIERS.indexOf(def.levels[m.lv]?.tier ?? 'C') * 4;
    }, 0) +
    (cardOf(data, c.base).atk ?? 0) / 1000;
  const list = deck.filter((c) => !c.parcel && data.cards.has(c.base) && !isExtraDeck(cardOf(data, c.base)) && !not.includes(c.base));
  let best: RunCard | null = null;
  for (const c of list) if (!best || score(c) > score(best)) best = c;
  return best && cloneCard(best);
}

/** What the player's cards are in this version of the game (a card or a mod may be gone). */
export const cleanCards = (data: JourneyData, cards: readonly RunCard[]): RunCard[] =>
  cards.filter((c) => data.cards.has(c.base)).map((c) => ({ base: c.base, mods: c.mods.filter((m) => data.mods.has(m.id)).map((m) => ({ ...m })) }));

/** Puts the stolen cards into the enemy's deck and makes the enemy as strong as the grudge is old. */
export function armNemesis(data: JourneyData, enemy: EnemyPlan, n: Nemesis, ace: number) {
  enemy.nemesis = { wins: n.wins, cards: n.cards.map(cloneCard) };
  enemy.lp = Math.round((enemy.lp * (100 + nemesisLpPct(n.wins))) / 100);
  for (const card of n.cards) {
    // an enemy cannot use what only the player may have
    const own: RunCard = { base: card.base, mods: card.mods.filter((m) => !data.mods.get(m.id)?.player_only).map((m) => ({ ...m })) };
    // its own copies go first (no more than 3 of one card), then plain cards; never the ace
    const rank = (c: RunCard) => (c.base === card.base ? 0 : c.base !== ace && !c.mods.length && !n.cards.some((x) => x.base === c.base) ? 1 : 9);
    const places = enemy.main.map((c, i) => ({ i, r: rank(c) })).filter((x) => x.r < 9).sort((a, b) => a.r - b.r);
    const same = places.filter((x) => x.r === 0).length;
    for (const p of places.slice(0, Math.max(same, nemesisCopies(n.wins)))) enemy.main[p.i] = cloneCard(own);
  }
}

/** The grudge after a lost run: older and with one card more, or a new one. */
export function grudgeAfter(old: Nemesis | undefined, won: { id: string; card?: RunCard; chapter: string; floor: number; at: string }): Nemesis | undefined {
  if (!canBeNemesis(won.id)) return old;
  // one at a time: the first one waits until the player has met it
  if (old && old.id !== won.id) return old;
  const cards = [...(old?.cards ?? [])];
  if (won.card && cards.length < NEMESIS_CARDS && !cards.some((c) => c.base === won.card!.base)) cards.push(cloneCard(won.card));
  if (!cards.length) return old;
  return { id: won.id, wins: (old?.wins ?? 0) + 1, cards, chapter: won.chapter, floor: won.floor, at: won.at };
}

/** What the nemesis says before the duel, by how often it won. {card}: the card it took. */
const TAUNTS: Text[][] = [
  [
    T('Nhớ ta chứ? Lá {card} của ngươi vẫn nằm trong bộ bài này.', 'Remember me? Your {card} is still in this deck.'),
    T('{card} hợp với ta hơn. Để ta cho ngươi xem.', '{card} suits me better. Let me show you.'),
    T('Ngươi quay lại vì {card}? Vậy thì thắng mà lấy.', 'You came back for {card}? Then win it.'),
  ],
  [
    T('Lại là ngươi. Ta bắt đầu quen tay với {card} rồi đấy.', 'You again. {card} feels like mine by now.'),
    T('Hai lần chưa đủ sao? {card} sẽ tiễn ngươi lần nữa.', 'Twice was not enough? {card} will see you off once more.'),
  ],
  [
    T('Cả cuốn sách này đều biết ta thắng ngươi bằng chính {card}.', 'The whole book knows how I beat you with your own {card}.'),
    T('Ta không còn đếm nữa. {card}, làm lại lần nữa nào.', 'I have stopped counting. {card}, once more.'),
  ],
];
export function nemesisTaunt(wins: number, seed: number): Text {
  const list = TAUNTS[Math.min(TAUNTS.length, Math.max(1, wins)) - 1];
  return list[Math.abs(seed) % list.length];
}
