import test from 'node:test';
import assert from 'node:assert/strict';
import { loadData } from './helper.ts';
import { NOW, play, rules, step } from './walker.ts';
import * as R from '../../src/journey/run.ts';
import * as N from '../../src/journey/nemesis.ts';
import { emptyMeta, settleRun, type JourneyMeta } from '../../src/journey/meta.ts';
import { runData } from '../../src/journey/tune.ts';
import { makeRng } from '../../src/journey/rng.ts';
import type { JourneyRun, Nemesis } from '../../src/journey/types.ts';

const d = loadData();
const grudge = (over: Partial<Nemesis> = {}): Nemesis => ({ id: 'haga', wins: 1, cards: [{ base: 70781052, mods: [] }], chapter: 'kingdom', floor: 5, at: NOW, ...over });
const start = (seed: number, nemesis?: Nemesis, o = {}) => R.newRun(d, seed, NOW, { rules: rules({ chapter: 'battle_city', ...o }), nemesis });
/** Walks until the player stands before the nemesis (null: never met on this way). */
function meet(seed: number, nemesis: Nemesis): JourneyRun | null {
  let run = start(seed, nemesis);
  const rng = makeRng(seed);
  for (let i = 0; i < 900 && run.screen.type !== 'over'; i++) {
    if (run.screen.type === 'map') {
      const node = R.availableNodes(run).find((n) => n.nemesis);
      if (node) return R.enterNode(run, runData(d, run), node.id);
    }
    run = step(run, runData(d, run), rng);
  }
  return null;
}
const met = (nemesis: Nemesis, from = 1) => {
  for (let s = from; s < from + 60; s++) {
    const r = meet(s, nemesis);
    if (r) return r;
  }
  throw new Error('never met');
};

test('the winner of a lost run keeps the best card and is there in the next one', () => {
  let meta: JourneyMeta | undefined;
  let found = 0;
  for (let seed = 1; seed <= 12; seed++) {
    // two star chips are lost first, then the run
    const run = play(start(seed), seed, (r) => r.path.length > 5);
    assert.equal(run.screen.type, 'over');
    const by = run.stats.lostTo!;
    meta = settleRun(emptyMeta(), run, { ...R.emptyRecords(), runs: 1 });
    if (by === 'shadow') continue;
    assert.equal(meta.nemesis!.id, by);
    assert.equal(meta.nemesis!.wins, 1);
    assert.ok(run.deck.some((c) => c.base === meta!.nemesis!.cards[0].base), 'a card of the deck');
    assert.equal(meta.gains!.nemesis!.id, by);
    const next = start(seed + 50, meta.nemesis);
    assert.equal(next.nemesis!.id, by);
    found++;
  }
  assert.ok(found > 5);
});

test('it waits on a floor with another way, once per land, and never as the boss of the land too', () => {
  let nodes = 0;
  for (let seed = 1; seed <= 40; seed++) {
    let run = start(seed, grudge());
    const rng = makeRng(seed);
    while (run.screen.type !== 'over' && (run.stages?.length ?? 0) < 1) run = step(run, runData(d, run), rng);
    const marks = run.map.flat().filter((n) => n.nemesis);
    assert.ok(marks.length <= 1);
    for (const n of marks) {
      nodes++;
      assert.ok(n.floor >= 4);
      assert.ok(run.map[n.floor - 1].length > 1, 'can be avoided');
      assert.equal(n.foe!.enemyId, 'haga');
      assert.notEqual(run.stages![0].boss, 'haga');
    }
    if (marks.length) assert.equal(run.map.flat().filter((n) => n.foe?.enemyId === 'haga').length, 1, 'only one of him');
  }
  assert.ok(nodes > 10, `placed ${nodes}`);
});

test('the duel: its deck holds the stolen card, stronger with every win', () => {
  const mod = [...d.mods.values()].find((m) => m.kind === 'buff' && !m.player_only)!.id;
  const card = { base: 70781052, mods: [{ id: mod, lv: 0 }] };
  for (const wins of [1, 3]) {
    const run = met(grudge({ wins, cards: [card] }));
    assert.equal(run.screen.type, 'duel');
    if (run.screen.type !== 'duel') return;
    const e = run.screen.enemy;
    assert.equal(e.kind, 'elite');
    assert.equal(e.nemesis!.wins, wins);
    const mine = e.main.filter((c) => c.base === card.base);
    assert.equal(mine.length, N.nemesisCopies(wins));
    assert.ok(mine.every((c) => c.mods.some((m) => m.id === mod)));
    assert.ok(e.main.length >= 40, 'still a full deck');
    R.buildDuelPayload(run, runData(d, run), { slot: 1, language: 'vi', playerName: 'P' });
  }
  assert.equal(N.nemesisLpPct(1), 0);
  assert.equal(N.nemesisLpPct(3), 20);
  assert.equal(N.nemesisLpPct(99), 40);
});

const win = (run: JourneyRun) => R.applyDuelResult(run, runData(d, run), { winner: 'player', player_lp: 3000 }, NOW);

test('beaten: the card comes back sharper, or it helps against the next boss', () => {
  const at = met(grudge());
  const won = win(at);
  assert.equal(won.screen.type, 'revenge');
  if (won.screen.type !== 'revenge') return;
  const back = R.revenge(won, 'cards');
  assert.equal(back.deck.length, won.deck.length + 1);
  assert.equal(back.deck[back.deck.length - 1].base, 70781052);
  assert.equal(back.deck[back.deck.length - 1].mods.length, 1);
  assert.equal(back.screen.type, 'env_pick', 'then the prize of an elite');
  const peace = R.revenge(won, 'peace');
  assert.equal(peace.deck.length, won.deck.length);
  assert.equal(peace.ally, 'haga');
  // on to the boss
  let run = peace;
  const rng = makeRng(5);
  for (let i = 0; i < 500 && !(run.screen.type === 'duel' && run.screen.enemy.kind === 'boss'); i++) run = step(run, runData(d, run), rng);
  assert.equal(run.screen.type === 'duel' && run.screen.enemy.ally, 'haga');
  assert.equal(run.ally, undefined);
  // nobody waits any more, and the profile forgets the grudge
  assert.equal(run.map.slice(R.currentFloor(run)).flat().some((n) => n.nemesis), false);
  const over = play(run, 5, () => false);
  const meta = settleRun({ ...emptyMeta(), nemesis: grudge() }, over, { ...R.emptyRecords(), runs: 2 });
  assert.equal(meta.nemesis, undefined);
  assert.ok(meta.feats.includes('mercy'));
});

test('lost again: older, with another card; someone else does not take its place', () => {
  let run = met(grudge());
  const lose = (r: JourneyRun): JourneyRun => {
    for (let i = 0; i < 9 && r.screen.type !== 'over'; i++) {
      if (r.screen.type === 'second_chance') r = R.secondChance(r);
      else r = R.applyDuelResult(r, runData(d, r), { winner: 'bot', player_lp: 0 }, NOW);
    }
    return r;
  };
  run = lose(run);
  assert.equal(run.screen.type, 'over');
  assert.ok(run.stolen && run.stolen.base !== 70781052);
  const meta = settleRun({ ...emptyMeta(), nemesis: grudge() }, run, R.emptyRecords());
  assert.equal(meta.nemesis!.wins, 2);
  assert.equal(meta.nemesis!.cards.length, 2);
  assert.equal(N.grudgeAfter(grudge(), { id: 'mai', chapter: 'kingdom', floor: 3, at: NOW })!.id, 'haga');
  assert.equal(N.grudgeAfter(undefined, { id: 'shadow', card: grudge().cards[0], chapter: 'last_page', floor: 24, at: NOW }), undefined);
  const three = N.grudgeAfter(grudge({ wins: 3, cards: [1, 2, 3].map((base) => ({ base, mods: [] })) }), { id: 'haga', card: { base: 4, mods: [] }, chapter: 'kingdom', floor: 3, at: NOW })!;
  assert.equal(three.cards.length, 3);
  assert.equal(three.wins, 4);
});

test('given up, a daily run and the classic journey leave no grudge', () => {
  const daily = play(R.newRun(d, 3, NOW, { rules: rules({ daily: '2026-12-23' }), nemesis: grudge() }), 3, (r) => r.path.length > 4);
  assert.equal(daily.nemesis, undefined);
  assert.equal(daily.stolen, undefined);
  assert.deepEqual(settleRun({ ...emptyMeta(), nemesis: grudge() }, daily, R.emptyRecords()).nemesis, grudge());
  const quit = R.commitRun({ run: start(4, grudge()), records: R.emptyRecords(), meta: { ...emptyMeta(), nemesis: grudge() } }, null, NOW);
  assert.deepEqual(quit.meta!.nemesis, grudge());
});
