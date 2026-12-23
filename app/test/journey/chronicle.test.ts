// The tales of the runs (chronicle.ts): what is kept, and that every sentence comes out whole in both languages.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { keepTale, notable, TALES_KEPT, taleOf, tellTale, type Tale } from '../../src/journey/chronicle.ts';
import { settleRun, emptyMeta } from '../../src/journey/meta.ts';
import { RELICS } from '../../src/journey/relics.ts';
import { SOULS } from '../../src/journey/heroes.ts';
import { REGIONS } from '../../src/journey/world.ts';
import { PUZZLES } from '../../src/journey/puzzles.ts';
import type { JourneyRun, Moment } from '../../src/journey/types.ts';
import * as R from '../../src/journey/run.ts';
import { loadData } from './helper.ts';
import { NOW, play, rules } from './walker.ts';

const data = loadData();
const whole = (t: Tale, note: string) => {
  for (const lang of ['vi', 'en'] as const) {
    const p = tellTale(t, data, lang);
    const all = [p.title, p.lead, p.end, ...p.parts.flatMap((x) => [x.head, x.text])];
    for (const s of all) {
      assert.ok(s.trim(), `${note}: an empty piece`);
      assert.ok(!/[{}]|undefined|NaN|\bnull\b/.test(s), `${note}: ${s}`);
      assert.ok(!/ {2}| [,.]/.test(s), `${note}: a word is missing: ${s}`);
    }
    assert.deepEqual(tellTale(t, data, lang), p, 'the same tale reads the same');
  }
};

test('every run becomes a tale, won, lost or given up', () => {
  const seen = new Set<Moment['k']>();
  const starts: [string, () => JourneyRun, ((r: JourneyRun) => boolean) | undefined][] = [];
  let n = 0;
  const runs = [['kingdom', 'yugi', 0], ['battle_city', 'kaiba', 4], ['academy', 'judai', 0], ['memory', 'mai', 9], ['last_page', 'phantom_duelist', 2]] as const;
  for (const [chapter, soul, level] of runs)
    for (let seed = 1; seed <= 5; seed++)
      starts.push([`${chapter} ${seed}`, () => R.newRun(data, 100 + n++, NOW, { rules: rules({ chapter, soul, level }) }), seed > 3 ? (r) => r.path.length >= seed * 2 : undefined]);
  for (let seed = 1; seed <= 4; seed++) starts.push([`classic ${seed}`, () => R.newRun(data, 100 + n++, NOW), seed > 2 ? (r) => r.path.length > 9 : undefined]);
  starts.push(['tower', () => R.newRun(data, 2, NOW, { rules: rules({ chapter: 'tower', soul: 'judai' }) }), (r) => (r.landBosses?.length ?? 0) >= 15]);
  let tales: Tale[] | undefined;
  starts.forEach(([name, make, lose], i) => {
    const run = play(make(), i + 1, lose);
    run.log?.forEach((m) => seen.add(m.k));
    const t = taleOf(run);
    whole(t, name);
    assert.ok(JSON.stringify(t).length < 5000, `${name} stays small`);
    assert.equal(t.won, run.screen.type === 'over' && run.screen.won);
    tales = keepTale(tales, run);
    assert.equal(tales[0].seed, run.seed);
    // read again after a reload: nothing is doubled
    assert.equal(keepTale(tales, run).length, tales.length);
  });
  assert.equal(tales!.length, TALES_KEPT);
  for (const k of ['first', 'won', 'star', 'relic', 'wonder', 'guest', 'alone', 'game', 'endgame'] as const) assert.ok(seen.has(k), `${k} happened`);
});

test('every moment can be told', () => {
  const base: Tale = { seed: 1, at: NOW, chapter: 'tower', soul: 'yugi', level: 3, won: false, end: 'duel', floor: 40, foe: 'kaiba', turns: 200, duels: 20, stolen: 46986414, hero: 46986414, lands: [], log: [] };
  const list: Omit<Moment, 'f'>[] = [
    ...(['fight', 'elite', 'special', 'nemesis'] as const).flatMap((e) => [2, 9, 40].flatMap((t) => [3, 80].map((lp) => ({ k: 'won' as const, id: 'mai', e, t, lp })))),
    { k: 'first', id: 'honda', e: 'fight', t: 9, lp: 60 }, { k: 'first', id: 'honda', e: 'fight', t: 2, lp: 5 },
    { k: 'star', id: 'keith' }, { k: 'ransom', id: 'keith', n: 420 }, { k: 'egg', c: 89631139 }, { k: 'god', c: 10000000 }, { k: 'peace', id: 'haga' }, { k: 'took', id: 'haga' },
    { k: 'game', id: 'slots', n: 200 }, { k: 'game', id: 'slots', n: 0 },
    ...RELICS.map((r) => ({ k: 'relic' as const, id: r.id })),
    ...SOULS.flatMap((s) => [undefined, true, false].map((ok) => ({ k: 'guest' as const, id: s.id, ok }))),
    ...SOULS.map((s) => ({ k: 'alone' as const, id: s.id })),
    ...REGIONS.flatMap((r) => [undefined, true, false].map((ok) => ({ k: 'wonder' as const, id: r.id, ok }))),
    ...PUZZLES.flatMap((p) => [true, false].map((ok) => ({ k: 'endgame' as const, id: p.id, ok }))),
  ];
  // a few at a time, each land with its boss
  const lands = REGIONS.map((r, i) => ({ r: r.id, f: i * 6 + 1, boss: r.bosses[0] }));
  for (let i = 0; i < list.length; i += 7)
    for (const land of [lands[(i / 7) % lands.length]]) {
      const log = [...list.slice(i, i + 7).map((m) => ({ ...m, f: land.f })), { k: 'won' as const, id: land.boss, e: 'boss' as const, t: [2, 12, 30][i % 3], lp: i % 2 ? 4 : 70, f: land.f + 5 }];
      whole({ ...base, seed: i, lands: [land], log }, `moments ${i}`);
    }
  // the same land twice, one skipped, many skipped
  whole({ ...base, lands: [...lands, ...lands].map((l, i) => ({ ...l, f: i * 6 + 1 })) }, 'a long climb');
  for (const more of [{ won: true, end: 'win' }, { end: 'gaveup' }, { chapter: 'arena' }, { chapter: '', soul: undefined }, { hero: undefined, foe: undefined, end: 'gaveup' }, { hero: undefined, foe: undefined, won: true }])
    for (let seed = 0; seed < 12; seed++) whole({ ...base, ...more, seed, lands: more.chapter === '' ? [] : lands.slice(0, 3) }, JSON.stringify(more));
});

test('plain duels are not worth the ink, and the profile keeps the tale', () => {
  const duel = (more: Partial<Moment>): Moment => ({ k: 'won', f: 3, id: 'mai', e: 'fight', t: 10, lp: 60, ...more });
  assert.equal(notable(duel({}), false), false);
  for (const m of [{ lp: 9 }, { t: 2 }, { t: 31 }, { e: 'elite' as const }]) assert.ok(notable(duel(m), false));
  const run = play(R.newRun(data, 5, NOW, { rules: rules() }), 5);
  const meta = settleRun(emptyMeta(), run, R.emptyRecords());
  assert.equal(meta.tales?.length, 1);
  const giveUp = R.commitRun({ ...R.emptyJourneyProfile(), run: play(R.newRun(data, 6, NOW, { rules: rules() }), 6, undefined, (r) => r.path.length >= 4) }, null, NOW);
  assert.equal(giveUp.meta!.tales![0].end, 'gaveup');
  assert.equal(giveUp.meta!.tales![0].won, false);
});
