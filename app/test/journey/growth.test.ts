// v1.22: cards, modifiers and sigils that grow over the run, and duplicates that stay apart
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadData } from './helper.ts';
import * as R from '../../src/journey/run.ts';
import { RULE_BASE, envText, instText } from '../../src/journey/env.ts';
import { cardView } from '../../src/journey/cards.ts';
import type { JourneyRun, RunCard } from '../../src/journey/types.ts';
import { ID } from './helper.ts';

const d = loadData();
const OPTS = { slot: 0, language: 'en' as const, playerName: 'P' };
const NOW = '2026-12-23T00:00:00.000Z';

/** A run standing in its first fight with this deck in front and these sigils. */
function inDuel(cards: RunCard[], env: JourneyRun['env'] = []): JourneyRun {
  let run = R.newRun(d, 77);
  run = { ...run, env, screen: { type: 'map' }, deck: [...cards, ...d.starter.main.slice(0, 25).map((base) => ({ base, mods: [] }))] };
  return R.enterNode(run, d, run.map[0][0].id);
}
const won = (grow: number[][]) => ({ winner: 'player' as const, player_lp: 4000, grow });

test('what a card collected in a duel stays on that copy, its modifier and the sigil', () => {
  const devour = d.mods.get('devour')!;
  const ox = () => ({ base: ID.battleOx, mods: [{ id: 'devour', lv: 0 }] });
  const run = inDuel([ox(), ox()], [{ id: 'B142', tier: 1 }]);
  const p = R.buildDuelPayload(run, d, OPTS);
  const code = p.variants.find((v) => v.base === ID.battleOx)!.code;
  // two copies (card ids 11 and 12) share the code: the first one grew twice, the second once
  const after = R.applyDuelResult(run, d, won([[code, 11, 1, 100, 0], [code, 12, 1, 60, 0], [code, 11, 1, 40, 0], [code, 11, 0, 300, 50], [RULE_BASE + 1, 0, -1, 75, 0]]), NOW);
  const mine = after.deck.filter((c) => c.base === ID.battleOx && c.mods.length);
  assert.deepEqual(mine.map((c) => c.mods[0].n), [140, 60]);
  assert.deepEqual(mine[0].grow, { atk: 300, def: 50 });
  assert.equal(after.env[0].n, 75);
  assert.equal(cardView(d, mine[0], 'en').atk, 1700 + 140 + 300);
  assert.equal(cardView(d, mine[1], 'en').atk, 1700 + 60);
  assert.ok(devour.grow === 'atk');
  // copies that grew differently are different cards in the next duel, and the modifier gets its number back
  const next = R.buildDuelPayload({ ...after, screen: run.screen }, d, OPTS);
  const vars = next.variants.filter((v) => v.base === ID.battleOx && v.mods.some((m) => m[0] === 'devour'));
  assert.equal(vars.length, 2);
  assert.deepEqual(vars.map((v) => v.mods.find((m) => m[0] === 'devour')![2]).sort((a, b) => a! - b!), [60, 140]);
  assert.equal(next.playerRules[0].n, 75);
});

test('growth of unknown cards or with odd numbers is ignored', () => {
  const run = inDuel([]);
  const after = R.applyDuelResult(run, d, won([[123, 1, 1, 100, 0], [RULE_BASE + 9, 0, -1, 5, 0], [ID.battleOx, 1, 0, NaN, 0], []]), NOW);
  assert.deepEqual(after.deck.map((c) => [c.grow, c.mods.map((m) => m.n)]), run.deck.map((c) => [c.grow, c.mods.map((m) => m.n)]));
});

test('a won duel feeds what grows with victories; a lost one does not', () => {
  const run = inDuel([{ base: ID.battleOx, mods: [{ id: 'veteran_path', lv: 1 }] }], [{ id: 'B143', tier: 2 }]);
  const v = d.mods.get('veteran_path')!.levels[1].v;
  const after = R.applyDuelResult(run, d, won([]), NOW);
  assert.equal(after.deck[0].mods[0].n, v);
  assert.ok(after.maxLp > run.maxLp, 'the Tree of Life raises max LP');
  const twice = R.applyDuelResult({ ...after, screen: run.screen }, d, won([]), NOW);
  assert.equal(twice.deck[0].mods[0].n, 2 * v, 'without a limit');
});

test('two of the same sigil are two rule cards, and their text tells what they have collected', () => {
  const run = inDuel([], [{ id: 'B142', tier: 0, n: 40 }, { id: 'B142', tier: 0 }]);
  const p = R.buildDuelPayload(run, d, OPTS);
  assert.deepEqual(p.playerRules.map((r) => [r.env, r.n ?? 0]), [['B142', 40], ['B142', 0]]);
  assert.match(instText(d, { id: 'B142', tier: 0, n: 40 }, 'player', 'en').text, /40/);
  for (const def of d.env.defs) for (const lang of ['vi', 'en'] as const) assert.ok(!envText(d, { id: def.id, value: def.values[0] }, 'enemy', lang).text.includes('undefined'), def.id);
});

test('a rage names the cards it calls', () => {
  const blueEyes = 89631139, obelisk = 10000000;
  const t = instText(d, { id: 'R02', tier: 3, cards: [blueEyes, obelisk] }, 'enemy', 'en').text;
  assert.match(t, /Blue-Eyes White Dragon/);
  assert.match(t, /Obelisk the Tormentor/);
});

test('Blitz (B170) grows only after a quick victory', () => {
  const run = inDuel([], [{ id: 'B170', tier: 1 }]);
  const after = (turns?: number) => R.applyDuelResult(run, d, { ...won([]), turns }, NOW).env[0].n ?? 0;
  assert.equal(after(8), d.envDefs.get('B170')!.values[1]);
  assert.equal(after(9), 0);
  assert.equal(after(undefined), 0, 'a duel of unknown length is not quick');
});

test('the Bottomless Chest (B173) holds cards of the Main Deck, the same ones when the duel is opened again', () => {
  const run = inDuel([], [{ id: 'B173', tier: 3 }]);
  const chest = () => R.buildDuelPayload(run, d, OPTS).playerRules.find((r) => r.env === 'B173')!.data!;
  assert.equal(chest().length, 40);
  assert.deepEqual(chest(), chest());
  assert.ok(chest().every((id) => d.cards.has(id) && !(d.cards.get(id)!.type & 0x40)));
  assert.ok(new Set(chest()).size > 30);
});
