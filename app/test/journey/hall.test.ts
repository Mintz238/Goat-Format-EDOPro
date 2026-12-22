import test from 'node:test';
import assert from 'node:assert/strict';
import { loadData } from './helper.ts';
import { NOW, play, rules } from './walker.ts';
import * as R from '../../src/journey/run.ts';
import * as H from '../../src/journey/hall.ts';
import { chapterOpen, emptyMeta, settleRun, type JourneyMeta } from '../../src/journey/meta.ts';
import type { HallEntry, JourneyRun } from '../../src/journey/types.ts';

const d = loadData();
const rec = { ...R.emptyRecords(), runs: 1 };
const kingdom = (seed: number, soul = 'yugi') => play(R.newRun(d, seed, NOW, { rules: rules({ soul }) }), seed);
const won = kingdom(3, 'mai');
const other = kingdom(4, 'kaiba');
const mine = H.hallEntry(won);
const rival = H.hallEntry(other);
const arena = (seed: number, hall: HallEntry = mine) => R.newRun(d, seed, NOW, { rules: rules({ chapter: 'arena' }), hall, shadow: { deck: rival.deck, env: rival.env } });
/** Fights until `n` bosses are beaten, then loses. */
const fight = (seed: number, n: number): JourneyRun => play(arena(seed), seed, (r) => (r.landBosses?.length ?? 0) >= n);

test('a won run leaves its deck in the hall and opens the arena; a lost one does not', () => {
  assert.equal(chapterOpen(emptyMeta(), 'arena'), false);
  const meta = settleRun(emptyMeta(), won, rec);
  assert.equal(meta.hall!.length, 1);
  assert.deepEqual(meta.hall![0].deck, won.deck);
  assert.equal(meta.hall![0].soul, 'mai');
  assert.equal(chapterOpen(meta, 'arena'), true);
  assert.ok(meta.gains!.chapters.includes('arena'));
  assert.equal(new Set(meta.gains!.chapters).size, meta.gains!.chapters.length, 'told once');
  assert.ok(!settleRun(meta, other, rec).gains!.chapters.includes('arena'));
  const lost = play(R.newRun(d, 5, NOW, { rules: rules() }), 5, () => true);
  assert.equal(settleRun(emptyMeta(), lost, rec).hall, undefined);
});

test('a save from before the hall can use its last won deck', () => {
  const old: JourneyMeta = { ...emptyMeta(), lastWin: { deck: won.deck, env: won.env, soul: 'mai', at: NOW } };
  assert.equal(chapterOpen(old, 'arena'), true);
  const [e] = H.hallOf(old);
  const run = arena(1, e);
  assert.ok(run.maxLp >= 5000);
  assert.equal(settleRun(old, other, rec).hall!.length, 2);
});

test('the arena starts with deck, sigils, relics and LP of the won run, without a draft', () => {
  const run = arena(9);
  assert.equal(run.screen.type, 'crossroads');
  assert.deepEqual(run.deck, won.deck);
  assert.deepEqual(run.env, won.env);
  assert.equal(run.maxLp, won.maxLp);
  assert.equal(run.rules!.soul, 'mai');
  assert.deepEqual(run.relics!.map((r) => r.id), (won.relics ?? []).map((r) => r.id));
  // the deck of the hall stays as it was, whatever the run does to its own
  const copy = structuredClone(mine);
  fight(9, 4);
  assert.deepEqual(mine, copy);
  assert.throws(() => R.newRun(d, 1, NOW, { rules: rules({ chapter: 'arena' }) }), /won deck/);
  assert.throws(() => arena(1, { ...mine, deck: mine.deck.slice(0, 5) }), /cannot fight/);
});

test('one stop, one boss, and every fifth round the Shadow with another won deck', () => {
  for (const seed of [11, 12, 13]) {
    const run = fight(seed, 11);
    assert.equal(run.landBosses!.length, 11);
    assert.equal(run.stats.bossesWon, 11);
    run.map.forEach((nodes, i) => {
      if (i % 2) assert.deepEqual(nodes.map((n) => n.kind), ['boss']);
      else assert.ok(nodes.length === 3 && nodes.every((n) => !['fight', 'elite', 'boss'].includes(n.kind)), `floor ${i + 1}`);
    });
    run.landBosses!.forEach((id, i) => assert.equal(id === 'shadow', (i + 1) % 5 === 0, `round ${i + 1}: ${id}`));
    const depth = run.map.flat().filter((n) => n.kind === 'boss').map((n) => n.depth!);
    assert.equal(depth[0], 13.5);
    assert.ok(depth.every((x, i) => !i || x === depth[i - 1] + 3));
    assert.equal(R.mutationsOf(run).length, 3, 'one mutation after every third round');
  }
  const run = play(arena(11), 11, undefined, (r) => r.screen.type === 'duel' && r.stages!.length === 5);
  assert.ok(run.screen.type === 'duel' && run.screen.enemy.enemyId === 'shadow');
  const names = new Set(run.screen.type === 'duel' ? run.screen.enemy.main.map((c) => c.base) : []);
  const theirs = rival.deck.filter((c) => names.has(c.base)).length;
  assert.ok(theirs >= 20, `the rival's own cards: ${theirs}`);
});

test('the arena counts bosses, keeps the best per deck, and makes no nemesis', () => {
  const start: JourneyMeta = { ...settleRun(settleRun(emptyMeta(), other, rec), won, rec), nemesis: { id: 'haga', wins: 1, cards: won.deck.slice(0, 1), chapter: 'kingdom', floor: 3, at: NOW } };
  const run = fight(21, 6);
  assert.equal(run.stolen, undefined);
  let meta = settleRun(start, run, rec);
  assert.equal(meta.arena, 6);
  assert.equal(meta.gains!.arena, 6);
  assert.equal(meta.gains!.best, true);
  assert.equal(meta.hall!.find((e) => e.id === mine.id)!.best, 6);
  assert.equal(meta.hall!.find((e) => e.id === rival.id)!.best, undefined);
  assert.equal(meta.hall!.length, 2);
  assert.deepEqual(meta.nemesis, start.nemesis);
  assert.ok(meta.feats.includes('arena5') && !meta.feats.includes('arena10'));
  meta = settleRun(meta, fight(22, 2), rec);
  assert.equal(meta.arena, 6);
  assert.equal(meta.gains!.best, false);
  assert.equal(meta.hall!.find((e) => e.id === mine.id)!.best, 6);
});

test('a full hall lets go of the weakest old deck, never of the new one', () => {
  let hall: HallEntry[] = [];
  const e = (i: number, best?: number): HallEntry => ({ ...mine, id: `e${i}`, ...(best ? { best } : {}) });
  for (let i = 0; i < H.HALL_SIZE; i++) hall = H.keepInHall(hall, e(i, i === 0 ? 3 : i === 1 ? 1 : 2));
  assert.equal(hall.length, H.HALL_SIZE);
  hall = H.keepInHall(hall, e(99));
  assert.equal(hall.length, H.HALL_SIZE);
  assert.equal(hall[0].id, 'e99');
  assert.ok(!hall.some((x) => x.id === 'e1') && hall.some((x) => x.id === 'e0'));
  assert.equal(H.shadowOf([mine], mine, 4), mine);
  assert.equal(H.shadowOf([mine, rival], mine, 4), rival);
  assert.equal(H.acesOf(d, won.deck, 3).length, 3);
});
