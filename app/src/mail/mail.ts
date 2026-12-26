/**
 * "Hộp thư" (docs/journey/AI_MODIFY.md): duelists write to the player and ask for things all over the game. Up to three
 * letters lie in the box; they never run out, and every morning the box is filled up again. Both letters of a duelist
 * answered: they send their card.
 *
 * Pure: the app reports what happened (`tell`), the window hands out the replies (`answer`).
 */

import { derivedRng } from '../journey/rng.ts';
import { WRITERS, type LetterDef, type Writer } from './letters.ts';

export type Ask =
  /** win a duel under the law of a land (Free Duel or a run) */
  | { k: 'land'; land: string }
  /** beat a duelist, in the campaign, in a Free Duel or on the way */
  | { k: 'beat'; foe: string }
  /** win with a deck that holds n monsters of a type (campaign, Free Duel) */
  | { k: 'tribe'; race: number; n: number }
  /** win the odd duel, solve an endgame, win at the draft table, bring down the boss of a land */
  | { k: 'odd' | 'puzzle' | 'cup' | 'boss' }
  /** win campaign or free duels; win duels of a run; take LP off the Page Eater; open packs */
  | { k: 'free' | 'floors' | 'raid' | 'packs'; n: number }
  /** one win: within n turns, of n turns or more, with n LP or more left, with n LP or less */
  | { k: 'quick' | 'late' | 'safe' | 'brink'; n: number }
  /** one hit of n or more, win or not */
  | { k: 'hit'; n: number }
  /** added up over duels, win or not */
  | { k: 'traps' | 'spells' | 'slay' | 'summon' | 'damage'; n: number };

export type DuelMode = 'campaign' | 'free' | 'journey' | 'raid' | 'puzzle' | 'odd' | 'draft';
export interface DuelNews {
  mode: DuelMode;
  won: boolean;
  foe?: string;
  land?: string;
  boss?: boolean;
  turns?: number;
  lp?: number;
  hit?: number;
  damage?: number;
  traps?: number;
  spells?: number;
  slain?: number;
  summoned?: number;
  /** monsters of the player's deck by type */
  tribe?: Record<number, number>;
}
export interface News {
  duel?: DuelNews;
  packs?: number;
}

export interface Letter {
  /** `<writer>:<0|1>` */
  id: string;
  /** day it came */
  day: string;
  done: number;
}
export interface MailState {
  /** last day the postman came */
  day: string;
  box: Letter[];
  /** letters answered, and how often */
  sent: Record<string, number>;
  /** writers whose card has arrived */
  gifts: string[];
  /** day a letter was last sent back */
  tossed?: string;
  /** packs opened up to now (stats.packsOpened), to see new ones */
  packs?: number;
  /** ids of letters the player has looked at */
  read?: string[];
}
export const emptyMail = (): MailState => ({ day: '', box: [], sent: {}, gifts: [] });
export const BOX = 3;

/** What of the game is open to the player: nobody asks for the impossible. */
export interface MailCtx {
  rank: number;
  ranks: Record<string, number>;
  /** the duelist can be fought in the campaign or in a Free Duel */
  open: (id: string) => boolean;
  /** somebody can be fought in a Free Duel (lands need one) */
  free: boolean;
  /** monsters of a type the player owns (three of a kind at most) */
  tribe: (race: number) => number;
  /** endgames not solved yet */
  puzzles: number;
  /** LP the Page Eater has left this week */
  raid: number;
}

const byId = new Map<string, { writer: Writer; def: LetterDef }>();
for (const writer of WRITERS) writer.letters.forEach((def, i) => byId.set(`${writer.id}:${i}`, { writer, def }));
export const LETTER_IDS = [...byId.keys()];
export const letterOf = (id: string) => byId.get(id);

export const goalOf = (ask: Ask): number => ('n' in ask && ['free', 'floors', 'raid', 'packs', 'traps', 'spells', 'slay', 'summon', 'damage'].includes(ask.k) ? ask.n : 1);
export const isReady = (l: Letter) => l.done >= goalOf(letterOf(l.id)!.def.ask);
export const readyCount = (s: MailState) => s.box.filter((l) => letterOf(l.id) && isReady(l)).length;
export const newCount = (s: MailState) => s.box.filter((l) => letterOf(l.id) && !(s.read ?? []).includes(l.id)).length;

/** DP in the reply. */
export function payOf(ask: Ask): number {
  switch (ask.k) {
    case 'free':
      return 150 * ask.n;
    case 'floors':
      return 110 * ask.n;
    case 'packs':
      return 150 * ask.n;
    case 'traps':
      return 60 * ask.n;
    case 'spells':
      return 45 * ask.n;
    case 'slay':
      return 40 * ask.n;
    case 'summon':
      return 35 * ask.n;
    case 'raid':
      return 200 + Math.round(ask.n / 20);
    case 'boss':
    case 'brink':
      return 500;
    case 'beat':
    case 'tribe':
    case 'cup':
      return 450;
    default:
      return 350;
  }
}
/** Instead of a card the player has three times already. */
export const SPARE = 800;

export function possible(ask: Ask, c: MailCtx): boolean {
  switch (ask.k) {
    case 'beat':
      return c.open(ask.foe);
    case 'land':
      return c.free;
    case 'tribe':
      return c.tribe(ask.race) >= ask.n;
    case 'puzzle':
      return c.puzzles > 0;
    case 'raid':
      return c.raid >= ask.n;
    default:
      return true;
  }
}

/** Letters that may come now: possible, of somebody the player is about to meet, nobody writes twice, no two ask the same. */
function candidates(s: MailState, c: MailCtx, not: string[] = []): string[] {
  const asks = new Set(s.box.map((l) => letterOf(l.id)?.def.ask.k));
  const people = new Set([...s.box.map((l) => l.id), ...not].map((id) => id.split(':')[0]));
  const all = LETTER_IDS.filter((id) => {
    const { writer, def } = letterOf(id)!;
    return !people.has(writer.id) && !asks.has(def.ask.k) && (c.ranks[writer.id] ?? 1) <= Math.max(3, c.rank + 1) && possible(def.ask, c);
  });
  const least = Math.min(...all.map((id) => s.sent[id] ?? 0));
  return all.filter((id) => (s.sent[id] ?? 0) === least);
}

function draw(s: MailState, c: MailCtx, today: string, seed: number, not: string[] = []): MailState {
  const pool = candidates(s, c, not);
  if (!pool.length) return s;
  const answered = Object.values(s.sent).reduce((a, n) => a + n, 0);
  // somebody who already wrote once is a little more likely to write again: friendships should get somewhere
  const known = pool.filter((id) => s.sent[id.replace(/\d$/, (n) => String(1 - Number(n)))]);
  const rng = derivedRng(seed, 'mail', today, answered, s.box.map((l) => l.id).join(), not.join());
  const id = rng.pick(known.length && rng.next() < 0.45 ? known : pool);
  return { ...s, box: [...s.box, { id, day: today, done: 0 }] };
}

/** The postman: comes once a day and fills the box. Letters this version does not know are dropped. */
export function morning(s: MailState, c: MailCtx, today: string, seed: number): MailState {
  if (s.day === today && s.box.every((l) => letterOf(l.id))) return s;
  let n: MailState = { ...s, day: today, box: s.box.filter((l) => letterOf(l.id)) };
  for (let i = n.box.length; i < BOX; i++) n = draw(n, c, today, seed);
  return { ...n, read: (n.read ?? []).filter((id) => n.box.some((l) => l.id === id)) };
}

/** Once a day a letter may go back; another one comes for it. */
export const canToss = (s: MailState, today: string) => s.tossed !== today;
export function toss(s: MailState, id: string, c: MailCtx, today: string, seed: number): MailState {
  if (!canToss(s, today) || !s.box.some((l) => l.id === id)) return s;
  const out = draw({ ...s, tossed: today, box: s.box.filter((l) => l.id !== id) }, c, today, seed, [id]);
  // the new letter takes the place of the old one
  const at = s.box.findIndex((l) => l.id === id);
  const last = out.box.length === s.box.length ? out.box[out.box.length - 1] : null;
  if (!last) return out;
  const rest = out.box.slice(0, -1);
  return { ...out, box: [...rest.slice(0, at), last, ...rest.slice(at)] };
}

/** How much a piece of news brings a letter forward. */
export function steps(ask: Ask, news: News): number {
  const d = news.duel;
  if (ask.k === 'packs') return news.packs ?? 0;
  if (!d) return 0;
  if (ask.k === 'puzzle') return d.mode === 'puzzle' && d.won ? 1 : 0;
  // an endgame is laid out by somebody else: it says nothing about how the player duels
  if (d.mode === 'puzzle') return 0;
  const one = (x: boolean) => (d.won && x ? 1 : 0);
  switch (ask.k) {
    case 'land':
      return one(d.land === ask.land);
    case 'beat':
      return one(d.foe === ask.foe);
    case 'tribe':
      return one((d.tribe?.[ask.race] ?? 0) >= ask.n);
    case 'odd':
      return one(d.mode === 'odd');
    case 'cup':
      return one(d.mode === 'draft');
    case 'boss':
      return one(d.mode === 'journey' && d.boss === true);
    case 'free':
      return one(d.mode === 'campaign' || d.mode === 'free');
    case 'floors':
      return one(d.mode === 'journey');
    case 'raid':
      return d.mode === 'raid' ? Math.max(0, d.damage ?? 0) : 0;
    case 'quick':
      return one((d.turns ?? 99) <= ask.n);
    case 'late':
      return one((d.turns ?? 0) >= ask.n);
    case 'safe':
      return one((d.lp ?? 0) >= ask.n);
    case 'brink':
      return one((d.lp ?? 99999) <= ask.n);
    case 'hit':
      return (d.hit ?? 0) >= ask.n ? 1 : 0;
    case 'traps':
      return d.traps ?? 0;
    case 'spells':
      return d.spells ?? 0;
    case 'slay':
      return d.slain ?? 0;
    case 'summon':
      return d.summoned ?? 0;
    case 'damage':
      return Math.max(0, d.damage ?? 0);
  }
}

/** Something happened: the letters it concerns move on. `ready`: letters finished by it. */
export function tell(s: MailState, news: News): { state: MailState; ready: string[] } {
  const ready: string[] = [];
  let moved = false;
  const box = s.box.map((l) => {
    const def = letterOf(l.id)?.def;
    if (!def || isReady(l)) return l;
    const goal = goalOf(def.ask);
    const done = Math.min(goal, l.done + steps(def.ask, news));
    if (done === l.done) return l;
    moved = true;
    if (done >= goal) ready.push(l.id);
    return { ...l, done };
  });
  return { state: moved ? { ...s, box } : s, ready };
}

export interface Reply {
  id: string;
  dp: number;
  /** the card of the writer comes along */
  card?: number;
}
/** Opens the reply of a finished letter. */
export function answer(s: MailState, id: string): { state: MailState; reply: Reply | null } {
  const l = s.box.find((x) => x.id === id);
  const def = l && letterOf(id);
  if (!l || !def || !isReady(l)) return { state: s, reply: null };
  const sent = { ...s.sent, [id]: (s.sent[id] ?? 0) + 1 };
  const who = def.writer.id;
  const card = !s.gifts.includes(who) && def.writer.letters.every((_, i) => sent[`${who}:${i}`]) ? def.writer.card : undefined;
  return {
    state: { ...s, box: s.box.filter((x) => x !== l), sent, gifts: card ? [...s.gifts, who] : s.gifts, read: (s.read ?? []).filter((x) => x !== id) },
    reply: { id, dp: payOf(def.def.ask), ...(card ? { card } : {}) },
  };
}

/** Letters of a duelist answered at least once: 0, 1 or 2. */
export const heartsOf = (s: MailState, who: string) => [0, 1].filter((i) => s.sent[`${who}:${i}`]).length;
export const answeredCount = (s: MailState) => Object.values(s.sent).reduce((a, n) => a + n, 0);
