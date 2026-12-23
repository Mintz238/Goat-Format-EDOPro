import test from 'node:test';
import assert from 'node:assert/strict';
import { loadData } from './helper.ts';
import { NOW, play, rules } from './walker.ts';
import * as R from '../../src/journey/run.ts';
import * as T from '../../src/journey/twists.ts';
import { emptyMeta, settleRun } from '../../src/journey/meta.ts';
import { runData } from '../../src/journey/tune.ts';
import { SOULS } from '../../src/journey/heroes.ts';
import { CHAPTERS } from '../../src/journey/world.ts';
import type { RunRules } from '../../src/journey/types.ts';

const d = loadData();
const rec = { ...R.emptyRecords(), runs: 1 };
const start = (twists: string[], o: Partial<RunRules> = {}, seed = 5) => R.newRun(d, seed, NOW, { rules: rules({ twists, ...o }) });
const eco = (twists: string[]) => runData(d, start(twists)).economy;

test('every rule has a name, a text and an effect', () => {
  assert.equal(new Set(T.TWISTS.map((t) => t.id)).size, T.TWISTS.length);
  assert.ok(T.TWISTS.length <= 26, 'they fit into a code');
  for (const t of T.TWISTS) {
    if (t.mutation) assert.ok(d.envDefs.has(t.mutation), t.id);
    else assert.ok(t.name?.vi && t.name.en && t.text?.vi && t.text.en, t.id);
  }
});

test('rules in numbers', () => {
  const plain = eco([]);
  assert.equal(start(['glass']).maxLp, plain.player_lp_start / 2);
  assert.equal(start(['giants']).maxLp, plain.player_lp_start * 2);
  assert.equal(eco(['giants']).enemy_lp.base, plain.enemy_lp.base * 2);
  assert.equal(eco(['flash']).enemy_lp.per_floor, plain.enemy_lp.per_floor / 2);
  assert.equal(start(['glass', 'flash']).maxLp, Math.round(plain.player_lp_start / 400) * 100);
  assert.deepEqual(eco(['broke']).gold.elite, [0, 0]);
  assert.equal(eco(['onecard']).reward_choices, 1);
  assert.equal(start(['rich']).gold, start([]).gold + 800);
  assert.equal(start(['packed']).relics!.length, 3);
  assert.equal(start(['nine']).lives, 9);
  assert.equal(start(['gods']).deck.length, 3);
  const legend = start(['legend']).env;
  assert.equal(legend.length, 1);
  assert.deepEqual(R.mutationsOf(start(['m:F05', 'm:B05'])).sort(), ['B05', 'F05']);
});

test('a spilled box: no packs, 40 cards with a mod each', () => {
  const run = start(['spill']);
  assert.equal(run.screen.type, 'start_env');
  assert.equal(run.deck.length, 40);
  assert.ok(run.deck.filter((c) => c.mods.length === 1).length >= 38);
});

test('champions and casino change what waits on the map', () => {
  const run = play(start(['champions', 'casino'], { chapter: 'battle_city' }), 5);
  const kinds = run.map.flat().map((n) => n.kind);
  assert.ok(!kinds.includes('event') && kinds.includes('game'));
  assert.ok(run.map.flat().every((n) => n.kind !== 'fight' || n.floor === 1));
});

test('every rule can be played to the end, alone and all together', () => {
  const sets = [...T.TWISTS.map((t) => [t.id]), T.TWISTS.map((t) => t.id)];
  sets.forEach((twists, i) => {
    const run = play(start(twists, {}, 100 + i), 100 + i);
    assert.equal(run.screen.type === 'over' && run.screen.won, true, twists.join());
  });
  const lost = play(start(['nine'], {}, 3), 3, (r) => (r.lives ?? 0) >= 0 && r.stats.bossesWon === 0);
  assert.equal(lost.screen.type === 'over' && lost.screen.won, false);
  assert.equal(lost.lives, 0);
});

test('shards follow the rules; easy pages open nothing', () => {
  const end = (twists: string[], o: Partial<RunRules> = {}) => play(start(twists, o, 9), 9);
  const hard = settleRun(emptyMeta(), end(['tough', 'tricky']), rec);
  const part = (m: typeof hard, l: string) => m.gains!.parts.find((p) => p.label === l)?.n ?? 0;
  assert.ok(part(hard, 'bonus') > 0);
  assert.equal(hard.wins.kingdom, 1);
  const easy = settleRun(emptyMeta(), end(['nine', 'rich']), rec);
  assert.ok(part(easy, 'easier') < 0 && easy.gains!.shards > 0);
  assert.deepEqual([easy.wins, easy.best, easy.feats], [{}, {}, []]);
  assert.equal(easy.hall!.length, 1, 'its deck is kept all the same');
  assert.equal(T.twistPoints(T.TWISTS.filter((t) => t.pts < 0).map((t) => t.id)), -80);
  const grudge = { id: 'haga', wins: 1, cards: [{ base: 70781052, mods: [] }], chapter: 'kingdom', floor: 5, at: NOW };
  const guest = settleRun({ ...emptyMeta(), nemesis: grudge }, end([], { guest: true }), rec);
  assert.deepEqual([guest.wins, guest.nemesis], [{}, grudge]);
});

test('page codes: there and back, typing mistakes are noticed', () => {
  const all = T.TWISTS.map((t) => t.id);
  let n = 0;
  for (const c of CHAPTERS)
    for (const s of SOULS) {
      const seed = (n * 2654435761 + 4000000000) >>> 0;
      const twists = all.filter((_, i) => (n >> i % 7) % 2 === 1);
      const code = T.pageCode({ chapter: c.id, level: n % 16, soul: s.id, perks: { vigor: 2 }, twists }, seed);
      n++;
      if (c.arena || c.classic) {
        assert.equal(code, null);
        continue;
      }
      assert.match(code!, /^[0-9A-Z]{4}(-[0-9A-Z]{4}){3}$/, `${c.id} ${s.id}`);
      assert.deepEqual(T.readCode(code!), { seed, rules: { chapter: c.id, level: (n - 1) % 16, soul: s.id, twists } });
    }
  const code = T.pageCode({ chapter: 'academy', level: 3, soul: 'judai', perks: {}, twists: ['spill'] }, 1010101)!;
  assert.deepEqual(T.readCode(` ${code.toLowerCase().replace(/-/g, ' ').replace(/0/g, 'o').replace(/1/g, 'l')} `), T.readCode(code));
  assert.equal(T.readCode(''), null);
  assert.equal(T.readCode(code.slice(0, -1)), null);
  let caught = 0;
  const flat = code.replace(/-/g, '');
  for (let i = 0; i < 16; i++) for (const ch of '0123456789ABCDEFGHJKMNPQRSTVWXYZ') if (ch !== flat[i] && !T.readCode(flat.slice(0, i) + ch + flat.slice(i + 1))) caught++;
  assert.ok(caught / (16 * 31) > 0.95, `${caught} of ${16 * 31} wrong letters noticed`);
  assert.equal(T.pageCode({ chapter: 'kingdom', level: 0, soul: 'yugi', perks: {}, daily: '2026-12-23' }, 1), null);
});

test('a code gives the friend the same start and the same map', () => {
  const page = T.readCode(T.pageCode({ chapter: 'battle_city', level: 2, soul: 'mai', perks: { omen: 1 }, twists: ['casino'] }, 777)!)!;
  const run = () => play(R.newRun(d, page.seed, NOW, { rules: { ...page.rules, perks: {}, guest: true }, nemesis: { id: 'haga', wins: 1, cards: [{ base: 70781052, mods: [] }], chapter: 'kingdom', floor: 5, at: NOW } }), 1);
  const a = run();
  assert.deepEqual(a, run());
  assert.equal(a.nemesis, undefined);
});
