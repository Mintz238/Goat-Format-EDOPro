// A player who picks at random: walks whole runs of the lands for the tests (and for screenshots).
import assert from 'node:assert/strict';
import { loadData } from './helper.ts';
import * as R from '../../src/journey/run.ts';
import { hasDebuff } from '../../src/journey/cards.ts';
import { runData } from '../../src/journey/tune.ts';
import { makeRng } from '../../src/journey/rng.ts';
import { WONDERS } from '../../src/journey/wonders.ts';
import type { Rng } from '../../src/journey/rng.ts';
import type { JourneyData, JourneyRun, RunRules } from '../../src/journey/types.ts';

export const NOW = '2026-12-23T00:00:00.000Z';
export const rules = (over: Partial<RunRules> = {}): RunRules => ({ chapter: 'kingdom', level: 0, soul: 'yugi', perks: {}, ...over });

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
    case 'friend_pick':
      return R.friendPick(run, maybe(s.cards.length));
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
    case 'camp': {
      if (s.result) return R.campLeave(run);
      const can = [0, 1].filter((i) => !R.campBlocked(run, i));
      return R.campChoose(run, d, can.length && rng.next() < 0.8 ? rng.pick(can) : null);
    }
    case 'parcel':
      return s.at === 'road' ? R.parcelTake(run, d, rng.next() < 0.7) : s.result ? R.parcelLeave(run) : R.parcelGive(run, d, rng.next() < 0.7);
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
      if (run.rules && run.deck.length > 24 && rng.next() < 0.3 && !s.done?.includes('remove')) return R.restRemove(run, d, rng.int(0, run.deck.length - 1));
      if (s.done?.includes('heal')) return R.leaveNode(run);
      return R.restHeal(run, d);
    }
    case 'wonder': {
      const deals = WONDERS[s.region].deals;
      const again = s.result && s.result.lucky && deals[s.result.choice!].again && rng.next() < 0.6 && !R.wonderBlocked(run, d, s.result.choice!) ? s.result.choice! : null;
      const open = [0, 1, 2].filter((i) => !R.wonderBlocked(run, d, i));
      const i = s.result ? again : open.length && rng.next() < 0.9 ? rng.pick(open) : null;
      if (i === null) return R.wonderLeave(run);
      const ask = deals[i].pick;
      const cards = ask ? rng.shuffle(run.deck.map((_, k) => k).filter((k) => R.wonderCardFits(d, ask.what, run.deck[k]))).slice(0, ask.n) : [];
      try {
        return R.wonderChoose(run, d, i, cards);
      } catch (e) {
        // the last Main Deck cards cannot be given away
        if (/Main Deck/.test(String(e))) return R.wonderLeave(run);
        throw e;
      }
    }
    case 'hatch':
      return R.hatchTake(run);
    case 'game': {
      const g = s.game;
      if (g.over) return R.gameLeave(run, g.prize?.length ? 0 : null);
      if (g.kind === 'memory') return R.gameAct(run, d, { flip: rng.pick(g.cards.map((_, i) => i).filter((i) => !g.open.includes(i) && !(g.last?.length === 1 && g.last.includes(i)))) });
      if (g.kind === 'highlow') return R.gameAct(run, d, rng.next() < 0.3 ? { stop: true } : { guess: rng.next() < 0.5 ? 'high' : 'low' });
      if (g.kind === 'endgame') return R.gameAct(run, d, g.playing ? { played: rng.pick([true, false, false, null]) } : g.lives > 0 && rng.next() < 0.8 ? { sit: true } : { stop: true });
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
    case 'revenge':
      return R.revenge(run, rng.next() < 0.5 ? 'cards' : 'peace');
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
export function play(first: JourneyRun, seed: number, lose?: (run: JourneyRun) => boolean, stop: (run: JourneyRun) => boolean = () => false): JourneyRun {
  const d = runData(loadData(), first);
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
