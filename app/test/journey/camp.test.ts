import test from 'node:test';
import assert from 'node:assert/strict';
import { loadData } from './helper.ts';
import { NOW, play, rules } from './walker.ts';
import * as R from '../../src/journey/run.ts';
import { variantKey } from '../../src/journey/cards.ts';
import { GUESTS, OFFER_BOND, SIT_BOND, type CampGain } from '../../src/journey/camp.ts';
import { SOULS } from '../../src/journey/heroes.ts';
import { emptyMeta, settleRun } from '../../src/journey/meta.ts';
import { runData } from '../../src/journey/tune.ts';
import type { JourneyRun } from '../../src/journey/types.ts';

const d = loadData();
const rec = { ...R.emptyRecords(), runs: 1 };
const atCamp = (r: JourneyRun) => r.screen.type === 'camp';
const base = (() => {
  for (let s = 1; ; s++) {
    const r = play(R.newRun(d, s, NOW, { rules: rules({ chapter: 'battle_city', soul: 'kaiba' }) }), s, undefined, atCamp);
    if (atCamp(r)) return r;
  }
})();
const node = base.screen.type === 'camp' ? base.screen.nodeId : '';
const visit = (soul: string, over: Partial<JourneyRun> = {}): JourneyRun => ({ ...base, gold: 500, lp: 4000, maxLp: 8000, ...over, screen: { type: 'camp', nodeId: node, soul } });
const choose = (run: JourneyRun, i: number | null) => R.campChoose(run, runData(d, run), i);

test('every soul can visit, with words and two offers that fit', () => {
  assert.deepEqual(Object.keys(GUESTS).sort(), SOULS.map((s) => s.id).sort());
  for (const [id, g] of Object.entries(GUESTS)) {
    for (const x of [g.hello, ...g.deals.flatMap((o) => [o.label, o.after])]) {
      assert.ok(x.vi && x.en, id);
      assert.ok(!/[–—]/.test(x.vi + x.en) && Math.max(x.vi.length, x.en.length) <= 110, `${id}: ${x.vi}`);
    }
    for (const o of g.deals) if (o.card) assert.ok(d.cards.has(o.card[0]), id);
  }
});

test('each offer does what it says, then the rest site follows', () => {
  for (const [soul, g] of Object.entries(GUESTS))
    g.deals.forEach((deal, i) => {
      const from = visit(soul);
      const run = choose(from, i);
      assert.ok(run.screen.type === 'camp' && run.screen.result, soul);
      const r = run.screen.type === 'camp' ? run.screen.result! : null!;
      const all: CampGain[] = [deal, ...(deal.odds ? [r.lucky ? deal.odds.good : deal.odds.bad] : [])];
      const sum = (f: (x: CampGain) => number) => all.reduce((n, x) => n + f(x), 0);
      const name = `${soul} ${i}`;
      assert.equal(run.gold - from.gold, sum((x) => x.gold ?? 0), name);
      assert.equal(r.gold, run.gold - from.gold, name);
      assert.equal(run.maxLp - from.maxLp, sum((x) => x.maxLp ?? 0), name);
      assert.equal(r.lp, run.lp - from.lp, name);
      // more max LP also raises LP, as everywhere in a run
      if (sum((x) => x.lp ?? 0) < 0) assert.ok(run.lp < from.lp + sum((x) => Math.max(0, x.maxLp ?? 0)) && run.lp > 0, name);
      assert.equal(run.env.length - from.env.length, sum((x) => (x.sigil !== undefined ? 1 : 0) + (x.curse ? 1 : 0)), name);
      assert.equal(r.modded.length, sum((x) => x.mods?.[0] ?? 0), name);
      assert.equal(run.deck.length - from.deck.length, sum((x) => (x.card ? 1 : 0)), name);
      assert.equal(r.bond, OFFER_BOND);
      let next = R.campLeave(run);
      if (all.some((x) => x.relic)) {
        assert.equal(next.screen.type, 'relic_pick', name);
        next = R.relicPick(next, runData(d, next), 0);
      }
      if (all.some((x) => x.reward)) {
        assert.equal(next.screen.type, 'reward', name);
        next = R.skipReward(next, runData(d, next));
      }
      assert.equal(next.screen.type, 'rest', name);
    });
});

test('nobody can pay with what they do not have', () => {
  const poor = visit('mai', { gold: 0, lp: 300 });
  for (const soul of Object.keys(GUESTS))
    GUESTS[soul].deals.forEach((deal, i) => {
      const run = { ...poor, screen: { type: 'camp' as const, nodeId: node, soul } };
      const no = R.campBlocked(run, i);
      if ((deal.gold ?? 0) < 0) assert.equal(no, 'gold', soul);
      if ((deal.lp ?? 0) < 0 && !((deal.gold ?? 0) < 0)) assert.equal(no, 'lp', soul);
      if (no) assert.throws(() => choose(run, i));
    });
  assert.throws(() => R.campLeave(poor), 'something must be chosen, sitting together is always possible');
  assert.throws(() => choose(choose(poor, null), null), 'one evening, one choice');
});

test('one guest per land, nobody twice, never the own soul or the boss', () => {
  let guests = 0;
  for (let seed = 1; seed <= 40; seed++) {
    const seen: string[] = [];
    const lands: number[] = [];
    const run = play(R.newRun(d, seed, NOW, { rules: rules({ chapter: 'battle_city', soul: 'mai' }) }), seed, undefined, (r) => {
      if (r.screen.type === 'camp' && !r.screen.result) {
        seen.push(r.screen.soul);
        lands.push(r.stages!.length);
        assert.notEqual(r.screen.soul, R.currentStage(r)!.boss);
      }
      return false;
    });
    assert.equal(new Set(seen).size, seen.length);
    assert.equal(new Set(lands).size, lands.length);
    assert.ok(!seen.includes('mai'));
    guests += seen.length;
    const meta = settleRun(emptyMeta(), run, rec);
    for (const id of seen) assert.ok([OFFER_BOND, SIT_BOND].includes(meta.bond![id]), id);
  }
  assert.ok(guests >= 15 && guests <= 80, `${guests} guests in 40 runs`);
});

test('no guests on the old road', () => {
  for (let seed = 1; seed < 60; seed++) {
    const run = R.newRun(d, seed, NOW);
    const rest = run.map.flat().find((n) => n.kind === 'rest');
    if (!rest) continue;
    // stand right before the rest site
    const before = run.map[rest.floor - 2].find((n) => n.next.includes(rest.id))!;
    const next = R.enterNode({ ...run, at: before.id, screen: { type: 'map' } }, d, rest.id);
    assert.equal(next.screen.type, 'rest');
  }
});

test('a guest who changes cards does not leave the rest site with offers for the old ones', () => {
  let changed = 0;
  for (const [soul, g] of Object.entries(GUESTS))
    g.deals.forEach((deal, i) => {
      if (!deal.mods && !deal.odds) return;
      // four cards: nearly every one is in an offer already
      const from = visit(soul, { deck: base.deck.slice(0, 4) });
      const run = choose(from, i);
      if (run.screen.type !== 'camp' || !run.screen.result!.modded.length) return;
      const rest = run.queue!.find((x) => x.type === 'rest');
      assert.ok(rest?.type === 'rest' && rest.offers.length, soul);
      const now = new Set(run.deck.map(variantKey));
      for (const o of rest.offers) assert.ok(now.has(o.key), `${soul} ${i}: ${o.key}`);
      changed++;
    });
  assert.ok(changed > 0);
});
