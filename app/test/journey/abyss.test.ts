// The endless chapters: what the player collects there multiplies, so the enemies must grow the same way.
import test from 'node:test';
import assert from 'node:assert/strict';
import { loadData } from './helper.ts';
import { rules } from './walker.ts';
import { ABYSS, enemyLp, landEnv, planEnemy, PRESSURE, pressureAt, withPressure } from '../../src/journey/enemies.ts';
import { envDef, envValueAt, instText, ruleCards } from '../../src/journey/env.ts';
import { modifyLine } from '../../src/journey/cards.ts';
import { scaled } from '../../src/journey/abyss.ts';
import { makeRng } from '../../src/journey/rng.ts';
import { runData } from '../../src/journey/tune.ts';
import type { FightKind, JourneyData } from '../../src/journey/types.ts';

const plain = loadData();
const of = (chapter: string) => runData(plain, { rules: rules({ chapter }) });
const tower = of('tower');
/** the data of a run whose present land starts at floor `from` */
const landAt = (chapter: string, from: number) => runData(plain, { rules: rules({ chapter }), stages: [{ from }] } as never);
const KINDS: FightKind[] = ['fight', 'elite', 'boss'];
const foeAt = (d: JourneyData, kind: FightKind, depth: number, seed: number) => {
  const r = { pools: { fight: ['joey'], elite: ['mai'], boss: ['kaiba'] } };
  const pools = Object.fromEntries(KINDS.map((k) => [k, r.pools[k].filter((id) => d.enemies.enemies.some((e) => e.id === id))])) as typeof r.pools;
  for (const k of KINDS) if (!pools[k].length) pools[k] = d.enemies.pools[k];
  return planEnemy(d, kind, depth, [], makeRng(seed), undefined, undefined, false, { depth, pools, mutations: [] });
};
const lines = (cards: { mods: unknown[] }[]) => cards.reduce((n, c) => n + c.mods.length, 0);

test('nothing changes up to the depth of a finished journey, nor in the chapters with an end', () => {
  for (const chapter of ['kingdom', 'battle_city', 'memory', 'last_page']) for (const at of [1, 20, 40]) assert.equal(pressureAt(of(chapter), at), 0, chapter);
  assert.equal(pressureAt(plain, 24), 0);
  for (let at = 1; at <= ABYSS.from; at++) {
    assert.equal(pressureAt(tower, at), 0);
    for (const k of KINDS) assert.equal(enemyLp(tower, k, at), enemyLp(of('battle_city'), k, at));
  }
});

test('past it LP, ATK, modifiers and tiers all grow faster and faster', () => {
  const lp = (at: number) => enemyLp(tower, 'fight', at);
  const step = (f: (at: number) => number, at: number) => f(at + 10) - f(at);
  for (let at = 20; at < 90; at += 10) { // LP stop at economy.enemy_lp.max near depth 118, ATK goes on
    assert.ok(step(lp, at + 10) > step(lp, at) * 1.2, `LP at ${at}`);
    assert.ok(step((x) => pressureAt(tower, x), at + 10) > step((x) => pressureAt(tower, x), at) * 1.4, `ATK at ${at}`);
  }
  const mean = (at: number, f: (e: ReturnType<typeof foeAt>) => number) => KINDS.reduce((a, k) => a + Array.from({ length: 12 }, (_, i) => f(foeAt(tower, k, at, i + 1))).reduce((x, y) => x + y, 0) / 12, 0);
  const mods = [20, 30, 45, 70].map((at) => mean(at, (e) => lines(e.main)));
  const tiers = [20, 30, 45, 70].map((at) => mean(at, (e) => e.env.reduce((a, x) => a + x.tier, 0) / e.env.length));
  for (let i = 1; i < 4; i++) {
    assert.ok(mods[i] > mods[i - 1] * 1.2, `modifiers ${mods}`);
    assert.ok(tiers[i] > tiers[i - 1], `tiers ${tiers}`);
  }
});

test('the enemies do not get more and more sigils to read', () => {
  for (const k of KINDS) for (let i = 1; i <= 12; i++) assert.ok(foeAt(tower, k, 90, i).env.length <= foeAt(tower, k, 30, i).env.length + 1);
});

test('the pressure is one sigil that shows its number, also on foes drawn before it existed', () => {
  const env = landEnv(tower, 'kaiba', 'fight', 45, makeRng(3), false, []);
  const own = env.filter((e) => e.id === PRESSURE);
  assert.equal(own.length, 1);
  assert.equal(own[0].n, pressureAt(tower, 45));
  assert.deepEqual(withPressure(tower, env, 45), env, 'adding it again changes nothing');
  const old = env.filter((e) => e.id !== PRESSURE);
  assert.equal(withPressure(tower, old, 45).length, env.length);
  assert.deepEqual(withPressure(of('memory'), old, 45), old);
  for (const lang of ['vi', 'en'] as const) assert.match(instText(tower, own[0], 'enemy', lang).text, new RegExp(String(own[0].n)));
  const card = ruleCards(tower, own, 'enemy', 'vi')[0];
  assert.equal(card.n, own[0].n);
});

test('the arena follows more slowly, and numbers stay within what a duel can hold', () => {
  const arena = of('arena');
  assert.ok(pressureAt(arena, 60) > 0 && pressureAt(arena, 60) < pressureAt(tower, 60));
  for (const at of [200, 1000, 5000]) {
    assert.ok(pressureAt(tower, at) <= ABYSS.max);
    assert.ok(enemyLp(tower, 'boss', at) <= tower.economy.enemy_lp.max);
  }
});

test('fixed numbers of sigils grow a land at a time, for both sides, and never as fast as the enemies', () => {
  const at = (from: number, id: string, owner: 'player' | 'enemy') => { const d = landAt('tower', from); return scaled(d, envDef(d, id), envValueAt(envDef(d, id), 3, owner), owner); };
  for (const id of ['B05', 'B10', 'B142', 'B143', 'P02']) for (const owner of ['player', 'enemy'] as const) {
    const plainValue = envValueAt(envDef(plain, id), 3, owner);
    assert.equal(at(19, id, owner), plainValue, `${id}: nothing before the end of a journey`);
    const row = [19, 31, 49, 73, 97].map((from) => at(from, id, owner));
    for (let i = 1; i < row.length; i++) assert.ok(row[i] > row[i - 1], `${id} ${owner} ${row}`);
  }
  assert.ok(at(97, 'B10', 'player') / at(19, 'B10', 'player') < enemyLp(tower, 'fight', 97) / enemyLp(tower, 'fight', 20));
  assert.equal(at(61, 'B85', 'player'), 9999, 'no limit stays no limit');
  const d = landAt('tower', 61);
  assert.equal(scaled(d, envDef(d, 'B85'), 1900, 'player'), 1900 + pressureAt(d, 61), 'a limit on ATK rises with the ATK of the enemies');
  assert.equal(scaled(d, envDef(d, 'B14'), 10, 'player'), 10, 'a share of LP is already as big as the enemy');
  for (const owner of ['player', 'enemy'] as const) for (const from of [31, 97]) assert.equal(at(from, 'B02', owner), 6, 'a share that comes back every turn is smaller where duels are longer');
  assert.match(instText(d, { id: 'B29', tier: 3 }, 'player', 'vi').text, /10 lá cuối/);
  assert.doesNotMatch(instText(plain, { id: 'B29', tier: 3 }, 'player', 'vi').text, /10 lá cuối/);
  for (const chapter of ['kingdom', 'memory']) assert.equal(scaled(landAt(chapter, 25), envDef(plain, 'B05'), 800, 'player'), 800);
});

test('the numbers told are the numbers sent to the duel', () => {
  for (const chapter of ['tower', 'arena']) for (const from of [1, 25, 61, 121]) {
    const d = landAt(chapter, from);
    for (const x of d.env.defs) for (const owner of ['player', 'enemy'] as const) {
      const [card] = ruleCards(d, [{ id: x.id, tier: 2, n: 7 }], owner, 'vi');
      assert.ok(Number.isInteger(card.value) && card.value >= 0, `${x.id} ${card.value}`);
      assert.ok(card.text.endsWith(instText(d, { id: x.id, tier: 2, n: 7 }, owner, 'vi').text), x.id);
      if (x.scale && !x.forever) assert.ok(card.text.replace(/(\d)\.(?=\d{3})/g, '$1').includes(String(card.value)), `${x.id}: ${card.text}`); // 10.600 LP
    }
  }
});

test('endless: damage in % is told as a share of the LP left, coming back to life is not', () => {
  const d = landAt('tower', 7);
  for (const x of plain.env.defs) for (const lang of ['vi', 'en'] as const) {
    const [was, now] = [plain, d].map((y) => instText(y, { id: x.id, tier: 0 }, 'player', lang).text);
    const told = /mất [^.]*?% LP lúc vào trận|starting LP/.test(was) && !/comes? back/.test(was);
    assert.equal(/đang còn|remaining LP/.test(now), told, `${x.id} ${now}`);
  }
  assert.match(modifyLine(d, { id: 'dusk', lv: 0 }, 'vi'), /LP đang còn/);
  assert.match(modifyLine(plain, { id: 'dusk', lv: 0 }, 'vi'), /LP lúc vào trận/);
});

test('enemies never carry a modifier that costs its owner LP: the bot would play itself to death', () => {
  for (const id of ['blood_pact', 'soul_price']) assert.ok(plain.mods.get(id)!.player_only, id);
  for (let i = 1; i <= 60; i++) for (const k of KINDS) for (const c of foeAt(tower, k, 90, i).main) for (const m of c.mods as { id: string }[]) assert.ok(!plain.mods.get(m.id)!.player_only, m.id);
});
