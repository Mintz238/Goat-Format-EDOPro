import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadData, SEEDS, ID } from './helper.ts';
import * as R from '../../src/journey/run.ts';
import { cardOf, isExtraDeck, modOffers, variantKey } from '../../src/journey/cards.ts';
import { makeRng } from '../../src/journey/rng.ts';
import type { JourneyRun } from '../../src/journey/types.ts';

const d = loadData();
const NOW = '2026-12-11T00:00:00.000Z';
const win = (lp: number) => ({ winner: 'player' as const, player_lp: lp, turns: 5, damage_dealt: 3000, damage_taken: 1000 });

test('a new run: starter deck, 8000 LP, starting gold, on the map', () => {
  assert.equal(R.loadRun({ ...R.newRun(d, 1, NOW), version: 1 } as unknown as JourneyRun), null, 'old saved runs are dropped');
  const run = R.newRun(d, 1, NOW);
  assert.equal(run.deck.length, 25);
  assert.ok(run.deck.every((c) => c.mods.length === 0));
  assert.equal(run.lp, 8000);
  assert.equal(run.gold, d.economy.gold.start);
  assert.equal(run.screen.type, 'map');
  assert.deepEqual(R.availableNodes(run), run.map[0]);
});

test('actions never change the run they are given', () => {
  const run = R.newRun(d, 2, NOW);
  const copy = JSON.stringify(run);
  R.enterNode(run, d, run.map[0][0].id);
  assert.equal(JSON.stringify(run), copy);
});

test('cannot jump to a node that is not linked', () => {
  const run = R.newRun(d, 3, NOW);
  assert.throws(() => R.enterNode(run, d, run.map[2][0].id));
});

function toFirstDuel(seed: number): JourneyRun {
  const run = R.newRun(d, seed, NOW);
  return R.enterNode(run, d, run.map[0][0].id); // floor 1 is all fights
}

test('winning a fight: LP carried over (capped), gold earned, reward screen', () => {
  const run = R.markDuelStarted(toFirstDuel(4));
  assert.equal(run.pendingDuel, true);
  const after = R.applyDuelResult(run, d, win(20000), NOW);
  assert.equal(after.pendingDuel, false);
  assert.equal(after.lp, 16000, 'capped at player_lp_max');
  const [lo, hi] = d.economy.gold.fight;
  assert.ok(after.gold >= d.economy.gold.start + lo && after.gold <= d.economy.gold.start + hi);
  assert.equal(after.screen.type, 'reward');
  assert.equal(after.stats.fightsWon, 1);
  const lowLp = R.applyDuelResult(run, d, win(2500), NOW);
  assert.equal(lowLp.lp, 2500, 'LP does not refill between duels');
});

test('taking a reward adds 2 copies of the modded card', () => {
  const run = R.applyDuelResult(toFirstDuel(5), d, win(7000), NOW);
  assert.equal(run.screen.type, 'reward');
  const offer = run.screen.type === 'reward' ? run.screen.offers[1] : null;
  const next = R.takeReward(run, d, 1);
  assert.equal(next.deck.length, 27);
  assert.deepEqual(next.deck.slice(-2), [offer!.card, offer!.card]);
  assert.equal(next.picks, 1);
  assert.equal(next.screen.type, 'map');
});

test('losing a duel or leaving the app mid-duel loses the run', () => {
  const lost = R.applyDuelResult(toFirstDuel(6), d, { winner: 'bot', player_lp: 0 }, NOW);
  assert.deepEqual(lost.screen, { type: 'over', won: false });
  const surrender = R.applyDuelResult(toFirstDuel(6), d, { winner: 'surrender', player_lp: 5000 }, NOW);
  assert.deepEqual(surrender.screen, { type: 'over', won: false });
  const pending = R.markDuelStarted(toFirstDuel(6));
  const resolved = R.resolveAbandonedDuel(pending, NOW);
  assert.deepEqual(resolved.screen, { type: 'over', won: false });
  assert.equal(resolved.endedAt, NOW);
  const notPending = toFirstDuel(6);
  assert.equal(R.resolveAbandonedDuel(notPending, NOW), notPending);
});

test('a duel that failed to launch can be retried', () => {
  const pending = R.markDuelStarted(toFirstDuel(15));
  assert.ok(R.isLaunchFailure({ winner: 'surrender' }));
  assert.ok(!R.isLaunchFailure({ winner: 'surrender', reason: 'closed' }));
  const back = R.cancelDuelStart(pending);
  assert.equal(back.pendingDuel, false);
  assert.equal(back.screen.type, 'duel');
});

test('duel payload: variant codes per (base, mods), shared by copies, bot variants included', () => {
  let run = R.newRun(d, 7, NOW);
  run = { ...run, deck: [...run.deck, { base: ID.battleOx, mods: [{ id: 'power', lv: 1 }] }, { base: ID.battleOx, mods: [{ id: 'power', lv: 1 }] }, { base: ID.battleOx, mods: [{ id: 'armor', lv: 0 }] }] };
  // an elite enemy has modded cards
  run.map[0][0].kind = 'elite';
  run = R.enterNode(run, d, run.map[0][0].id);
  const p = R.buildDuelPayload(run, d, { slot: 1, language: 'en', playerName: 'P' });
  assert.equal(p.mode, 'journey');
  assert.equal(p.playerLp, 8000);
  assert.equal(p.playerLpCap, 16000);
  assert.equal(p.botLp, 3000);
  const codes = p.variants.map((v) => v.code);
  assert.equal(new Set(codes).size, codes.length);
  for (const v of p.variants) {
    assert.ok(v.code > R.VARIANT_BASE && v.code < 2 ** 31);
    assert.equal(v.mods.length, v.lines.length);
    assert.ok(v.lines.every((l) => l.charCodeAt(0) >= 0xe000 && l.charCodeAt(0) <= 0xe003));
  }
  const might = p.variants.find((v) => v.base === ID.battleOx && v.mods[0][0] === 'power')!;
  assert.deepEqual(might.mods, [['power', 500]]);
  assert.deepEqual(might.stats, { atk: 500, def: 0, level: 0 });
  const hide = p.variants.find((v) => v.base === ID.battleOx && v.mods[0][0] === 'armor')!;
  assert.deepEqual(hide.stats, { atk: 0, def: 300, level: 0 });
  assert.equal(p.mainIds.filter((id) => id === might.code).length, 2);
  assert.equal(p.mainIds.length + p.extraIds.length, run.deck.length);
  assert.equal(p.variants.filter((v) => v.base === ID.battleOx).length, 2);
  assert.ok(p.variants.some((v) => p.botDeckIds.main.includes(v.code)), 'elite has variants');
  assert.ok(!p.variants.some((v) => v.mods.length === 0));
  // unmodded cards keep their own code
  assert.ok(p.mainIds.includes(d.starter.main[0]));
});

test('extra deck cards go to extraIds', () => {
  let run = R.newRun(d, 8, NOW);
  const fusion = d.bundles.fusion[0];
  run = { ...run, deck: [...run.deck, { base: fusion.id, mods: [] }] };
  run = R.enterNode(run, d, run.map[0][0].id);
  const p = R.buildDuelPayload(run, d, { slot: 1, language: 'vi', playerName: 'P' });
  assert.deepEqual(p.extraIds, [fusion.id]);
  assert.ok(isExtraDeck(cardOf(d, fusion.id)));
});

function restOn(seed: number, lp = 15000): JourneyRun {
  let run = R.newRun(d, seed, NOW);
  run.map[0][0].next = ['2-0'];
  run.map[1][0].kind = 'rest';
  run = { ...run, at: '1-0', path: ['1-0'], lp };
  return R.enterNode(run, d, '2-0');
}

test('rest: heal 3000 (capped) or take one of 3 "add a mod" offers', () => {
  const atRest = restOn(9);
  assert.equal(R.restHeal(atRest, d).lp, 16000);
  assert.ok(atRest.screen.type === 'rest');
  const offers = atRest.screen.offers;
  assert.equal(offers.length, 3);
  const up = R.restAddMod(atRest, 1);
  assert.deepEqual(up.deck[offers[1].index], offers[1].result);
  assert.equal(up.deck[offers[1].index].mods.length, 1);
  assert.equal(up.stats.modsAdded, 1);
  assert.equal(up.screen.type, 'map');
});

test('shop: buy, add a mod once, remove once, heal; gold is checked', () => {
  const base = R.newRun(d, 10, NOW);
  let run: JourneyRun = {
    ...base,
    gold: 1000,
    lp: 5000,
    screen: {
      type: 'shop',
      nodeId: '3-0',
      removeUsed: false,
      cards: [{ card: { base: ID.battleOx, mods: [{ id: 'power', lv: 0 }] }, tier: 'C', price: 50, sold: false }],
      modUsed: false,
      modOffers: [
        { index: 5, key: variantKey(base.deck[5]), mod: { id: 'armor', lv: 2 }, result: { base: base.deck[5].base, mods: [{ id: 'armor', lv: 2 }] }, tier: 'B' },
      ],
    },
  };
  run = R.shopBuyCard(run, d, 0);
  assert.equal(run.gold, 950);
  assert.equal(run.deck.length, 27);
  assert.throws(() => R.shopBuyCard(run, d, 0), /sold/);
  run = R.shopHeal(run, d);
  assert.equal(run.lp, 7000);
  assert.equal(run.gold, 890);
  // removing card 0 shifts the deck: the offer still finds a copy of its card
  const target = run.deck[5];
  assert.notEqual(variantKey(run.deck[6]), variantKey(target));
  run = R.shopRemoveCard(run, d, 0);
  assert.equal(run.deck.length, 26);
  assert.equal(run.gold, 890 - 75);
  assert.throws(() => R.shopRemoveCard(run, d, 0), /already/);
  run = R.shopAddMod(run, d, 0);
  assert.equal(run.gold, 815 - d.economy.shop.add_mod_price.B);
  assert.deepEqual(run.deck[4], { base: target.base, mods: [{ id: 'armor', lv: 2 }] });
  assert.throws(() => R.shopAddMod(run, d, 0), /already/);
  const poor = { ...run, gold: 10 };
  assert.throws(() => R.shopHeal(poor, d), /gold/);
  assert.equal(R.leaveNode(run).screen.type, 'map');
});

test('fusion shop bundle adds materials, monster and spell', () => {
  const base = R.newRun(d, 11, NOW);
  const b = d.bundles.fusion[0];
  const run: JourneyRun = { ...base, gold: 500, screen: { type: 'fusion_shop', nodeId: '4-0', bundles: [{ kind: 'fusion', id: b.id, price: 150, sold: false }] } };
  const after = R.buyBundle(run, d, 0);
  assert.equal(after.gold, 350);
  assert.equal(after.deck.length, 25 + b.materials.length + 1 + b.spells.length);
});

function atEvent(seed: number, eventId: string, extra: Partial<JourneyRun> = {}): JourneyRun {
  return { ...R.newRun(d, seed, NOW), ...extra, screen: { type: 'event', nodeId: '2-0', eventId, choice: null, pick: null, outcome: null } };
}

test('events: duplicate, remove for gold, heal, coin, blood pact reward, add a mod', () => {
  let run = R.eventChoose(atEvent(12, 'mirror_shrine'), d, 0);
  run = R.eventPick(run, d, [3]);
  assert.equal(run.deck.length, 26);
  assert.deepEqual(run.deck[25], run.deck[3]);
  assert.equal(R.leaveNode(run).screen.type, 'map');

  run = R.eventChoose(atEvent(12, 'wandering_merchant'), d, 0);
  assert.throws(() => R.leaveNode(run), /waiting/);
  run = R.eventPick(run, d, [0]);
  assert.equal(run.deck.length, 24);
  assert.equal(run.gold, d.economy.gold.start + 60);

  run = R.eventChoose(atEvent(12, 'healing_spring', { lp: 5000 }), d, 0);
  assert.equal(run.lp, 7000);

  run = R.eventChoose(atEvent(12, 'gamblers_table'), d, 0);
  assert.ok(run.screen.type === 'event' && run.screen.outcome?.coin);
  assert.ok(run.gold === 0 || run.gold === 120);
  assert.throws(() => R.eventChoose(atEvent(12, 'gamblers_table', { gold: 10 }), d, 0), /not available/);

  run = R.eventChoose(atEvent(12, 'blood_pact'), d, 0);
  assert.equal(run.lp, 6500);
  assert.equal(run.screen.type, 'reward');
  assert.throws(() => R.eventChoose(atEvent(12, 'blood_pact', { lp: 1500 }), d, 0), /not available/);

  run = R.eventChoose(atEvent(12, 'duelists_spirit'), d, 0);
  assert.equal(run.lp, 7200);
  assert.ok(run.screen.type === 'event' && run.screen.pick?.action === 'add_mod');
  const offer = run.screen.pick.offers![2];
  assert.throws(() => R.eventPick(run, d, [0]), /eventAddMod/);
  run = R.eventAddMod(run, 2);
  assert.deepEqual(run.deck[offer.index], offer.result);
  assert.ok(run.screen.type === 'event' && run.screen.outcome?.modded.length === 1);

  run = R.eventChoose(atEvent(12, 'healing_spring'), d, 1);
  assert.equal(run.deck.filter((c) => c.mods.length).length, 1);
  assert.equal(run.stats.modsAdded, 1);

  run = R.eventChoose(atEvent(12, 'devils_bargain'), d, 0);
  assert.equal(run.gold, d.economy.gold.start + 200);
  assert.equal(run.deck.length, 27);
  assert.ok(run.deck.slice(25).every((c) => c.mods.length === 1 && d.mods.get(c.mods[0].id)!.kind === 'debuff'));

  run = R.eventChoose(atEvent(12, 'forgotten_grave'), d, 0);
  assert.equal(run.deck.length, 27);

  run = R.eventChoose(atEvent(12, 'trial_of_purity'), d, 0);
  assert.throws(() => R.eventPick(run, d, [0, 0]), /different/);
  run = R.eventPick(run, d, [0, 1]);
  assert.equal(run.deck.length, 23);
});

test('records are counted once per run; giving up a run is a loss', () => {
  let prof = R.emptyJourneyProfile();
  const run = R.newRun(d, 13, NOW);
  prof = R.commitRun(prof, run, NOW);
  assert.equal(prof.records.runs, 0);
  const lost = R.applyDuelResult(R.enterNode(run, d, run.map[0][0].id), d, { winner: 'bot', player_lp: 0 }, NOW);
  prof = R.commitRun(prof, lost, NOW);
  prof = R.commitRun(prof, lost, NOW);
  assert.deepEqual([prof.records.runs, prof.records.losses, prof.records.bestFloor], [1, 1, 1]);
  prof = R.commitRun(prof, null, NOW);
  assert.equal(prof.run, null);
  assert.equal(prof.records.runs, 1);
  prof = R.commitRun(prof, R.newRun(d, 14, NOW), NOW);
  prof = R.commitRun(prof, null, NOW);
  assert.deepEqual([prof.records.runs, prof.records.losses], [2, 2]);
});

/** Plays a whole run with a simple policy, winning every duel. */
function playThrough(seed: number): { run: JourneyRun; duels: number } {
  let run = R.newRun(d, seed, NOW);
  let duels = 0;
  for (let guard = 0; guard < 200 && run.screen.type !== 'over'; guard++) {
    const s = run.screen;
    switch (s.type) {
      case 'map': {
        const nodes = R.availableNodes(run);
        run = R.enterNode(run, d, nodes[guard % nodes.length].id);
        break;
      }
      case 'duel': {
        const p = R.buildDuelPayload(run, d, { slot: 1, language: 'vi', playerName: 'P' });
        assert.ok(p.mainIds.length > 0);
        duels++;
        run = R.applyDuelResult(R.markDuelStarted(run), d, win(Math.max(1, run.lp - 1500)), NOW);
        break;
      }
      case 'reward':
        run = R.takeReward(run, d, guard % s.offers.length);
        break;
      case 'rest':
        run = guard % 2 || !s.offers.length ? R.restHeal(run, d) : R.restAddMod(run, guard % s.offers.length);
        break;
      case 'shop': {
        const i = s.cards.findIndex((o) => !o.sold && o.price <= run.gold);
        if (i >= 0) run = R.shopBuyCard(run, d, i);
        const sc = run.screen;
        if (sc.type === 'shop' && sc.modOffers.length && R.modOfferPrice(d, sc.modOffers[0]) <= run.gold) run = R.shopAddMod(run, d, 0);
        run = R.leaveNode(run);
        break;
      }
      case 'fusion_shop':
        if (s.bundles[0].price <= run.gold) run = R.buyBundle(run, d, 0);
        run = R.leaveNode(run);
        break;
      case 'event': {
        const ev = d.events.find((e) => e.id === s.eventId)!;
        if (s.choice === null) {
          const c = ev.choices.findIndex((ch) => !R.eventChoiceBlocked(run, d, ch.effect));
          run = R.eventChoose(run, d, c);
        } else if (s.pick?.action === 'add_mod') {
          run = R.eventAddMod(run, guard % s.pick.offers!.length);
        } else if (s.pick) {
          run = R.eventPick(run, d, Array.from({ length: s.pick.count }, (_, k) => k));
        } else run = R.leaveNode(run);
        break;
      }
    }
  }
  return { run, duels };
}

test('whole runs can be played to the end on many maps', () => {
  for (const seed of SEEDS) {
    const { run, duels } = playThrough(seed);
    assert.deepEqual(run.screen, { type: 'over', won: true }, `seed ${seed}`);
    assert.equal(R.currentFloor(run), d.economy.map.floors.length);
    assert.equal(run.path.length, d.economy.map.floors.length);
    assert.ok(duels >= 10 && duels <= d.economy.map.floors.length, `seed ${seed}: ${duels} duels`);
    assert.equal(run.stats.bossesWon, 1);
    assert.ok(run.lp >= 1 && run.lp <= 16000);
    // saved runs survive JSON round trips
    assert.deepEqual(JSON.parse(JSON.stringify(run)), run);
    // every variant key fits one code
    assert.ok(new Set(run.deck.map(variantKey)).size <= run.deck.length);
  }
});

test('a run is reproducible from its seed and the same choices', () => {
  assert.deepEqual(playThrough(77).run, playThrough(77).run);
});

test('botDifficulty scales from early fights up to 10 on the final boss', () => {
  let run = R.newRun(d, 42, NOW);
  run = R.enterNode(run, d, '1-0');
  const firstPayload = R.buildDuelPayload(run, d, { slot: 0, language: 'en', playerName: 'Tester' });
  assert.equal(firstPayload.botDifficulty, 4);

  while (run.screen.type !== 'over') {
    if (run.screen.type === 'map') {
      const next = R.availableNodes(run);
      run = R.enterNode(run, d, next[0].id);
      if (run.screen.type === 'duel' && run.screen.enemy.kind === 'boss') {
        const bossPayload = R.buildDuelPayload(run, d, { slot: 0, language: 'en', playerName: 'Tester' });
        assert.equal(bossPayload.botDifficulty, 10);
        break;
      }
    } else if (run.screen.type === 'duel') {
      run = R.applyDuelResult(R.markDuelStarted(run), d, win(run.lp), NOW);
    } else if (run.screen.type === 'reward') {
      run = R.skipReward(run);
    } else if (run.screen.type === 'rest') {
      run = R.restHeal(run, d);
    } else if (run.screen.type === 'shop' || run.screen.type === 'fusion_shop') {
      run = R.leaveNode(run);
    } else if (run.screen.type === 'event') {
      const ev = d.events.find((e) => e.id === run.screen.eventId)!;
      if (run.screen.choice === null) {
        const idx = ev.choices.findIndex((ch) => Object.keys(ch.effect).length === 0);
        run = R.eventChoose(run, d, idx >= 0 ? idx : 0);
      } else {
        run = R.leaveNode(run);
      }
    }
  }
});

test('a duel that finished while the lobby was killed keeps its result', () => {
  const pending = R.markDuelStarted(toFirstDuel(4), 'duel-1');
  assert.equal(pending.pendingDuelId, 'duel-1');
  const won = R.resolvePendingDuel(pending, d, { ...win(5000), reason: 'completed' }, NOW);
  assert.equal(won.screen.type, 'reward');
  assert.equal(won.pendingDuel, false);
  assert.equal(won.lp, 5000);
  for (const result of [null, { winner: 'surrender' as const, player_lp: 0 }]) {
    assert.deepEqual(R.resolvePendingDuel(pending, d, result, NOW).screen, { type: 'over', won: false });
  }
  const notPending = toFirstDuel(4);
  assert.equal(R.resolvePendingDuel(notPending, d, win(5000), NOW), notPending);
});

test('shop: removing the last copy of a card drops its "add a mod" offers', () => {
  const base = R.newRun(d, 11, NOW);
  const offers = modOffers(d, base.deck, 3, d.economy.mod_offers.tier_rates, makeRng(3));
  const gone = base.deck.findIndex((c) => variantKey(c) === offers[0].key);
  const deck = base.deck.filter((c, i) => variantKey(c) !== offers[0].key || i === gone);
  const run: JourneyRun = { ...base, gold: 500, deck, screen: { type: 'shop', nodeId: '3-0', cards: [], modOffers: offers, modUsed: false, removeUsed: false } };
  const after = R.shopRemoveCard(run, d, deck.findIndex((c) => variantKey(c) === offers[0].key));
  assert.equal(after.screen.type, 'shop');
  const left = after.screen.type === 'shop' ? after.screen.modOffers : [];
  assert.ok(left.every((o) => o.key !== offers[0].key));
  for (let i = 0; i < left.length; i++) assert.doesNotThrow(() => R.shopAddMod(after, d, i));
});
