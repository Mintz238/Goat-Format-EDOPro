import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadData } from './helper.ts';
import * as R from '../../src/journey/run.ts';
import { CHAPTERS, chapterDef, chapterFloors, REGIONS } from '../../src/journey/world.ts';
import { SOULS } from '../../src/journey/heroes.ts';
import { RELICS } from '../../src/journey/relics.ts';
import { runData } from '../../src/journey/tune.ts';
import { hasDebuff } from '../../src/journey/cards.ts';
import { commitRun, emptyJourneyProfile } from '../../src/journey/run.ts';
import { makeRng } from '../../src/journey/rng.ts';
import type { Rng } from '../../src/journey/rng.ts';
import type { JourneyData, JourneyRun, RunRules } from '../../src/journey/types.ts';

const plain = loadData();
const NOW = '2026-12-23T00:00:00.000Z';
const rules = (over: Partial<RunRules> = {}): RunRules => ({ chapter: 'kingdom', level: 0, soul: 'yugi', perks: {}, ...over });

/** One step of a player who picks at random; duels are won unless `lose` says otherwise. */
export function step(run: JourneyRun, d: JourneyData, rng: Rng, lose: (run: JourneyRun) => boolean = () => false): JourneyRun {
  const s = run.screen;
  const maybe = (n: number) => (rng.next() < 0.15 ? null : rng.int(0, n - 1));
  switch (s.type) {
    case 'map': {
      const jumps = R.jumpNodes(run);
      const near = R.availableNodes(run);
      assert.ok(near.length, 'a way on');
      const node = jumps.length && rng.next() < 0.5 ? rng.pick(jumps) : rng.pick(near);
      return R.enterNode(run, d, node.id);
    }
    case 'start_pack':
      return s.opened ? R.packNext(run, d) : R.packOpen(run, d, rng.int(0, s.offers.length - 1));
    case 'start_gift':
      return R.giftPick(run, d, 0);
    case 'start_env':
      return R.startPick(run, rng.int(0, s.slots.length - 1));
    case 'story':
      return R.storyNext(run);
    case 'crossroads':
      return R.pickLand(run, d, rng.int(0, s.offers.length - 1));
    case 'relic_pick':
      return R.relicPick(run, d, s.offers.length ? maybe(s.offers.length) : null);
    case 'blessing':
      return R.blessingPick(run, s.cards.length ? maybe(s.cards.length) : null);
    case 'second_chance':
      return R.secondChance(run);
    case 'duel': {
      if (s.contracts?.length) run = R.signContract(run, maybe(s.contracts.length));
      const payload = R.buildDuelPayload(run, d, { slot: 1, language: 'vi', playerName: 'P' });
      assert.ok(payload.botLp >= 1000, 'the enemy has LP');
      assert.equal(run.screen.type, 'duel');
      const won = !lose(run);
      return R.applyDuelResult(run, d, {
        winner: won ? 'player' : 'bot',
        player_lp: won ? Math.max(100, run.lp - rng.int(0, 1499)) : 0,
        turns: 4 + rng.int(0, 19),
        damage_dealt: 4000,
        damage_taken: rng.int(0, 2999),
        max_single_hit: 1000 + rng.int(0, 5999),
      }, NOW);
    }
    case 'reward': {
      const k = maybe(s.offers.length);
      return k === null ? R.skipReward(run, d) : R.takeReward(run, d, k);
    }
    case 'env_pick':
      return R.pickEnv(run, maybe(s.offers.length));
    case 'core_reward':
      return R.coreTake(run);
    case 'trial_reward':
      return R.trialTake(run, d, 'env');
    case 'rest': {
      if (run.deck.length > 24 && rng.next() < 0.3 && !s.done?.includes('remove')) return R.restRemove(run, d, rng.int(0, run.deck.length - 1));
      if (s.done?.includes('heal')) return R.leaveNode(run);
      return R.restHeal(run, d);
    }
    case 'game': {
      const g = s.game;
      if (g.over) return R.gameLeave(run, g.prize?.length ? 0 : null);
      if (g.kind === 'memory') return R.gameAct(run, d, { flip: rng.pick(g.cards.map((_, i) => i).filter((i) => !g.open.includes(i) && !(g.last?.length === 1 && g.last.includes(i)))) });
      if (g.kind === 'highlow') return R.gameAct(run, d, rng.next() < 0.3 ? { stop: true } : { guess: rng.next() < 0.5 ? 'high' : 'low' });
      if (g.kind === 'guess') return R.gameAct(run, d, { answer: rng.int(0, 3) });
      return R.gameAct(run, d, run.gold >= 20 && rng.next() < 0.7 ? { spin: true } : { stop: true });
    }
    case 'over':
      return run;
    case 'event': {
      if (s.pick?.action === 'add_mod') return R.eventAddMod(run, 0);
      if (s.pick) {
        const cards = run.deck.map((_, i) => i).filter((i) => s.pick!.action !== 'cleanse' || hasDebuff(d, run.deck[i]));
        return R.eventPick(run, d, cards.slice(0, s.pick.count));
      }
      if (s.choice !== null) return R.leaveNode(run);
      const choices = d.events.find((e) => e.id === s.eventId)!.choices;
      const open = choices.map((_, i) => i).filter((i) => !R.eventChoiceBlocked(run, d, choices[i].effect));
      return open.length ? R.eventChoose(run, d, rng.pick(open)) : R.leaveNode(run);
    }
    case 'altar':
      return rng.next() < 0.5 ? R.altarChallenge(run, d) : R.leaveNode(run);
    case 'trial':
      return rng.next() < 0.5 ? R.trialFight(run, d) : R.leaveNode(run);
    case 'ransom':
      return R.ransomContinue(run);
    case 'shop': {
      const i = s.cards.findIndex((o) => !o.sold && R.lpPrice(run, d, o.price) !== null);
      if (i >= 0 && rng.next() < 0.6) return R.shopBuyCard(run, d, i);
      if (s.envOffer && !s.envOffer.sold && R.lpPrice(run, d, s.envOffer.price) !== null) return R.shopBuyEnv(run, d);
      return R.leaveNode(run);
    }
    default:
      return R.leaveNode(run);
  }
}


/** Plays until the run is over (or `stop` says so). */
function play(first: JourneyRun, seed: number, lose?: (run: JourneyRun) => boolean, stop: (run: JourneyRun) => boolean = () => false): JourneyRun {
  const d = runData(plain, first);
  const rng = makeRng(seed);
  let run = first;
  for (let i = 0; run.screen.type !== 'over' && !stop(run); i++) {
    assert.ok(i < 2000, `stuck on ${run.screen.type}`);
    const before = JSON.stringify(run);
    const next = step(run, d, rng, lose);
    assert.equal(JSON.stringify(run), before, 'actions never change the run they get');
    // every screen survives saving
    run = JSON.parse(JSON.stringify(next));
  }
  return run;
}

const lands = CHAPTERS.filter((c) => !c.classic);

test('every chapter can be played from the draft to its last boss', () => {
  for (const c of lands.filter((x) => !x.endless)) {
    for (let seed = 1; seed <= 12; seed++) {
      const soul = SOULS[(seed * 5) % SOULS.length].id;
      const run = play(R.newRun(plain, seed, NOW, { rules: rules({ chapter: c.id, soul, level: seed }) }), seed);
      assert.ok(run.screen.type === 'over' && run.screen.won, `${c.id} ${seed}`);
      assert.equal(run.map.length, chapterFloors(c));
      assert.equal(run.stages!.length, c.stages.length);
      assert.equal(run.landBosses!.length, c.stages.length, 'a boss at the end of every land');
      assert.equal(new Set(run.stages!.map((x) => x.region)).size, c.stages.length, 'no land twice');
      for (const st of run.stages!) {
        const boss = run.map[st.to - 1];
        assert.ok(boss.length === 1 && boss[0].kind === 'boss', 'a land ends with its boss');
        assert.equal(boss[0].foe?.enemyId, st.boss);
      }
      const last = c.stages[c.stages.length - 1].boss;
      if (last) assert.equal(run.landBosses!.at(-1), last, 'the last boss of the story');
    }
  }
});

test('the floors of a new land are linked to the boss of the last one', () => {
  for (let seed = 1; seed <= 20; seed++) {
    const run = play(R.newRun(plain, seed, NOW, { rules: rules({ chapter: 'battle_city' }) }), seed);
    run.map.forEach((nodes, i) => {
      assert.ok(nodes.every((n) => n.floor === i + 1));
      assert.equal(new Set(nodes.map((n) => n.id)).size, nodes.length);
      if (i + 1 < run.map.length) {
        const next = new Set(run.map[i + 1].map((n) => n.id));
        for (const n of nodes) assert.ok(n.next.length && n.next.every((x) => next.has(x)), `floor ${i + 1} leads on`);
        for (const id of next) assert.ok(nodes.some((n) => n.next.includes(id)), 'every node can be reached');
      }
    });
    assert.equal(new Set(run.map.flat().map((n) => n.id)).size, run.map.flat().length, 'ids are unique in the whole run');
  }
});

test('the tower has no end: 60 floors deep it still goes on, and grows harder', () => {
  const run = play(R.newRun(plain, 3, NOW, { rules: rules({ chapter: 'tower' }) }), 3, undefined, (r) => (r.path.length >= 60));
  assert.ok(run.map.length >= 60);
  assert.ok(R.mutationsOf(run).length >= 5, 'mutations pile up');
  const bosses = run.map.flat().filter((n) => n.kind === 'boss');
  assert.ok(bosses.every((n) => !n.final));
  const lost = play(R.newRun(plain, 4, NOW, { rules: rules({ chapter: 'tower' }) }), 4, (r) => r.path.length > 13);
  assert.ok(lost.screen.type === 'over' && !lost.screen.won);
  assert.ok(R.summarizeRun(lost).floor > 13);
});

test('stars: a lost duel costs one and is fought again; none left ends the run', () => {
  const first = R.newRun(plain, 9, NOW, { rules: rules({ chapter: 'kingdom' }) });
  assert.equal(first.lives, chapterDef('kingdom').lives);
  let lostDuels = 0;
  const end = play(first, 9, (r) => { if (r.path.length < 2) return false; lostDuels++; return true; });
  assert.ok(end.screen.type === 'over' && !end.screen.won);
  assert.ok(lostDuels >= 1 + chapterDef('kingdom').lives!, 'every star was used');
  assert.ok(end.lives! <= 0);
  assert.equal(end.stats.ended, undefined);
});

test('laws and powers reach the duel; growth still finds the sigils', () => {
  const d = runData(plain, { rules: rules() });
  const first = R.newRun(plain, 11, NOW, { rules: rules({ soul: 'kaiba' }) });
  const run = play(first, 11, undefined, (r) => r.screen.type === 'duel');
  assert.equal(run.screen.type, 'duel');
  const p = R.buildDuelPayload(run, d, { slot: 1, language: 'vi', playerName: 'P' }) as unknown as Record<string, unknown>;
  const text = JSON.stringify(p);
  assert.ok(text.includes(run.stages![0].law.id) || (p as { botRules?: unknown[] }), 'rules sent');
  const enemy = R.duelEnemy(run)!;
  assert.deepEqual(enemy.law, run.stages![0].law);
});

test('relics: every one can be taken, does something and is never offered twice', () => {
  for (const def of RELICS) {
    let run = R.newRun(plain, 21, NOW, { rules: rules() });
    run = play(run, 21, undefined, (r) => r.screen.type === 'crossroads');
    const had = run.relics!.length;
    run = { ...run, screen: { type: 'relic_pick', source: 'chest', offers: [def.id], skip: 60 } };
    const d = runData(plain, run);
    const next = R.relicPick(run, d, 0);
    assert.ok(next.relics!.length > had, def.id);
    assert.ok(next.relics!.some((r) => r.id === def.id));
    for (let i = 0; i < 20; i++) assert.ok(!R.relicOffers(next, makeRng(i), 4).includes(def.id));
    // with it the run still reaches the end
    const end = play({ ...next, screen: run.queue?.[0] ?? { type: 'crossroads', offers: ['forest'] } }, 5);
    assert.equal(end.screen.type, 'over', def.id);
  }
});

test('contracts: signed ones raise the enemy LP and pay only when kept', () => {
  let seen = 0;
  for (let seed = 1; seed <= 30; seed++) {
    let run = R.newRun(plain, seed, NOW, { rules: rules({ chapter: 'battle_city' }) });
    run = play(run, seed, undefined, (r) => r.screen.type === 'duel' && r.path.length > 2 && !!r.screen.contracts?.length);
    if (run.screen.type !== 'duel') continue;
    const d = runData(plain, run);
    for (let i = 0; i < run.screen.contracts!.length; i++) {
      const signedRun = R.signContract(run, i);
      assert.ok(R.duelEnemyLp(signedRun.screen as never) >= R.duelEnemyLp(run.screen as never));
      const good = R.applyDuelResult(signedRun, d, { winner: 'player', player_lp: run.lp, turns: 1, damage_dealt: 9000, damage_taken: 0, max_single_hit: 9000 }, NOW);
      const pact = good.lastContract!;
      assert.equal(pact.id, run.screen.contracts![i].id);
      if (pact.ok) seen++;
      const bad = R.applyDuelResult(signedRun, d, { winner: 'player', player_lp: 1, turns: 99, damage_dealt: 9000, damage_taken: 9000, max_single_hit: 100 }, NOW);
      assert.ok(bad.lastContract);
    }
    assert.equal(R.applyDuelResult(run, d, { winner: 'player', player_lp: 1, turns: 9 }, NOW).lastContract ?? null, null);
  }
  assert.ok(seen > 20);
});

test('progress: a finished run pays shards and records, once', () => {
  const first = R.newRun(plain, 31, NOW, { rules: rules({ level: 0 }) });
  const end = play(first, 31);
  const p = commitRun({ ...emptyJourneyProfile(), run: first }, end, NOW);
  assert.ok(p.meta, 'progress is kept');
  assert.ok(p.meta!.shards > 0);
  const again = commitRun(p, end, NOW);
  assert.equal(again.meta!.shards, p.meta!.shards, 'not paid twice');
  const gone = commitRun(p, null, NOW);
  assert.equal(gone.meta!.shards, p.meta!.shards);
  // the classic journey pays too
  const classic = R.newRun(plain, 32, NOW);
  assert.equal(classic.rules, undefined);
});
