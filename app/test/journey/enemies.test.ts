import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadData, SEEDS } from './helper.ts';
import { makeRng } from '../../src/journey/rng.ts';
import { buffedLp, enemyLp, planEnemy, deckKeyFor, enemyDef } from '../../src/journey/enemies.ts';
import { isDebuff, modTier, tierRank } from '../../src/journey/cards.ts';

const d = loadData();

test('enemy LP: 2000 + 600 x (floor - 1), Elite x1.5, Boss x2, max 32000', () => {
  assert.equal(enemyLp(d, 'fight', 1), 2000);
  assert.equal(enemyLp(d, 'fight', 2), 2500);
  assert.equal(enemyLp(d, 'elite', 8), 7425);
  assert.equal(enemyLp(d, 'elite', 16), 12825);
  assert.equal(enemyLp(d, 'boss', 24), 21600);
  assert.equal(enemyLp(d, 'boss', 26), 23200);
  assert.equal(enemyLp(d, 'boss', 40), 32000);
});

test('fight enemies scale from easy (1-5) -> mid (6-14) -> full (15+)', () => {
  const anzu = enemyDef(d, 'anzu');
  assert.equal(deckKeyFor(d, anzu, 1), 'easy');
  assert.equal(deckKeyFor(d, anzu, 5), 'easy');
  assert.equal(deckKeyFor(d, anzu, 6), 'mid');
  assert.equal(deckKeyFor(d, anzu, 14), 'mid');
  assert.equal(deckKeyFor(d, anzu, 15), 'full');
  assert.equal(deckKeyFor(d, enemyDef(d, 'kaiba'), 24), 'full');
});

test('fights on floors 1-4 have 3-5 debuffed cards; floor 5 has no mods; floor 6+ gets buffs', () => {
  for (const seed of SEEDS) {
    const rng = makeRng(seed);
    for (const floor of [1, 4]) {
      const fight = planEnemy(d, 'fight', floor, [], rng);
      const cursed = fight.main.filter((c) => c.mods.length);
      assert.ok(cursed.length >= 3 && cursed.length <= 5, `seed ${seed} floor ${floor}: ${cursed.length}`);
      assert.ok(cursed.every((c) => c.mods.length === 1 && isDebuff(d, c.mods[0])));
    }
    const neutral = planEnemy(d, 'fight', 5, [], rng);
    assert.ok(neutral.main.every((c) => c.mods.length === 0));
    const late = planEnemy(d, 'fight', 18, [], rng);
    assert.ok(late.main.some((c) => c.mods.length >= 1 && !isDebuff(d, c.mods[0])));
  }
});

test('Elite and Boss get the configured number of modded cards, buffs only', () => {
  for (const seed of SEEDS) {
    const rng = makeRng(seed);
    const fight = planEnemy(d, 'fight', 1, [], rng);
    assert.ok(d.enemies.pools.fight.includes(fight.enemyId));
    for (const kind of ['elite', 'boss'] as const) {
      const plan = planEnemy(d, kind, kind === 'boss' ? 24 : 8, [], rng);
      const spec = d.enemies.mods[kind];
      const modded = new Set(plan.main.filter((c) => c.mods.length).map((c) => c.base));
      assert.ok(modded.size >= spec.count[0] && modded.size <= spec.count[1], `${kind} seed ${seed}: ${modded.size}`);
      const maxPerCard = kind === 'boss' ? 2 : 1;
      for (const c of plan.main) {
        assert.ok(c.mods.length <= maxPerCard);
        // every copy of a modded card carries the same mod
        const same = plan.main.filter((x) => x.base === c.base);
        assert.ok(same.every((x) => JSON.stringify(x.mods) === JSON.stringify(c.mods)));
        assert.ok(!c.mods.some((m) => isDebuff(d, m)));
      }
      const factor = d.enemies.enemies.find((e) => e.id === plan.enemyId)?.lp_factor ?? 1;
      assert.equal(plan.lp, Math.round(buffedLp(d, kind, plan.floor, plan.env) * factor));
    }
  }
});

test('enemies are not repeated while the pool has others', () => {
  const rng = makeRng(9);
  const used: string[] = [];
  for (let i = 0; i < d.enemies.pools.fight.length; i++) used.push(planEnemy(d, 'fight', 1, used, rng).enemyId);
  assert.equal(new Set(used).size, used.length);
});
