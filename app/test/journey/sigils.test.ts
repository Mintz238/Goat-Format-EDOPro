// The sigil rework of 2026-12-13: field sigils only from their event, weighted narrow sigils, single-tier and
// unique sigils, Tempering / Legacy / Blessing / Smith, and the trial (Exodia) event.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadData, SEEDS, draftedRun, plainRun } from './helper.ts';
import * as R from '../../src/journey/run.ts';
import * as E from '../../src/journey/env.ts';
import { canTakeMod, modTier, ruleId } from '../../src/journey/cards.ts';
import { makeRng } from '../../src/journey/rng.ts';
import { TIERS } from '../../src/journey/types.ts';
import type { JourneyRun, RunCard, RunScreen, Tier } from '../../src/journey/types.ts';

const d = loadData();
const NOW = '2026-12-13T00:00:00.000Z';
const win = (lp: number) => ({ winner: 'player' as const, player_lp: lp, turns: 5, damage_dealt: 3000, damage_taken: 1000 });
const def = (id: string) => d.envDefs.get(id)!;
const start = (seed: number): JourneyRun => ({ ...plainRun(seed, NOW), screen: { type: 'map' } });
/** The first event node of the map, entered (with the run's other state as it is). */
function atEventNode(run: JourneyRun, seed: number): JourneyRun {
  const node = run.map.flat().find((n) => n.kind === 'event' && n.floor >= 3);
  if (!node) return run;
  // jump straight to it: the walk itself is tested elsewhere
  const before = run.map.flat().find((n) => n.next.includes(node.id))!;
  return R.enterNode({ ...run, at: before.id, rng: seed }, d, node.id);
}

test('field sigils: never offered to the player except by their event; enemies still roll them', () => {
  const field = new Set(E.fieldIds(d));
  assert.equal(field.size, 12);
  assert.ok(E.playerPoolIds(d).every((id) => !field.has(id)));
  assert.ok(E.giftPoolIds(d).every((id) => !field.has(id)));
  assert.ok([...field].every((id) => E.broadPoolIds(d).includes(id)));
  for (const seed of SEEDS) {
    const run = plainRun(seed, NOW);
    assert.ok(run.screen.type === 'start_env' && run.screen.slots.every((s) => !field.has(s.env.id)));
  }
});

test('the field event offers one field sigil for free; taking it adds it, leaving it adds nothing', () => {
  let seen = 0;
  for (let seed = 1; seed <= 400 && seen < 5; seed++) {
    const run = atEventNode(start(seed), seed);
    const s = run.screen;
    if (s.type !== 'env_pick' || s.source !== 'field') continue;
    seen++;
    assert.equal(s.offers.length, 1);
    assert.ok(def(s.offers[0].id).field);
    assert.deepEqual(R.pickEnv(run, 0).env, [s.offers[0]]);
    assert.deepEqual(R.pickEnv(run, null).env, []);
  }
  assert.ok(seen >= 5, 'the field event shows up');
});

test('narrow sigils weigh about 60% of a normal one', () => {
  const rng = makeRng(5);
  const ids = E.playerPoolIds(d);
  const count: Record<string, number> = {};
  for (let i = 0; i < 60000; i++) {
    const id = E.pickEnvAt(d, ids, 0, rng)!;
    count[id] = (count[id] ?? 0) + 1;
  }
  const avg = (pred: (id: string) => boolean) => {
    const list = ids.filter((id) => pred(id) && E.fitsTier(def(id), 0) && def(id).weight === undefined);
    return list.reduce((a, id) => a + (count[id] ?? 0), 0) / list.length;
  };
  const ratio = avg((id) => !!def(id).narrow) / avg((id) => !def(id).narrow);
  assert.ok(Math.abs(ratio - d.env.narrow_weight) < 0.06, `ratio ${ratio}`);
});

test('single-tier sigils come only at their tier; unique ones are not offered again', () => {
  const rng = makeRng(9);
  for (let i = 0; i < 3000; i++) {
    for (const e of E.rollEnvs(d, E.playerPoolIds(d), 3, [40, 30, 20, 10], rng)) {
      const only = def(e.id).only_tier;
      if (only !== undefined) assert.equal(e.tier, only, e.id);
    }
  }
  assert.equal(def('B49').only_tier, 3);
  assert.equal(def('B50').only_tier, 3);
  assert.equal(def('B52').only_tier, 2);
  assert.ok(!E.playerPoolIds(d, [{ id: 'B50', tier: 3 }]).includes('B50'));
  assert.ok(!E.playerPoolIds(d, [{ id: 'B52', tier: 2 }]).includes('B52'));
  assert.ok(E.playerPoolIds(d, [{ id: 'B49', tier: 3 }]).includes('B49'), 'Tempering stacks');
  // they show up at their tier: a legendary roll is Tempering or Legacy now and then
  let rare = 0;
  for (let i = 0; i < 4000; i++) if (['B49', 'B50'].includes(E.pickEnvAt(d, E.playerPoolIds(d), 3, rng)!)) rare++;
  assert.ok(rare > 200 && rare < 1200, `${rare}`);
  // enemies never get the player-only sigils
  for (const id of ['B49', 'B50', 'B51', 'B52']) assert.ok(!E.broadPoolIds(d).includes(id));
});

test('Tempering: every duel, one random card per copy gets a permanent mod', () => {
  const mods = (r: JourneyRun) => r.deck.reduce((n, c) => n + c.mods.length, 0);
  let run = { ...start(3), env: [{ id: 'B49', tier: 3 }, { id: 'B49', tier: 3 }] };
  run = R.enterNode(run, d, run.map[0][0].id);
  assert.equal(run.screen.type, 'duel');
  assert.equal(mods(run), 2);
  assert.equal(run.stats.modsAdded, 2);
  // the payload uses the new cards
  const p = R.buildDuelPayload(run, d, { slot: 0, language: 'vi', playerName: 'P' });
  assert.ok(p.variants.length >= 2);
  // without the sigil nothing changes
  const plain = R.enterNode(start(3), d, start(3).map[0][0].id);
  assert.equal(mods(plain), 0);
});

test('Smith: one more "add a mod" offer, one tier higher', () => {
  const tiers = (offers: { tier: Tier }[]) => offers.map((o) => o.tier);
  let restRuns = 0;
  for (const seed of SEEDS) {
    const base = start(seed);
    const node = base.map.flat().find((n) => n.kind === 'rest');
    if (!node) continue;
    const before = base.map.flat().find((n) => n.next.includes(node.id))!;
    const go = (env: JourneyRun['env']) => R.enterNode({ ...base, env, at: before.id }, d, node.id).screen as Extract<RunScreen, { type: 'rest' }>;
    const plain = go([]);
    const smith = go([{ id: 'B52', tier: 2 }]);
    assert.equal(smith.offers.length, plain.offers.length + 1);
    assert.ok(!tiers(smith.offers).includes('C'), `${tiers(smith.offers)}`);
    restRuns++;
  }
  assert.ok(restRuns > 0);
});

/** Parses Legacy / Blessing data: [members, codes..., mods, holders...] per group. */
function groups(list: number[]): { members: number[]; mods: number[] }[] {
  const out = [];
  for (let i = 0; i < list.length; ) {
    const n = list[i];
    const members = list.slice(i + 1, i + 1 + n);
    i += n + 1;
    const m = list[i];
    const mods = list.slice(i + 1, i + 1 + m);
    i += m + 1;
    out.push({ members, mods });
  }
  return out;
}

test('Legacy and Blessing: their mods are rolled into the payload and fit every card of their group', () => {
  for (const seed of SEEDS.slice(0, 6)) {
    let run = { ...start(seed), env: [{ id: 'B50', tier: 3 }, { id: 'B51', tier: 1 }] };
    // a deck with several copies, some modded
    run.deck = [...run.deck, ...run.deck.slice(0, 6).map((c) => ({ base: c.base, mods: [{ id: 'power', lv: 0 }] }))];
    run = R.enterNode(run, d, run.map[0][0].id);
    const p = R.buildDuelPayload(run, d, { slot: 0, language: 'vi', playerName: 'P' });
    assert.deepEqual(R.buildDuelPayload(run, d, { slot: 0, language: 'vi', playerName: 'P' }), p, 'same payload when built again');
    const byCode = new Map(p.variants.map((v) => [v.code, v]));
    const cardOfCode = (code: number): RunCard => {
      const v = byCode.get(code);
      if (!v) return { base: code, mods: [] };
      return { base: v.base, mods: v.mods.map(([id, value]) => ({ id, lv: d.mods.get(id)!.levels.findIndex((l) => l.v === value) })) };
    };
    for (const [env, top] of [['B50', 'S'], ['B51', 'B']] as const) {
      const rule = p.playerRules.find((r) => r.env === env)!;
      assert.ok(rule.data && rule.data.length > 0, env);
      for (const g of groups(rule.data)) {
        assert.ok(g.members.every((c) => [...p.mainIds, ...p.extraIds].includes(c)), `${env} members are deck codes`);
        if (env === 'B50') {
          const names = new Set(g.members.map((c) => ruleId(d, cardOfCode(c).base)));
          assert.equal(names.size, 1, 'one name per group');
        } else assert.equal(g.members.length, 1);
        const sim = g.members.map(cardOfCode);
        const ids = new Set<string>();
        for (const holder of g.mods) {
          const v = byCode.get(holder)!;
          assert.ok(v && v.mods.length === 1 && v.lines.length === 1, 'hidden variant with one mod and its text');
          const [id, value] = v.mods[0];
          const inst = { id, lv: d.mods.get(id)!.levels.findIndex((l) => l.v === value) };
          assert.ok(!ids.has(id) || !d.mods.get(id)!.once, 'a group never gets a once-only mod twice');
          ids.add(id);
          for (const c of sim) {
            assert.ok(canTakeMod(d, c, inst), `${env}: ${id} fits ${c.base}`);
            assert.ok(TIERS.indexOf(modTier(d, c.base, inst)) <= TIERS.indexOf(top), `${env}: tier of ${id}`);
            c.mods.push(inst);
          }
        }
      }
    }
    // other rule cards carry no data
    assert.ok(p.playerRules.filter((r) => r.env !== 'B50' && r.env !== 'B51').every((r) => r.data === undefined));
    assert.ok(p.botRules.every((r) => r.data === undefined || r.env === 'R01' || r.env === 'R02'));
  }
});

test('trial: once per run from floor 3; win to pick the Exodia cards, gold or an epic sigil', () => {
  let found: JourneyRun | null = null;
  for (let seed = 1; seed <= 600 && !found; seed++) {
    const run = atEventNode(start(seed), seed);
    if (run.screen.type === 'trial') found = run;
  }
  assert.ok(found, 'the trial shows up');
  const run = found!;
  assert.ok(run.usedEvents.includes('trial'));
  assert.ok(R.currentFloor(run) >= d.env.trial.from_floor);
  // walking away is allowed
  assert.equal(R.leaveNode(run).screen.type, 'map');
  // the duel is at elite strength
  const duel = R.trialFight(run, d);
  assert.ok(duel.screen.type === 'duel' && duel.screen.trial && duel.screen.enemy.kind === 'elite');
  const won = R.applyDuelResult(R.markDuelStarted(duel), d, win(run.lp), NOW);
  assert.ok(won.screen.type === 'trial_reward');
  const env = won.screen.env;
  assert.equal(env.tier, d.env.trial.env_tier);
  assert.ok(!def(env.id).field && !def(env.id).narrow);
  const exodia = R.trialTake(won, d, 'exodia');
  assert.equal(exodia.deck.length, won.deck.length + 5);
  assert.deepEqual(exodia.deck.slice(-5).map((c) => c.base), d.env.trial.cards);
  assert.equal(R.trialTake(won, d, 'gold').gold, won.gold + d.env.trial.gold);
  assert.deepEqual(R.trialTake(won, d, 'env').env, [...won.env, env]);
  // no second trial in the same run
  for (let seed = 1; seed <= 200; seed++) assert.notEqual(atEventNode({ ...exodia, screen: { type: 'map' } }, seed).screen.type, 'trial');
  // losing it ends the run like any duel
  const lost = R.applyDuelResult(R.markDuelStarted(duel), d, { winner: 'bot', player_lp: 0 }, NOW);
  assert.equal(lost.screen.type, 'over');
});

test('the Exodia cards are in the catalog', () => {
  for (const id of d.env.trial.cards) assert.ok(d.cards.has(id), String(id));
});

test('no sigil is offered at a tier that gives the same as the one below; an upgrade always makes it stronger', () => {
  for (const x of d.env.defs.filter((x) => x.kind === 'pool' && x.only_tier === undefined)) {
    for (let t = 1; t < x.values.length; t++) assert.equal(E.fitsTier(x, t), x.values[t] !== x.values[t - 1], `${x.id} ${t}`);
    for (let t = 0; t < x.values.length; t++) {
      const n = E.nextTier(x, t);
      if (n !== null) assert.notEqual(x.values[n], x.values[t], x.id);
    }
  }
  assert.equal(E.nextTier(def('B31'), 0), 2);
  assert.equal(E.nextTier(def('B23'), 2), null, 'Epic and Legendary are the same');
});

test('an event that opens a choice screen still tells which sigils it gave or took', () => {
  const base = plainRun(3, NOW);
  const at = (eventId: string, env: { id: string; tier: number }[]): JourneyRun => ({
    ...base, env, screen: { type: 'event', nodeId: '2-0', eventId, choice: null, pick: null, outcome: null },
  });
  const library = R.eventChoose(at('forbidden_library', []), d, 1);
  assert.ok(library.screen.type === 'reward');
  assert.deepEqual(library.screen.envAdded, library.env);
  const smith = R.eventChoose(at('sigil_smith', [{ id: 'B05', tier: 1 }]), d, 1);
  assert.ok(smith.screen.type === 'env_pick');
  assert.deepEqual(smith.screen.envRemoved, [{ id: 'B05', tier: 1 }]);
});
