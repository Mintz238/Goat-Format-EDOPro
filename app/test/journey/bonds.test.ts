import test from 'node:test';
import assert from 'node:assert/strict';
import { loadData } from './helper.ts';
import { NOW, play, rules } from './walker.ts';
import * as R from '../../src/journey/run.ts';
import * as B from '../../src/journey/bonds.ts';
import { SOULS } from '../../src/journey/heroes.ts';
import { emptyMeta, settleRun } from '../../src/journey/meta.ts';

const d = loadData();
const tierOf = (m: { id: string; lv: number }) => d.mods.get(m.id)!.levels[m.lv].tier;
const rec = { ...R.emptyRecords(), runs: 1 };

test('every soul has a card of the pool to give and three talks', () => {
  for (const s of SOULS) {
    const card = d.cards.get(B.SIGNATURE[s.id]);
    assert.ok(card, `${s.id} gives no card`);
    assert.ok(card.type & 0x1, `${s.id} gives a monster`);
    // it must be of use in a starting hand: no tributes
    assert.ok(card.level <= 5, `${s.id}: ${card.name_en} is Level ${card.level}`);
    const talks = B.TALKS.filter((t) => t.soul === s.id);
    assert.deepEqual(talks.map((t) => t.n), [1, 2, 3], s.id);
    for (const t of talks) {
      assert.ok(t.lines.length >= 3 && t.lines.length <= 6, t.id);
      assert.ok(d.cards.has(t.art), `${t.id}: picture ${t.art}`);
      for (const l of t.lines) {
        assert.ok(l.text.vi && l.text.en, t.id);
        assert.ok(['you', '', s.id].includes(l.who), t.id);
        assert.ok(Math.max(l.text.vi.length, l.text.en.length) <= 175, `${t.id} is too long for the box: ${l.text.vi}`);
        assert.ok(!/[–—]/.test(l.text.vi + l.text.en), t.id);
      }
    }
  }
  assert.equal(new Set(B.TALKS.map((t) => t.id)).size, SOULS.length * 3);
});

test('levels open the talks one by one', () => {
  const meta = (n: number, story: string[] = []) => ({ bond: { yugi: n }, story });
  assert.deepEqual([0, 11, 12, 36, 80, 149, 150, 999].map(B.bondLevelOf), [0, 0, 1, 2, 3, 3, 4, 4]);
  const open = (n: number) => B.talksOf(meta(n), 'yugi').filter((t) => t.open).length;
  assert.deepEqual([0, 12, 36, 80, 150].map(open), [0, 1, 1, 2, 3]);
  assert.equal(B.newTalk(meta(150, ['bond:yugi:1']), 'yugi')?.talk.id, 'bond:yugi:2');
  assert.equal(B.newTalk(meta(20, ['bond:yugi:1']), 'yugi'), undefined);
  assert.equal(B.bondLevel(emptyMeta(), 'yugi'), 0);
});

test('a friend starts with the favourite card of the soul, better at levels 3 and 4', () => {
  for (const s of SOULS)
    for (const bond of [0, 1, 2, 3, 4]) {
      const run = R.newRun(d, 7, NOW, { rules: rules({ chapter: 'kingdom', soul: s.id, ...(bond ? { bond } : {}) }) });
      const got = run.deck.filter((c) => c.base === B.SIGNATURE[s.id]);
      assert.equal(got.length, bond >= 2 ? 1 : 0, `${s.id} at ${bond}`);
      if (bond < 2) continue;
      assert.equal(got[0].mods.length, bond - 2, `${s.id} at ${bond}: ${JSON.stringify(got[0])}`);
      if (bond === 4) assert.equal(tierOf(got[0].mods[1]), 'A', s.id);
    }
});

test('the bond changes neither the map of a seed nor a daily run', () => {
  const at = (o: object) => R.newRun(d, 21, NOW, { rules: rules({ chapter: 'battle_city', soul: 'mai', ...o }) });
  const { deck: _a, rules: _b, ...plain } = at({});
  const { deck: _c, rules: _e, ...close } = at({ bond: 4 });
  assert.deepEqual(close, plain);
  assert.equal(at({ bond: 4, daily: '2026-12-23' }).deck.length, 0);
});

test('a run brings its soul closer', () => {
  for (const seed of [1, 2, 3, 4]) {
    // guests of the campfire bring points of their own (camp.test.ts)
    const { met: _, ...run } = play(R.newRun(d, seed, NOW, { rules: rules({ chapter: 'kingdom', soul: 'haga' }) }), seed);
    assert.equal(run.screen.type, 'over');
    const won = run.screen.type === 'over' && run.screen.won;
    const n = B.runBond(run, won);
    assert.ok(n > 0);
    const meta = settleRun({ ...emptyMeta(), bond: { haga: 30, mai: 5 } }, run, rec);
    assert.deepEqual(meta.bond, { haga: 30 + n, mai: 5 });
    assert.deepEqual(meta.gains!.bond, { soul: 'haga', n, from: 1, to: B.bondLevelOf(30 + n) });
    const daily = { ...run, rules: { ...run.rules!, daily: '2026-12-23' } };
    assert.equal(settleRun(emptyMeta(), daily, rec).bond, undefined);
  }
});

test('feats for a kindred soul and a circle of friends', () => {
  const run = play(R.newRun(d, 2, NOW, { rules: rules({ chapter: 'kingdom', soul: 'haga' }) }), 2);
  const with_ = (bond: Record<string, number>) => settleRun({ ...emptyMeta(), bond }, run, rec).feats;
  assert.ok(!with_({ haga: 1 }).includes('kindred'));
  assert.ok(with_({ haga: 149 }).includes('kindred'));
  assert.ok(with_(Object.fromEntries(SOULS.slice(0, 8).map((s) => [s.id, 36]))).includes('circle'));
});
