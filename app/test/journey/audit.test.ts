// Cases of the audit of the rules (December 2026): each one was a bug a player could meet.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ID, loadData } from './helper.ts';
import { NOW, play, rules } from './walker.ts';
import * as R from '../../src/journey/run.ts';
import { canTakeMod, variantKey } from '../../src/journey/cards.ts';
import { envDef } from '../../src/journey/env.ts';
import { relicDef, RELICS } from '../../src/journey/relics.ts';
import { makeRng } from '../../src/journey/rng.ts';
import { runData } from '../../src/journey/tune.ts';
import { CHAPTERS, POWER_OF, REGIONS } from '../../src/journey/world.ts';
import { WONDERS } from '../../src/journey/wonders.ts';
import type { JourneyRun, RunCard, RunRules, RunScreen } from '../../src/journey/types.ts';

const plain = loadData();
const land = (over: Partial<RunRules> = {}, seed = 7) => play(R.newRun(plain, seed, NOW, { rules: rules(over) }), seed, undefined, (r) => r.screen.type === 'map');
const on = <T extends RunScreen['type']>(run: JourneyRun, type: T) => {
  assert.equal(run.screen.type, type);
  return run.screen as Extract<RunScreen, { type: T }>;
};
const event = (run: JourneyRun, eventId: string): JourneyRun => ({ ...run, screen: { type: 'event', nodeId: run.at ?? run.map[0][0].id, eventId, choice: null, pick: null, outcome: null } });
/** a card that has collected strength, with a harmful mod */
const worn = (): RunCard => ({ base: ID.battleOx, mods: [{ id: 'devour', lv: 0, n: 700 }, { id: [...plain.mods.values()].find((m) => m.kind === 'debuff')!.id, lv: 0 }], grow: { atk: 300, def: 100 }, parcel: true });

test('raising a sigil keeps what it has collected', () => {
  const run = { ...land(), gold: 500, env: [{ id: 'B143', tier: 1, n: 1200 }] };
  const after = R.eventChoose(event(run, 'sigil_smith'), plain, 0);
  assert.deepEqual(after.env, [{ id: 'B143', tier: 2, n: 1200 }]);
});

test('lifting a curse from a card and sawing it in two keep its strength', () => {
  const run = { ...land(), gold: 500 };
  const cleansed = R.eventPick(R.eventChoose(event({ ...run, deck: [worn(), ...run.deck] }, 'old_exorcist'), plain, 0), plain, [0]);
  assert.deepEqual(cleansed.deck[0], { ...worn(), mods: worn().mods.slice(0, 1) });
  const region = Object.entries(WONDERS).find(([, w]) => w.deals.some((x) => x.pick?.what === 'split'))![0];
  const i = WONDERS[region].deals.findIndex((x) => x.pick?.what === 'split');
  const card: RunCard = { ...worn(), mods: [{ id: 'devour', lv: 0, n: 700 }] };
  const sawn = R.wonderChoose({ ...run, deck: [card, ...run.deck], screen: { type: 'wonder', nodeId: run.at ?? '1-0', region, times: 0 } }, runData(plain, run), i, [0]);
  assert.deepEqual(sawn.deck[0].grow, card.grow, 'the first half');
  assert.equal(sawn.deck[0].mods[0].n, 700);
  assert.equal(sawn.deck.at(-1)!.grow, undefined, 'the other half is a new card');
});

test('a gift of modifiers may give one the card already has', () => {
  const run = R.newRun(plain, 3, NOW);
  const mod = { id: 'devour', lv: 0 };
  const card: RunCard = { base: ID.battleOx, mods: [{ ...mod }] };
  assert.ok(canTakeMod(plain, card, mod));
  const gift: JourneyRun = { ...run, deck: [card], screen: { type: 'start_gift', index: 0, combos: [{ pack: plain.packs[0].id, count: 2, step: 0, options: [{ kind: 'mods', targets: [{ index: 0, mod }] }] }] } };
  assert.equal(R.giftPick(gift, plain, 0).deck[0].mods.length, 2);
});

test('the first sigil rolled again is as good as the ones offered (Third Eye)', () => {
  const run0 = R.newRun(plain, 11, NOW, { rules: rules(), boon: 'third_eye' });
  const run = play(run0, 11, undefined, (r) => r.screen.type === 'start_env');
  const d = runData(plain, run);
  for (let k = 0; k < 60; k++) {
    const again = R.startReroll({ ...run, rng: k * 7919 }, d, 0);
    assert.ok(on(again, 'start_env').slots[0].env.tier >= 1);
  }
});

test('the Twin Furnace never makes a rest heal more', () => {
  for (const heal_pct of [5, 8, 10, 15, 50]) {
    const t = { economy: { rest: { heal_pct } }, knobs: { restActions: 1 } };
    relicDef('furnace')!.tune!(t as never);
    assert.ok(t.economy.rest.heal_pct <= heal_pct, `${heal_pct} -> ${t.economy.rest.heal_pct}`);
  }
});

test('a duel result with missing or odd numbers does not break the run', () => {
  const map = land();
  const fight = map.map[0].find((n) => n.foe)!;
  const run = R.markDuelStarted(R.enterNode(map, runData(plain, map), fight.id), 'x');
  for (const winner of ['player', 'bot'] as const)
    for (const odd of [undefined, null, NaN, 'x', -5, 1.5, 1e15]) {
      const r = { winner, player_lp: odd, turns: odd, damage_dealt: odd, damage_taken: odd, max_single_hit: odd, gold_earned: odd, grow: odd } as never;
      const after = R.applyDuelResult(run, runData(plain, run), r, NOW);
      for (const n of [after.lp, after.gold, after.stats.turns, after.stats.damageDealt, after.stats.damageTaken, after.stats.maxHit, after.stats.goldEarned]) assert.ok(Number.isSafeInteger(n) && n! >= 0, `${winner} ${String(odd)}: ${n}`);
      assert.ok(after.lp <= after.maxLp);
    }
});

test('the Twin Mirror doubles the next sigil however it was picked, and waits when a second copy would do nothing', () => {
  const run = { ...land(), relics: [{ id: 'twin_mirror', left: 1 }], env: [], gold: 1000 };
  const nodeId = run.at ?? run.map[0][0].id;
  const env = { id: 'B05', tier: 2 };
  const picks: [string, JourneyRun][] = [
    ['start', R.startPick({ ...run, screen: { type: 'start_env', slots: [{ env, rerolled: false }] } }, 0)],
    ['choice', R.pickEnv({ ...run, screen: { type: 'env_pick', nodeId, source: 'elite', offers: [env] } }, 0)],
    ['special', R.coreTake({ ...run, screen: { type: 'core_reward', nodeId, env, rerolled: false } })],
    ['trial', R.trialTake({ ...run, screen: { type: 'trial_reward', nodeId, env } }, plain, 'env')],
    ['pharaoh', R.blessingPick({ ...run, screen: { type: 'blessing', cards: [], env } }, null)],
    ['altar', R.altarCurse({ ...run, screen: { type: 'altar', nodeId, curse: { buff: env, harm: { id: 'H01', tier: 1 } } } })],
    ['shop', R.shopBuyEnv({ ...run, screen: { type: 'shop', nodeId, cards: [], removeUsed: false, modOffers: [], modUsed: false, envOffer: { env, price: 100, sold: false }, lpUsed: false } }, plain)],
  ];
  for (const [how, after] of picks) {
    assert.equal(after.env.filter((e) => e.id === 'B05').length, 2, how);
    assert.equal(after.relics![0].left, 0, how);
    assert.ok(after.env.filter((e) => e.id === 'H01').length <= 1, 'a curse is not doubled');
  }
  const smith = R.pickEnv({ ...run, screen: { type: 'env_pick', nodeId, source: 'elite', offers: [{ id: 'B52', tier: 2 }] } }, 0);
  assert.deepEqual([smith.env.length, smith.relics![0].left], [1, 1]);
  // unique sigils with one strength do the same with two of them (Legacy hands out twice)
  const single = plain.env.defs.filter((x) => x.unique && !x.retired && new Set(x.values).size === 1 && x.id !== 'B50').map((x) => x.id);
  // two 25th Hours skip the same turn, two Two-Faced Coins ask the same question
  assert.deepEqual([...single, 'B158', 'B175'].sort(), [...R.ONE_IS_ENOUGH].sort());
});

test('a relic that could do nothing any more is not offered', () => {
  const later = ['horn', 'treasure_map', 'compass', 'quill', 'bank', 'gem_eye'];
  const run = land();
  const offered = (r: JourneyRun) => new Set(Array.from({ length: 80 }, (_, k) => [...R.relicOffers(r, makeRng(k), 3), ...R.relicOffers(r, makeRng(k), 3, 'boss')]).flat());
  const first = offered(run);
  for (const id of [...later, 'boots']) assert.ok(first.has(id), `${id} in the first land`);
  const last = offered({ ...run, stages: [run.stages![0], { ...run.stages![0], region: 'toon', boss: 'pegasus' }], relics: [{ id: 'gate' }] });
  for (const id of [...later, 'boots', 'gate']) assert.ok(!last.has(id), `${id} in the last land`);
  assert.ok(last.size > 25);
  // everything owned but those: nothing is offered, and a chest holds sigils
  const all = { ...run, stages: [run.stages![0], run.stages![0]], relics: RELICS.filter((r) => !later.includes(r.id)).map((r) => ({ id: r.id })) };
  assert.deepEqual(R.relicOffers(all, makeRng(1), 3), []);
});

test('the duel of a wonder is not against somebody who waits on the next floor', () => {
  const region = Object.entries(WONDERS).find(([, w]) => w.deals.some((x) => x.opens === 'duel'))![0];
  const i = WONDERS[region].deals.findIndex((x) => x.opens === 'duel');
  let met = 0;
  for (let seed = 1; seed < 40; seed++) {
    const start = play(R.newRun(plain, seed, NOW, { rules: rules({ chapter: 'tower' }) }), seed, undefined, (r) => r.screen.type === 'crossroads');
    const d = runData(plain, start);
    const run = R.pickLand({ ...start, screen: { type: 'crossroads', offers: [region] } }, d, 0);
    const node = run.map.flat().find((n) => n.kind === 'wonder');
    if (!node) continue;
    const after = R.wonderChoose({ ...run, at: node.id, screen: { type: 'wonder', nodeId: node.id, region, times: 0 } }, d, i);
    const id = on(after, 'duel').enemy.enemyId;
    const next = after.map.slice(node.floor, node.floor + 1).flat().filter((n) => n.kind === 'elite' || n.kind === 'fight');
    if (next.some((n) => n.foe?.enemyId === id)) met++;
  }
  assert.equal(met, 0);
});

test('deep in the tower, when every event was met, the last ones do not come again', () => {
  const run = land({ chapter: 'tower' });
  const d = runData(plain, run);
  const next = run.map[0].map((n) => n);
  const all = plain.events.map((e) => e.id);
  for (let k = 0; k < 200; k++) {
    const last = all[k % all.length];
    const used = [...all.filter((id) => id !== last), last];
    const from: JourneyRun = { ...run, rng: k * 104729, usedEvents: ['trial', ...used], map: [next.map((n) => ({ ...n, kind: 'event' as const, foe: undefined })), ...run.map.slice(1)], at: null };
    const after = R.enterNode(from, d, next[0].id);
    if (after.screen.type === 'event') assert.notEqual(after.screen.eventId, last);
  }
});

test('Ransom goes on like any other way back to the map', () => {
  // the second stop of a land, where somebody may ask to carry a parcel
  let asked = 0;
  for (let seed = 1; seed < 60; seed++) {
    const run = land({ chapter: 'battle_city' }, seed);
    const second = run.map[1][0].id;
    const after = R.ransomContinue({ ...run, at: second, path: [run.map[0][0].id, second], screen: { type: 'ransom', nodeId: second, paid: 400, retry: null } });
    if (on(after, after.screen.type).type === 'parcel') asked++;
  }
  assert.ok(asked > 5, String(asked));
});

test('LP conditions look at what the duel left, not at what the Tree of Life adds', () => {
  const base = { ...land(), env: [{ id: 'B143', tier: 3 }], lp: 1000, maxLp: 1000 };
  const fight = base.map[0].find((n) => n.foe)!;
  const d = runData(plain, base);
  const run = R.enterNode(base, d, fight.id);
  const s = on(run, 'duel');
  const healthy: JourneyRun = { ...run, screen: { ...s, contracts: [{ id: 'healthy', n: 60, pay: { gold: 100 } }], contract: 0 } };
  const won = (player_lp: number) => R.applyDuelResult(healthy, d, { winner: 'player', player_lp, turns: 9 }, NOW);
  assert.equal(won(500).lastContract!.ok, false);
  assert.equal(won(600).lastContract!.ok, true);
  assert.equal(won(90).tally?.narrow, 1);
});

test('every boss of a land has a power, so taking it away is worth something', () => {
  const bosses = new Set([...REGIONS.flatMap((r) => r.bosses), ...CHAPTERS.flatMap((c) => c.stages.flatMap((x) => x.boss ?? []))]);
  for (const id of bosses) assert.ok(envDef(plain, POWER_OF[id] ?? '?'), id);
});
