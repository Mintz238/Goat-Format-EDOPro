import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadData, SEEDS } from './helper.ts';
import { makeRng } from '../../src/journey/rng.ts';
import { enemyLp, planEnemy, deckKeyFor, enemyDef } from '../../src/journey/enemies.ts';
import { isDebuff, modTier, tierRank } from '../../src/journey/cards.ts';

const d = loadData();

test('enemy LP: 2000 + 1000 x (floor - 1), Elite x1.5, Boss x2, max 32000', () => {
  assert.equal(enemyLp(d, 'fight', 1), 2000);
  assert.equal(enemyLp(d, 'fight', 2), 3000);
  assert.equal(enemyLp(d, 'elite', 3), 6000);
  assert.equal(enemyLp(d, 'elite', 5), 9000);
  assert.equal(enemyLp(d, 'boss', 7), 16000);
  assert.equal(enemyLp(d, 'boss', 15), 32000);
  assert.equal(enemyLp(d, 'boss', 40), 32000);
});

test('fight enemies use the easy deck on floors 1-2 and the mid deck later', () => {
  const anzu = enemyDef(d, 'anzu');
  assert.equal(deckKeyFor(d, anzu, 1), 'easy');
  assert.equal(deckKeyFor(d, anzu, 2), 'easy');
  assert.equal(deckKeyFor(d, anzu, 3), 'mid');
  assert.equal(deckKeyFor(d, anzu, 12), 'mid');
  assert.equal(deckKeyFor(d, enemyDef(d, 'kaiba'), 7), 'full');
});

test('fights on floors 1-2 have 3-5 debuffed cards and no buffs; later fights have no mods', () => {
  for (const seed of SEEDS) {
    const rng = makeRng(seed);
    for (const floor of [1, 2]) {
      const fight = planEnemy(d, 'fight', floor, [], rng);
      const cursed = fight.main.filter((c) => c.mods.length);
      assert.ok(cursed.length >= 3 && cursed.length <= 5, `seed ${seed} floor ${floor}: ${cursed.length}`);
      assert.ok(cursed.every((c) => c.mods.length === 1 && isDebuff(d, c.mods[0])));
    }
    const later = planEnemy(d, 'fight', 3, [], rng);
    assert.ok(later.main.every((c) => c.mods.length === 0));
  }
});

test('Elite and Boss get the configured number of modded cards, buffs only', () => {
  for (const seed of SEEDS) {
    const rng = makeRng(seed);
    const fight = planEnemy(d, 'fight', 1, [], rng);
    assert.ok(d.enemies.pools.fight.includes(fight.enemyId));
    for (const kind of ['elite', 'boss'] as const) {
      const plan = planEnemy(d, kind, kind === 'boss' ? 7 : 3, [], rng);
      const spec = d.enemies.mods[kind];
      const modded = new Set(plan.main.filter((c) => c.mods.length).map((c) => c.base));
      assert.ok(modded.size >= spec.count[0] && modded.size <= spec.count[1], `${kind} seed ${seed}: ${modded.size}`);
      const top = Math.max(...spec.tiers.map(tierRank));
      for (const c of plan.main) {
        assert.ok(c.mods.length <= 1);
        // every copy of a modded card carries the same mod
        const same = plan.main.filter((x) => x.base === c.base);
        assert.ok(same.every((x) => JSON.stringify(x.mods) === JSON.stringify(c.mods)));
        for (const m of c.mods) assert.ok(tierRank(modTier(d, c.base, m)) <= Math.max(top, tierRank('A')));
        assert.ok(!c.mods.some((m) => isDebuff(d, m)));
      }
      assert.equal(plan.lp, enemyLp(d, kind, plan.floor));
    }
  }
});

test('enemies are not repeated while the pool has others', () => {
  const rng = makeRng(9);
  const used: string[] = [];
  for (let i = 0; i < d.enemies.pools.fight.length; i++) used.push(planEnemy(d, 'fight', 1, used, rng).enemyId);
  assert.equal(new Set(used).size, used.length);
});
