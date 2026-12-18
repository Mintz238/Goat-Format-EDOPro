// Special enemies: rare map nodes, enemy-only cores (C01..C06), a legendary buff as the reward.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadData, SEEDS, draftedRun, plainRun } from './helper.ts';
import * as R from '../../src/journey/run.ts';
import * as E from '../../src/journey/env.ts';
import { enemyLp } from '../../src/journey/enemies.ts';
import type { JourneyRun, MapNode } from '../../src/journey/types.ts';

const d = loadData();
const NOW = '2026-12-12T00:00:00.000Z';
const spec = d.enemies.special!;
const start = (seed: number): JourneyRun => ({ ...plainRun(seed, NOW), screen: { type: 'map' } });
const win = (lp: number) => ({ winner: 'player' as const, player_lp: lp });
const specials = (run: JourneyRun) => run.map.flat().filter((n) => n.special);

/** A run standing right before special node n (all nodes reachable for the test). */
function before(run: JourneyRun, n: MapNode): JourneyRun {
  const prev = n.floor > 1 ? run.map[n.floor - 2].find((p) => p.next.includes(n.id))! : null;
  return { ...run, at: prev ? prev.id : null };
}

function firstSpecial(): { run: JourneyRun; node: MapNode } {
  for (const seed of SEEDS) {
    const run = start(seed);
    const node = specials(run)[0];
    if (node) return { run, node };
  }
  throw new Error('no map with a special node');
}

test('special enemies: each has its own core, 40 cards, a picture to reuse, and is only in the special pool', () => {
  assert.equal(spec.pool.length, 6);
  for (const id of spec.pool) {
    const e = d.enemies.enemies.find((x) => x.id === id)!;
    assert.ok(e.special && e.art, id);
    assert.equal(e.decks.full.length, 40, id);
    assert.equal(E.signatureOf(d, id).kind, 'core', id);
    for (const pool of Object.values(d.enemies.pools)) assert.ok(!pool.includes(id), `${id} in a normal pool`);
  }
  // the Dragon King deck holds only Level 5-7 monsters
  const king = d.enemies.enemies.find((x) => x.id === 'ryuzaki_king')!;
  for (const id of king.decks.full) {
    const c = d.cards.get(id)!;
    if (c.type & 1) assert.ok(c.level >= 5 && c.level <= 7, `${c.name_en} is Level ${c.level}`);
  }
});

test('cores are never rolled for the player', () => {
  const cores = new Set(d.env.defs.filter((x) => x.kind === 'core').map((x) => x.id));
  assert.equal(cores.size, 6);
  for (const id of [...E.poolIds(d), ...E.broadPoolIds(d), ...E.harmIds(d)]) assert.ok(!cores.has(id), id);
  for (const seed of SEEDS.slice(0, 50)) {
    const run = plainRun(seed, NOW);
    assert.ok(run.screen.type === 'start_env' && run.screen.slots.every((s) => !cores.has(s.env.id)));
  }
});

test('special nodes: rare, fight nodes only, from floor 6, at most 2 per map, enemy from the special pool', () => {
  let total = 0;
  let maps = 0;
  for (const seed of SEEDS) {
    const run = plainRun(seed, NOW);
    const sp = specials(run);
    total += sp.length;
    if (sp.length) maps++;
    assert.ok(sp.length <= spec.max, `seed ${seed}`);
    for (const n of sp) {
      assert.equal(n.kind, 'fight');
      assert.ok(n.floor >= spec.from_floor);
      assert.ok(spec.pool.includes(n.foe!.enemyId), `${seed}: ${n.foe!.enemyId}`);
      // the core at its top tier, then what a normal fight of that floor gets
      assert.deepEqual(n.foe!.env[0], { id: E.signatureOf(d, n.foe!.enemyId).id, tier: 3 });
      assert.ok(n.foe!.env.length >= 1 + E.enemyExtra(d, 'fight', n.floor) + (spec.extra_env ?? 0));
    }
    for (const n of run.map.flat().filter((x) => !x.special && x.foe)) assert.ok(!spec.pool.includes(n.foe!.enemyId));
  }
  // about 1 special node per map, most of them off the path the player takes
  assert.ok(total / SEEDS.length > 0.5 && total / SEEDS.length < 1.6, `average ${total / SEEDS.length}`);
  assert.ok(maps / SEEDS.length > 0.4, `maps with one: ${maps}`);
});

test('a special enemy is fought like an elite and pays one legendary buff, which can be rolled again once', () => {
  const { run, node } = firstSpecial();
  let r = R.enterNode(before(run, node), d, node.id);
  assert.ok(r.screen.type === 'duel');
  const enemy = r.screen.enemy;
  assert.equal(enemy.special, true);
  assert.equal(enemy.kind, 'elite');
  assert.equal(enemy.lp, enemyLp(d, 'elite', node.floor));
  assert.ok(enemy.main.some((c) => c.mods.length > 0), 'elite mods');
  const payload = R.buildDuelPayload(r, d, { slot: 0, language: 'vi', playerName: 'T' });
  assert.equal(payload.botRules.length, new Set(enemy.env.map((e) => e.id)).size);
  assert.equal(payload.botRules[0].env, E.signatureOf(d, enemy.enemyId).id);

  const goldBefore = r.gold;
  r = R.applyDuelResult(R.markDuelStarted(r), d, win(r.lp), NOW);
  assert.ok(r.screen.type === 'core_reward');
  assert.ok(r.gold > goldBefore);
  assert.equal(r.stats.specialsWon, 1);
  assert.equal(r.stats.elitesWon, 1);
  const first = r.screen.env;
  assert.equal(first.tier, 3);
  // from the player's gift pool (no narrow sigils)
  assert.ok(E.giftPoolIds(d).includes(first.id));

  r = R.coreReroll(r, d);
  assert.ok(r.screen.type === 'core_reward' && r.screen.rerolled);
  assert.notEqual(r.screen.env.id, first.id);
  assert.equal(r.screen.env.tier, 3);
  assert.throws(() => R.coreReroll(r, d));
  const got = r.screen.env;
  r = R.coreTake(r);
  assert.equal(r.screen.type, 'map');
  assert.deepEqual(r.env[r.env.length - 1], got);
});

test('old saved maps without special nodes still play', () => {
  const run = start(SEEDS[3]);
  for (const n of run.map.flat()) delete n.special;
  const n = run.map[0][0];
  const r = R.enterNode(run, d, n.id);
  assert.ok(r.screen.type === 'duel' && !r.screen.enemy.special);
});
