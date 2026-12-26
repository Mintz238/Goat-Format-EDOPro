// Gold sigils and mods (2026-12-13): Golden Might B53, Interest B54, Bounty Hunter B55, Ransom B56,
// Golden Armor B57, and the Golden Card / Robber mods. All player-only.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadData, SEEDS, draftedRun, plainRun } from './helper.ts';
import * as R from '../../src/journey/run.ts';
import * as E from '../../src/journey/env.ts';
import { duelModValue, modsForCard } from '../../src/journey/cards.ts';
import { planEnemy } from '../../src/journey/enemies.ts';
import { lastFloor, nextChoices } from '../../src/journey/map.ts';
import { makeRng } from '../../src/journey/rng.ts';
import type { EnvInst, JourneyRun } from '../../src/journey/types.ts';

const d = loadData();
const NOW = '2026-12-13T00:00:00.000Z';
const GOLD_SIGILS = ['B53', 'B54', 'B55', 'B56', 'B57'];
const GOLD_MODS = ['gold_atk', 'robber'];
const OPTS = { slot: 0, language: 'vi' as const, playerName: 'P' };

/** A run standing on the duel screen of its first fight, with these buffs and this much gold. */
function inDuel(seed: number, env: EnvInst[], gold: number, lp?: number): JourneyRun {
  const run = { ...plainRun(seed, NOW), screen: { type: 'map' } } as JourneyRun;
  const node = run.map[0].find((n) => n.kind === 'fight')!;
  const duel = R.enterNode(run, d, node.id);
  assert.equal(duel.screen.type, 'duel');
  return { ...duel, env, gold, lp: lp ?? duel.lp };
}
const result = (winner: 'player' | 'bot' | 'draw' | 'surrender', extra: object = {}) => ({
  winner,
  player_lp: winner === 'player' ? 3000 : 0,
  turns: 5,
  damage_dealt: 3000,
  damage_taken: 1000,
  ...extra,
});

test('gold sigils: in the player pools, never in the enemy pool', () => {
  const enemy = new Set(E.broadPoolIds(d));
  for (const id of GOLD_SIGILS) {
    assert.ok(d.envDefs.get(id)!.player_only, id);
    assert.ok(!enemy.has(id), id);
    assert.ok(E.playerPoolIds(d).includes(id), id);
  }
});

test('gold mods: players can get them, enemies never do', () => {
  const OX = 5053103;
  const ids = modsForCard(d, OX).map((m) => m.id);
  for (const id of GOLD_MODS) assert.ok(ids.includes(id), id);
  assert.ok(modsForCard(d, OX, 'buff', true).every((m) => !GOLD_MODS.includes(m.id)));
  for (const seed of SEEDS) {
    for (const kind of ['fight', 'elite', 'boss'] as const) {
      const plan = planEnemy(d, kind, kind === 'boss' ? 24 : 12, [], makeRng(seed));
      for (const c of [...plan.main, ...plan.extra]) assert.ok(c.mods.every((m) => !GOLD_MODS.includes(m.id)), `${kind} ${seed}`);
    }
  }
});

test('Golden Might: the duel gets the total for the gold held, and its text says so', () => {
  const run = inDuel(1, [{ id: 'B53', tier: 1 }], 340);
  const rule = R.buildDuelPayload(run, d, OPTS).playerRules.find((r) => r.env === 'B53')!;
  const might = 3 * d.envDefs.get('B53')!.values[1];
  assert.equal(rule.value, might);
  assert.ok(rule.text.includes(String(might)) && rule.text.includes('340'), rule.text);
  // under 100 gold: nothing
  assert.equal(R.buildDuelPayload({ ...run, gold: 99 }, d, OPTS).playerRules.find((r) => r.env === 'B53')!.value, 0);
  // the lobby text still reads "per 100 gold"
  assert.ok(E.envText(d, { id: 'B53', value: 50 }, 'player', 'vi').text.includes('100 vàng'));
});

test('Golden Card: the variant carries the total and shows it on its line', () => {
  const run = inDuel(2, [], 340);
  const mon = run.deck.findIndex((c) => modsForCard(d, c.base).some((m) => m.id === 'gold_atk'));
  run.deck[mon] = { base: run.deck[mon].base, mods: [{ id: 'gold_atk', lv: 0 }] };
  const v = R.buildDuelPayload(run, d, OPTS).variants.find((x) => x.base === run.deck[mon].base && x.mods[0][0] === 'gold_atk')!;
  const gain = 3 * d.mods.get('gold_atk')!.levels[0].v;
  assert.deepEqual(v.mods, [['gold_atk', gain]]);
  assert.equal(duelModValue(d, { id: 'gold_atk', lv: 0 }, 340), gain);
  assert.ok(v.lines[0].includes(`+${gain}`), v.lines[0]);
  assert.deepEqual(v.stats, { atk: 0, def: 0, level: 0 }); // the script adds it, run.cdb does not
});

test('Golden Armor: heals at duel start up to max LP', () => {
  const run = { ...inDuel(3, [{ id: 'B57', tier: 3 }], 300, 2000), maxLp: 4000 };
  assert.equal(R.buildDuelPayload(run, d, OPTS).playerLp, 2000 + 3 * d.envDefs.get('B57')!.values[3]);
  assert.equal(R.buildDuelPayload({ ...run, gold: 5000 }, d, OPTS).playerLp, 4000);
  assert.equal(R.duelStartLp(d, { ...run, env: [] }), 2000);
});

test('a won duel pays interest, bounty and loot on top of the fight gold', () => {
  const run = inDuel(4, [{ id: 'B54', tier: 3 }, { id: 'B55', tier: 0 }], 200);
  const after = R.applyDuelResult(run, d, result('player', { gold_earned: 45 }), NOW);
  const g = after.lastGold!;
  const interest = 2 * d.envDefs.get('B54')!.values[3]; // % of 200
  assert.deepEqual([g.interest, g.bounty, g.loot], [interest, 60, 45]); // 2% of 3000, Robber
  const [lo, hi] = d.economy.gold.fight;
  assert.ok(g.fight >= lo && g.fight <= hi);
  assert.equal(after.gold, 200 + g.fight + interest + 60 + 45);
  // a huge purse and a huge blow count only up to a point
  const rich = R.applyDuelResult({ ...run, gold: 80_000 }, d, result('player', { damage_dealt: 900_000 }), NOW).lastGold!;
  assert.deepEqual([rich.interest, rich.bounty], [10 * d.envDefs.get('B54')!.values[3], 100]);
  // without the sigils only the fight gold and the loot count
  const plain = R.applyDuelResult({ ...run, env: [] }, d, result('player', { gold_earned: 45 }), NOW).lastGold!;
  assert.deepEqual([plain.interest, plain.bounty, plain.loot], [0, 0, 45]);
  // the note goes away at the next node
  const map = { ...after, screen: { type: 'map' } } as JourneyRun;
  const next = R.enterNode(map, d, nextChoices(map.map, map.at)[0].id);
  assert.equal(next.lastGold, undefined);
});

test('Ransom: the first real loss with enough gold costs the gold instead of the run, once', () => {
  const run = inDuel(5, [{ id: 'B56', tier: 2 }], 320, 1500);
  const saved = R.applyDuelResult(run, d, result('bot'), NOW);
  assert.equal(saved.screen.type, 'ransom');
  assert.deepEqual([saved.gold, saved.lp, saved.ransomUsed], [0, 1, true]);
  assert.ok(!saved.env.some((e) => e.id === 'B56'));
  assert.ok(saved.screen.type === 'ransom' && saved.screen.paid === 320 && saved.screen.retry === null);
  assert.equal(R.ransomContinue(saved).screen.type, 'map');
  // not enough gold, a surrender, or a used Ransom: the run is over
  assert.equal(R.applyDuelResult({ ...run, gold: 299 }, d, result('bot'), NOW).screen.type, 'over');
  assert.equal(R.applyDuelResult(run, d, result('surrender'), NOW).screen.type, 'over');
  assert.equal(R.applyDuelResult({ ...run, ransomUsed: true }, d, result('bot'), NOW).screen.type, 'over');
  // a draw counts as a loss, so Ransom works there too
  assert.equal(R.applyDuelResult(run, d, result('draw'), NOW).screen.type, 'ransom');
});

test('Ransom on the last boss: that duel is fought again', () => {
  const run = inDuel(6, [{ id: 'B56', tier: 2 }], 400);
  if (run.screen.type !== 'duel') throw new Error('duel');
  const boss = { ...run, screen: { ...run.screen, enemy: { ...run.screen.enemy, kind: 'boss' as const, floor: lastFloor(run.map) } } };
  const saved = R.applyDuelResult(boss, d, result('bot'), NOW);
  assert.ok(saved.screen.type === 'ransom' && saved.screen.retry !== null);
  const again = R.ransomContinue(saved);
  assert.equal(again.screen.type, 'duel');
  assert.equal(again.lp, 1);
});
