// The notes in the margin (notes.ts): always three, every one can be answered, and they pay once.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { canCross, crossNote, noteDef, notesNow, notesOf, NOTE_FAMILIES, NOTES_OPEN, settleNotes, settlePuzzleNotes } from '../../src/journey/notes.ts';
import { emptyMeta, settleRun, type JourneyMeta } from '../../src/journey/meta.ts';
import { puzzleTried } from '../../src/journey/puzzles.ts';
import { CHAPTERS, REGIONS } from '../../src/journey/world.ts';
import { SOULS } from '../../src/journey/heroes.ts';
import type { JourneyRun } from '../../src/journey/types.ts';
import * as R from '../../src/journey/run.ts';
import { loadData } from './helper.ts';
import { NOW, play, rules } from './walker.ts';

const data = loadData();
const rich = (): JourneyMeta => ({ ...emptyMeta(), wins: Object.fromEntries(CHAPTERS.map((c) => [c.id, 1])), best: Object.fromEntries(CHAPTERS.map((c) => [c.id, 1])), souls: SOULS.map((s) => s.id) });

test('three notes, never two of a kind, all with their text', () => {
  let meta: JourneyMeta = rich();
  assert.deepEqual(notesOf(meta).open.map((o) => o.id), ['boss1', 'puzzle1', 'wonder1']);
  const seen = new Set<string>();
  for (let i = 0; i < 400; i++) {
    const { open } = notesOf(meta);
    assert.equal(open.length, NOTES_OPEN);
    assert.equal(new Set(open.map((o) => o.id.split(':')[0])).size, NOTES_OPEN);
    for (const o of open) {
      seen.add(o.id.split(':')[0]);
      const def = noteDef(o.id)!;
      for (const s of [def.text.vi, def.text.en]) assert.ok(s && !/[{}]|undefined/.test(s), `${o.id}: ${s}`);
      assert.ok(def.goal > 0 && def.shards >= 15);
    }
    // day after day one is crossed out; the others stay where they are
    const day = `day ${i}`;
    const at = i % 3;
    const next = crossNote(meta, open[at].id, day);
    assert.equal(canCross(next, day), false);
    assert.throws(() => crossNote(next, next.notes!.open[0].id, day));
    next.notes!.open.forEach((o, k) => assert.equal(o.id === open[k].id, k !== at));
    meta = next;
  }
  const never = NOTE_FAMILIES.filter((f) => !seen.has(f));
  assert.deepEqual(never, ['arena', 'grudge'], 'no deck in the hall, no nemesis');
  // a new player is not asked for what is still shut
  let fresh = emptyMeta();
  for (let i = 0; i < 200; i++) {
    fresh = crossNote(fresh, notesOf(fresh).open[0].id, `day ${i}`);
    for (const o of fresh.notes!.open) assert.ok(!['tower', 'arena', 'dark', 'chapter:memory', 'land:pharaoh'].includes(o.id), o.id);
  }
});

test('runs answer them, each pays once', () => {
  const answered = new Set<string>();
  let meta = rich();
  let paid = 0;
  for (let seed = 1; seed <= 60; seed++) {
    const chapter = ['kingdom', 'battle_city', 'academy', 'last_page', 'memory'][seed % 5];
    const run = play(R.newRun(data, seed, NOW, { rules: rules({ chapter, soul: SOULS[seed % SOULS.length].id, level: seed % 3 }) }), seed, seed % 4 === 0 ? (r: JourneyRun) => r.path.length >= 10 : undefined);
    const before = notesOf(meta);
    const now = notesNow(meta, run, run.screen.type === 'over' && run.screen.won);
    const after = settleRun(meta, run, R.emptyRecords());
    const done = now.filter((n) => n.n >= n.goal);
    assert.deepEqual(after.gains!.notes ?? [], done.map((n) => n.id));
    assert.equal(after.notes!.done, before.done + done.length);
    for (const n of now) {
      assert.ok(n.n >= n.was, 'they never go back');
      if (n.n < n.goal) assert.equal(after.notes!.open.find((o) => o.id === n.id)?.n, n.n);
      else {
        answered.add(n.id.split(':')[0]);
        assert.ok(!after.notes!.open.some((o) => o.id === n.id), 'answered and gone');
        paid += n.shards;
      }
    }
    // the player crosses out what does not suit
    meta = crossNote(after, after.notes!.open[seed % NOTES_OPEN].id, `day ${seed}`);
  }
  assert.ok(paid > 500 && answered.size > 12, `${paid} shards, ${[...answered]}`);
  // the page of a friend and easier rules count for nothing
  const easy = play(R.newRun(data, 3, NOW, { rules: rules({ guest: true }) }), 3);
  assert.equal(settleRun(rich(), easy, R.emptyRecords()).notes, undefined);
});

test('the land and the soul of a note must be the right ones', () => {
  const run = play(R.newRun(data, 9, NOW, { rules: rules({ chapter: 'battle_city', soul: 'mai' }) }), 9);
  const ask = (id: string, r: JourneyRun = run) => notesNow({ ...rich(), notes: { open: [{ id, n: 0 }], done: 0, recent: [] } }, r, true)[0].n;
  const crossed = run.stages!.map((s) => s.region);
  for (const r of REGIONS) assert.equal(ask(`land:${r.id}`), crossed.includes(r.id) ? 1 : 0, r.id);
  assert.deepEqual([ask('soul:mai'), ask('soul:yugi'), ask('chapter:battle_city'), ask('chapter:kingdom')], [1, 0, 1, 0]);
  // lost in the second land: only the first boss fell
  const lost = { ...run, landBosses: run.landBosses!.slice(0, 1) };
  assert.deepEqual(crossed.map((r) => ask(`land:${r}`, lost)), [1, 0, 0]);
});

test('endgames answer theirs at once', () => {
  const meta = emptyMeta();
  const first = puzzleTried(meta, 'Q01', true);
  assert.deepEqual(first.gain.notes, ['puzzle1']);
  assert.ok(!first.meta.notes!.open.some((o) => o.id === 'puzzle1'));
  assert.equal(puzzleTried(first.meta, 'Q01', true).gain.notes, undefined, 'the same board again is no news');
  const two = { ...meta, notes: { open: [{ id: 'puzzles', n: 0 }, { id: 'quick', n: 1 }, { id: 'egg', n: 0 }], done: 4, recent: [] } };
  const one = settlePuzzleNotes(two, 'Q02');
  assert.deepEqual([one.gain.done, one.notes.open[0].n, one.notes.open[1].n], [[], 1, 1]);
  assert.deepEqual(settlePuzzleNotes({ ...two, notes: one.notes }, 'Q03').gain.done, ['puzzles']);
  assert.equal(settleNotes(meta, play(R.newRun(data, 2, NOW), 2), false).notes.open.length, NOTES_OPEN);
});
