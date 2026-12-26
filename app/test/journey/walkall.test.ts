// Whole journeys of every kind with random but allowed actions: see walkall.ts for what is checked after every step.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadData } from './helper.ts';
import { asHall, setup, walk } from './walkall.ts';
import * as R from '../../src/journey/run.ts';
import { makeRng } from '../../src/journey/rng.ts';

const env = (k: string, d: number) => Number(process.env[k] ?? d);

test('any allowed action, any kind of journey: every step keeps the promises of a run', () => {
  const plain = loadData();
  const from = env('WALK_FROM', 0);
  const count = env('WALK_RUNS', 15);
  const done = new Map<string, number>();
  let hall = null;
  let steps = 0;
  const floors: number[] = [];
  const errors: string[] = [];
  for (let k = from; k < from + count; k++) {
    const rng = makeRng(k);
    const first = setup(plain, k + 1, hall, process.env.WALK_CHAPTER);
    try {
      const w = walk(plain, first, k, { steps: env('WALK_STEPS', 400), lose: [0, 0.02, 0.15][k % 3], every: env('WALK_EVERY', 0.12), greed: 0.3 + rng.next() * 0.7, floor: env('WALK_FLOOR', 0) || undefined });
      steps += w.steps;
      floors.push(R.currentFloor(w.run));
      for (const [n, c] of w.done) done.set(n, (done.get(n) ?? 0) + c);
      if (w.run.deck.length >= 25) hall = asHall(plain, w.run);
    } catch (e) {
      if (!process.env.WALK_ALL) throw e;
      errors.push(String((e as Error).message).slice(0, 700));
    }
  }
  if (process.env.WALK_SHOW) {
    console.log(`${count} runs, ${steps} steps, deepest ${Math.max(...floors)}`);
    console.log([...done].sort().map(([n, c]) => `${n}=${c}`).join('  '));
  }
  if (errors.length) console.log(errors.map((e) => `--- ${e}`).join('\n'));
  assert.equal(errors.length, 0);
});
