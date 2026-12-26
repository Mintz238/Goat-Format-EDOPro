// The player breaks a sigil they do not need and gets gold for it.
import assert from 'node:assert/strict';
import test from 'node:test';
import { loadData, plainRun } from './helper.ts';
import { breakBlocked, breakGold, breakSigil } from '../../src/journey/run.ts';
import type { JourneyRun } from '../../src/journey/types.ts';

const d = loadData();
const of = (kind: string) => [...d.env.defs.values()].filter((e) => e.kind === kind);
const start = (): JourneyRun => ({ ...plainRun(d, 7), screen: { type: 'map' }, env: [{ id: 'B01', tier: 0 }, { id: 'H01', tier: 1 }, { id: 'B02', tier: 3 }, { id: 'B01', tier: 0 }] });

test('a broken sigil is gone and pays by its tier, nothing else changes', () => {
  const run = start();
  const next = breakSigil(run, d, 2, 'B02');
  assert.deepEqual(next.env.map((e) => e.id), ['B01', 'H01', 'B01']);
  assert.equal(next.gold, run.gold + breakGold(d, { id: 'B02', tier: 3 }));
  assert.equal(next.stats.goldEarned, run.stats.goldEarned + breakGold(d, { id: 'B02', tier: 3 }));
  assert.deepEqual({ ...next, env: 0, gold: 0, stats: 0 }, { ...run, env: 0, gold: 0, stats: 0 });
  assert.equal(run.env.length, 4, 'the old run is left alone');
});

test('one of two equal sigils stays', () => assert.deepEqual(breakSigil(start(), d, 3, 'B01').env.map((e) => e.id), ['B01', 'H01', 'B02']));

test('never worth more than half of what the shop asks, and more for a higher tier', () => {
  const gold = [0, 1, 2, 3].map((tier) => breakGold(d, { id: 'B01', tier }));
  assert.deepEqual(gold, [60, 90, 130, 180]);
  gold.forEach((g, tier) => assert.ok(g * 2 <= d.env.shop.price[tier]));
});

test('curses stay, and nothing breaks before a duel or after the end', () => {
  const run = start();
  assert.equal(breakBlocked(run, d, 1), 'curse');
  assert.throws(() => breakSigil(run, d, 1, 'H01'));
  for (const e of of('harm')) assert.equal(breakBlocked({ ...run, env: [{ id: e.id, tier: 0 }] }, d, 0), 'curse', e.id);
  for (const kind of ['pool', 'signature', 'core']) for (const e of of(kind)) assert.equal(breakBlocked({ ...run, env: [{ id: e.id, tier: 0 }] }, d, 0), null, e.id);
  assert.equal(breakBlocked({ ...run, screen: { type: 'duel' } as JourneyRun['screen'] }, d, 0), 'duel');
  assert.equal(breakBlocked({ ...run, screen: { type: 'over', won: true } }, d, 0), 'none');
  assert.equal(breakBlocked(run, d, 9), 'none');
});

test('a list that moved on under the finger breaks nothing', () => {
  assert.throws(() => breakSigil(start(), d, 0, 'B02'));
  assert.throws(() => breakSigil(start(), d, 9, 'B02'));
});
