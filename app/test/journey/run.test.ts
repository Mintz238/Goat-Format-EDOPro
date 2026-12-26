import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadData, SEEDS, ID, draftedRun, plainRun } from './helper.ts';
import * as R from '../../src/journey/run.ts';
import { buffedLp } from '../../src/journey/enemies.ts';
import { cardOf, isExtraDeck, modOffers, variantKey } from '../../src/journey/cards.ts';
import { makeRng } from '../../src/journey/rng.ts';
import { fitFor } from '../../src/journey/enemies.ts';
import type { JourneyRun } from '../../src/journey/types.ts';

const d = loadData();
const NOW = '2026-12-11T00:00:00.000Z';
const win = (lp: number) => ({ winner: 'player' as const, player_lp: lp, turns: 5, damage_dealt: 3000, damage_taken: 1000 });

/** A run past the starting buff choice, without taking a buff. */
const start = (seed: number): JourneyRun => ({ ...plainRun(seed, NOW), screen: { type: 'map' } });

test('a new run: empty deck, 6 starting packs of 5 cards (the last one modded), combo gifts, then the starting buff', () => {
  assert.equal(R.loadRun({ ...draftedRun(1, NOW), version: 1 } as unknown as JourneyRun), null, 'old saved runs are dropped');
  const spec = d.economy.start_packs;
  for (const seed of SEEDS.slice(0, 40)) {
    let r = R.newRun(d, seed, NOW);
    assert.equal(r.deck.length, 0);
    assert.deepEqual(R.availableNodes(r), []);
    for (let round = 1; round <= spec.rounds; round++) {
      const s = r.screen;
      assert.ok(s.type === 'start_pack' && s.round === round && s.opened === null);
      assert.equal(new Set(s.offers).size, spec.choices, 'different packs');
      assert.throws(() => R.packNext(r, d), 'a pack must be opened first');
      const pick = round % spec.choices;
      const pack = d.packs.find((p) => p.id === s.offers[pick])!;
      const before = r.deck.length;
      r = R.packOpen(r, d, pick);
      assert.throws(() => R.packOpen(r, d, 0), 'one pack per round');
      const opened = (r.screen as { opened: { base: number; mods: unknown[] }[] }).opened;
      assert.equal(opened.length, spec.cards);
      assert.equal(new Set(opened.map((c) => c.base)).size, spec.cards, 'different cards');
      // from round 2 the last card is a link card, from any pack, family or formula
      const own = round > 1 ? opened.slice(0, -1) : opened;
      assert.ok(own.every((c) => pack.cards.includes(c.base)), 'cards of that pack');
      if (round > 1) assert.ok([...d.traits, ...d.packs, ...d.synergy.formulas].some((t) => t.cards.includes(opened.at(-1)!.base)), 'a link card');
      assert.ok(opened.every((c) => (round === spec.mod_round ? c.mods.length === 1 : c.mods.length === 0)), `mods in round ${round}`);
      assert.equal(r.deck.length, before + spec.cards);
      r = R.packNext(r, d);
    }
    assert.equal(r.deck.length, spec.rounds * spec.cards, 'the drafted deck');
    while (r.screen.type === 'start_gift') r = R.giftPick(r, d, 0);
    assert.equal(r.screen.type, 'start_env');
    assert.ok(r.deck.length >= spec.rounds * spec.cards);
    assert.equal(r.stats.cardsAdded, 0);
  }
  const run = plainRun(1, NOW);
  assert.equal(run.lp, d.economy.player_lp_start);
  assert.equal(run.maxLp, d.economy.player_lp_start);
  assert.equal(run.gold, d.economy.gold.start);
  assert.equal(run.screen.type, 'start_env');
  assert.deepEqual(R.availableNodes(run), []);
  assert.deepEqual(R.availableNodes(R.startPick(run, 0)), run.map[0]);
});

test('actions never change the run they are given', () => {
  const run = start(2);
  const copy = JSON.stringify(run);
  R.enterNode(run, d, run.map[0][0].id);
  assert.equal(JSON.stringify(run), copy);
});

test('cannot jump to a node that is not linked', () => {
  const run = start(3);
  assert.throws(() => R.enterNode(run, d, run.map[2][0].id));
});

function toFirstDuel(seed: number): JourneyRun {
  const run = start(seed);
  return R.enterNode(run, d, run.map[0][0].id); // floor 1 is all fights
}

test('winning a fight: LP carried over (capped), gold earned, reward screen', () => {
  const run = R.markDuelStarted(toFirstDuel(4));
  assert.equal(run.pendingDuel, true);
  const after = R.applyDuelResult(run, d, win(20000), NOW);
  assert.equal(after.pendingDuel, false);
  assert.equal(after.lp, d.economy.player_lp_start, 'capped at the max LP of the run');
  const [lo, hi] = d.economy.gold.fight;
  assert.ok(after.gold >= d.economy.gold.start + lo && after.gold <= d.economy.gold.start + hi);
  assert.equal(after.screen.type, 'reward');
  assert.equal(after.stats.fightsWon, 1);
  const lowLp = R.applyDuelResult(run, d, win(2500), NOW);
  assert.equal(lowLp.lp, 2500, 'LP does not refill between duels');
});

test('taking a reward adds the copies of the modded card', () => {
  const run = R.applyDuelResult(toFirstDuel(5), d, win(3000), NOW);
  assert.equal(run.screen.type, 'reward');
  const offer = run.screen.type === 'reward' ? run.screen.offers[1] : null;
  const next = R.takeReward(run, d, 1);
  const copies = R.pickCopies(run, d, offer!.card, 'fight');
  assert.equal(next.deck.length, 25 + copies);
  assert.deepEqual(next.deck.slice(25), Array(copies).fill(offer!.card));
  assert.equal(next.picks, 1);
  assert.equal(next.screen.type, 'map');
});

test('losing a duel or leaving the app mid-duel loses the run', () => {
  const lost = R.applyDuelResult(toFirstDuel(6), d, { winner: 'bot', player_lp: 0 }, NOW);
  assert.deepEqual(lost.screen, { type: 'over', won: false });
  const surrender = R.applyDuelResult(toFirstDuel(6), d, { winner: 'surrender', player_lp: 5000 }, NOW);
  assert.deepEqual(surrender.screen, { type: 'over', won: false });
  // the first duel that is cut off is given back as it was, the second one is lost
  const before = toFirstDuel(6);
  const back = R.resolveAbandonedDuel(R.markDuelStarted(before), NOW);
  assert.deepEqual(back.screen, before.screen);
  assert.deepEqual([back.pendingDuel, back.lp, back.gold, back.endedAt], [false, before.lp, before.gold, before.endedAt]);
  assert.ok(back.rescuedAt);
  const resolved = R.resolveAbandonedDuel(R.markDuelStarted(back), NOW);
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
  let run = start(7);
  run = { ...run, deck: [...run.deck, { base: ID.battleOx, mods: [{ id: 'power', lv: 1 }] }, { base: ID.battleOx, mods: [{ id: 'power', lv: 1 }] }, { base: ID.battleOx, mods: [{ id: 'frail', lv: 0 }] }] };
  // an elite enemy has modded cards
  run.map[0][0].kind = 'elite';
  delete run.map[0][0].foe;
  run = R.enterNode(run, d, run.map[0][0].id);
  const p = R.buildDuelPayload(run, d, { slot: 1, language: 'en', playerName: 'P' });
  assert.equal(p.mode, 'journey');
  assert.equal(p.playerLp, d.economy.player_lp_start);
  assert.equal(p.playerLpCap, d.economy.player_lp_start);
  assert.ok(run.screen.type === 'duel');
  const foe = d.enemies.enemies.find((e) => e.id === (run.screen.type === 'duel' ? run.screen.enemy.enemyId : ''))!;
  assert.equal(p.botLp, Math.round(buffedLp(d, 'elite', 1, run.screen.enemy.env) * (foe.lp_factor ?? 1)));
  const codes = p.variants.map((v) => v.code);
  assert.equal(new Set(codes).size, codes.length);
  for (const v of p.variants) {
    assert.ok(v.code > R.VARIANT_BASE && v.code < 2 ** 31);
    assert.equal(v.mods.length, v.lines.length);
    assert.ok(v.lines.every((l) => l.charCodeAt(0) >= 0xe000 && l.charCodeAt(0) <= 0xe007));
  }
  const might = p.variants.find((v) => v.base === ID.battleOx && v.mods[0][0] === 'power')!;
  const power = d.mods.get('power')!.levels[1].v;
  assert.deepEqual(might.mods, [['power', power]]);
  assert.deepEqual(might.stats, { atk: power, def: 0, level: 0 });
  const frail = p.variants.find((v) => v.base === ID.battleOx && v.mods[0][0] === 'frail')!;
  assert.deepEqual(frail.stats, { atk: 0, def: -300, level: 0 });
  assert.equal(p.mainIds.filter((id) => id === might.code).length, 2);
  // the Extra Deck also holds the virtual Fusion pool: every Fusion of the game
  assert.equal(p.mainIds.length + p.extraIds.length, run.deck.length + d.bundles.fusion.length);
  assert.equal(p.variants.filter((v) => v.base === ID.battleOx).length, 2);
  assert.ok(p.variants.some((v) => p.botDeckIds.main.includes(v.code)), 'elite has variants');
  assert.ok(!p.variants.some((v) => v.mods.length === 0));
  // unmodded cards keep their own code
  assert.ok(p.mainIds.includes(d.starter.main[0]));
});

test('extra deck cards go to extraIds, next to the virtual Fusion pool', () => {
  let run = start(8);
  const fusion = d.bundles.fusion[0];
  run = { ...run, deck: [...run.deck, { base: fusion.id, mods: [{ id: 'power', lv: 0 }] }] };
  run = R.enterNode(run, d, run.map[0][0].id);
  const p = R.buildDuelPayload(run, d, { slot: 1, language: 'vi', playerName: 'P' });
  assert.ok(isExtraDeck(cardOf(d, fusion.id)));
  // the owned (modded) copy and the pool's plain one; every other Fusion once
  const owned = p.variants.find((v) => v.base === fusion.id)!;
  assert.ok(p.extraIds.includes(owned.code));
  assert.ok(p.extraIds.includes(fusion.id));
  assert.equal(p.extraIds.length, d.bundles.fusion.length + 1);
  for (const f of d.bundles.fusion) assert.ok(p.extraIds.includes(f.id), String(f.id));
  // the FUSIONPOOL system rule keeps one copy of each in the Extra Deck, without limit
  assert.deepEqual(p.systemRules.map((r) => r.env), ['FUSIONPOOL', 'MAXLP']);
  assert.equal(p.systemRules[1].value, run.maxLp);
  const sys = p.systemRules[0];
  assert.equal(sys.env, 'FUSIONPOOL');
  assert.deepEqual([...sys.data].sort(), d.bundles.fusion.map((f) => f.id).sort());
  const codes = [...p.playerRules, ...p.botRules, ...p.systemRules].map((r) => r.code);
  assert.equal(new Set(codes).size, codes.length, 'rule card codes are unique');
  // a deck without Fusions still gets the whole pool
  const bare = R.buildDuelPayload(R.enterNode(start(8), d, start(8).map[0][0].id), d, { slot: 1, language: 'vi', playerName: 'P' });
  assert.deepEqual([...bare.extraIds].sort(), d.bundles.fusion.map((f) => f.id).sort());
});

function restOn(seed: number, lp = 9000): JourneyRun {
  let run = { ...start(seed), maxLp: 10000 };
  run.map[0][0].next = ['2-0'];
  run.map[1][0].kind = 'rest';
  run = { ...run, at: '1-0', path: ['1-0'], lp };
  return R.enterNode(run, d, '2-0');
}

test('rest: heal 50% of max LP (capped) or take one of 3 "add a mod" offers', () => {
  const atRest = restOn(9);
  assert.equal(R.restHeal(atRest, d).lp, 10000);
  assert.equal(R.restHeal(restOn(9, 1000), d).lp, 1000 + 100 * d.economy.rest.heal_pct);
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
  const base = start(10);
  let run: JourneyRun = {
    ...base,
    gold: 1000,
    lp: 5000,
    maxLp: 8000,
    screen: {
      type: 'shop',
      nodeId: '3-0',
      removeUsed: false,
      envOffer: null,
      lpUsed: false,
      cards: [{ card: { base: ID.battleOx, mods: [{ id: 'power', lv: 0 }] }, tier: 'C', price: 50, sold: false }],
      modUsed: false,
      modOffers: [
        { index: 5, key: variantKey(base.deck[5]), mod: { id: 'devour', lv: 1 }, result: { base: base.deck[5].base, mods: [{ id: 'devour', lv: 1 }] }, tier: 'B' },
      ],
    },
  };
  const bought = R.pickCopies(run, d, { base: ID.battleOx, mods: [] }, 'shop');
  run = R.shopBuyCard(run, d, 0);
  assert.equal(run.gold, 950);
  assert.equal(run.deck.length, 25 + bought);
  assert.throws(() => R.shopBuyCard(run, d, 0), /sold/);
  run = R.shopHeal(run, d);
  assert.equal(run.lp, 7000);
  assert.equal(run.gold, 890);
  // removing card 0 shifts the deck: the offer still finds a copy of its card
  const target = run.deck[5];
  assert.notEqual(variantKey(run.deck[6]), variantKey(target));
  run = R.shopRemoveCard(run, d, 0);
  assert.equal(run.deck.length, 24 + bought);
  assert.equal(run.gold, 890 - 75);
  assert.throws(() => R.shopRemoveCard(run, d, 0), /already/);
  run = R.shopAddMod(run, d, 0);
  assert.equal(run.gold, 815 - d.economy.shop.add_mod_price.B);
  assert.deepEqual(run.deck[4], { base: target.base, mods: [{ id: 'devour', lv: 1 }] });
  assert.throws(() => R.shopAddMod(run, d, 0), /already/);
  const poor = { ...run, gold: 10 };
  assert.throws(() => R.shopHeal(poor, d), /gold/);
  assert.equal(R.leaveNode(run).screen.type, 'map');
});

test('fusion shop bundle adds materials, monster and spell', () => {
  const base = start(11);
  const b = d.bundles.fusion[0];
  const run: JourneyRun = { ...base, gold: 500, screen: { type: 'fusion_shop', nodeId: '4-0', bundles: [{ kind: 'fusion', id: b.id, price: 150, sold: false }] } };
  const after = R.buyBundle(run, d, 0);
  assert.equal(after.gold, 350);
  assert.equal(after.deck.length, 25 + b.materials.length + 1 + b.spells.length);
});

function atEvent(seed: number, eventId: string, extra: Partial<JourneyRun> = {}): JourneyRun {
  return { ...start(seed), lp: 8000, maxLp: 8000, ...extra, screen: { type: 'event', nodeId: '2-0', eventId, choice: null, pick: null, outcome: null } };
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
  assert.ok(run.gold === d.economy.gold.start - 50 || run.gold === d.economy.gold.start + 70);
  assert.throws(() => R.eventChoose(atEvent(12, 'gamblers_table', { gold: 10 }), d, 0), /not available/);

  run = R.eventChoose(atEvent(12, 'blood_pact'), d, 0);
  assert.equal(run.lp, 6800);
  assert.equal(run.screen.type, 'reward');
  assert.throws(() => R.eventChoose(atEvent(12, 'blood_pact', { lp: 1200 }), d, 0), /not available/);

  run = R.eventChoose(atEvent(12, 'duelists_spirit'), d, 0);
  assert.equal(run.lp, 7360);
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

test('events data: every event has a way out, chance branches need no choice, ids and texts are unique', () => {
  const effectKeys = new Set<string>();
  const instant = (e: Record<string, unknown>) => !['duplicate_card', 'remove_card', 'transform_card', 'cleanse_card', 'add_mod_choose', 'reward_tier', 'env_choose', 'chance'].some((k) => k in e);
  assert.equal(new Set(d.events.map((e) => e.id)).size, d.events.length);
  assert.ok(d.events.length >= 40, `${d.events.length} events`);
  for (const ev of d.events) {
    assert.ok(ev.choices.length >= 2, ev.id);
    // a run with no gold, almost no LP, no sigils and a tiny deck can still leave
    const base = start(1);
    const bad = { base: base.deck[0].base, mods: [{ id: d.modifiers.modifiers.find((m) => m.kind === 'debuff' && m.group === 'monster')!.id, lv: 0 }] };
    const poor = { ...base, gold: 0, lp: 1, maxLp: 4000, env: [{ id: 'B01', tier: 0 }, { id: 'H01', tier: 0 }], deck: [bad, ...base.deck.slice(1, 2)] };
    assert.ok(
      ev.choices.some((c) => !R.eventChoiceBlocked(poor, d, c.effect)),
      `${ev.id}: no choice for a run with nothing`,
    );
    for (const c of ev.choices) {
      assert.ok(c.vi && c.en, ev.id);
      for (const k of Object.keys(c.effect)) effectKeys.add(k);
      const ch = (c.effect as { chance?: { pct: number; win: Record<string, unknown>; lose: Record<string, unknown> } }).chance;
      if (ch) {
        assert.ok(ch.pct > 0 && ch.pct < 100, ev.id);
        assert.ok(instant(ch.win) && instant(ch.lose), `${ev.id}: a gamble cannot ask for a choice`);
      }
      const eff = c.effect as { env_choose?: number; reward_tier?: string; max_lp?: number };
      assert.ok(!(eff.env_choose !== undefined && eff.reward_tier), `${ev.id}: two "choose one" screens`);
    }
  }
});

test('events: gold, max LP, sigils, gambles and the new card choices', () => {
  const sig = (id: string, tier: number) => ({ id, tier });
  // paying gold
  let run = R.eventChoose(atEvent(20, 'black_market', { gold: 500 }), d, 0);
  assert.equal(run.gold, 380);
  assert.equal(run.deck.filter((c) => c.mods.length).length, 2);
  assert.throws(() => R.eventChoose(atEvent(20, 'black_market', { gold: 50 }), d, 0), /not available/);
  // a mod of a named tier
  run = R.eventChoose(atEvent(20, 'master_smith', { gold: 500 }), d, 0);
  assert.ok(run.screen.type === 'event' && run.screen.pick?.action === 'add_mod');
  assert.ok(run.screen.pick.offers!.every((o) => o.tier === 'S'), 'tier S offers');
  // max LP up and down, never below the floor
  run = R.eventChoose(atEvent(20, 'life_fountain'), d, 0);
  assert.deepEqual([run.maxLp, run.lp], [8500, 8500]);
  assert.ok(run.screen.type === 'event' && run.screen.outcome?.maxLpDelta === 500);
  run = R.eventChoose(atEvent(20, 'blood_sigil', { lp: 8000 }), d, 0);
  assert.equal(run.maxLp, 7500);
  assert.equal(run.screen.type, 'env_pick');
  assert.ok(run.screen.type === 'env_pick' && run.screen.source === 'event' && run.screen.offers.every((o) => o.tier >= 1));
  assert.equal(R.pickEnv(run, 0).env.length, 1);
  assert.throws(() => R.eventChoose(atEvent(20, 'blood_sigil', { maxLp: 1200, lp: 1200 }), d, 0), /not available/);
  // sigils: random gift, curse, upgrade, loss, cleanse
  run = R.eventChoose(atEvent(21, 'fortune_shrine'), d, 0);
  assert.equal(run.env.length, 1);
  assert.ok(!d.envDefs.get(run.env[0].id)!.narrow && d.envDefs.get(run.env[0].id)!.kind === 'pool');
  run = R.eventChoose(atEvent(21, 'fortune_shrine'), d, 1);
  assert.ok(run.env.length === 1 && d.envDefs.get(run.env[0].id)!.kind === 'harm');
  run = R.eventChoose(atEvent(21, 'rusty_chains', { env: [sig('B01', 1)] }), d, 1);
  assert.equal(run.env[0].tier, 2);
  assert.throws(() => R.eventChoose(atEvent(21, 'rusty_chains', { env: [sig('B01', 3)] }), d, 1), /not available/);
  run = R.eventChoose(atEvent(21, 'sigil_thief', { env: [sig('B01', 1), sig('B02', 0)] }), d, 2);
  assert.equal(run.env.length, 1);
  assert.equal(run.gold, d.economy.gold.start + 110);
  run = R.eventChoose(atEvent(21, 'purifying_light', { env: [sig('B01', 1), sig('H01', 0)] }), d, 0);
  assert.deepEqual(run.env.map((e) => e.id), ['B01']);
  assert.throws(() => R.eventChoose(atEvent(21, 'purifying_light', { env: [sig('B01', 1)] }), d, 0), /not available/);
  // a gamble gives one of its two results
  const wins = new Set<string>();
  for (let seed = 1; seed <= 30; seed++) {
    const r = R.eventChoose(atEvent(seed, 'dice_demon'), d, 0);
    const o = r.screen.type === 'event' ? r.screen.outcome! : null;
    assert.ok(o && (o.chance === 'win' ? r.gold === d.economy.gold.start + 150 : r.lp === 8000 - 1600));
    wins.add(o.chance!);
  }
  assert.equal(wins.size, 2, 'both results happen');
  // free bundle, random losses, debuffs
  run = R.eventChoose(atEvent(22, 'fusion_alchemist'), d, 1);
  assert.ok(run.deck.length > 26 && run.deck.slice(25).some((c) => c.mods.length === 1));
  run = R.eventChoose(atEvent(22, 'soul_forge'), d, 1);
  assert.equal(run.deck.length, 24);
  assert.ok(run.screen.type === 'event' && run.screen.pick?.offers!.every((o) => o.tier === 'A'));
  run = R.eventChoose(atEvent(22, 'plague_village'), d, 0);
  assert.equal(run.deck.filter((c) => c.mods.length).length, 1);
  assert.ok(run.deck.every((c) => c.mods.every((m) => d.mods.get(m.id)!.kind === 'debuff')));
  // transform: same size, the chosen card is replaced by a modded one
  run = R.eventChoose(atEvent(23, 'chaos_vortex'), d, 0);
  assert.ok(run.screen.type === 'event' && run.screen.pick?.action === 'transform');
  run = R.eventPick(run, d, [4]);
  assert.equal(run.deck.length, 25);
  assert.ok(run.deck[4].mods.length >= 1);
  // cleanse: only debuffed cards, all debuffs go
  const cursed = { ...start(24) };
  cursed.deck = cursed.deck.map((c, i) => (i === 2 ? { base: c.base, mods: [{ id: d.modifiers.modifiers.find((m) => m.kind === 'debuff' && m.group === 'monster')!.id, lv: 0 }] } : c));
  assert.ok(R.eventFits(atEvent(24, 'old_exorcist', { deck: cursed.deck }), d, d.events.find((e) => e.id === 'old_exorcist')!, 5));
  assert.ok(!R.eventFits(atEvent(24, 'old_exorcist'), d, d.events.find((e) => e.id === 'old_exorcist')!, 5), 'needs a debuffed card');
  run = R.eventChoose(atEvent(24, 'old_exorcist', { deck: cursed.deck }), d, 0);
  assert.ok(run.screen.type === 'event' && run.screen.pick?.action === 'cleanse' && run.screen.pick.count === 1);
  assert.throws(() => R.eventPick(run, d, [0]), /no debuff/);
  run = R.eventPick(run, d, [2]);
  assert.deepEqual(run.deck[2].mods, []);
});

test('every choice of every event can be played to the end', () => {
  const base = start(40);
  const bad = { base: base.deck[0].base, mods: [{ id: d.modifiers.modifiers.find((m) => m.kind === 'debuff' && m.group === 'monster')!.id, lv: 0 }] };
  const rich = { ...base, gold: 1000, lp: 3000, maxLp: 8000, deck: [bad, ...base.deck.slice(1)], env: [{ id: 'B01', tier: 1 }, { id: 'B02', tier: 0 }, { id: 'H01', tier: 0 }] };
  for (const ev of d.events) {
    ev.choices.forEach((c, i) => {
      const where = `${ev.id}#${i}`;
      let run = R.eventChoose(atEvent(41 + i, ev.id, rich), d, i);
      for (let guard = 0; guard < 4 && run.screen.type === 'event' && run.screen.pick; guard++) {
        run = run.screen.pick!.action === 'add_mod' ? R.eventAddMod(run, 0) : R.eventPick(run, d, eventCards(run, run.screen.pick!));
      }
      if (run.screen.type === 'reward') run = R.takeReward(run, d, 0);
      else if (run.screen.type === 'env_pick') run = R.pickEnv(run, 0);
      else run = R.leaveNode(run);
      assert.equal(run.screen.type, 'map', where);
      assert.ok(run.lp >= 1 && run.lp <= run.maxLp, `${where}: LP ${run.lp}/${run.maxLp}`);
      assert.ok(run.gold >= 0 && run.maxLp >= 1000, where);
      assert.ok(run.deck.filter((x) => d.cards.get(x.base)).length === run.deck.length, where);
      assert.deepEqual(JSON.parse(JSON.stringify(run)), run, where);
    });
  }
});

test('events only appear when they fit the run', () => {
  const byId = (id: string) => d.events.find((e) => e.id === id)!;
  const run = start(30);
  assert.ok(!R.eventFits(run, d, byId('purifying_light'), 10), 'needs a curse');
  assert.ok(!R.eventFits(run, d, byId('sigil_smith'), 10), 'needs a buff');
  assert.ok(R.eventFits({ ...run, env: [{ id: 'H01', tier: 0 }] }, d, byId('purifying_light'), 10));
  assert.ok(!R.eventFits(run, d, byId('hermit'), 10), 'needs hurt LP');
  assert.ok(R.eventFits({ ...run, lp: 1000 }, d, byId('hermit'), 10));
  assert.ok(!R.eventFits(run, d, byId('champion_tomb'), 4) && R.eventFits(run, d, byId('champion_tomb'), 9), 'late events');
  // a map walk never meets an event that does not fit
  for (const seed of SEEDS) {
    let r = start(seed);
    for (let guard = 0; guard < 80 && r.screen.type !== 'over'; guard++) {
      if (r.screen.type === 'map') {
        const next = R.availableNodes(r);
        const ev = next.find((n) => n.kind === 'event');
        r = R.enterNode(r, d, (ev ?? next[0]).id);
        if (r.screen.type === 'event') {
          const def = d.events.find((e) => e.id === (r.screen as { eventId: string }).eventId)!;
          assert.ok(R.eventFits(r, d, def, R.currentFloor(r)), `${seed}: ${def.id}`);
        }
      } else if (r.screen.type === 'duel') r = R.applyDuelResult(R.markDuelStarted(r), d, win(Math.max(1, r.lp - 300)), NOW);
      else if (r.screen.type === 'reward') r = R.skipReward(r);
      else if (r.screen.type === 'env_pick') r = R.pickEnv(r, 0);
      else if (r.screen.type === 'core_reward') r = R.coreTake(r);
      else if (r.screen.type === 'event') {
        const ev = d.events.find((e) => e.id === (r.screen as { eventId: string }).eventId)!;
        if (r.screen.choice === null) r = R.eventChoose(r, d, ev.choices.findIndex((c) => !R.eventChoiceBlocked(r, d, c.effect)));
        else if (r.screen.pick?.action === 'add_mod') r = R.eventAddMod(r, 0);
        else if (r.screen.pick) r = R.eventPick(r, d, eventCards(r, r.screen.pick));
        else r = R.leaveNode(r);
      } else if (r.screen.type === 'altar') r = R.altarCurse(r);
      else if (r.screen.type === 'trial_reward') r = R.trialTake(r, d, 'gold');
      else r = R.leaveNode(r);
    }
  }
});

test('enemies and random gifts never roll the narrow (attribute or type) sigils', () => {
  const narrow = d.env.defs.filter((x) => x.narrow).map((x) => x.id);
  assert.ok(narrow.length >= 10);
  assert.ok(narrow.every((id) => d.envDefs.get(id)!.kind === 'pool'));
  for (let seed = 1; seed <= 60; seed++) {
    const run = R.eventChoose(atEvent(seed, 'fortune_shrine'), d, 0);
    assert.ok(!narrow.includes(run.env[0].id));
  }
  for (const seed of SEEDS) {
    // enemies take them only when they fit the deck the enemy plays
    for (const row of plainRun(seed, NOW).map)
      for (const n of row) for (const e of n.foe?.env ?? []) assert.ok(!narrow.includes(e.id) || fitFor(d, n.foe!.enemyId, n.floor).includes(e.id), `${seed} ${n.id}`);
  }
});

test('records are counted once per run; giving up a run is a loss', () => {
  let prof = R.emptyJourneyProfile();
  const run = start(13);
  prof = R.commitRun(prof, run, NOW);
  assert.equal(prof.records.runs, 0);
  const lost = R.applyDuelResult(R.enterNode(run, d, run.map[0][0].id), d, { winner: 'bot', player_lp: 0 }, NOW);
  prof = R.commitRun(prof, lost, NOW);
  prof = R.commitRun(prof, lost, NOW);
  assert.deepEqual([prof.records.runs, prof.records.losses, prof.records.bestFloor], [1, 1, 1]);
  prof = R.commitRun(prof, null, NOW);
  assert.equal(prof.run, null);
  assert.equal(prof.records.runs, 1);
  prof = R.commitRun(prof, plainRun(14, NOW), NOW);
  prof = R.commitRun(prof, null, NOW);
  assert.deepEqual([prof.records.runs, prof.records.losses], [2, 2]);
});

test('a finished run is kept in the history with who ended it, and feeds the profile totals', () => {
  let prof = R.emptyJourneyProfile();
  const run = start(13);
  const node = run.map[0][0];
  const foe = node.foe!.enemyId;
  const lost = R.applyDuelResult(R.enterNode(run, d, node.id), d, { winner: 'bot', player_lp: 0, turns: 7, max_single_hit: 2500 }, NOW);
  prof = R.commitRun(prof, lost, NOW);
  const rec = prof.records;
  assert.equal(rec.history?.length, 1);
  const h = rec.history![0];
  assert.deepEqual([h.won, h.end, h.foe, h.floor, h.maxHit, h.turns], [false, 'duel', foe, 1, 2500, 7]);
  assert.equal(h.floors, run.map.length);
  assert.deepEqual(rec.enemies?.[foe], { beaten: 0, lostTo: 1 });
  assert.deepEqual(rec.deaths, { '1': 1 });
  assert.deepEqual(rec.ends, { duel: 1, gaveup: 0, abandoned: 0 });
  assert.equal(rec.totals?.duels, 1);
  assert.equal(rec.totals?.nodes[node.kind], 1);
  assert.equal(rec.streak, 0);
  // giving up and abandoning are told apart
  prof = R.commitRun(prof, plainRun(14, NOW), NOW);
  prof = R.commitRun(prof, null, NOW);
  assert.equal(prof.records.history![0].end, 'gaveup');
  const third = start(15);
  const pending = { ...R.markDuelStarted(R.enterNode(third, d, third.map[0][0].id), 'x'), rescuedAt: '0-0' };
  prof = R.commitRun(prof, R.resolveAbandonedDuel(pending, NOW), NOW);
  assert.equal(prof.records.history![0].end, 'abandoned');
  assert.deepEqual(prof.records.ends, { duel: 1, gaveup: 1, abandoned: 1 });
  assert.equal(prof.records.history!.length, 3);
});

test('a won run counts as a clear with its streak, beaten enemies and last boss', () => {
  const { run } = playThrough(SEEDS[0]);
  assert.equal(run.screen.type === 'over' && run.screen.won, true);
  const prof = R.commitRun(R.emptyJourneyProfile(), run, NOW);
  const h = prof.records.history![0];
  assert.deepEqual([h.won, h.end, h.floor], [true, 'win', run.map.length]);
  assert.equal(h.foe, run.stats.beaten![run.stats.beaten!.length - 1]);
  assert.equal(prof.records.streak, 1);
  assert.equal(prof.records.bestStreak, 1);
  const beaten = Object.values(prof.records.enemies ?? {}).reduce((s, e) => s + e.beaten, 0);
  assert.equal(beaten, run.stats.fightsWon + run.stats.elitesWon + run.stats.bossesWon);
  assert.ok(h.top.length <= 5);
  assert.ok(prof.records.fastestWinTurns! > 0);
});

/** The cards a simple player gives to an event's card choice: the first ones (the debuffed ones for a cleanse). */
function eventCards(run: JourneyRun, pick: { action: string; count: number }): number[] {
  const all = run.deck.map((_, i) => i);
  const ok = pick.action === 'cleanse' ? all.filter((i) => run.deck[i].mods.some((m) => d.mods.get(m.id)!.kind === 'debuff')) : all;
  return ok.slice(0, pick.count);
}

/** Plays a whole run with a simple policy, winning every duel. */
function playThrough(seed: number): { run: JourneyRun; duels: number; maxLpLost: number } {
  let run = plainRun(seed, NOW);
  let duels = 0;
  let maxLpLost = 0;
  for (let guard = 0; guard < 200 && run.screen.type !== 'over'; guard++) {
    const s = run.screen;
    const maxBefore = run.maxLp;
    switch (s.type) {
      case 'start_env':
        run = guard % 2 && !s.slots[0].rerolled ? R.startReroll(run, d, 0) : R.startPick(run, guard % 3);
        break;
      case 'env_pick':
        run = R.pickEnv(run, guard % 4 === 3 ? null : guard % s.offers.length);
        break;
      case 'core_reward':
        run = guard % 2 && !s.rerolled ? R.coreReroll(run, d) : R.coreTake(run);
        break;
      case 'trial':
        run = guard % 3 ? R.trialFight(run, d) : R.leaveNode(run);
        break;
      case 'trial_reward':
        run = R.trialTake(run, d, (['exodia', 'gold', 'env'] as const)[guard % 3]);
        break;
      case 'altar': {
        const way = guard % 4;
        if (way === 0) run = R.altarSacrificeLp(run, d);
        else if (way === 1) run = R.altarSacrificeCards(run, d, [0, 1, 2]);
        else if (way === 2) run = R.altarChallenge(run, d);
        else run = R.altarCurse(run);
        break;
      }
      case 'map': {
        const nodes = R.availableNodes(run);
        run = R.enterNode(run, d, nodes[guard % nodes.length].id);
        break;
      }
      case 'duel': {
        const p = R.buildDuelPayload(run, d, { slot: 1, language: 'vi', playerName: 'P' });
        assert.ok(p.mainIds.length > 0);
        duels++;
        run = R.applyDuelResult(R.markDuelStarted(run), d, win(Math.max(1, run.lp - 500)), NOW);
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
        if (R.lpOffer(run, d).price <= run.gold) run = R.shopBuyLp(run, d);
        if (s.envOffer && s.envOffer.price <= run.gold) run = R.shopBuyEnv(run);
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
          run = R.eventPick(run, d, eventCards(run, s.pick));
        } else run = R.leaveNode(run);
        break;
      }
    }
    // events can take max LP (max_lp < 0); the forced elites' bonus is checked net of that
    if (run.maxLp < maxBefore) maxLpLost += maxBefore - run.maxLp;
  }
  return { run, duels, maxLpLost };
}

test('whole runs can be played to the end on many maps', () => {
  for (const seed of SEEDS) {
    const { run, duels, maxLpLost } = playThrough(seed);
    assert.deepEqual(run.screen, { type: 'over', won: true }, `seed ${seed}`);
    assert.equal(R.currentFloor(run), d.economy.map.floors.length);
    assert.equal(run.path.length, d.economy.map.floors.length);
    // 8 floors offer nothing but combat
    assert.ok(duels >= 8 && duels <= d.economy.map.floors.length, `seed ${seed}: ${duels} duels`);
    assert.equal(run.stats.bossesWon, 1);
    assert.ok(run.lp >= 1 && run.lp <= run.maxLp);
    assert.ok(run.maxLp + maxLpLost >= 8000, `seed ${seed}: both forced elites raise the max LP (${run.maxLp}, events took ${maxLpLost})`);
    // saved runs survive JSON round trips
    assert.deepEqual(JSON.parse(JSON.stringify(run)), run);
    // every variant key fits one code
    assert.ok(new Set(run.deck.map(variantKey)).size <= run.deck.length);
  }
});

test('a run is reproducible from its seed and the same choices', () => {
  assert.deepEqual(playThrough(77).run, playThrough(77).run);
});

test('botDifficulty: easy fights at first, the last boss at 10', () => {
  let run = start(42);
  run = R.enterNode(run, d, '1-0');
  const firstPayload = R.buildDuelPayload(run, d, { slot: 0, language: 'en', playerName: 'Tester' });
  assert.equal(firstPayload.botDifficulty, 2);

  for (let guard = 0; run.screen.type !== 'over'; guard++) {
    assert.ok(guard < 400, `stuck on ${run.screen.type}`);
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
    } else if (run.screen.type === 'env_pick') {
      run = R.pickEnv(run, null);
    } else if (run.screen.type === 'core_reward') {
      run = R.coreTake(run);
    } else if (run.screen.type === 'shop' || run.screen.type === 'fusion_shop' || run.screen.type === 'altar' || run.screen.type === 'trial') {
      run = R.leaveNode(run);
    } else if (run.screen.type === 'trial_reward') {
      run = R.trialTake(run, d, 'gold');
    } else if (run.screen.type === 'event') {
      const ev = d.events.find((e) => e.id === run.screen.eventId)!;
      if (run.screen.choice === null) {
        const idx = ev.choices.findIndex((ch) => Object.keys(ch.effect).length === 0);
        run = R.eventChoose(run, d, idx >= 0 ? idx : 0);
      } else if (run.screen.pick) {
        run = run.screen.pick.action === 'add_mod' ? R.eventAddMod(run, 0) : R.eventPick(run, d, eventCards(run, run.screen.pick));
      } else {
        run = R.leaveNode(run);
      }
    }
  }
});

test('a duel that finished while the lobby was killed keeps its result', () => {
  const pending = R.markDuelStarted(toFirstDuel(4), 'duel-1');
  assert.equal(pending.pendingDuelId, 'duel-1');
  const won = R.resolvePendingDuel(pending, d, { ...win(3000), reason: 'completed' }, NOW);
  assert.equal(won.screen.type, 'reward');
  assert.equal(won.pendingDuel, false);
  assert.equal(won.lp, 3000);
  for (const result of [null, { winner: 'surrender' as const, player_lp: 0 }]) {
    const again = R.resolvePendingDuel(pending, d, result, NOW);
    assert.equal(again.screen.type, 'duel');
    assert.deepEqual(R.resolvePendingDuel(R.markDuelStarted(again, 'duel-2'), d, result, NOW).screen, { type: 'over', won: false });
  }
  assert.ok(R.isCutOff({ winner: 'surrender', reason: 'closed' }) && !R.isCutOff({ winner: 'surrender', reason: 'window_closed' }) && !R.isCutOff({ winner: 'surrender' }));
  // a duel that was left on purpose reports that, and is lost at once
  assert.deepEqual(R.resolvePendingDuel(pending, d, { winner: 'surrender', player_lp: 0, reason: 'window_closed' }, NOW).screen, { type: 'over', won: false });
  const notPending = toFirstDuel(4);
  assert.equal(R.resolvePendingDuel(notPending, d, win(5000), NOW), notPending);
});

test('shop: removing the last copy of a card drops its "add a mod" offers', () => {
  const base = start(11);
  const offers = modOffers(d, base.deck, 3, d.economy.mod_offers.tier_rates, makeRng(3));
  const gone = base.deck.findIndex((c) => variantKey(c) === offers[0].key);
  const deck = base.deck.filter((c, i) => variantKey(c) !== offers[0].key || i === gone);
  const run: JourneyRun = { ...base, gold: 500, deck, screen: { type: 'shop', nodeId: '3-0', cards: [], modOffers: offers, modUsed: false, removeUsed: false, envOffer: null, lpUsed: false } };
  const after = R.shopRemoveCard(run, d, deck.findIndex((c) => variantKey(c) === offers[0].key));
  assert.equal(after.screen.type, 'shop');
  const left = after.screen.type === 'shop' ? after.screen.modOffers : [];
  assert.ok(left.every((o) => o.key !== offers[0].key));
  for (let i = 0; i < left.length; i++) assert.doesNotThrow(() => R.shopAddMod(after, d, i));
});

test('sanitizeRun drops removed mods and clamps levels, and keeps a clean run as the same object', () => {
  const run = start(5);
  assert.equal(R.sanitizeRun(run, d), run, 'nothing to fix: same object');
  const known = [...d.mods.values()].find((m) => m.kind === 'buff' && m.levels.length >= 2)!;
  const dirty: JourneyRun = {
    ...run,
    deck: [
      { base: run.deck[0].base, mods: [{ id: 'no_such_mod', lv: 0 }, { id: known.id, lv: 99 }] },
      ...run.deck.slice(1),
    ],
    screen: {
      type: 'rest',
      nodeId: 'x',
      offers: [
        { index: 0, key: 'k', mod: { id: 'no_such_mod', lv: 0 }, result: run.deck[0], tier: 'C' },
        { index: 1, key: variantKey(run.deck[1]), mod: { id: known.id, lv: 0 }, result: run.deck[1], tier: 'C' },
      ],
    },
  };
  const clean = R.sanitizeRun(dirty, d);
  assert.deepEqual(clean.deck[0].mods, [{ id: known.id, lv: known.levels.length - 1 }]);
  assert.equal(clean.deck[1], dirty.deck[1], 'untouched cards are shared');
  assert.ok(clean.screen.type === 'rest' && clean.screen.offers.length === 1 && clean.screen.offers[0].mod.id === known.id);
  assert.equal(dirty.deck[0].mods.length, 2, 'the input is not changed');
});

test('Polymerization odds: leaving it in a shop or taking another reward counts a skip; getting it resets', () => {
  const POLY = 24094653;
  const poly = { card: { base: POLY, mods: [] }, tier: 'C' as const, price: 50, sold: false, poly: true };
  const other = { card: { base: 1, mods: [] }, tier: 'C' as const, price: 50, sold: false };
  const shop = (cards: typeof poly[]): JourneyRun => ({
    ...start(3),
    screen: { type: 'shop', nodeId: 'x', cards, removeUsed: false, modOffers: [], modUsed: false, envOffer: null, lpUsed: false },
  });
  assert.equal(R.leaveNode(shop([poly, other])).polySkips, 1);
  assert.equal(R.leaveNode({ ...shop([poly]), polySkips: 2 }).polySkips, 3);
  assert.equal(R.leaveNode(shop([other])).polySkips, undefined);
  assert.equal(R.leaveNode(shop([{ ...poly, sold: true }])).polySkips, undefined);
  const bought = R.shopBuyCard({ ...shop([{ ...poly, price: 0 }]), polySkips: 3 }, d, 0);
  assert.equal(bought.polySkips, 0);
  const reward = (offers: (typeof poly)[], skips = 0): JourneyRun => ({
    ...start(4),
    polySkips: skips,
    screen: { type: 'reward', nodeId: 'x', source: 'fight', offers },
  });
  assert.equal(R.takeReward(reward([poly, other], 2), d, 1).polySkips, 3);
  assert.equal(R.takeReward(reward([poly, other], 2), d, 0).polySkips, 0);
  assert.equal(R.skipReward(reward([poly, other], 1)).polySkips, 2);
  assert.equal(R.takeReward(reward([other], 1), d, 0).polySkips, 1);
  assert.equal(R.skipReward(reward([other], 1)).polySkips, 1);
});
