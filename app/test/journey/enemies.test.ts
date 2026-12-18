import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadData, SEEDS } from './helper.ts';
import { makeRng } from '../../src/journey/rng.ts';
import { buffedLp, enemyLp, planEnemy, deckKeyFor, enemyDef, modRow, fitFor } from '../../src/journey/enemies.ts';
import { enemyEnv, enemyExtra } from '../../src/journey/env.ts';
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
      const spec = modRow(d, kind, kind === 'boss' ? 24 : 8);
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

test('enemies get more sigils later: kind x floor table, the last boss has 6', () => {
  const want = (kind: 'fight' | 'elite' | 'boss', floor: number) => 1 + enemyExtra(d, kind, floor);
  assert.deepEqual([1, 8, 9, 16, 17, 24].map((f) => want('fight', f)), [1, 1, 2, 2, 3, 3]);
  assert.deepEqual([1, 8, 9, 16, 17, 24].map((f) => want('elite', f)), [2, 2, 3, 3, 4, 4]);
  assert.deepEqual([1, 8, 9, 16, 17, 24].map((f) => want('boss', f)), [3, 3, 4, 4, 6, 6]);
  for (const seed of SEEDS.slice(0, 60)) {
    const rng = makeRng(seed);
    const env = enemyEnv(d, 'kaiba', 'boss', 24, rng, undefined, fitFor(d, 'kaiba', 24));
    assert.ok(env.length >= 6 && env.length <= 7, `${env.length}`);
    assert.equal(new Set(env.map((e) => e.id)).size, env.length);
  }
});

test('sigils fit the deck the enemy plays: tribe, Attribute, big monsters, Spells/Traps', () => {
  let withFit = 0;
  for (const e of d.enemies.enemies) {
    const fit = fitFor(d, e.id, 24);
    if (fit.length) withFit++;
    for (const id of fit) {
      const def = d.envDefs.get(id)!;
      assert.ok(!def.combo || def.enemy_ok, `${id} is a player-only combo sigil`);
      assert.ok(def.kind === 'pool');
    }
  }
  assert.ok(withFit >= 24, `enemies with a fitting sigil: ${withFit}`);
  // an enemy takes its fitting sigils far more often than chance alone would
  let fits = 0;
  let slots = 0;
  for (const seed of SEEDS) {
    for (const id of ['kaiba', 'yugi', 'anzu', 'mai']) {
      const fit = fitFor(d, id, 20);
      const env = enemyEnv(d, id, 'elite', 20, makeRng(seed), undefined, fit);
      for (const x of env.slice(1)) {
        slots++;
        if (fit.includes(x.id)) fits++;
      }
    }
  }
  const share = fits / slots;
  const without = (() => {
    let n = 0;
    let m = 0;
    for (const seed of SEEDS) {
      for (const id of ['kaiba', 'yugi', 'anzu', 'mai']) {
        const fit = fitFor(d, id, 20);
        for (const x of enemyEnv(d, id, 'elite', 20, makeRng(seed)).slice(1)) {
          m++;
          if (fit.includes(x.id)) n++;
        }
      }
    }
    return n / m;
  })();
  console.log('share of enemy sigils that fit the deck:', share.toFixed(2), 'without the rule', without.toFixed(2));
  assert.ok(share > without + 0.25);
});

test('modded cards of an enemy follow the floor table', () => {
  const count = (kind: 'fight' | 'elite' | 'boss', floor: number, seed: number) => {
    const plan = planEnemy(d, kind, floor, [], makeRng(seed));
    return new Set(plan.main.filter((c) => c.mods.length && !isDebuff(d, c.mods[0])).map((c) => c.base)).size;
  };
  const avg = (kind: 'fight' | 'elite' | 'boss', floor: number) => SEEDS.slice(0, 60).reduce((a, s) => a + count(kind, floor, s), 0) / 60;
  assert.equal(avg('fight', 3), 0);
  assert.ok(avg('fight', 7) >= 1 && avg('fight', 7) <= 2);
  assert.ok(avg('fight', 12) >= 2 && avg('fight', 12) <= 4);
  assert.ok(avg('fight', 20) >= 4 && avg('fight', 20) <= 6);
  assert.ok(avg('elite', 5) >= 4 && avg('elite', 5) <= 6);
  assert.ok(avg('elite', 12) >= 6 && avg('elite', 12) <= 8);
  assert.ok(avg('elite', 20) >= 8 && avg('elite', 20) <= 10);
  assert.ok(avg('boss', 24) >= 12 && avg('boss', 24) <= 14);
});
