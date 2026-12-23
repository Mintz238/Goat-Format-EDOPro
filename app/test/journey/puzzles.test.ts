import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { loadData } from './helper.ts';
import { emptyMeta, featDef } from '../../src/journey/meta.ts';
import * as P from '../../src/journey/puzzles.ts';

const data = loadData();
const catalog = new Map((JSON.parse(readFileSync(new URL('../../../data/catalog.json', import.meta.url), 'utf8')).cards as { id: number; type: number; limit_strict: number }[]).map((c) => [c.id, c]));
const codesOf = (p: P.PuzzleDef) => P.puzzleBoard(p).filter((_, i) => i % 4 === 1);

test('every puzzle uses cards of the GOAT pool, none of them forbidden, and has all its texts', () => {
  assert.equal(new Set(P.PUZZLES.map((p) => p.id)).size, P.PUZZLES.length);
  for (const p of P.PUZZLES) {
    for (const code of codesOf(p)) assert.ok(catalog.get(code) && catalog.get(code)!.limit_strict > 0, `${p.id} ${code}`);
    for (const k of ['vi', 'en', 'hint_vi', 'hint_en', 'why_vi', 'why_en'] as const) assert.ok(p[k].length > 2, `${p.id} ${k}`);
    assert.ok(data.enemies.enemies.some((e) => e.id === p.by), `${p.id} ${p.by}`);
    assert.ok(p.lp[0] > 0 && p.lp[0] <= 8000 && p.lp[1] > 0, p.id);
  }
});

test('the board fits: five zones a side, monsters on monster zones, a hand of six at most', () => {
  const isMonster = (code: number) => (catalog.get(code)!.type & 1) !== 0;
  for (const p of P.PUZZLES) {
    const b = P.puzzleBoard(p);
    assert.equal(b.length % 4, 0);
    const n = new Map<string, number>();
    for (let i = 0; i < b.length; i += 4) {
      const [who, code, loc, pos] = b.slice(i, i + 4);
      n.set(`${who}.${loc}`, (n.get(`${who}.${loc}`) ?? 0) + 1);
      if (loc === 4) assert.ok(isMonster(code), `${p.id} ${code}`);
      if (loc === 8) assert.ok(!isMonster(code), `${p.id} ${code}`);
      assert.ok(pos > 0 && pos <= 10);
      if (loc === 64) assert.ok(catalog.get(code)!.type & 0x40, `${p.id}: a Fusion Monster`);
    }
    for (const who of [0, 1]) for (const loc of [4, 8]) assert.ok((n.get(`${who}.${loc}`) ?? 0) <= 5, p.id);
    assert.ok(p.hand.length <= 6);
    assert.equal(n.get('1.2'), undefined, `${p.id}: the foe has no hand`);
  }
});

test('the solution only names cards of the board, and reads as steps', () => {
  for (const p of P.PUZZLES) {
    const here = new Set(codesOf(p));
    const steps = P.solutionSteps(p);
    assert.ok(steps.some((s) => s.phase === 'battle') && steps.some((s) => s.do === 'attack'), p.id);
    for (const s of steps) for (const code of [...(s.card ? [s.card] : []), ...s.at]) assert.ok(here.has(code) || P.isSheep(code), `${p.id} ${code}`);
    for (const s of steps) assert.ok(['summon', 'turn', 'use', 'set', 'attack', 'phase'].includes(s.do), `${p.id} ${s.do}`);
  }
});

test('stars open one after the other, and can all be reached', () => {
  let meta = emptyMeta();
  for (const n of [1, 2, 3]) {
    const of = P.PUZZLES.filter((p) => p.stars === n);
    assert.equal(P.puzzleLock(meta, of[0]) > 0, n > 1);
    if (n > 1) assert.ok(P.PUZZLES.filter((p) => p.stars < n).length >= P.PUZZLE_GATE[n]);
    for (const p of P.PUZZLES.filter((x) => x.stars < n)) if (P.puzzleLock(meta, of[0])) meta = P.puzzleTried(meta, p.id, true).meta;
    assert.equal(P.puzzleLock(meta, of[0]), 0);
  }
});

test('shards once, half after reading the solution, and the feats at once', () => {
  const [a, b] = P.PUZZLES;
  // no note in the margin asks for endgames here (notes.test.ts)
  let meta = { ...emptyMeta(), notes: { open: ['boss1', 'wonder1', 'egg'].map((id) => ({ id, n: 0 })), done: 0, recent: [] } } as ReturnType<typeof emptyMeta>;
  assert.equal(P.canRead(meta, a), false);
  let r = P.puzzleTried(meta, a.id, false);
  assert.deepEqual([r.gain.shards, r.meta.puzzles![a.id].n, r.meta.shards], [0, 1, 0]);
  r = P.puzzleTried(r.meta, a.id, false);
  assert.ok(P.canRead(r.meta, a));
  meta = P.readSolution(r.meta, a.id);
  r = P.puzzleTried(meta, a.id, true);
  assert.equal(r.gain.shards, P.PUZZLE_SHARDS[1] / 2);
  assert.equal(P.puzzleTried(r.meta, a.id, true).gain.shards, 0, 'once');
  r = P.puzzleTried(r.meta, b.id, true);
  assert.equal(r.gain.shards, P.PUZZLE_SHARDS[1]);
  meta = r.meta;
  const got: string[] = [];
  for (const p of P.PUZZLES.slice(2)) {
    const x = P.puzzleTried(meta, p.id, true);
    got.push(...x.gain.feats);
    meta = x.meta;
  }
  assert.deepEqual(got, ['puzzles8', 'puzzles24']);
  assert.ok(got.every((id) => featDef(id)));
  assert.equal(P.puzzlesWon(meta), P.PUZZLES.length);
  assert.equal(meta.shards, meta.earned);
});

test('the duel: one card each, both hands down to it, the board as data of the rule', () => {
  for (const language of ['vi', 'en'] as const) {
    for (const p of P.PUZZLES) {
      const d = P.puzzlePayload(p, { slot: 1, language, playerName: 'A', botName: 'B' });
      assert.equal(d.playerRules[0].env, 'PUZZLE');
      assert.deepEqual(d.playerRules[0].data, P.puzzleBoard(p));
      assert.ok(d.playerRules[0].data.every(Number.isInteger));
      assert.deepEqual([d.playerLp, d.botLp, d.playerHandBonus, d.botHandBonus], [...p.lp, -4, -4]);
      assert.notEqual(d.playerRules[0].code, d.systemRules[0].code);
    }
  }
});
