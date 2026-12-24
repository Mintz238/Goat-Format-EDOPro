import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadData, SEEDS } from './helper.ts';
import { makeRng } from '../../src/journey/rng.ts';
import { buffedLp, enemyLp, planEnemy, deckKeyFor, enemyDef, modRow, fitFor, landEnv } from '../../src/journey/enemies.ts';
import { enemyEnv, enemySlots, envDef, instText } from '../../src/journey/env.ts';
import { runData } from '../../src/journey/tune.ts';
import { MAX_DARKNESS } from '../../src/journey/world.ts';
import { isDebuff, modTier, tierRank } from '../../src/journey/cards.ts';

const d = loadData();

test('enemy LP: 2000 + 500 x (floor - 1), Elite x1.35, Boss x1.8, max 32000', () => {
  assert.equal(enemyLp(d, 'fight', 1), 2000);
  assert.equal(enemyLp(d, 'fight', 2), 2500);
  assert.equal(enemyLp(d, 'elite', 8), 7425);
  assert.equal(enemyLp(d, 'elite', 16), 12825);
  assert.equal(enemyLp(d, 'boss', 24), 24300);
  assert.equal(enemyLp(d, 'boss', 26), 26100);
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
      const maxPerCard = 1 + (spec.second ? 1 : 0) + (spec.third ? 1 : 0);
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

test('classic journey: enemies get more sigils later, the last boss has 6', () => {
  const want = (kind: 'fight' | 'elite' | 'boss', floor: number) => 1 + enemySlots(d, kind, floor);
  assert.deepEqual([1, 8, 9, 16, 17, 24].map((f) => want('fight', f)), [1, 1, 2, 2, 3, 3]);
  assert.deepEqual([1, 8, 9, 16, 17, 24].map((f) => want('elite', f)), [2, 2, 3, 3, 4, 4]);
  assert.deepEqual([1, 8, 9, 16, 17, 24].map((f) => want('boss', f)), [4, 4, 5, 5, 6, 6]);
  for (const seed of SEEDS.slice(0, 60)) {
    const rng = makeRng(seed);
    const env = enemyEnv(d, 'kaiba', 'boss', 24, rng, undefined, fitFor(d, 'kaiba', 24));
    assert.ok(env.length >= 6 && env.length <= 7, `${env.length}`);
    assert.ok(!env.some((e) => envDef(d, e.id).kind === 'rage'), 'no rage without its cards');
    assert.equal(new Set(env.map((e) => e.id)).size, env.length);
  }
});

/** What the enemies of a chapter carry at a level of darkness: average sigils and characters to read. */
const load = (chapter: string, level: number, kind: 'fight' | 'elite' | 'boss', depth: number, final = false) => {
  const t = runData(d, { rules: { chapter, level, soul: 'yugi', perks: {} }, relics: [] } as never);
  let count = 0;
  let chars = 0;
  let n = 0;
  for (const id of d.enemies.pools[kind]) {
    for (let seed = 1; seed <= 25; seed++) {
      const env = landEnv(t, id, kind, depth, makeRng(seed), final, []);
      count += env.length;
      chars += env.reduce((a, e) => a + instText(t, e, 'enemy', 'vi').text.length, 0);
      n++;
    }
  }
  return { count: count / n, chars: chars / n };
};

test('lands: little to read without darkness, a little more with the levels, the most at the last one', () => {
  // the first chapter as a newcomer meets it
  for (const depth of [1, 5, 9, 13]) {
    assert.equal(load('kingdom', 0, 'fight', depth).count, 1);
    assert.equal(load('kingdom', 0, 'elite', depth).count, 2);
    assert.ok(load('kingdom', 0, 'fight', depth).chars < 80);
    assert.ok(load('kingdom', 0, 'elite', depth).chars < 130);
  }
  assert.equal(load('kingdom', 0, 'boss', 6).count, 2);
  assert.equal(load('kingdom', 0, 'boss', 13, true).count, 3);
  for (const chapter of ['kingdom', 'battle_city', 'academy', 'memory', 'last_page']) {
    for (const [kind, depth] of [['fight', 5], ['fight', 12], ['elite', 5], ['elite', 12], ['boss', 7], ['boss', 13]] as const) {
      const by = Array.from({ length: MAX_DARKNESS + 1 }, (_, level) => load(chapter, level, kind, depth).count);
      const label = `${chapter} ${kind} at ${depth}: ${by.map((x) => x.toFixed(1))}`;
      // never less than the level before, never a jump of two, and no level near the top is as light as the last
      for (let i = 1; i < by.length; i++) {
        assert.ok(by[i] >= by[i - 1] - 0.35, label);
        assert.ok(by[i] - by[i - 1] <= 1.6, label);
      }
      assert.ok(by[MAX_DARKNESS] >= by[0] + 3, label);
      assert.ok(by[MAX_DARKNESS] > by[10] + 0.9, label);
      // the later chapters start heavier than the first
      if (chapter !== 'kingdom' && depth >= 12) assert.ok(by[0] >= load('kingdom', 0, kind, depth).count + 0.9, label);
      assert.ok(by[MAX_DARKNESS] <= 9.6, label);
    }
  }
});

test('on a hard road elites call one card when their LP get low, a stronger one from floor 9 on; bosses call one, later two', () => {
  const hard = { ...d, env: { ...d.env, enemy_rage: { strong: 0, wrath: 20 } } };
  const rageOf = (id: string, kind: 'fight' | 'elite' | 'boss', floor: number) =>
    enemyEnv(hard, id, kind, floor, makeRng(floor), 4, [], enemyDef(d, id).rage).find((e) => envDef(d, e.id).kind === 'rage');
  for (const id of d.enemies.pools.elite) {
    const cards = enemyDef(d, id).rage!;
    assert.equal(cards.length, 2, id);
    assert.deepEqual([rageOf(id, 'elite', 5)!.id, rageOf(id, 'elite', 5)!.cards], ['R01', [cards[0]]]);
    assert.deepEqual(rageOf(id, 'elite', 16)!.cards, [cards[1]]);
  }
  for (const id of d.enemies.pools.boss) {
    assert.deepEqual([rageOf(id, 'boss', 24)!.id, rageOf(id, 'boss', 24)!.cards], ['R02', enemyDef(d, id).rage]);
    assert.deepEqual([rageOf(id, 'boss', 12)!.id, rageOf(id, 'boss', 12)!.cards], ['R01', [enemyDef(d, id).rage![0]]]);
  }
  assert.equal(rageOf('kaiba', 'fight', 24), undefined);
});

test('late decks keep their size, hold the strong staples and stay with the enemy to the end', () => {
  for (const e of d.enemies.enemies) {
    if (!e.decks.late) continue;
    assert.equal(e.decks.late.length, e.decks.full.length, e.id);
    assert.ok(e.decks.late.includes(55144522), `${e.id}: no Pot of Greed`);
    const from = d.enemies.late_from![e.kind]!;
    assert.equal(deckKeyFor(d, e, from), 'late');
    assert.notEqual(deckKeyFor(d, e, from - 1), 'late');
    assert.equal(deckKeyFor(d, e, 24), 'late');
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
  assert.ok(avg('fight', 20) >= 6 && avg('fight', 20) <= 8);
  assert.ok(avg('elite', 5) >= 3 && avg('elite', 5) <= 5);
  assert.ok(avg('elite', 12) >= 4 && avg('elite', 12) <= 6);
  assert.ok(avg('elite', 20) >= 5 && avg('elite', 20) <= 7);
  assert.ok(avg('boss', 24) >= 9 && avg('boss', 24) <= 11);
});
