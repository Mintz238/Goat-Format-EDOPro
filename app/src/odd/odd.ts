/**
 * "Trò Lạ" (Odd Duel, docs/journey/AI_MODIFY.md): every day one duel with a strange rule against one duelist. The first
 * win over each kind of game puts a stamp in the album; games with a stamp can be played again whenever one likes.
 *
 * Pure: what a day brings follows from its date alone, so everybody has the same game on the same day.
 */

import type { Cube, CubeGroup } from '../draft/cup.ts';
import { ruleCards, RULE_BASE, type RuleCard } from '../journey/env.ts';
import { landLaw, powerOf } from '../journey/landDuel.ts';
import { derivedRng, type Rng } from '../journey/rng.ts';
import type { EnvInst, JourneyData } from '../journey/types.ts';
import { REGIONS } from '../journey/world.ts';

type Text = { vi: string; en: string };
const T = (vi: string, en: string): Text => ({ vi, en });

export interface OddCard {
  id: number;
  type: number;
  atk: number;
  def: number;
  level: number;
  limit_strict: number;
}
export interface Deck {
  main: number[];
  extra: number[];
}
export interface OddCtx {
  cards: Map<number, OddCard>;
  cube: Cube;
  data: JourneyData;
  /** the duelists of the campaign that may turn up */
  foes: { id: string; rank: number }[];
  /** the deck a duelist brings to an ordinary duel */
  deckOf: (id: string) => Deck;
}

export interface OddDef {
  id: string;
  icon: string;
  /** card whose picture is on the poster, and its two colours */
  art: number;
  hue: [string, string];
  name: Text;
  text: Text;
  /** the player chooses one of three */
  choice?: 'duelist' | 'tribe';
  /** the player fights with their own deck (it must be legal) */
  own?: boolean;
  lp?: number;
  /** more cards in both opening hands */
  hand?: number;
}
export const ODDS: OddDef[] = [
  { id: 'swap', icon: '🔄', art: 31036355, hue: ['#e3b04b', '#3a2408'], own: true, name: T('Đổi Bài', 'Deck Swap'), text: T('Bạn cầm bộ bài của đối thủ. Đối thủ cầm bộ bài của bạn, và đang cười.', 'You play the opponent\'s deck. They play yours, and they are smiling.') },
  { id: 'roles', icon: '🎭', art: 59197169, hue: ['#c58bff', '#241038'], choice: 'duelist', name: T('Nhập Vai', 'Role Play'), text: T('Chọn một tay đấu, mượn luôn bộ bài và quyền năng của họ.', 'Choose a duelist and borrow their deck and their power.') },
  { id: 'chaos', icon: '🌀', art: 72892473, hue: ['#6fd3e8', '#0b2734'], name: T('Bốc Bừa', 'Potluck'), text: T('Hai bộ bài được bốc ngẫu nhiên sáng nay. Không ai biết trong đó có gì, kể cả người bốc.', 'Both decks were thrown together this morning. Nobody knows what is in them, least of all whoever did it.') },
  { id: 'sudden', icon: '⏱️', art: 46130346, hue: ['#ff7a59', '#3a0d08'], own: true, lp: 2000, name: T('Đột Tử', 'Sudden Death'), text: T('Mỗi bên chỉ có 2000 LP. Đừng chớp mắt.', 'Both sides have only 2000 LP. Do not blink.') },
  { id: 'mirror', icon: '👥', art: 44095762, hue: ['#9fd0ff', '#10243d'], own: true, name: T('Soi Gương', 'Mirror Match'), text: T('Đối thủ dùng đúng bộ bài của bạn, từng lá một. Giờ bạn sẽ biết nó khó chịu tới mức nào.', 'The opponent plays your own deck, card for card. Now you will learn how annoying it is.') },
  { id: 'plain', icon: '📃', art: 89631139, hue: ['#e9e3c8', '#2f2a18'], name: T('Chữ Ít Thôi', 'Fewer Words'), text: T('Không con quái nào có hiệu ứng. Con to đánh con nhỏ, như ngày xưa.', 'No monster has an effect. The big one beats the small one, as in the old days.') },
  { id: 'tribe', icon: '🏴', art: 45425051, hue: ['#7fd17b', '#10290f'], choice: 'tribe', name: T('Tộc Chiến', 'Clan War'), text: T('Chọn một phe. Cả bộ bài của bạn thuộc phe đó.', 'Choose a clan. Your whole deck belongs to it.') },
  { id: 'lands', icon: '🗺️', art: 23424603, hue: ['#8fd6a0', '#0d2c1d'], own: true, name: T('Biên Giới', 'The Border'), text: T('Hai vùng đất giáp nhau ở đây. Luật của cả hai đều có hiệu lực.', 'Two lands meet here. The laws of both hold.') },
  { id: 'mines', icon: '💣', art: 53582587, hue: ['#ff9bd0', '#380d26'], name: T('Bãi Mìn', 'Minefield'), text: T('Hơn nửa bộ bài là Bẫy, và Bẫy dùng được ngay lượt vừa úp. Bước nhẹ thôi.', 'More than half of each deck is Traps, and they may be used the turn they are Set. Tread softly.') },
  { id: 'flip', icon: '🙃', art: 54652250, hue: ['#d6b48a', '#2b1a0c'], name: T('Úp Hết Lên', 'Flip Side'), text: T('Hai bộ bài đầy quái Lật. Mọi lá úp đều đáng ngờ, và đáng ngờ thật.', 'Both decks are full of Flip monsters. Every face-down card is suspicious, and rightly so.') },
  { id: 'giants', icon: '🗿', art: 39111158, hue: ['#ffb36b', '#33180a'], name: T('Khổng Lồ', 'Giants Only'), text: T('Không con quái nào dưới Cấp 5. Luật Hẻm Khủng Long giúp chúng ra sân dễ hơn.', 'No monster is below Level 5. The Law of the Dinosaur Canyon helps them onto the field.') },
  { id: 'rich', icon: '🤲', art: 79571449, hue: ['#ffe27a', '#33280a'], own: true, hand: 4, name: T('Tay Đầy', 'Hands Full'), text: T('Cả hai mở đầu với 9 lá trên tay. Hết cớ đổ tại bài xấu.', 'Both open with 9 cards in hand. No more blaming bad draws.') },
];
export const oddDef = (id: string): OddDef => ODDS.find((o) => o.id === id) ?? ODDS[0];

/** Days since 1970 of a day key ("2026-12-23"). */
export const dayNumber = (day: string) => Math.floor(Date.UTC(Number(day.slice(0, 4)), Number(day.slice(5, 7)) - 1, Number(day.slice(8, 10))) / 86400000);
const blockOf = (n: number) => derivedRng(n, 'odd').shuffle(ODDS.map((o) => o.id));
/** The game of a day: every game once in twelve days, never the same twice running. */
export function oddOf(day: string): OddDef {
  const n = dayNumber(day);
  const block = Math.floor(n / ODDS.length);
  const order = blockOf(block);
  if (order[0] === blockOf(block - 1)[ODDS.length - 1]) [order[0], order[1]] = [order[1], order[0]];
  return oddDef(order[n % ODDS.length]);
}

// ---------------------------------------------------------------- the decks

const LIMIT = (ctx: OddCtx, id: number) => ctx.cards.get(id)?.limit_strict ?? 3;
/** `n` cards of a pool, each at most as often as it may be. */
function draw(rng: Rng, pool: number[], n: number): number[] {
  return rng.shuffle(pool).slice(0, n);
}
const ofCube = (ctx: OddCtx, g: CubeGroup, min = 0) => [...ctx.cube.cards.values()].filter((c) => c.g === g && c.p >= min).map((c) => c.id);
const monsters = (ctx: OddCtx, f: (c: OddCard) => boolean) => [...ctx.cards.values()].filter((c) => (c.type & 1) !== 0 && !(c.type & (0x40 | 0x80)) && c.limit_strict > 0 && f(c)).map((c) => c.id);

function strangeDeck(ctx: OddCtx, id: string, rng: Rng): number[] {
  const st = (s: number, t: number) => [...draw(rng, ofCube(ctx, 's', 38), s), ...draw(rng, ofCube(ctx, 't', 38), t)];
  switch (id) {
    case 'plain': {
      const none = (lo: number, hi: number, atk: number) => monsters(ctx, (c) => (c.type & 0x10) !== 0 && c.level >= lo && c.level <= hi && c.atk >= atk);
      return [...draw(rng, none(1, 4, 1500), 17), ...draw(rng, none(5, 6, 2200), 3), ...draw(rng, none(7, 8, 2500), 2), ...st(11, 7)];
    }
    case 'mines':
      return [...draw(rng, ofCube(ctx, 'm', 46), 14), ...draw(rng, ofCube(ctx, 'h', 56), 2), ...draw(rng, ofCube(ctx, 't'), 24)];
    case 'flip': {
      const flips = monsters(ctx, (c) => (c.type & 0x200000) !== 0 && c.level <= 4 && (ctx.cube.cards.has(c.id) || c.def >= 1500));
      return [...draw(rng, flips, 21), ...draw(rng, ofCube(ctx, 'h', 60), 2), ...st(10, 7)];
    }
    case 'giants': {
      const big = (lo: number, hi: number, atk: number) => ofCube(ctx, 'h').filter((x) => { const c = ctx.cards.get(x)!; return c.level >= lo && c.level <= hi && c.atk >= atk; });
      return [...draw(rng, big(5, 5, 1400), 13), ...draw(rng, big(6, 6, 2100), 6), ...draw(rng, big(7, 8, 2500), 4), ...st(10, 7)];
    }
    default:
      return [...draw(rng, ofCube(ctx, 'm'), 17), ...draw(rng, ofCube(ctx, 'h'), 5), ...st(10, 8)];
  }
}

/** Cards every clan takes along. */
const STAPLES = [55144522, 79571449, 5318639, 66788016, 44095762, 97077563, 70828912, 4206964, 56120475, 53582587, 72302403, 19613556, 29401950, 14087893, 71413901];
function clanDeck(ctx: OddCtx, pack: string): number[] {
  const p = ctx.data.packs.find((x) => x.id === pack) ?? ctx.data.packs[0];
  const main = (id: number) => { const c = ctx.cards.get(id); return !!c && c.limit_strict > 0 && !(c.type & 0x40); };
  const cards = p.cards.filter(main);
  const deck = [...cards, ...(p.boss ?? []).filter(main)].slice(0, 32);
  // a second copy of the small ones, then what everybody has
  const twice = cards.filter((id) => { const c = ctx.cards.get(id)!; return (c.type & 1) !== 0 && c.level <= 4 && c.limit_strict > 1; });
  deck.push(...twice.slice(0, Math.max(0, 33 - deck.length)));
  for (const id of [...STAPLES, ...twice]) if (deck.length < 40 && main(id) && deck.filter((x) => x === id).length < LIMIT(ctx, id)) deck.push(id);
  return deck;
}

// ---------------------------------------------------------------- one duel

export interface OddDay {
  def: OddDef;
  /** seed of everything that is drawn */
  day: string;
  foe: string;
  /** three duelists or three packs to choose from */
  offers: string[];
  /** the clan of the opponent */
  foeClan: string;
  /** both lands of the border */
  lands: string[];
}
export function oddDay(ctx: OddCtx, day: string, id = oddOf(day).id): OddDay {
  const def = oddDef(id);
  const rng = derivedRng(dayNumber(day), 'odd day', id);
  const people = rng.shuffle(ctx.foes.filter((f) => f.rank >= 3));
  const clans = rng.shuffle(ctx.data.packs.map((p) => p.id));
  const same = (a: string, b: string) => a.replace(/_master$/, '') === b.replace(/_master$/, '');
  const foe = people[0].id;
  return {
    def, day, foe,
    offers: def.choice === 'duelist' ? people.filter((p, i, all) => !same(p.id, foe) && all.findIndex((x) => same(x.id, p.id)) === i).slice(0, 3).map((p) => p.id) : def.choice === 'tribe' ? clans.slice(0, 3) : [],
    foeClan: clans[3],
    lands: rng.shuffle(REGIONS.map((r) => r.id)).slice(0, 2),
  };
}

export interface OddDuel {
  me: Deck;
  foe: Deck;
  lp: number;
  hand: number;
  playerRules: RuleCard[];
  botRules: RuleCard[];
  systemRules: RuleCard[];
}
/** Strength of laws and powers in these duels (0-3). */
const TIER = 2;
export function oddDuel(ctx: OddCtx, d: OddDay, o: { pick?: string; own: Deck; lang: 'vi' | 'en'; try?: number }): OddDuel {
  const { def } = d;
  const rng = derivedRng(dayNumber(d.day), 'odd deck', def.id, o.try ?? 0);
  let me: Deck = o.own;
  let foe = ctx.deckOf(d.foe);
  const mine: EnvInst[] = [];
  const theirs: EnvInst[] = [];
  const pick = d.offers.includes(o.pick ?? '') ? o.pick! : d.offers[0];
  const power = (id: string) => powerOf(ctx.data, id, TIER + 1);
  switch (def.id) {
    case 'swap':
      [me, foe] = [foe, me];
      break;
    case 'mirror':
      foe = o.own;
      break;
    case 'roles': {
      me = ctx.deckOf(pick);
      const [a, b] = [power(pick), power(d.foe)];
      if (a) mine.push(a);
      if (b) theirs.push(b);
      break;
    }
    case 'tribe':
      me = { main: clanDeck(ctx, pick), extra: [] };
      foe = { main: clanDeck(ctx, d.foeClan), extra: [] };
      break;
    case 'lands':
      theirs.push(...d.lands.map((r) => landLaw(REGIONS.find((x) => x.id === r)!, TIER + 1)));
      break;
    case 'chaos':
    case 'plain':
    case 'mines':
    case 'flip':
    case 'giants':
      me = { main: strangeDeck(ctx, def.id, rng), extra: [] };
      foe = { main: strangeDeck(ctx, def.id, rng), extra: [] };
      if (def.id === 'mines') theirs.push({ id: 'L08', tier: TIER });
      if (def.id === 'giants') theirs.push({ id: 'L03', tier: TIER });
  }
  const lp = def.lp ?? 8000;
  const playerRules = ruleCards(ctx.data, mine, 'player', o.lang);
  const botRules = ruleCards(ctx.data, theirs, 'enemy', o.lang, playerRules.length);
  const n = playerRules.length + botRules.length;
  return {
    me, foe, lp, hand: def.hand ?? 0, playerRules, botRules,
    // tells the scripts who the human player is
    systemRules: n ? [{ code: RULE_BASE + n + 1, env: 'MAXLP', value: lp, name: 'LP', text: '' }] : [],
  };
}

// ---------------------------------------------------------------- the album

export interface OddState {
  /** day of the last win that paid in full */
  day?: string;
  /** duels played: the decks that are drawn differ every time */
  plays: number;
  wins: number;
  stamps: string[];
}
export const emptyOdd = (): OddState => ({ plays: 0, wins: 0, stamps: [] });
export const ODD_PAY = { first: 400, stamp: 200, again: 60, lost: 20, album: 3000 };
export interface OddGain {
  won: boolean;
  dp: number;
  first: boolean;
  stamp: boolean;
  album: boolean;
}
export function oddPlayed(s: OddState, id: string, today: string, won: boolean): { state: OddState; gain: OddGain } {
  const first = won && s.day !== today && oddOf(today).id === id;
  const stamp = won && !s.stamps.includes(id);
  const stamps = stamp ? [...s.stamps, id] : s.stamps;
  const album = stamp && ODDS.every((o) => stamps.includes(o.id));
  const dp = !won ? ODD_PAY.lost : (first ? ODD_PAY.first : ODD_PAY.again) + (stamp ? ODD_PAY.stamp : 0) + (album ? ODD_PAY.album : 0);
  return { state: { ...s, ...(first ? { day: today } : {}), plays: s.plays + 1, wins: s.wins + (won ? 1 : 0), stamps }, gain: { won, dp, first, stamp, album } };
}
/** A game can be played on its day, and any day once its stamp is in the album. */
export const oddOpen = (s: OddState, id: string, today: string) => oddOf(today).id === id || s.stamps.includes(id);
