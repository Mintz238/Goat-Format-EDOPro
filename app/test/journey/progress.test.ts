// What the profile tells about the journey (progress.ts): chapters and records, never a win rate.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as R from '../../src/journey/run.ts';
import { emptyMeta } from '../../src/journey/meta.ts';
import { chapterProgress, classicWins, journeyProgress } from '../../src/journey/progress.ts';
import type { JourneyProfile } from '../../src/journey/types.ts';
import { loadData } from './helper.ts';
import { NOW, play, rules } from './walker.ts';

const d = loadData();
function go(p: JourneyProfile | undefined, chapter: string | null, seed: number, die = 0, level = 0): JourneyProfile {
  const first = chapter ? R.newRun(d, seed, NOW, { rules: rules({ chapter, level }) }) : R.newRun(d, seed, NOW);
  return R.commitRun(R.commitRun(p, first), play(first, seed, die ? (r) => R.currentFloor(r) >= die : undefined));
}
const of = (p: JourneyProfile, id: string) => chapterProgress(p.meta ?? emptyMeta(), p.records).find((c) => c.ch.id === id)!;

test('chapters: lost runs leave the furthest floor, won ones a finish and the darkness', () => {
  let p = go(undefined, 'kingdom', 3, 4);
  p = go(p, 'kingdom', 13, 9);
  assert.deepEqual([of(p, 'kingdom').wins, of(p, 'kingdom').floor, of(p, 'kingdom').floors], [0, 9, 12]);
  assert.equal(of(p, 'battle_city').open, false);
  let way = journeyProgress(p.meta!, p.records);
  assert.deepEqual([way.done, way.total, way.next?.id, way.dark], [0, 5, 'kingdom', -1]);
  p = go(go(p, 'kingdom', 23), 'kingdom', 33, 0, 1);
  way = journeyProgress(p.meta!, p.records);
  assert.deepEqual([way.done, way.dark, of(p, 'kingdom').wins, of(p, 'battle_city').open], [1, 1, 2, true]);
  assert.notEqual(way.next?.id, 'kingdom');
  assert.equal(way.bosses, p.records.totals!.bosses);
});

test('the old road only counts its own finishes', () => {
  // a save from before the lands: every count is about the old road
  const old = { ...R.emptyRecords(), runs: 7, wins: 2, losses: 5, bestFloor: 24 };
  const c = chapterProgress(emptyMeta(), old).find((x) => x.ch.classic)!;
  assert.deepEqual([c.wins, c.floor, journeyProgress(emptyMeta(), old).done], [2, 24, 0]);
  let p = go(undefined, 'kingdom', 23);
  assert.equal(classicWins(p.meta!, p.records), 0);
  p = go(p, null, 4);
  assert.equal(classicWins(p.meta!, p.records), 1);
  assert.equal(of(p, 'kingdom').wins, 1);
  assert.equal(journeyProgress(p.meta!, p.records).done, 1);
});
