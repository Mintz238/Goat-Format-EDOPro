// The strong random walker: whole journeys of every kind, any action a screen allows, and the promises a run must keep
// after every single step (check). walkall.test.ts runs a short version; for a long one:
//   WALK_FROM=0 WALK_RUNS=500 WALK_STEPS=4000 node --test test/journey/walkall.test.ts
import assert from 'node:assert/strict';
import * as R from '../../src/journey/run.ts';
import { cardOf, cardView, duelModLine, hasDebuff, isExtraDeck, isToken, modFits, modifyLine } from '../../src/journey/cards.ts';
import { envDef, instText, RULE_BASE } from '../../src/journey/env.ts';
import { GUESTS } from '../../src/journey/camp.ts';
import { WONDERS } from '../../src/journey/wonders.ts';
import { contractDef } from '../../src/journey/contracts.ts';
import { relicDef, RELICS } from '../../src/journey/relics.ts';
import { TWISTS } from '../../src/journey/twists.ts';
import { CHAPTERS, MAX_DARKNESS, regionDef } from '../../src/journey/world.ts';
import { SOULS } from '../../src/journey/heroes.ts';
import { PERKS } from '../../src/journey/meta.ts';
import { parcelDef } from '../../src/journey/parcels.ts';
import { dailyOf } from '../../src/journey/daily.ts';
import { cleanCards } from '../../src/journey/nemesis.ts';
import { hallEntry } from '../../src/journey/hall.ts';
import { makeRng, type Rng } from '../../src/journey/rng.ts';
import { runData } from '../../src/journey/tune.ts';
import type { EnvInst, HallEntry, JourneyData, JourneyRun, Lang, ModOffer, RunCard, RunRules } from '../../src/journey/types.ts';

const NOW = '2026-12-25T00:00:00.000Z';
const LIMIT = 2 ** 31;

export interface Act {
  name: string;
  go: () => JourneyRun;
  /** leads away from the screen, whatever the run looks like */
  on?: boolean;
}

// ---------------------------------------------------------------- the runs

/** A journey of any kind; `hall`: a won deck for the arena and the Shadow. */
export function setup(plain: JourneyData, seed: number, hall: HallEntry | null, only?: string): JourneyRun {
  const rng = makeRng(seed * 7919 + 13);
  const chapter = CHAPTERS.find((c) => c.id === only) ?? rng.pick(CHAPTERS.filter((c) => !c.arena || hall));
  if (chapter.classic) return R.newRun(plain, seed, NOW);
  const kind = rng.next();
  let rules: RunRules;
  if (!only && kind < 0.1) rules = dailyOf(`2026-${String(1 + (seed % 12)).padStart(2, '0')}-${String(1 + (seed % 28)).padStart(2, '0')}`).rules;
  else {
    const guest = kind < 0.15;
    const perks: Record<string, number> = {};
    if (!guest && kind < 0.7) for (const p of PERKS) if (rng.next() < 0.7) perks[p.id] = rng.int(1, p.cost.length);
    const twists = kind > 0.8 ? rng.shuffle(TWISTS).slice(0, rng.int(1, 5)).map((t) => t.id) : [];
    rules = {
      chapter: chapter.id, level: rng.int(0, Math.min(chapter.levels, MAX_DARKNESS)), soul: rng.pick(SOULS).id, perks, bond: rng.int(0, 4),
      ...(guest ? { guest } : {}), ...(twists.length ? { twists } : {}),
    };
  }
  const packs = [...plain.packs.flatMap((p) => p.cards)].filter((id) => plain.cards.has(id));
  const taken = Array.from({ length: rng.int(1, 3) }, (): RunCard => ({ base: rng.pick(packs), mods: [] }));
  return R.newRun(plain, seed, NOW, {
    rules,
    ...(hall ? { shadow: { deck: hall.deck, env: hall.env }, hall } : {}),
    ...(rng.next() < 0.5 ? { nemesis: { id: rng.pick([...plain.enemies.enemies.values()].filter((e) => e.id !== 'shadow')).id, wins: rng.int(1, 6), cards: taken, chapter: 'kingdom', floor: 3, at: NOW } } : {}),
    ...(rng.next() < 0.2 ? { boon: rng.pick(RELICS).id } : {}),
    ...(rng.next() < 0.2 ? { scenes: ['prologue', 'kingdom'] } : {}),
  });
}

// ---------------------------------------------------------------- the actions

/** What a duel may report, with growth on cards, modifiers and sigils (also of cards that never were in the deck). */
export function duelResult(run: JourneyRun, d: JourneyData, rng: Rng, winner: R.DuelOutcome['winner']): R.DuelOutcome {
  const codes = R.deckCodes(run.deck);
  const grow: number[][] = [];
  for (let k = rng.int(0, 4); k > 0; k--) {
    const i = rng.int(0, run.deck.length - 1);
    const slot = rng.int(0, run.deck[i].mods.length);
    if (codes[i] !== run.deck[i].base || !slot) grow.push([codes[i], rng.int(1, 3), slot, rng.int(0, 12) * 100, slot ? 0 : rng.int(-3, 6) * 100]);
  }
  run.env.forEach((e, i) => envDef(d, e.id).grow && rng.next() < 0.7 && grow.push([RULE_BASE + i + 1, 0, -1, rng.int(1, 900), 0]));
  const won = winner === 'player';
  return {
    winner,
    player_lp: won ? Math.max(1, Math.min(run.maxLp, run.lp - rng.int(-2000, 6000))) : winner === 'surrender' ? run.lp : 0,
    turns: rng.int(1, 40), damage_dealt: rng.int(0, 60000), damage_taken: rng.pick([0, rng.int(0, 9000)]), max_single_hit: rng.int(0, 20000), gold_earned: rng.pick([0, 0, rng.int(0, 400)]), grow,
  };
}

const idx = (list: readonly unknown[]) => list.map((_, i) => i);

/** Every button the screen shows as usable. `few`: one card of the deck instead of each of them where a card is asked for. */
export function actions(run: JourneyRun, d: JourneyData, rng: Rng): Act[] {
  const s = run.screen;
  const out: Act[] = [];
  const add = (name: string, go: () => JourneyRun, on = false) => out.push({ name: `${s.type}:${name}`, go, on });
  const can = (price: number) => R.lpPrice(run, d, price) !== null;
  const card = (ok: (c: RunCard, i: number) => boolean = () => true) => {
    const list = idx(run.deck).filter((i) => ok(run.deck[i], i));
    return list.length ? rng.pick(list) : -1;
  };
  const cards = (n: number, ok: (c: RunCard) => boolean = () => true) => rng.shuffle(idx(run.deck).filter((i) => ok(run.deck[i]))).slice(0, n);
  const main = run.deck.filter((c) => !isExtraDeck(cardOf(d, c.base))).length;
  switch (s.type) {
    case 'map':
      for (const n of R.availableNodes(run)) add(`enter ${n.nemesis ? 'nemesis' : n.special ? 'special' : n.kind}`, () => R.enterNode(run, d, n.id), true);
      for (const n of R.jumpNodes(run)) add('jump', () => R.enterNode(run, d, n.id), true);
      break;
    case 'start_pack':
      if (s.opened) {
        s.link?.options.forEach((_, i) => add('link', () => R.packLink(run, d, i)));
        add('next', () => R.packNext(run, d), true);
      } else {
        s.offers.forEach((_, i) => add('open', () => R.packOpen(run, d, i), true));
        if (s.round === 1) add('reroll', () => R.packReroll(run, d));
      }
      break;
    case 'friend_pick':
      s.cards.forEach((_, i) => add('take', () => R.friendPick(run, i), true));
      add('skip', () => R.friendPick(run, null), true);
      break;
    case 'start_gift':
      s.combos[s.index].options.forEach((o, i) => add(`gift ${o.kind}`, () => R.giftPick(run, d, i), true));
      break;
    case 'start_env':
      s.slots.forEach((x, i) => {
        add('pick', () => R.startPick(run, i), true);
        if (!x.rerolled) add('reroll', () => R.startReroll(run, d, i));
      });
      break;
    case 'story':
      add('next', () => R.storyNext(run), true);
      break;
    case 'crossroads':
      s.offers.forEach((_, i) => add('land', () => R.pickLand(run, d, i), true));
      break;
    case 'relic_pick':
      s.offers.forEach((_, i) => add('take', () => R.relicPick(run, d, i), true));
      add('skip', () => R.relicPick(run, d, null), true);
      break;
    case 'blessing':
      s.cards.forEach((_, i) => add('god', () => R.blessingPick(run, i), true));
      add('sigil', () => R.blessingPick(run, null), true);
      break;
    case 'camp':
      if (s.result) add('leave', () => R.campLeave(run), true);
      else {
        GUESTS[s.soul].deals.forEach((_, i) => !R.campBlocked(run, i) && add(`${s.soul} ${i}`, () => R.campChoose(run, d, i), true));
        add('sit', () => R.campChoose(run, d, null), true);
      }
      break;
    case 'parcel':
      if (s.at === 'road') for (const yes of [true, false]) add(`road ${yes}`, () => R.parcelTake(run, d, yes), true);
      else if (s.result) add('leave', () => R.parcelLeave(run), true);
      else for (const yes of [true, false]) add(`gate ${yes}`, () => R.parcelGive(run, d, yes), true);
      break;
    case 'second_chance':
      add('again', () => R.secondChance(run), true);
      break;
    case 'duel': {
      const started = R.markDuelStarted(run, 'x');
      s.contracts?.forEach((_, i) => s.contract !== i && add('sign', () => R.signContract(run, i)));
      if (typeof s.contract === 'number') add('sign none', () => R.signContract(run, null));
      const seed = rng.int(1, 1e9);
      const end = (w: R.DuelOutcome['winner'], reason?: string) => () => R.applyDuelResult(started, d, { ...duelResult(started, d, makeRng(seed), w), ...(reason ? { reason } : {}) }, NOW);
      add('win', end('player'), true);
      add('win', end('player'), true);
      add('lose', end('bot'), true);
      add('draw', end('draw'), true);
      add('surrender', end('surrender', 'window_closed'), true);
      add('cut off', () => R.resolvePendingDuel(started, d, null, NOW));
      add('no launch', () => R.cancelDuelStart(started));
      break;
    }
    case 'reward':
      s.offers.forEach((o, i) => add(o.ante ? 'ante' : o.found ? 'found' : 'take', () => R.takeReward(run, d, i), true));
      add('skip', () => R.skipReward(run, d), true);
      if (run.rules && s.source !== 'event' && (d.knobs?.rewardRerolls ?? 0) > (s.rolled ?? 0)) add('reroll', () => R.rewardReroll(run, d));
      break;
    case 'env_pick':
      s.offers.forEach((_, i) => add(`take ${s.source}`, () => R.pickEnv(run, i), true));
      add('skip', () => R.pickEnv(run, null), true);
      break;
    case 'core_reward':
      add('take', () => R.coreTake(run), true);
      if (!s.rerolled) add('reroll', () => R.coreReroll(run, d));
      break;
    case 'trial':
      add('fight', () => R.trialFight(run, d), true);
      add('leave', () => R.leaveNode(run), true);
      break;
    case 'trial_reward':
      for (const p of ['exodia', 'gold', 'env'] as const) add(p, () => R.trialTake(run, d, p), true);
      break;
    case 'rest': {
      const done = (x: 'heal' | 'mod' | 'forge' | 'remove') => !!s.done?.includes(x);
      if (run.lp < run.maxLp && !done('heal')) add('heal', () => R.restHeal(run, d), true);
      if (!done('mod')) s.offers.forEach((_, i) => add('mod', () => R.restAddMod(run, i, d), true));
      if (run.rules) {
        const from = card((c) => c.mods.length > 0);
        const to = from < 0 || done('forge') || (main < 2 && !isExtraDeck(cardOf(d, run.deck[from].base))) ? -1 : card((_, i) => R.forgePreview(run, d, from, i) !== null);
        if (to >= 0) add('forge', () => R.restForge(run, d, from, to), true);
        const gone = main > 1 && !done('remove') ? card() : -1;
        if (gone >= 0) add('remove', () => R.restRemove(run, d, gone), true);
      }
      // as on the page: with LP missing there is always the night's rest
      if (s.done?.length || run.lp >= run.maxLp) add('leave', () => R.leaveNode(run), true);
      break;
    }
    case 'wonder': {
      const deals = WONDERS[s.region].deals;
      idx(deals).forEach((i) => {
        const { pick, again } = deals[i];
        if (s.result && !(again && s.result.choice === i && s.result.lucky)) return;
        if (R.wonderBlocked(run, d, i)) return;
        const chosen = pick ? cards(pick.n, (c) => R.wonderCardFits(d, pick.what, c)) : [];
        if (pick && chosen.length < pick.n) return;
        add(`${s.region} ${i}`, () => R.wonderChoose(run, d, i, chosen));
      });
      add('leave', () => R.wonderLeave(run), true);
      break;
    }
    case 'hatch':
      add('take', () => R.hatchTake(run), true);
      break;
    case 'game': {
      const g = s.game;
      if (g.over) {
        add('leave', () => R.gameLeave(run), true);
        g.prize?.forEach((_, i) => add('prize', () => R.gameLeave(run, i), true));
      } else if (g.kind === 'memory') {
        const open = idx(g.cards).filter((i) => !g.open.includes(i) && !(g.last?.length === 1 && g.last.includes(i)));
        add('flip', () => R.gameAct(run, d, { flip: open[0] }), true);
        const twin = g.last?.length === 1 ? open.find((i) => g.cards[i] === g.cards[g.last![0]]) : undefined;
        if (twin !== undefined) add('flip', () => R.gameAct(run, d, { flip: twin }), true);
      } else if (g.kind === 'highlow') {
        for (const guess of ['high', 'low'] as const) add(guess, () => R.gameAct(run, d, { guess }), true);
        add('stop', () => R.gameAct(run, d, { stop: true }), true);
      } else if (g.kind === 'guess') g.options![g.step].forEach((_, i) => add('answer', () => R.gameAct(run, d, { answer: i }), true));
      else if (g.kind === 'slots') {
        if (run.gold >= 20) add('spin', () => R.gameAct(run, d, { spin: true }));
        add('stop', () => R.gameAct(run, d, { stop: true }), true);
      } else {
        if (g.playing) for (const played of [true, false, null]) add(`endgame ${played}`, () => R.gameAct(run, d, { played }), true);
        else {
          if (g.lives > 0) add('sit', () => R.gameAct(run, d, { sit: true }));
          add('stop', () => R.gameLeave(R.gameAct(run, d, { stop: true })), true);
        }
      }
      break;
    }
    case 'event': {
      const ev = d.events.find((e) => e.id === s.eventId)!;
      if (s.pick?.action === 'add_mod') s.pick.offers!.forEach((_, i) => add(`${ev.id} mod`, () => R.eventAddMod(run, i), true));
      else if (s.pick) {
        const { action, count } = s.pick;
        const chosen = cards(count, (c) => action !== 'cleanse' || hasDebuff(d, c));
        if (chosen.length === count) add(action, () => R.eventPick(run, d, chosen), true);
      } else if (s.choice !== null) add('leave', () => R.leaveNode(run), true);
      else ev.choices.forEach((c, i) => !R.eventChoiceBlocked(run, d, c.effect) && add(`${ev.id} ${i}`, () => R.eventChoose(run, d, i), true));
      break;
    }
    case 'altar': {
      const { cards_cost } = d.env.altar;
      if (R.altarLpCost(run, d) > 0) add('lp', () => R.altarSacrificeLp(run, d), true);
      const give = cards(cards_cost);
      if (give.length === cards_cost && main > cards_cost) add('cards', () => R.altarSacrificeCards(run, d, give), true);
      const one = card((c) => c.mods.length > 0);
      if (one >= 0 && main > 1) add('card', () => R.altarSacrificeCards(run, d, [one]), true);
      add('challenge', () => R.altarChallenge(run, d), true);
      add('curse', () => R.altarCurse(run), true);
      add('leave', () => R.leaveNode(run), true);
      break;
    }
    case 'revenge':
      for (const c of ['cards', 'peace'] as const) add(c, () => R.revenge(run, c), true);
      break;
    case 'ransom':
      add('go', () => R.ransomContinue(run), true);
      break;
    case 'shop': {
      s.cards.forEach((o, i) => !o.sold && can(o.price) && add('buy', () => R.shopBuyCard(run, d, i)));
      if (!s.modUsed) s.modOffers.forEach((o, i) => can(R.modOfferPrice(d, o)) && add('mod', () => R.shopAddMod(run, d, i)));
      if (!s.removeUsed && main > 1 && can(d.economy.shop.remove_card)) {
        const gone = card();
        add('remove', () => R.shopRemoveCard(run, d, gone));
      }
      if (run.gold >= d.economy.shop.heal.price && run.lp < run.maxLp) add('heal', () => R.shopHeal(run, d));
      if (!s.lpUsed && can(R.lpOffer(run, d).price)) add('lp', () => R.shopBuyLp(run, d));
      if (s.envOffer && !s.envOffer.sold && can(s.envOffer.price)) add('sigil', () => R.shopBuyEnv(run, d));
      add('leave', () => R.leaveNode(run), true);
      break;
    }
    case 'fusion_shop':
      s.bundles.forEach((b, i) => !b.sold && can(b.price) && add('buy', () => R.buyBundle(run, d, i)));
      add('leave', () => R.leaveNode(run), true);
      break;
    case 'over':
      break;
  }
  // the bag is open on every screen: a sigil the player does not want is broken for gold
  const spare = idx(run.env).filter((i) => !R.breakBlocked(run, d, i));
  if (spare.length && rng.next() < 0.15) {
    const i = rng.pick(spare);
    add('break sigil', () => R.breakSigil(run, d, i, run.env[i].id));
  }
  return out;
}

// ---------------------------------------------------------------- the promises

const known = new Set<string>();
function text(where: string, t: string | undefined) {
  if (t && known.has(t)) return;
  assert.ok(t, `no text: ${where}`);
  assert.doesNotMatch(t, /\{[a-z]\w*\}|\bundefined\b|\bNaN\b|\bnull\b|\[object|Infinity|(^|\s)\?(\s|$)/, `${where}: ${t}`);
  if (known.size > 200_000) known.clear();
  known.add(t);
}

/** Finite whole numbers the engine and the saves can hold, and nothing JSON would lose or change. */
function numbers(v: unknown, path: string) {
  if (typeof v === 'number') {
    assert.ok(Number.isFinite(v), `${path} is ${v}`);
    assert.ok(Math.abs(v) < LIMIT || /\.(rng|seed)$/.test(path), `${path} is ${v}`);
  } else if (Array.isArray(v)) v.forEach((x, i) => {
    assert.notEqual(x, undefined, `${path}[${i}]`);
    numbers(x, `${path}[${i}]`);
  });
  else if (v && typeof v === 'object') for (const [k, x] of Object.entries(v)) if (x !== undefined) numbers(x, `${path}.${k}`);
}

function checkCard(d: JourneyData, c: RunCard, where: string, foe = false) {
  const card = d.cards.get(c.base);
  assert.ok(card, `${where}: unknown card ${c.base}`);
  assert.ok(!isToken(card), `${where}: a token`);
  const seen = new Set<string>();
  for (const m of c.mods) {
    const def = d.mods.get(m.id);
    assert.ok(def?.levels[m.lv], `${where}: unknown mod ${m.id}:${m.lv}`);
    assert.ok(modFits(d, def, c.base), `${where}: ${m.id} does not fit ${c.base}`);
    assert.ok(!(def.once && seen.has(m.id)), `${where}: ${m.id} twice on ${c.base}`);
    assert.ok(!(foe && def.player_only), `${where}: an enemy with ${m.id}`);
    seen.add(m.id);
    for (const lang of ['vi', 'en'] as Lang[]) text(`${where}: ${m.id}`, modifyLine(d, m, lang));
  }
  const view = cardView(d, c, 'vi');
  for (const n of [view.atk, view.def, view.level]) assert.ok(Number.isInteger(n) && Math.abs(n) < LIMIT, `${where}: stat ${n} of ${c.base}`);
}

function checkSigil(d: JourneyData, e: EnvInst, where: string, owner: 'player' | 'enemy' = 'player') {
  const def = d.envDefs.get(e.id);
  assert.ok(def, `${where}: unknown sigil ${e.id}`);
  assert.ok(def.values[e.tier] !== undefined, `${where}: ${e.id} has no tier ${e.tier}`);
  // enemy_ok: sigils of a tribe, for an enemy whose deck is of that tribe
  if (owner === 'enemy') assert.ok(!def.player_only || def.enemy_ok, `${where}: an enemy with ${e.id}`);
  for (const lang of ['vi', 'en'] as Lang[]) {
    const t = instText(d, e, owner, lang);
    text(`${where}: ${e.id}`, t.name);
    text(`${where}: ${e.id}`, t.text);
  }
}

/** Buffs the player may choose: never a retired or enemy-only one, never the same one twice on a screen. */
function checkOffers(d: JourneyData, list: EnvInst[], where: string) {
  assert.ok(list.length, `${where}: nothing to choose`);
  assert.equal(new Set(list.map((e) => e.id)).size, list.length, `${where}: the same sigil twice`);
  for (const e of list) checkSigil(d, e, where);
}

function checkModOffers(d: JourneyData, run: JourneyRun, offers: ModOffer[], where: string) {
  assert.equal(new Set(offers.map((o) => o.key)).size, offers.length, `${where}: the same card twice`);
  for (const o of offers) {
    checkCard(d, o.result, where);
    const at = run.deck.findIndex((c) => o.key === keyOf(c));
    assert.ok(at >= 0, `${where}: the card of an offer is not in the deck`);
    assert.deepEqual({ ...o.result, mods: o.result.mods.slice(0, -1) }, JSON.parse(JSON.stringify(run.deck[at])), `${where}: the offer changes more than one mod`);
  }
}
const keyOf = (c: RunCard) => `${c.base}|${c.mods.map((m) => `${m.id}:${m.lv}${m.n ? `+${m.n}` : ''}`).join(',')}${c.grow ? `|${c.grow.atk}/${c.grow.def}` : ''}${c.parcel ? '|parcel' : ''}`;

/** What the duel gets: codes that exist, a deck to play, numbers and texts for both sides. */
export function checkDuel(run: JourneyRun, d: JourneyData, lang: Lang) {
  const s = run.screen;
  assert.equal(s.type, 'duel');
  if (s.type !== 'duel') return;
  const where = `duel ${s.enemy.enemyId} at ${s.enemy.depth ?? s.enemy.floor}`;
  for (const c of [...s.enemy.main, ...s.enemy.extra]) checkCard(d, c, where, true);
  assert.ok(s.enemy.main.length >= 20, `${where}: ${s.enemy.main.length} cards`);
  for (const e of [...s.enemy.env, ...(s.enemy.law ? [s.enemy.law] : [])]) checkSigil(d, e, where, 'enemy');
  for (const c of s.contracts ?? []) {
    const def = contractDef(c.id);
    assert.ok(def, `${where}: contract ${c.id}`);
    for (const l of [def.text.vi, def.text.en]) text(where, l.replace('{n}', String(c.n)));
  }
  const p = R.buildDuelPayload(run, d, { slot: 1, language: lang, playerName: 'P' });
  numbers(p, 'payload');
  const codes = new Map(p.variants.map((v) => [v.code, v]));
  assert.equal(codes.size, p.variants.length, `${where}: a code twice`);
  for (const id of [...p.mainIds, ...p.extraIds, ...p.botDeckIds.main, ...p.botDeckIds.extra]) assert.ok(codes.has(id) || d.cards.has(id), `${where}: unknown code ${id}`);
  for (const v of p.variants) {
    v.lines.forEach((l) => text(`${where}: line`, l));
    assert.equal(v.lines.length, v.mods.length);
  }
  const rules = [...p.playerRules, ...p.botRules, ...p.systemRules];
  assert.deepEqual(rules.map((r) => r.code), rules.map((_, i) => RULE_BASE + i + 1), `${where}: rule codes`);
  for (const r of rules) if (r.env !== 'MAXLP') text(`${where}: ${r.env}`, `${r.name}: ${r.text}`);
  run.env.forEach((e, i) => assert.equal(p.playerRules[i].env, e.id, 'growth finds a sigil by its place'));
  assert.deepEqual([...R.deckCodes(run.deck)].sort(), [...p.mainIds, ...p.extraIds.slice(0, run.deck.length - p.mainIds.length)].sort(), `${where}: codes of the deck`);
  assert.ok(p.mainIds.length >= 1, `${where}: an empty deck`);
  assert.ok(p.playerLp >= 1 && p.playerLp <= p.playerLpCap, `${where}: ${p.playerLp} LP`);
  assert.ok(p.botLp >= 100, `${where}: ${p.botLp} LP of the enemy`);
  assert.equal(JSON.stringify(p), JSON.stringify(R.buildDuelPayload(JSON.parse(JSON.stringify(run)), d, { slot: 1, language: lang, playerName: 'P' })), `${where}: built twice`);
}

/** The state after a step. */
export function check(run: JourneyRun, d: JourneyData) {
  numbers(run, 'run');
  const s = run.screen;
  assert.ok(Number.isInteger(run.gold) && run.gold >= 0, `gold ${run.gold}`);
  assert.ok(Number.isInteger(run.lp) && Number.isInteger(run.maxLp), `LP ${run.lp} / ${run.maxLp}`);
  assert.ok(run.lp >= (s.type === 'over' ? 0 : 1) && run.lp <= run.maxLp, `LP ${run.lp} / ${run.maxLp}`);
  assert.ok(run.maxLp >= 1000, `max LP ${run.maxLp}`);
  assert.ok((run.lives ?? 0) >= 0);
  assert.ok(run.deck.some((c) => !isExtraDeck(cardOf(d, c.base))) || [s, ...(run.queue ?? [])].some((x) => x.type === 'start_pack'), 'no Main Deck');
  for (const c of run.deck) checkCard(d, c, 'deck');
  for (const e of run.env) checkSigil(d, e, 'owned');
  assert.equal(new Set((run.relics ?? []).map((r) => r.id)).size, run.relics?.length ?? 0, 'a relic twice');
  for (const r of run.relics ?? []) assert.ok(relicDef(r.id), `relic ${r.id}`);
  assert.ok(!run.queue?.some((x) => x.type === 'map' || x.type === 'over'), 'the queue');
  for (const x of [s, ...(run.queue ?? [])]) {
    const where = x.type;
    if (x.type === 'env_pick') checkOffers(d, x.offers, `${where} ${x.source}`);
    if (x.type === 'start_env') checkOffers(d, x.slots.map((o) => o.env), where);
    if (x.type === 'core_reward' || x.type === 'trial_reward' || x.type === 'blessing') checkSigil(d, x.env, where);
    if (x.type === 'reward') {
      assert.ok(x.offers.length, 'a reward without cards');
      x.offers.forEach((o) => checkCard(d, o.card, where));
    }
    if (x.type === 'relic_pick') {
      if (x === s) assert.ok(x.offers.length, 'no relic to choose');
      assert.equal(new Set(x.offers).size, x.offers.length, 'the same relic twice');
      for (const id of x.offers) assert.ok(relicDef(id), `relic ${id}`);
      if (x === s) for (const id of x.offers) assert.ok(!run.relics!.some((r) => r.id === id), `relic ${id} is owned`);
    }
    if (x.type === 'crossroads') {
      assert.ok(x.offers.length, 'no land');
      x.offers.forEach((id) => regionDef(id));
    }
    if (x.type === 'parcel') assert.ok(parcelDef(x.id));
  }
  switch (s.type) {
    case 'rest':
      checkModOffers(d, run, s.offers, 'rest');
      break;
    case 'shop':
      if (!s.modUsed) checkModOffers(d, run, s.modOffers, 'shop');
      for (const p of [...s.cards.map((o) => o.price), ...s.modOffers.map((o) => R.modOfferPrice(d, o)), s.envOffer?.price ?? 0, R.lpOffer(run, d).price, d.economy.shop.remove_card, d.economy.shop.heal.price]) assert.ok(Number.isInteger(p) && p >= 0, `price ${p}`);
      s.cards.forEach((o) => checkCard(d, o.card, 'shop'));
      if (s.envOffer) checkSigil(d, s.envOffer.env, 'shop');
      break;
    case 'fusion_shop':
      assert.ok(s.bundles.length);
      for (const b of s.bundles) assert.ok(Number.isInteger(b.price) && b.price > 0, `price ${b.price}`);
      break;
    case 'altar':
      checkSigil(d, s.curse.buff, 'altar');
      checkSigil(d, s.curse.harm, 'altar');
      break;
    case 'event':
      if (s.pick?.action === 'add_mod') checkModOffers(d, run, s.pick.offers!, `event ${s.eventId}`);
      break;
    case 'game':
      for (const id of s.game.cards) assert.ok(d.cards.has(id), `game card ${id}`);
      if (s.game.kind === 'guess') s.game.options!.forEach((o, i) => assert.ok(new Set(o).size === o.length && o.length > 1 && o.includes(s.game.cards[i]), 'answers'));
      if (s.game.kind === 'highlow') assert.ok(s.game.cards.length > 2);
      break;
  }
}

// ---------------------------------------------------------------- the walk

export interface Walk {
  run: JourneyRun;
  steps: number;
  /** how often each action was done */
  done: Map<string, number>;
}

export interface WalkOptions {
  steps: number;
  /** chance of a lost duel, a draw, a surrender */
  lose: number;
  /** chance that every other button of a screen is pressed as well (its result is checked and dropped) */
  every: number;
  /** what the walker likes: 0 leaves cards and shops alone, 1 takes everything */
  greed: number;
  /** stop at this floor */
  floor?: number;
}

const stop = (run: JourneyRun, name: string, seed: number, i: number, e: unknown): never => {
  const at = `seed ${seed}, step ${i}, floor ${R.currentFloor(run)}, ${JSON.stringify(run.rules ?? 'classic')}, relics ${(run.relics ?? []).map((r) => r.id)}: ${name}`;
  if (e instanceof Error) {
    e.message = `${at}\n${e.message}`;
    throw e;
  }
  throw new Error(`${at}\n${String(e)}`);
};

export function walk(plain: JourneyData, first: JourneyRun, seed: number, o: WalkOptions, after?: (before: JourneyRun, name: string, run: JourneyRun) => void): Walk {
  const rng = makeRng(seed ^ 0x3c3c3c3c);
  const done = new Map<string, number>();
  let run = first;
  let i = 0;
  let stay = 0;
  for (; i < o.steps && run.screen.type !== 'over' && !(o.floor && R.currentFloor(run) >= o.floor); i++) {
    const d = runData(plain, run);
    const list = actions(run, d, rng);
    if (!list.some((a) => a.on)) stop(run, run.screen.type, seed, i, new Error('no way on'));
    const before = JSON.stringify(run);
    // a step, the same step from the saved run, and what must be true after it
    const press = (a: Act): JourneyRun => {
      try {
        const next = a.go();
        assert.equal(JSON.stringify(run), before, 'an action changed the run it got');
        check(next, runData(plain, next));
        return JSON.parse(JSON.stringify(next));
      } catch (e) {
        return stop(run, a.name, seed, i, e);
      }
    };
    if (rng.next() < o.every) for (const a of list) {
      press(a);
      done.set(a.name, (done.get(a.name) ?? 0) + 1);
    }
    if (run.screen.type === 'duel') {
      try {
        checkDuel(run, d, i % 2 ? 'vi' : 'en');
      } catch (e) {
        stop(run, 'payload', seed, i, e);
      }
    }
    let pool = list;
    if (run.screen.type === 'duel') {
      const x = rng.next();
      const want = x < o.lose ? rng.pick(['lose', 'lose', 'draw', 'surrender', 'cut off']) : x < o.lose + 0.03 ? 'no launch' : x < o.lose + 0.2 ? 'sign' : 'win';
      pool = list.filter((a) => a.name === `duel:${want}`);
      if (!pool.length) pool = list.filter((a) => a.name === 'duel:win');
    } else if (rng.next() > o.greed || stay > 12) {
      const away = list.filter((a) => /:(leave|skip|stop|next)$/.test(a.name));
      pool = away.length ? away : list.filter((a) => a.on);
    }
    const a = rng.pick(pool);
    const next = press(a);
    // the same button pressed after the game was closed and opened again
    const saved: JourneyRun = JSON.parse(before);
    assert.deepEqual(saved, run);
    after?.(run, a.name, next);
    stay = next.screen.type === run.screen.type ? stay + 1 : 0;
    done.set(a.name, (done.get(a.name) ?? 0) + 1);
    run = next;
  }
  return { run, steps: i, done };
}

/** A won deck for the hall: a played run, whatever became of it. */
export const asHall = (plain: JourneyData, run: JourneyRun): HallEntry => ({ ...hallEntry(run), deck: cleanCards(plain, run.deck) });
export { duelModLine };
