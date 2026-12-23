// Shadow games: small games on `game` nodes of the lands. Pure state (saved with the run after every move).

import type { GameState, JourneyData, RunCard } from './types.ts';
import type { Rng } from './rng.ts';
import { puzzleDef, PUZZLES } from './puzzles.ts';

export type GameKind = GameState['kind'];
export type GameAction = { flip: number } | { guess: 'high' | 'low' } | { answer: number } | { spin: true } | { stop: true } | { sit: true } | { played: boolean | null };

export const GAME_KINDS: GameKind[] = ['memory', 'highlow', 'guess', 'slots', 'endgame'];
export const MEMORY_MISSES = 6;
export const HIGHLOW_STEPS = 5;
export const GUESS_ROUNDS = 3;
export const SLOT_BET = 20;
export const SLOT_SPINS = 5;
/** an endgame at the table of a run: tries, and gold by stars (three stars also give a relic) */
export const ENDGAME_TRIES = 2;
export const ENDGAME_POT = [0, 90, 140, 200];
/** 0 sword, 1 shield, 2 star, 3 gem, 4 skull */
export const SLOT_FACES = ['🗡️', '🛡️', '⭐', '💎', '💀'];

const isMonster = (data: JourneyData, id: number) => !!((data.cards.get(id)?.type ?? 0) & 0x1);
const EXTRA = 0x4000 | 0x40; // tokens, Fusion Monsters

function gameCards(data: JourneyData, deck: readonly RunCard[], n: number, rng: Rng, ok: (id: number) => boolean): number[] {
  const own = [...new Set(deck.map((c) => c.base))].filter(ok);
  const all = [...data.cards.values()].filter((c) => (c.rule_alias ?? c.id) === c.id && !(c.type & EXTRA) && ok(c.id)).map((c) => c.id);
  // half of them the player knows from the deck
  const out = rng.shuffle(own).slice(0, Math.floor(n / 2));
  for (const id of rng.shuffle(all)) {
    if (out.length >= n) break;
    if (!out.includes(id)) out.push(id);
  }
  return rng.shuffle(out);
}

/** The board a run asks at this depth; one that was not seen before (`met`) as long as there is one. */
export function endgameFor(rng: Rng, depth: number, met: readonly string[] = []): string {
  const stars = depth < 7 ? [1] : depth < 14 ? [1, 2] : depth < 22 ? [2, 2, 3] : [2, 3];
  const n = rng.pick(stars);
  const fits = PUZZLES.filter((p) => p.stars === n);
  const fresh = fits.filter((p) => !met.includes(p.id));
  return rng.pick(fresh.length ? fresh : fits).id;
}

export function newGame(kind: GameKind, data: JourneyData, deck: readonly RunCard[], rng: Rng, o: { depth?: number; met?: readonly string[] } = {}): GameState {
  const base = { kind, open: [], step: 0, pot: 0 };
  if (kind === 'memory') {
    const ids = gameCards(data, deck, 6, rng, () => true);
    return { ...base, cards: rng.shuffle([...ids, ...ids]), lives: MEMORY_MISSES };
  }
  if (kind === 'highlow') {
    // monsters of different ATK
    const seen = new Set<number>();
    const cards: number[] = [];
    for (const id of gameCards(data, deck, 40, rng, (x) => isMonster(data, x) && (data.cards.get(x)?.atk ?? -1) > 0)) {
      const atk = data.cards.get(id)!.atk;
      if (cards.length > HIGHLOW_STEPS || seen.has(atk)) continue;
      seen.add(atk);
      cards.push(id);
    }
    return { ...base, cards, lives: 1, pot: 20 };
  }
  if (kind === 'guess') {
    const cards = gameCards(data, deck, GUESS_ROUNDS, rng, () => true);
    const options = cards.map((id) => rng.shuffle([id, ...gameCards(data, deck, 12, rng, (x) => x !== id && isMonster(data, x) === isMonster(data, id)).slice(0, 3)]));
    return { ...base, cards, options, lives: 1 };
  }
  if (kind === 'endgame') return { ...base, cards: [], lives: ENDGAME_TRIES, puzzle: endgameFor(rng, o.depth ?? 1, o.met) };
  return { ...base, cards: [], lives: SLOT_SPINS };
}

export interface GameStep {
  game: GameState;
  /** gold paid now (a bet) */
  bet?: number;
  /** % of max LP lost now */
  hurt?: number;
  /** a relic was won */
  relic?: boolean;
}

/** One move. The pot is paid when the game is over (run.ts gameAct). */
export function playGame(src: GameState, data: JourneyData, action: GameAction, rng: Rng, luck = 0): GameStep {
  const g: GameState = { ...src, open: [...src.open], last: src.last ? [...src.last] : undefined };
  if (g.over) throw new Error('Journey: the game is over');
  if ('stop' in action) {
    if (g.kind !== 'highlow' && g.kind !== 'slots' && g.kind !== 'endgame') throw new Error('Journey: this game cannot be left early');
    g.over = true;
    return { game: g };
  }
  if (g.kind === 'memory' && 'flip' in action) {
    const i = action.flip;
    // two cards that did not match are turned back by the next flip
    const up = g.last && g.last.length < 2 ? g.last : [];
    if (!(i in g.cards) || g.open.includes(i) || up.includes(i)) throw new Error(`Journey: card ${i} cannot be turned`);
    const now = [...up, i];
    g.last = now;
    g.ok = undefined;
    if (now.length === 2) {
      g.ok = g.cards[now[0]] === g.cards[now[1]];
      if (g.ok) {
        g.open.push(...now);
        g.last = [];
        g.pot += 15;
        if (g.open.length === g.cards.length) {
          g.over = true;
          g.prize = [...new Set(g.cards)];
        }
      } else if (--g.lives <= 0) g.over = true;
    }
    return { game: g };
  }
  if (g.kind === 'highlow' && 'guess' in action) {
    const a = data.cards.get(g.cards[g.step])?.atk ?? 0;
    const b = data.cards.get(g.cards[g.step + 1])?.atk ?? 0;
    g.ok = action.guess === 'high' ? b > a : b < a;
    g.step++;
    if (g.ok) {
      g.pot *= 2;
      if (g.step >= Math.min(HIGHLOW_STEPS, g.cards.length - 1)) g.over = true;
    } else {
      g.pot = 0;
      g.over = true;
    }
    return { game: g };
  }
  if (g.kind === 'guess' && 'answer' in action) {
    const pick = g.options?.[g.step]?.[action.answer];
    if (pick === undefined) throw new Error('Journey: no such answer');
    g.last = [pick];
    g.ok = pick === g.cards[g.step];
    if (g.ok) {
      g.open.push(g.step);
      g.pot += 45;
    }
    g.step++;
    if (g.step >= g.cards.length) {
      g.over = true;
      if (g.open.length === g.cards.length) g.pot += 65;
    }
    return { game: g };
  }
  if (g.kind === 'slots' && 'spin' in action) {
    if (g.lives <= 0) throw new Error('Journey: no spins left');
    const weights = { 0: 26, 1: 26, 2: 22, 3: 14, 4: Math.max(4, 12 - luck / 3) };
    const first = Number(rng.weighted(weights));
    // a little stickiness: near misses and hits come more often than with three free reels
    const next = () => (rng.next() < 0.22 ? first : Number(rng.weighted(weights)));
    const last = [first, next(), next()];
    g.last = last;
    g.lives--;
    g.step++;
    const same = Math.max(...last.map((x) => last.filter((y) => y === x).length));
    const face = last.find((x) => last.filter((y) => y === x).length === same)!;
    const out: GameStep = { game: g, bet: SLOT_BET };
    g.ok = same === 3 ? face !== 4 : same === 2 && face !== 4;
    if (same === 3) {
      if (face === 4) out.hurt = 10;
      else if (face === 3) {
        out.relic = true;
        g.pot += 60;
      } else g.pot += face === 2 ? 220 : 140;
    } else if (same === 2 && face !== 4) g.pot += face === 3 ? 50 : 30;
    if (g.lives <= 0) g.over = true;
    return out;
  }
  // a try is spent when the duel opens, so closing the app in the middle of it does not give it back
  if (g.kind === 'endgame' && 'sit' in action) {
    if (g.lives <= 0) throw new Error('Journey: no tries left');
    g.lives--;
    g.step++;
    g.playing = true;
    g.ok = undefined;
    return { game: g };
  }
  if (g.kind === 'endgame' && 'played' in action) {
    if (!g.playing) throw new Error('Journey: nobody sat down');
    g.playing = undefined;
    if (action.played === null) {
      // the duel did not open
      g.lives++;
      g.step--;
      return { game: g };
    }
    g.ok = action.played;
    if (g.ok) {
      const stars = puzzleDef(g.puzzle ?? '')?.stars ?? 1;
      g.pot = ENDGAME_POT[stars];
      g.over = true;
      return { game: g, relic: stars === 3 };
    }
    if (g.lives <= 0) g.over = true;
    return { game: g };
  }
  throw new Error('Journey: this move does not belong to the game');
}
