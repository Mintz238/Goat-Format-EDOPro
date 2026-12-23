import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadData } from './helper.ts';
import * as X from '../../src/journey/raid.ts';
import { emptyMeta, featDef, type JourneyMeta } from '../../src/journey/meta.ts';
import { buildDuelPayload, commitRun, emptyJourneyProfile, newRun } from '../../src/journey/run.ts';
import { regionDef, REGIONS } from '../../src/journey/world.ts';
import { relicDef } from '../../src/journey/relics.ts';
import { soulDef } from '../../src/journey/heroes.ts';
import type { HallEntry } from '../../src/journey/types.ts';

const data = loadData();
const weeks = Array.from({ length: 30 }, (_, i) => X.weekKey(new Date(2026, 11, 21 + 7 * i)));
const cardsOf = (e: { main: unknown[]; extra: unknown[] }) => JSON.stringify([e.main, e.extra]);

test('a week starts on Monday, also around the New Year', () => {
  assert.equal(X.weekKey(new Date(2026, 11, 21, 0, 0)), '2026-12-21');
  assert.equal(X.weekKey(new Date(2026, 11, 27, 23, 59)), '2026-12-21');
  assert.equal(X.weekKey(new Date(2027, 0, 1)), '2026-12-28');
  assert.equal(X.daysLeft(new Date(2026, 11, 21)), 7);
  assert.equal(X.daysLeft(new Date(2026, 11, 27)), 1);
});

test('every week: four bosses of four lands, the player last, two lent decks that are not among them', () => {
  const seen = new Set<string>();
  for (const w of weeks) {
    const faces = X.facesOf(w);
    assert.equal(faces.length, X.FACES);
    assert.equal(new Set(faces.map((f) => f.boss)).size, X.FACES, w);
    faces.slice(0, X.LAST_FACE).forEach((f) => (assert.ok(regionDef(f.region).bosses.includes(f.boss)), seen.add(f.region)));
    assert.equal(faces[X.LAST_FACE].boss, 'shadow');
    const loans = X.loansOf(data, w);
    assert.equal(loans.length, 2);
    for (const e of loans) {
      assert.ok(!faces.some((f) => f.boss === e.soul));
      assert.ok(soulDef(e.soul).power);
      assert.equal(e.env.length, 5);
      assert.ok(e.env.every((x) => !['B53', 'B54', 'B55', 'B56', 'B57'].includes(x.id)), 'nothing about gold');
    }
    assert.deepEqual(X.loansOf(data, w), loans);
  }
  assert.equal(seen.size, REGIONS.length - 1);
});

test('a face keeps its deck all week, while the hunger grows', () => {
  for (const w of weeks.slice(0, 6)) {
    const s = X.raidState(emptyMeta(), w);
    const late = { ...s, left: [0, 0, s.left[2], 0, 20000] };
    assert.equal(X.hungerOf(s).length, 0);
    assert.equal(X.hungerOf(late).length, 1);
    const a = X.raidEnemy(data, s, 2);
    const b = X.raidEnemy(data, late, 2);
    assert.equal(cardsOf(a), cardsOf(b));
    assert.ok(b.env.length >= a.env.length);
    assert.equal(a.lp, X.FACE_LP[2]);
    assert.equal(X.raidEnemy(data, { ...s, left: [1, 1, 777, 1, 1] }, 2).lp, 777);
  }
});

test('the last face turns around when the others are gone', () => {
  const s = X.raidState(emptyMeta(), weeks[0]);
  assert.equal(X.faceOpen(s, X.LAST_FACE), false);
  assert.throws(() => X.raidRun(data, emptyMeta(), s, X.LAST_FACE, X.loansOf(data, weeks[0])[0]));
  assert.equal(X.faceOpen({ ...s, left: [0, 0, 0, 0, 5] }, X.LAST_FACE), true);
  assert.equal(X.faceOpen({ ...s, left: [0, 0, 0, 0, 5] }, 0), false);
});

test('wounds stay, whoever wins; a closed window changes nothing', () => {
  let meta: JourneyMeta = X.raidSend(emptyMeta(), X.raidState(emptyMeta(), weeks[0]), 'a', '2026-12-21');
  const hit = (r: Parameters<typeof X.raidHit>[2], i = 0) => {
    const x = X.raidHit(meta, i, r);
    meta = x.meta;
    return x.gain;
  };
  let g = hit({ winner: 'bot', reason: 'lp', bot_lp: 9000 });
  assert.deepEqual([g.from, g.to, g.dealt, g.fell, g.shards], [13000, 9000, 4000, false, 8]);
  g = hit({ winner: 'surrender', reason: 'closed', bot_lp: 0 });
  assert.equal(g.dealt, 0);
  g = hit({ winner: 'surrender', reason: 'surrender', bot_lp: 8000 });
  assert.equal(g.to, 8000);
  g = hit({ winner: 'bot', reason: 'lp', bot_lp: 12500 });
  assert.equal(g.to, 8000, 'healing in the duel does not close old wounds');
  g = hit({ winner: 'bot', reason: 'deckout', bot_lp: 0 });
  assert.equal(g.to, 1, 'it only falls to a won duel');
  g = hit({ winner: 'player', reason: 'deckout', bot_lp: 5000 });
  assert.deepEqual([g.to, g.fell, g.all, g.shards], [0, true, false, X.RAID_PAY.face]);
  assert.equal(meta.shards, 8 + 2 + 15 + X.RAID_PAY.face);
  assert.equal(meta.raid!.used.a, '2026-12-21');
});

test('a duel that ended while the lobby was closed still counts, one that never ended costs the deck', () => {
  const s = X.raidState(emptyMeta(), weeks[0]);
  const sent = X.raidSend(emptyMeta(), s, 'a', '2026-12-21', { face: 1, duel: 'raid-1' });
  assert.equal(sent.raid!.out!.duel, 'raid-1');
  const back = X.raidResume(sent, { winner: 'bot', reason: 'lp', bot_lp: 4000 });
  assert.deepEqual([back.raid!.left[1], back.raid!.out, back.shards], [4000, undefined, 20]);
  const lost = X.raidResume(sent, null);
  assert.deepEqual([lost.raid!.left, lost.raid!.out, lost.raid!.used], [X.FACE_LP, undefined, { a: '2026-12-21' }]);
  assert.equal(X.raidResume(emptyMeta(), null).raid, undefined);
  assert.deepEqual(X.raidRecall(sent, 'a').raid, s);
  assert.ok(!('out' in X.raidHit(sent, 1, { winner: 'player' }).meta.raid!));
});

test('the whole beast: shards, a feat, a relic for the next journey, once', () => {
  let meta = X.raidSend(emptyMeta(), X.raidState(emptyMeta(), weeks[0]), 'a');
  let gain: X.RaidGain | null = null;
  for (let i = 0; i < X.FACES; i++) ({ meta, gain } = X.raidHit(meta, i, { winner: 'player', bot_lp: 0 }));
  assert.ok(gain!.all && gain!.feats.includes('eater1') && featDef('eater1'));
  assert.equal(X.raidDone(meta.raid!), true);
  assert.equal(meta.raidWins, 1);
  assert.equal(meta.raid!.spoils!.length, 3);
  assert.equal(new Set(meta.raid!.spoils).size, 3);
  const relic = meta.raid!.spoils![2];
  assert.equal(relicDef(relic)?.rarity, 'boss');
  assert.equal(X.takeSpoil(meta, 'nothing'), meta);
  meta = X.takeSpoil(meta, relic);
  assert.equal(meta.boon, relic);
  assert.equal(meta.raid!.spoils, undefined);
  // it goes along on the next journey of one's own, and only there
  const rules = { chapter: 'kingdom', level: 0, soul: 'yugi', perks: {} };
  assert.ok(!newRun(data, 5, undefined, { rules: { ...rules, daily: '2026-12-21' }, boon: relic }).relics!.length);
  assert.ok(!newRun(data, 5, undefined, { rules: { ...rules, guest: true }, boon: relic }).relics!.length);
  const run = newRun(data, 5, undefined, { rules, boon: relic });
  assert.ok(run.relics!.some((r) => r.id === relic));
  const before = { ...emptyJourneyProfile(), meta };
  assert.equal(commitRun(before, newRun(data, 5, undefined, { rules: { ...rules, daily: '2026-12-21' } })).meta!.boon, relic);
  const after = commitRun(before, run);
  assert.equal(after.meta!.boon, undefined);
  assert.equal(after.meta!.raidWins, 1);
  // next week it is back, whole
  const next = X.raidState(meta, weeks[1]);
  assert.deepEqual([next.left, next.used], [X.FACE_LP, {}]);
});

test('decks: the hall first, once a day each, too small ones stay home', () => {
  const [a] = X.loansOf(data, weeks[1]);
  const hall: HallEntry[] = [{ ...a, id: 'mine', chapter: 'kingdom' }, { ...a, id: 'tiny', deck: a.deck.slice(0, 9) }];
  let meta: JourneyMeta = { ...emptyMeta(), hall };
  const s = X.raidState(meta, weeks[0]);
  assert.deepEqual(X.raidDecks(data, meta, s).map((d) => [d.entry.id, d.loan]).slice(0, 2), [['mine', false], [X.loansOf(data, weeks[0])[0].id, true]]);
  meta = X.raidSend(meta, s, 'mine', '2026-12-22');
  assert.equal(X.raidDecks(data, meta, meta.raid!, '2026-12-22')[0].tired, true);
  assert.equal(X.raidDecks(data, meta, meta.raid!, '2026-12-23')[0].tired, false);
  assert.equal(X.raidDecks(data, X.raidRecall(meta, 'mine'), X.raidRecall(meta, 'mine').raid!, '2026-12-22')[0].tired, false);
});

test('the duel: LP of the face, law and power, the deck and sigils of the one who goes, own deck behind the last face', () => {
  for (const w of weeks.slice(0, 8)) {
    const [a, b] = X.loansOf(data, w);
    const meta: JourneyMeta = { ...emptyMeta(), hall: [{ ...a, id: 'h1', chapter: 'kingdom' }, { ...b, id: 'h2', chapter: 'kingdom' }] };
    for (let i = 0; i < X.FACES; i++) {
      const s = { ...X.raidState(meta, w), left: i === X.LAST_FACE ? [0, 0, 0, 0, 4321] : [4321, 4321, 4321, 4321, 20000] };
      const entry = X.raidDecks(data, meta, s)[0].entry;
      const { run, data: d } = X.raidRun(data, meta, s, i, entry);
      const p = buildDuelPayload(run, d, { slot: 1, language: 'en', playerName: 'A' });
      assert.equal(p.botLp, 4321);
      assert.equal(p.botRules[0].env, regionDef(X.facesOf(w)[i].region).law);
      assert.equal(p.mainIds.length + p.extraIds.length >= entry.deck.length, true);
      assert.ok(p.playerRules.length >= entry.env.length);
      assert.ok(p.botDeckIds.main.length >= 20);
      if (i === X.LAST_FACE) assert.equal(run.screen.type === 'duel' && run.screen.enemy.main[0].base, b.deck[0].base);
    }
  }
});
