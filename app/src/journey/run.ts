// Journey run logic: a pure state machine over JourneyRun. Every action takes the run and returns a new
// run (the input is never changed), so the caller can save it right away (autosave after every step).
// See docs/journey/DESIGN.md §7.

import type {
  EnemyPlan,
  EventEffect,
  EventOutcome,
  FightKind,
  JourneyData,
  JourneyProfile,
  JourneyRecords,
  JourneyRun,
  Lang,
  MapNode,
  RunCard,
  RunScreen,
  Tier,
} from './types.ts';
import { derivedRng, makeRng } from './rng.ts';
import type { Rng } from './rng.ts';
import { cardOf, cloneCard, isExtraDeck, modifyLine, modValue, upgradeOptions, variantKey } from './cards.ts';
import type { UpgradeOption } from './cards.ts';
import { findNode, generateMap, lastFloor, nextChoices } from './map.ts';
import { planEnemy, enemyDef } from './enemies.ts';
import { bundleCards, bundleStock, randomThemedCard, rewardOffers, shopStock } from './rewards.ts';

export const VARIANT_BASE = 1_900_000_000;
/** The engine needs at least one Main Deck card. */
export const MIN_MAIN_DECK = 1;

// ---------------------------------------------------------------- helpers

function clone<T>(x: T): T {
  return JSON.parse(JSON.stringify(x));
}

/** Runs `fn` with the run's RNG and stores the advanced state back. */
function withRng<T>(run: JourneyRun, fn: (rng: Rng) => T): T {
  const rng = makeRng(run.rng);
  const out = fn(rng);
  run.rng = rng.state();
  return out;
}

function fail(msg: string): never {
  throw new Error(`Journey: ${msg}`);
}

function expect<T extends RunScreen['type']>(run: JourneyRun, type: T): Extract<RunScreen, { type: T }> {
  if (run.screen.type !== type) fail(`expected screen ${type}, got ${run.screen.type}`);
  return run.screen as Extract<RunScreen, { type: T }>;
}

function heal(data: JourneyData, run: JourneyRun, amount: number) {
  run.lp = Math.min(data.economy.player_lp_max, run.lp + amount);
}

function mainCount(data: JourneyData, deck: RunCard[]): number {
  return deck.filter((c) => !isExtraDeck(cardOf(data, c.base))).length;
}

function addCards(run: JourneyRun, cards: RunCard[]) {
  for (const c of cards) run.deck.push(cloneCard(c));
  run.stats.cardsAdded += cards.length;
}

/** Removes the cards at these deck indices; fails if the Main Deck would become too small. */
function removeCards(data: JourneyData, run: JourneyRun, indices: number[]): RunCard[] {
  const set = [...new Set(indices)].sort((a, b) => b - a);
  if (set.some((i) => i < 0 || i >= run.deck.length)) fail('card index out of range');
  const left = run.deck.filter((_, i) => !set.includes(i));
  if (mainCount(data, left) < MIN_MAIN_DECK) fail('the Main Deck cannot be emptied');
  const removed = set.map((i) => run.deck[i]);
  run.deck = left;
  return removed;
}

export function currentNode(run: JourneyRun): MapNode | null {
  return run.at ? findNode(run.map, run.at) ?? null : null;
}

export function currentFloor(run: JourneyRun): number {
  return currentNode(run)?.floor ?? 0;
}

function endRun(run: JourneyRun, won: boolean, now: string) {
  run.screen = { type: 'over', won };
  run.endedAt = now;
  run.pendingDuel = false;
}

// ---------------------------------------------------------------- start / map

export function newRun(data: JourneyData, seed: number, now = new Date().toISOString()): JourneyRun {
  const rng = makeRng(seed);
  const map = generateMap(data.economy, rng);
  return {
    version: 1,
    seed,
    rng: rng.state(),
    startedAt: now,
    map,
    at: null,
    path: [],
    lp: data.economy.player_lp_start,
    gold: data.economy.gold.start,
    deck: [...data.starter.main, ...data.starter.extra].map((base) => ({ base, mods: [] })),
    picks: 0,
    usedEnemies: [],
    usedEvents: [],
    screen: { type: 'map' },
    pendingDuel: false,
    stats: {
      fightsWon: 0,
      elitesWon: 0,
      bossesWon: 0,
      turns: 0,
      damageDealt: 0,
      damageTaken: 0,
      goldEarned: 0,
      cardsAdded: 0,
      upgrades: 0,
    },
  };
}

export function availableNodes(run: JourneyRun): MapNode[] {
  return run.screen.type === 'map' ? nextChoices(run.map, run.at) : [];
}

/** Move to a linked node and open its screen. */
export function enterNode(src: JourneyRun, data: JourneyData, nodeId: string): JourneyRun {
  const run = clone(src);
  expect(run, 'map');
  const node = nextChoices(run.map, run.at).find((n) => n.id === nodeId);
  if (!node) fail(`node ${nodeId} is not reachable`);
  run.at = node.id;
  run.path.push(node.id);
  withRng(run, (rng) => {
    switch (node.kind) {
      case 'fight':
      case 'elite':
      case 'boss': {
        const enemy = planEnemy(data, node.kind, node.floor, run.usedEnemies, rng);
        run.usedEnemies.push(enemy.enemyId);
        run.screen = { type: 'duel', nodeId: node.id, enemy };
        break;
      }
      case 'rest':
        run.screen = { type: 'rest', nodeId: node.id };
        break;
      case 'shop':
        run.screen = { type: 'shop', nodeId: node.id, cards: shopStock(data, run.deck, run.picks, rng), removeUsed: false };
        break;
      case 'fusion_shop':
        run.screen = { type: 'fusion_shop', nodeId: node.id, bundles: bundleStock(data, rng) };
        break;
      case 'event': {
        const fresh = data.events.filter((e) => !run.usedEvents.includes(e.id));
        const ev = rng.pick(fresh.length ? fresh : data.events);
        run.usedEvents.push(ev.id);
        run.screen = { type: 'event', nodeId: node.id, eventId: ev.id, choice: null, pick: null, outcome: null };
        break;
      }
    }
  });
  return run;
}

/** Back to the map after a rest, shop or finished event. */
export function leaveNode(src: JourneyRun): JourneyRun {
  const run = clone(src);
  const t = run.screen.type;
  if (t === 'event') {
    const s = expect(run, 'event');
    if (s.pick) fail('the event is waiting for a card choice');
  } else if (t !== 'rest' && t !== 'shop' && t !== 'fusion_shop') {
    fail(`cannot leave screen ${t}`);
  }
  run.screen = { type: 'map' };
  return run;
}

// ---------------------------------------------------------------- duel

export interface DuelPayloadOptions {
  slot: number;
  language: Lang;
  playerName: string;
  duelMat?: string;
  botDifficulty?: number;
}

export interface JourneyVariant {
  code: number;
  base: number;
  mods: [string, number][];
  lines: string[];
}

/** The launchDuel payload of docs/journey/DESIGN.md §6. Variant codes are assigned here, per duel. */
export function buildDuelPayload(run: JourneyRun, data: JourneyData, opts: DuelPayloadOptions) {
  const s = expect(run, 'duel');
  const enemy = s.enemy;
  const variants: JourneyVariant[] = [];
  const codes = new Map<string, number>();
  const codeOf = (c: RunCard): number => {
    if (c.mods.length === 0) return c.base;
    const key = variantKey(c);
    let code = codes.get(key);
    if (code === undefined) {
      code = VARIANT_BASE + variants.length + 1;
      codes.set(key, code);
      variants.push({
        code,
        base: c.base,
        mods: c.mods.map((m) => [m.id, modValue(data, m)] as [string, number]),
        lines: c.mods.map((m) => modifyLine(data, m, opts.language)),
      });
    }
    return code;
  };
  const split = (cards: RunCard[]) => {
    const main: number[] = [];
    const extra: number[] = [];
    for (const c of cards) (isExtraDeck(cardOf(data, c.base)) ? extra : main).push(codeOf(c));
    return { main, extra };
  };
  const player = split(run.deck);
  const bot = split([...enemy.main, ...enemy.extra]);
  const def = enemyDef(data, enemy.enemyId);
  return {
    mode: 'journey' as const,
    slot: opts.slot,
    language: opts.language,
    playerName: opts.playerName,
    botName: opts.language === 'en' ? def.name_en : def.name_vi,
    botAi: def.bot_ai,
    ...(opts.botDifficulty !== undefined ? { botDifficulty: opts.botDifficulty } : {}),
    ...(opts.duelMat ? { duelMat: opts.duelMat } : {}),
    matchMode: false,
    mainIds: player.main,
    extraIds: player.extra,
    sideIds: [] as number[],
    variants,
    botDeckIds: bot,
    playerLp: run.lp,
    botLp: enemy.lp,
    playerLpCap: data.economy.player_lp_max,
  };
}

export type JourneyDuelPayload = ReturnType<typeof buildDuelPayload>;

/** Call (and save the result) right before launchDuel. */
export function markDuelStarted(src: JourneyRun): JourneyRun {
  const run = clone(src);
  expect(run, 'duel');
  run.pendingDuel = true;
  return run;
}

/** The duel could not be launched at all (no duel was played): back to the duel screen, nothing lost. */
export function cancelDuelStart(src: JourneyRun): JourneyRun {
  const run = clone(src);
  expect(run, 'duel');
  run.pendingDuel = false;
  return run;
}

/**
 * launchDuel reports a launch failure as { winner: "surrender" } with no reason; a duel that was
 * opened and then closed has reason "closed" and counts as a loss.
 */
export function isLaunchFailure(result: { winner: string; reason?: string }): boolean {
  return result.winner === 'surrender' && !result.reason;
}

/** On app start: a duel that never reported back was abandoned, which loses the run. */
export function resolveAbandonedDuel(src: JourneyRun, now = new Date().toISOString()): JourneyRun {
  if (!src.pendingDuel || src.screen.type === 'over') return src;
  const run = clone(src);
  endRun(run, false, now);
  return run;
}

export interface DuelOutcome {
  winner: 'player' | 'bot' | 'draw' | 'surrender';
  player_lp: number;
  turns?: number;
  damage_dealt?: number;
  damage_taken?: number;
}

export function applyDuelResult(src: JourneyRun, data: JourneyData, result: DuelOutcome, now = new Date().toISOString()): JourneyRun {
  const run = clone(src);
  const s = expect(run, 'duel');
  run.pendingDuel = false;
  run.stats.turns += result.turns ?? 0;
  run.stats.damageDealt += result.damage_dealt ?? 0;
  run.stats.damageTaken += result.damage_taken ?? 0;
  if (result.winner !== 'player') {
    run.lp = Math.max(0, Math.min(run.lp, result.player_lp));
    endRun(run, false, now);
    return run;
  }
  run.lp = Math.max(1, Math.min(data.economy.player_lp_max, result.player_lp));
  const kind: FightKind = s.enemy.kind;
  if (kind === 'fight') run.stats.fightsWon++;
  else if (kind === 'elite') run.stats.elitesWon++;
  else run.stats.bossesWon++;
  withRng(run, (rng) => {
    const [lo, hi] = data.economy.gold[kind];
    const gold = rng.int(lo, hi);
    run.gold += gold;
    run.stats.goldEarned += gold;
    if (s.enemy.floor >= lastFloor(run.map)) {
      endRun(run, true, now);
      return;
    }
    run.screen = { type: 'reward', nodeId: s.nodeId, source: kind, offers: rewardOffers(data, run.deck, run.picks, kind, rng) };
  });
  return run;
}

// ---------------------------------------------------------------- rewards

/** Take reward `index`: copies_per_pick copies go into the deck. */
export function takeReward(src: JourneyRun, data: JourneyData, index: number): JourneyRun {
  const run = clone(src);
  const s = expect(run, 'reward');
  const offer = s.offers[index] ?? fail(`no reward ${index}`);
  addCards(run, Array.from({ length: data.economy.copies_per_pick }, () => offer.card));
  run.picks++;
  run.screen = { type: 'map' };
  return run;
}

export function skipReward(src: JourneyRun): JourneyRun {
  const run = clone(src);
  expect(run, 'reward');
  run.screen = { type: 'map' };
  return run;
}

// ---------------------------------------------------------------- upgrades (rest, shop, events)

/** Upgrade choices for one deck card. Stable for the same run position, so a preview can be shown. */
export function upgradeChoices(run: JourneyRun, data: JourneyData, cardIndex: number): UpgradeOption[] {
  const card = run.deck[cardIndex] ?? fail(`no card ${cardIndex}`);
  const rng = derivedRng(run.seed, 'upgrade', run.path.length, run.stats.upgrades, variantKey(card));
  return upgradeOptions(data, card, rng);
}

function applyUpgrade(run: JourneyRun, data: JourneyData, cardIndex: number, optionIndex: number): UpgradeOption {
  const opt = upgradeChoices(run, data, cardIndex)[optionIndex] ?? fail(`no upgrade option ${optionIndex}`);
  run.deck[cardIndex] = cloneCard(opt.result);
  run.stats.upgrades++;
  return opt;
}

// ---------------------------------------------------------------- rest

export function restHeal(src: JourneyRun, data: JourneyData): JourneyRun {
  const run = clone(src);
  expect(run, 'rest');
  heal(data, run, data.economy.rest.heal_lp);
  run.screen = { type: 'map' };
  return run;
}

export function restUpgrade(src: JourneyRun, data: JourneyData, cardIndex: number, optionIndex: number): JourneyRun {
  const run = clone(src);
  expect(run, 'rest');
  applyUpgrade(run, data, cardIndex, optionIndex);
  run.screen = { type: 'map' };
  return run;
}

// ---------------------------------------------------------------- shop

export function shopBuyCard(src: JourneyRun, data: JourneyData, index: number): JourneyRun {
  const run = clone(src);
  const s = expect(run, 'shop');
  const offer = s.cards[index] ?? fail(`no shop card ${index}`);
  if (offer.sold) fail('already sold');
  if (run.gold < offer.price) fail('not enough gold');
  run.gold -= offer.price;
  offer.sold = true;
  addCards(run, Array.from({ length: data.economy.copies_per_pick }, () => offer.card));
  run.picks++;
  return run;
}

export function upgradePrice(data: JourneyData, opt: UpgradeOption): number {
  return data.economy.shop.upgrade_price[opt.tier];
}

export function shopUpgrade(src: JourneyRun, data: JourneyData, cardIndex: number, optionIndex: number): JourneyRun {
  const run = clone(src);
  expect(run, 'shop');
  const opt = upgradeChoices(run, data, cardIndex)[optionIndex] ?? fail(`no upgrade option ${optionIndex}`);
  const price = upgradePrice(data, opt);
  if (run.gold < price) fail('not enough gold');
  run.gold -= price;
  applyUpgrade(run, data, cardIndex, optionIndex);
  return run;
}

/** Remove one card (once per shop visit). */
export function shopRemoveCard(src: JourneyRun, data: JourneyData, cardIndex: number): JourneyRun {
  const run = clone(src);
  const s = expect(run, 'shop');
  if (s.removeUsed) fail('card removal already used in this shop');
  const price = data.economy.shop.remove_card;
  if (run.gold < price) fail('not enough gold');
  removeCards(data, run, [cardIndex]);
  run.gold -= price;
  s.removeUsed = true;
  return run;
}

export function shopHeal(src: JourneyRun, data: JourneyData): JourneyRun {
  const run = clone(src);
  expect(run, 'shop');
  const { lp, price } = data.economy.shop.heal;
  if (run.gold < price) fail('not enough gold');
  if (run.lp >= data.economy.player_lp_max) fail('LP already at the maximum');
  run.gold -= price;
  heal(data, run, lp);
  return run;
}

export function buyBundle(src: JourneyRun, data: JourneyData, index: number): JourneyRun {
  const run = clone(src);
  const s = expect(run, 'fusion_shop');
  const offer = s.bundles[index] ?? fail(`no bundle ${index}`);
  if (offer.sold) fail('already sold');
  if (run.gold < offer.price) fail('not enough gold');
  run.gold -= offer.price;
  offer.sold = true;
  addCards(run, bundleCards(data, offer));
  return run;
}

// ---------------------------------------------------------------- events

/** Why a choice cannot be taken now, or null when it can. */
export function eventChoiceBlocked(run: JourneyRun, data: JourneyData, effect: EventEffect): string | null {
  if (effect.lose_lp && run.lp <= effect.lose_lp) return 'lp';
  if (effect.coin && run.gold < effect.coin.cost_gold) return 'gold';
  if (effect.remove_card && mainCount(data, run.deck) - effect.remove_card < MIN_MAIN_DECK) return 'deck';
  if ((effect.upgrade_choose || effect.upgrade_random) && !run.deck.some((_, i) => upgradeChoices(run, data, i).length)) {
    return 'upgrade';
  }
  return null;
}

function emptyOutcome(): EventOutcome {
  return { goldDelta: 0, lpDelta: 0, cardsAdded: [], cardsRemoved: [], upgraded: [] };
}

export function eventChoose(src: JourneyRun, data: JourneyData, choice: number): JourneyRun {
  const run = clone(src);
  const s = expect(run, 'event');
  if (s.choice !== null) fail('a choice was already made');
  const ev = data.events.find((e) => e.id === s.eventId) ?? fail(`unknown event ${s.eventId}`);
  const effect = ev.choices[choice]?.effect ?? fail(`no choice ${choice}`);
  if (eventChoiceBlocked(run, data, effect)) fail('choice not available');
  s.choice = choice;
  const out = emptyOutcome();
  const lp0 = run.lp;
  const gold0 = run.gold;

  if (effect.lose_lp) run.lp = Math.max(1, run.lp - effect.lose_lp);
  if (effect.heal_lp) heal(data, run, effect.heal_lp);
  if (effect.gain_gold && !effect.remove_card) run.gold += effect.gain_gold;
  withRng(run, (rng) => {
    if (effect.coin) {
      run.gold -= effect.coin.cost_gold;
      const win = rng.next() < 0.5;
      if (win) run.gold += effect.coin.win_gold;
      out.coin = win ? 'win' : 'lose';
    }
    if (effect.random_card) {
      for (let i = 0; i < effect.random_card; i++) {
        const card = randomThemedCard(data, run.deck, run.picks, rng);
        if (!card) continue;
        const copies = Array.from({ length: data.economy.copies_per_pick }, () => card);
        addCards(run, copies);
        out.cardsAdded.push(...copies.map(cloneCard));
      }
    }
    if (effect.upgrade_random) {
      for (let i = 0; i < effect.upgrade_random; i++) {
        const idx = run.deck.map((_, j) => j).filter((j) => upgradeChoices(run, data, j).length);
        if (!idx.length) break;
        const j = rng.pick(idx);
        const opts = upgradeChoices(run, data, j);
        const opt = applyUpgrade(run, data, j, rng.int(0, opts.length - 1));
        out.upgraded.push(cloneCard(opt.result));
      }
    }
    if (effect.reward_tier) {
      run.screen = {
        type: 'reward',
        nodeId: s.nodeId,
        source: 'event',
        offers: rewardOffers(data, run.deck, run.picks, 'event', rng, effect.reward_tier as Tier),
      };
    }
  });
  out.lpDelta = run.lp - lp0;
  out.goldDelta = run.gold - gold0;
  if (run.screen.type === 'reward') return run; // the event continues as a reward choice

  if (effect.duplicate_card) s.pick = { action: 'duplicate', count: effect.duplicate_card };
  else if (effect.remove_card) s.pick = { action: 'remove', count: effect.remove_card };
  else if (effect.upgrade_choose) s.pick = { action: 'upgrade', count: effect.upgrade_choose };
  s.outcome = out;
  return run;
}

/**
 * Answer the event's card choice. `cards` are deck indices (exactly pick.count of them);
 * for an upgrade, `options[i]` is the upgradeChoices index for cards[i].
 */
export function eventPick(src: JourneyRun, data: JourneyData, cards: number[], options: number[] = []): JourneyRun {
  const run = clone(src);
  const s = expect(run, 'event');
  const pick = s.pick ?? fail('the event is not waiting for a card choice');
  const ev = data.events.find((e) => e.id === s.eventId)!;
  const effect = ev.choices[s.choice!].effect;
  if (cards.length !== pick.count || new Set(cards).size !== cards.length) fail(`choose exactly ${pick.count} different cards`);
  const out = s.outcome ?? emptyOutcome();
  if (pick.action === 'duplicate') {
    const copies = cards.map((i) => cloneCard(run.deck[i] ?? fail(`no card ${i}`)));
    addCards(run, copies);
    out.cardsAdded.push(...copies);
  } else if (pick.action === 'remove') {
    out.cardsRemoved.push(...removeCards(data, run, cards));
    if (effect.gain_gold) {
      run.gold += effect.gain_gold;
      out.goldDelta += effect.gain_gold;
    }
  } else {
    cards.forEach((i, k) => out.upgraded.push(cloneCard(applyUpgrade(run, data, i, options[k] ?? 0).result)));
  }
  s.pick = null;
  s.outcome = out;
  return run;
}

// ---------------------------------------------------------------- profile

export function emptyRecords(): JourneyRecords {
  return { runs: 0, wins: 0, losses: 0, bestFloor: 0, bestWinLp: 0, mostFightsWon: 0 };
}

export function emptyJourneyProfile(): JourneyProfile {
  return { run: null, records: emptyRecords() };
}

function recordRun(rec: JourneyRecords, run: JourneyRun): JourneyRecords {
  const won = run.screen.type === 'over' && run.screen.won;
  const fights = run.stats.fightsWon + run.stats.elitesWon + run.stats.bossesWon;
  return {
    runs: rec.runs + 1,
    wins: rec.wins + (won ? 1 : 0),
    losses: rec.losses + (won ? 0 : 1),
    bestFloor: Math.max(rec.bestFloor, currentFloor(run)),
    bestWinLp: won ? Math.max(rec.bestWinLp, run.lp) : rec.bestWinLp,
    mostFightsWon: Math.max(rec.mostFightsWon, fights),
  };
}

/**
 * Store a new state of the run in the journey profile. Records are updated once, when the run
 * reaches its end screen. Pass null to close a finished run (or give up an unfinished one, a loss).
 */
export function commitRun(profile: JourneyProfile | undefined, run: JourneyRun | null, now = new Date().toISOString()): JourneyProfile {
  const prev = profile ?? emptyJourneyProfile();
  let records = prev.records;
  let next = run;
  if (run === null && prev.run && !prev.run.endedAt) {
    // giving up a run in progress counts as a loss
    const lost = clone(prev.run);
    endRun(lost, false, now);
    records = recordRun(records, lost);
  } else if (run && run.endedAt && !(prev.run && prev.run.endedAt && prev.run.seed === run.seed)) {
    records = recordRun(records, run);
  }
  return { run: next, records };
}

/** Enemy shown on the duel screen. */
export function duelEnemy(run: JourneyRun): EnemyPlan | null {
  return run.screen.type === 'duel' ? run.screen.enemy : null;
}
