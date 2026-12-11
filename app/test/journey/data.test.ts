import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadData } from './helper.ts';
import { missingCards } from '../../src/journey/load.ts';
import { makeRng, derivedRng } from '../../src/journey/rng.ts';

test('every card used by the Journey data is in the catalog', () => {
  assert.deepEqual(missingCards(loadData()), []);
});

test('every enemy in a pool exists and has a deck', () => {
  const d = loadData();
  for (const ids of Object.values(d.enemies.pools)) {
    for (const id of ids) {
      const e = d.enemies.enemies.find((x) => x.id === id);
      assert.ok(e, id);
      assert.ok(Object.values(e!.decks).every((l) => l.length > 0), id);
    }
  }
});

test('rng is deterministic and resumable', () => {
  const a = makeRng(42);
  const first = [a.next(), a.next(), a.next()];
  const b = makeRng(42);
  assert.deepEqual([b.next(), b.next(), b.next()], first);
  const c = makeRng(42);
  c.next();
  const resumed = makeRng(c.state());
  assert.equal(resumed.next(), first[1]);
  assert.equal(derivedRng(7, 'x', 1).next(), derivedRng(7, 'x', 1).next());
  assert.notEqual(derivedRng(7, 'x', 1).next(), derivedRng(7, 'x', 2).next());
});

test('rng.int stays in range and weighted skips zero weights', () => {
  const r = makeRng(1);
  for (let i = 0; i < 1000; i++) {
    const v = r.int(3, 6);
    assert.ok(v >= 3 && v <= 6);
    assert.equal(r.weighted({ C: 0, B: 5, S: 0 }), 'B');
  }
  assert.equal(r.weighted({ C: 0 }), null);
});
