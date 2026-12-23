import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadData } from './helper.ts';
import { NOW, play, rules } from './walker.ts';
import * as R from '../../src/journey/run.ts';
import { runData } from '../../src/journey/tune.ts';
import { POWER_OF, REGIONS } from '../../src/journey/world.ts';
import { EGG_FIGHTS, HATCHLINGS, WONDERS } from '../../src/journey/wonders.ts';
import type { JourneyRun, RunScreen } from '../../src/journey/types.ts';

const plain = loadData();
/** A run on the map of land `region`, with the wonder open. */
function at(region: string, over: Partial<JourneyRun> = {}, seed = 7): { run: JourneyRun; d: ReturnType<typeof loadData> } {
  let run = R.newRun(plain, seed, NOW, { rules: rules({ chapter: 'tower' }) });
  const d = runData(plain, run);
  run = play(run, seed, undefined, (r) => r.screen.type === 'crossroads');
  run = R.pickLand({ ...run, screen: { type: 'crossroads', offers: [region] } }, d, 0);
  const node = run.map.flat().find((n) => n.kind === 'wonder')!;
  assert.ok(node, `${region} has a wonder`);
  const before = run.map[node.floor - 2].find((n) => n.next.includes(node.id)) ?? run.map[node.floor - 2][0];
  run = { ...run, at: before.id, screen: { type: 'map' }, gold: 1000, lp: 6000, maxLp: 8000, ...over };
  if (!before.next.includes(node.id)) before.next.push(node.id);
  return { run: R.enterNode(run, d, node.id), d };
}
const res = (run: JourneyRun) => (run.screen as Extract<RunScreen, { type: 'wonder' }>).result!;

test('every land has a wonder with three deals, texts in both languages and a picture we have', () => {
  assert.deepEqual(Object.keys(WONDERS).sort(), REGIONS.map((r) => r.id).sort());
  for (const w of Object.values(WONDERS)) {
    assert.ok(plain.cards.has(w.art), String(w.art));
    assert.equal(w.deals.length, 3);
    for (const x of [w.name, w.hello, ...w.deals.flatMap((o) => [o.label, o.after])]) assert.ok(x.vi && x.en && x.vi !== x.en);
    for (const o of w.deals) if (o.card) assert.ok(plain.cards.has(o.card[0]), String(o.card[0]));
  }
  for (const id of HATCHLINGS) assert.ok(plain.cards.has(id), String(id));
});

test('one wonder per land, in the middle, never the only way', () => {
  for (let seed = 1; seed <= 25; seed++) {
    const run = play(R.newRun(plain, seed, NOW, { rules: rules({ chapter: 'battle_city' }) }), seed);
    for (const st of run.stages!) {
      const nodes = run.map.slice(st.from - 1, st.to).flat();
      const found = nodes.filter((n) => n.kind === 'wonder');
      assert.equal(found.length, 1);
      assert.ok(found[0].floor > st.from && found[0].floor < st.to - 1);
      assert.ok(run.map[found[0].floor - 1].length > 1);
      assert.equal(found[0].foe, undefined);
    }
  }
});

test('every deal of every wonder can be done', () => {
  for (const r of REGIONS) {
    for (let i = 0; i < 3; i++) {
      const { run, d } = at(r.id);
      const deal = WONDERS[r.id].deals[i];
      run.lost = [{ base: 89631139, mods: [] }];
      run.deck.forEach((c, k) => k < 3 && c.mods.length === 0 && c.mods.push({ id: d.mods.keys().next().value!, lv: 0 }));
      const why = R.wonderBlocked(run, d, i);
      if (why === 'late') continue;
      assert.equal(why, null, `${r.id} ${i} ${why}`);
      const cards = deal.pick ? run.deck.map((_, k) => k).filter((k) => R.wonderCardFits(d, deal.pick!.what, run.deck[k])).slice(0, deal.pick.n) : [];
      const next = R.wonderChoose(run, d, i, cards);
      if (deal.opens) assert.ok(['duel', 'game', 'fusion_shop'].includes(next.screen.type));
      else {
        assert.equal(res(next).choice, i);
        assert.throws(() => R.wonderChoose(next, d, (i + 1) % 3, []));
        assert.notEqual(R.wonderLeave(next).screen.type, 'wonder');
      }
    }
  }
});

test('the boss is weaker for it: LP, power and law', () => {
  const boss = (run: JourneyRun, d: typeof plain) => {
    const node = run.map.flat().filter((n) => n.kind === 'boss').at(-1)!;
    const near = run.map[node.floor - 2][0];
    const s = R.enterNode({ ...run, at: near.id, screen: { type: 'map' } }, d, node.id).screen;
    assert.equal(s.type, 'duel');
    return (s as Extract<RunScreen, { type: 'duel' }>).enemy;
  };
  const a = at('forest');
  const before = boss(a.run, a.d);
  const smoked = R.wonderChoose(a.run, a.d, 2);
  assert.equal(boss(smoked, a.d).lp, Math.round(before.lp * 0.75));
  const f = at('factory');
  assert.ok(boss(f.run, f.d).env.some((e) => e.id === POWER_OF.keith));
  const off = R.wonderChoose(f.run, f.d, 2);
  assert.ok(!boss(off, f.d).env.some((e) => e.id === POWER_OF.keith));
  assert.equal(res(off).power?.id, POWER_OF.keith);
  const s = at('sea');
  assert.ok(boss(s.run, s.d).law);
  assert.equal(boss(R.wonderChoose(s.run, s.d, 2), s.d).law, undefined);
  const t = at('tomb');
  const swapped = R.wonderChoose(t.run, t.d, 1);
  assert.notEqual(boss(swapped, t.d).law!.id, 'L08');
});

test('wind opens the whole next floor; the lift goes to the last stop', () => {
  const { run, d } = at('sky');
  const flown = R.wonderLeave(R.wonderChoose(run, d, 0));
  const floor = R.currentFloor(flown);
  assert.deepEqual(R.availableNodes(flown).map((n) => n.id).sort(), flown.map[floor].map((n) => n.id).sort());
  const t = at('tower');
  if (R.wonderBlocked(t.run, t.d, 1) === null) {
    const up = R.wonderLeave(R.wonderChoose(t.run, t.d, 1));
    assert.equal(R.availableNodes(up)[0].floor, up.stages!.at(-1)!.to - 1);
  }
});

test('eggs hatch after a few won duels', () => {
  const { run, d } = at('forest');
  let r = R.wonderLeave(R.wonderChoose(run, d, 0));
  assert.deepEqual(r.eggs, [EGG_FIGHTS]);
  const node = r.map.flat().filter((n) => n.kind === 'boss').at(-1)!;
  for (let i = 0; i < EGG_FIGHTS; i++) {
    const duel = R.enterNode({ ...r, at: r.map[node.floor - 2][0].id, screen: { type: 'map' }, queue: undefined }, d, node.id);
    r = R.applyDuelResult(duel, d, { winner: 'player', player_lp: 3000 }, NOW);
  }
  assert.equal(r.eggs, undefined);
  assert.equal(r.screen.type, 'hatch');
  const card = (r.screen as Extract<RunScreen, { type: 'hatch' }>).card;
  assert.ok(HATCHLINGS.includes(card.base) && card.mods.length >= 1);
  assert.equal(R.hatchTake(r).deck.length, r.deck.length + 1);
});

test('digging gets dearer and less likely, and stops with bad luck', () => {
  const { run, d } = at('canyon');
  const p0 = R.wonderPrice(run, d, 0);
  let r = run;
  let seen = 0;
  for (let seed = 1; seed < 40 && !seen; seed++) {
    r = R.wonderChoose({ ...run, rng: seed }, d, 0);
    if (res(r).lucky) seen = 1;
  }
  const p1 = R.wonderPrice(r, d, 0);
  assert.ok(p1.lp < p0.lp && p1.pct! < p0.pct!);
  assert.doesNotThrow(() => R.wonderChoose({ ...r, lp: 6000 }, d, 0));
  for (let seed = 1; seed < 80; seed++) {
    const bad = R.wonderChoose({ ...run, rng: seed }, d, 0);
    if (!res(bad).lucky) return assert.throws(() => R.wonderChoose({ ...bad, lp: 6000 }, d, 0));
  }
  assert.fail('no bad luck in 80 tries');
});

test('the grave gives a thrown away card back, once', () => {
  const { run, d } = at('graveyard');
  assert.equal(R.wonderBlocked({ ...run, lost: [] }, d, 0), 'none');
  run.lost = [{ base: 89631139, mods: [] }];
  const dug = R.wonderLeave(R.wonderChoose(run, d, 0));
  assert.equal(dug.screen.type, 'reward');
  const took = R.takeReward(dug, d, 0);
  assert.equal(took.deck.length, dug.deck.length + 1);
  assert.equal(took.deck.at(-1)!.base, 89631139);
  assert.equal(took.deck.at(-1)!.mods.length, 1);
});
