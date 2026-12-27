// Journey run logic: a pure state machine over JourneyRun. Every action takes the run and returns a new
// run (the input is never changed), so the caller can save it right away (autosave after every step).
// See docs/journey/DESIGN.md §7.

import type {
  EnemyPlan,
  EnvDef,
  EnvInst,
  EventDef,
  EventEffect,
  EventOutcome,
  CampResult,
  ParcelResult,
  FightKind,
  HallEntry,
  JourneyData,
  JourneyProfile,
  JourneyRecords,
  JourneyRun,
  JourneyRunSummary,
  NodeKind,
  Lang,
  MapNode,
  Moment,
  WonderResult,
  ModInst,
  ModOffer,
  Nemesis,
  ComboGift,
  PackCombo,
  PackDef,
  RewardSource,
  Offer,
  RunCard,
  RunRules,
  RunScreen,
  Tier,
} from './types.ts';
import { JOURNEY_HISTORY_MAX, RUN_VERSION } from './types.ts';
import { derivedRng, makeRng } from './rng.ts';
import type { Rng } from './rng.ts';
import {
  canAddMod,
  canTakeMod,
  cardOf,
  cardView,
  cloneCard,
  groupDeck,
  grownBy,
  hasDebuff,
  modFits,
  isPlain,
  countedGold,
  goldTotal,
  isDebuff,
  isExtraDeck,
  cardTier,
  modOffers,
  duelModLine,
  duelModValue,
  modValue,
  rollDebuff,
  rollNewMod,
  rollSharedMod,
  variantKey,
} from './cards.ts';
import { findNode, generateMap, lastFloor, makeFloors, nextChoices } from './map.ts';
import { assignFoes, landEnv, placeSpecials, planEnemy, enemyDef, refreshFoes, strengthOf } from './enemies.ts';
import { FRIEND_CARDS } from './bonds.ts';
import { KEEP_PRICE, LIGHT_PAY, PARCEL_CHANCE, parcelDef, PARCELS } from './parcels.ts';
import { GUEST_CHANCE, GUESTS, OFFER_BOND, SIT_BOND, type CampGain } from './camp.ts';
import { SHADOW_ROUND } from './hall.ts';
import { hasTwist, twistMutations } from './twists.ts';
import { EGG_FIGHTS, HATCHLINGS, wonderDef, type WonderGain } from './wonders.ts';
import { ALLY_PCT, armNemesis, canBeNemesis, cleanCards, prizeCard } from './nemesis.ts';
import { roadKnown } from './repair.ts';
import type { LandFoes } from './enemies.ts';
import { chapterDef, chapterFloors, depthOf, lawAt, MUTATIONS, POWER_OF, regionDef, REGIONS, stageAt, stageFloors } from './world.ts';
import { knobsOf, runData } from './tune.ts';
import { modCap, sharesOfLeft } from './abyss.ts';
import { soulDef } from './heroes.ts';
import { botDifficulty, journeyDifficulty, type BotModeSetting } from '../utils/botMode.ts';
import { RELICS, relicDef } from './relics.ts';
import type { RelicRarity } from './relics.ts';
import { contractDef, rollContracts } from './contracts.ts';
import { notable } from './chronicle.ts';
import { GAME_KINDS, newGame, playGame, SLOT_BET } from './games.ts';
import type { GameAction } from './games.ts';
import { settleRun } from './meta.ts';
import { deckCheck, ensureJobs, formulasDone, formulasWith, linkOffers, linksIn, type Why } from './synergy.ts';
import { bundleCards, bundleStock, randomThemedCard, rewardOffers, shopStock } from './rewards.ts';
import {
  envWeight,
  combineEnv,
  enemySlots,
  envDef,
  fieldIds,
  giftPoolIds,
  nextTier,
  harmIds,
  handBonus,
  pickEnvAt,
  playerPoolIds,
  ratesOn,
  RULE_BASE,
  rollEnvs,
  rollEnvTier,
  ruleCards,
  broadPoolIds,
  envValue as sigilValue,
} from './env.ts';
import { TIERS } from './types.ts';
import { ruleId } from './cards.ts';

export const VARIANT_BASE = 1_900_000_000;

/** Buffs whose rules live here rather than in the duel script. */
const TEMPERING = 'B49'; // a permanent mod at the start of each duel
const LEGACY = 'B50'; // a card to the GY: its copies get a mod (script, from data rolled here)
const BLESSING = 'B51'; // the first draw of each turn gets a mod (script, from data rolled here)
const SMITH = 'B52'; // one more "add a mod" offer, one tier higher
// gold (B53 Golden Might is all script: the duel gets its total for the gold held)
const INTEREST = 'B54'; // a won duel: + % of the gold held (as far as it counts)
const BOUNTY = 'B55'; // a won duel: gold = % of the damage dealt, up to BOUNTY_COUNTS of it
const BOUNTY_COUNTS = 5000;
const RANSOM = 'B56'; // the first lost duel: all gold for 1 LP, once per run
const GOLD_ARMOR = 'B57'; // duel start: LP per 100 gold held
const EVERGREEN = 'B143'; // a won duel: more max LP, for good
const CHEST = 'B173'; // random cards of the whole game (script, from data rolled here)
/** Sigils a second copy of which does nothing: the Twin Mirror waits for another one. */
export const ONE_IS_ENOUGH = [SMITH, RANSOM, 'B58', 'B146', 'B158', 'B175'];

const owns = (run: JourneyRun, id: string) => run.env.some((e) => e.id === id);
/** Combined value of an owned buff (0 when not owned). */
const envValue = (data: JourneyData, run: JourneyRun, id: string) => combineEnv(data, run.env).find((c) => c.id === id)?.value ?? 0;
/** Owned buffs as the pools see them: a used Ransom still counts as owned, so it is never offered again. */
const ownedForPools = (run: JourneyRun): EnvInst[] => (run.ransomUsed ? [...run.env, { id: RANSOM, tier: 2 }] : run.env);
/** LP the player starts the next duel with (Golden Armor heals up to max LP). */
export function duelStartLp(data: JourneyData, run: JourneyRun): number {
  return Math.min(run.maxLp, run.lp + goldTotal(envValue(data, run, GOLD_ARMOR), run.gold));
}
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

function heal(run: JourneyRun, amount: number) {
  run.lp = Math.min(run.maxLp, run.lp + amount);
}

/** `pct` percent of the run's max LP. */
export function lpShare(run: JourneyRun, pct: number): number {
  return Math.floor((run.maxLp * pct) / 100);
}

function raiseMaxLp(run: JourneyRun, amount: number) {
  run.maxLp += amount;
  run.lp += amount;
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
  if (run.rules) run.lost = [...(run.lost ?? []), ...removed].slice(-12);
  return removed;
}

export function currentNode(run: JourneyRun): MapNode | null {
  return run.at ? findNode(run.map, run.at) ?? null : null;
}

export function currentFloor(run: JourneyRun): number {
  return currentNode(run)?.floor ?? 0;
}

/** Notes something for the tale of this run (chronicle.ts). */
function note(run: JourneyRun, m: Omit<Moment, 'f'>) {
  const f = currentFloor(run);
  const log = (run.log ??= []);
  // a wonder that is asked again only counts once
  const last = log[log.length - 1];
  if (m.k === 'wonder' && last?.k === 'wonder' && last.f === f) log.pop();
  log.push({ ...m, f });
}

/** Back to the map, or to the next screen that waits (relics, the next land, a scene of the story). */
function toMap(run: JourneyRun) {
  let next = run.queue?.shift();
  while (next?.type === 'relic_pick') {
    // a relic of the screen before may have brought one of these
    next.offers = next.offers.filter((id) => !run.relics?.some((r) => r.id === id));
    if (next.offers.length) break;
    next = run.queue?.shift();
  }
  if (run.queue && !run.queue.length) delete run.queue;
  run.screen = next ?? parcelOffer(run) ?? { type: 'map' };
}

/** Strength of the floor the player is on (its depth in the lands). */
export const strengthNow = (run: JourneyRun): number => {
  const n = currentNode(run);
  return n ? strengthOf(n) : 1;
};

/** Pays `price` in gold; with Blood Pact (or Marik) LP make up for missing gold, 10 for 1. */
function pay(run: JourneyRun, data: JourneyData, price: number) {
  const lp = lpPrice(run, data, price);
  if (lp === null) fail('not enough gold');
  run.gold -= Math.min(run.gold, price);
  run.lp -= lp;
}
/** LP a purchase takes on top of the gold held; null when it cannot be paid. */
export function lpPrice(run: JourneyRun, data: JourneyData, price: number): number | null {
  if (run.gold >= price) return 0;
  if (!knobsOf(data).payWithLp) return null;
  const lp = (price - run.gold) * 10;
  return lp < run.lp ? lp : null;
}

function endRun(run: JourneyRun, won: boolean, now: string) {
  delete run.queue;
  run.screen = { type: 'over', won };
  run.endedAt = now;
  run.pendingDuel = false;
}

// ---------------------------------------------------------------- start / map

export interface NewRunOptions {
  /** none: the classic journey */
  rules?: RunRules;
  /** the last won run, for the Shadow */
  shadow?: JourneyRun['shadow'];
  /** the enemy who ended an earlier run (not in a daily run: that one is the same for everybody) */
  nemesis?: Nemesis;
  /** arena: the deck that fights */
  hall?: HallEntry;
  /** relic waiting at the start (raid.ts), not in a daily run or on a friend's page */
  boon?: string;
  /** scenes to open with */
  scenes?: string[];
  /** endgames solved before (not in a daily run) */
  solved?: string[];
}

export function newRun(plain: JourneyData, seed: number, now = new Date().toISOString(), opts: NewRunOptions = {}): JourneyRun {
  if (opts.rules) return newLandRun(plain, seed, now, opts as NewRunOptions & { rules: RunRules });
  const data = plain;
  const rng = makeRng(seed);
  const map = generateMap(data.economy, rng);
  placeSpecials(data, map, rng);
  assignFoes(data, map, rng);
  const offers = packOffers(data, rng);
  return {
    version: RUN_VERSION,
    seed,
    rng: rng.state(),
    startedAt: now,
    map,
    at: null,
    path: [],
    lp: data.economy.player_lp_start,
    maxLp: data.economy.player_lp_start,
    lpBought: 0,
    env: [],
    gold: data.economy.gold.start,
    // the deck is built by opening the starting packs (startPacks below)
    deck: [],
    picks: 0,
    usedEnemies: [],
    usedEvents: [],
    screen: { type: 'start_pack', round: 1, offers, opened: null },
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
      modsAdded: 0,
    },
  };
}

// ---------------------------------------------------------------- lands (docs/journey/AI_MODIFY.md)

const hasRelic = (run: JourneyRun, id: string) => !!run.relics?.some((r) => r.id === id && r.left !== 0);
/** Uses up one charge of a relic; false when it has none left. */
function useRelic(run: JourneyRun, id: string): boolean {
  const r = run.relics?.find((x) => x.id === id && (x.left ?? 0) > 0);
  if (!r) return false;
  r.left!--;
  return true;
}
/** A sigil the player picked; the Twin Mirror doubles it. */
function takeSigil(run: JourneyRun, env: EnvInst) {
  run.env.push(env);
  if (!ONE_IS_ENOUGH.includes(env.id) && useRelic(run, 'twin_mirror')) run.env.push({ ...env });
}

/** The cards the soul offers a friend: level 3 and 4 bring a mod each (bonds.ts). */
export function friendCards(data: JourneyData, soul: string, level: number, seed: number): RunCard[] {
  if (level < 2) return [];
  const rng = makeRng(seed ^ 0x50a1);
  return (FRIEND_CARDS[soul] ?? [])
    .filter((base) => data.cards.has(base))
    .map((base) => {
      const card: RunCard = { base, mods: [] };
      for (const tier of (['B', 'A'] as Tier[]).slice(0, level - 2)) {
        const mod = canAddMod(data, card) ? modAtMost(data, card, tier, rng) : null;
        if (mod) card.mods = [...card.mods, mod];
      }
      return card;
    });
}

/** Take card `index` of the soul, or none (null). */
export function friendPick(src: JourneyRun, index: number | null): JourneyRun {
  const run = clone(src);
  const s = expect(run, 'friend_pick');
  if (index !== null) run.deck.push(cloneCard(s.cards[index] ?? fail(`no card ${index}`)));
  toMap(run);
  return run;
}

function newLandRun(plain: JourneyData, seed: number, now: string, opts: NewRunOptions & { rules: RunRules }): JourneyRun {
  const { rules } = opts;
  const chapter = chapterDef(rules.chapter);
  if (chapter.classic) fail('the classic journey has no rules');
  const data = runData(plain, { rules });
  const rng = makeRng(seed);
  if (chapter.arena) return newArenaRun(plain, data, seed, now, opts, rng);
  const gifts = rules.daily ? [] : friendCards(data, rules.soul, rules.bond ?? 0, seed);
  const grudge = opts.nemesis && !rules.daily && !rules.guest ? cleanCards(plain, opts.nemesis.cards) : undefined;
  const run: JourneyRun = {
    version: RUN_VERSION,
    seed,
    rng: 0,
    startedAt: now,
    rules: clone(rules),
    map: [],
    at: null,
    path: [],
    lp: data.economy.player_lp_start,
    maxLp: data.economy.player_lp_start,
    lpBought: 0,
    env: [],
    gold: data.economy.gold.start,
    deck: [...(chapter.id === 'academy' ? [POLYMERIZATION, POLYMERIZATION].map((base): RunCard => ({ base, mods: [] })) : [])],
    picks: 0,
    usedEnemies: [],
    usedEvents: [],
    stages: [],
    relics: [],
    queue: [],
    lives: (hasTwist(rules, 'nine') ? 9 : (chapter.lives ?? 0)) + ((rules.perks.will ?? 0) > 0 ? 1 : 0),
    ...(opts.shadow ? { shadow: clone(opts.shadow) } : {}),
    ...(opts.solved?.length && !rules.daily ? { puzzles: [...opts.solved] } : {}),
    ...(grudge?.length ? { nemesis: { ...clone(opts.nemesis!), cards: grudge } } : {}),
    screen: { type: 'start_pack', round: 1, offers: packOffers(data, rng), opened: null },
    pendingDuel: false,
    stats: { fightsWon: 0, elitesWon: 0, bossesWon: 0, turns: 0, damageDealt: 0, damageTaken: 0, goldEarned: 0, cardsAdded: 0, modsAdded: 0 },
  };
  // the bargain with the soul, and the curse of the darkness
  const curse = () => run.env.push(newCurse(data, run, rng));
  if (rules.soul === 'bakura') {
    run.env.push(envAt(data, giftPoolIds(data, []), 2, rng));
    curse();
  }
  if (rules.level >= 8) curse();
  if (hasTwist(rules, 'rich')) run.gold += 800;
  if (hasTwist(rules, 'packed')) for (const id of relicOffers(run, rng, 3)) gainRelic(plain, run, id, rng);
  if (hasTwist(rules, 'legend')) run.env.push(rollLegendary(data, run, rng));
  if (hasTwist(rules, 'gods')) run.deck.push(...GODS.filter((id) => data.cards.has(id)).map((base): RunCard => ({ base, mods: [] })));
  if (hasTwist(rules, 'spill')) {
    const pool = [...new Set(data.packs.flatMap((p) => p.cards))].filter((id) => data.cards.has(id) && !isExtraDeck(cardOf(data, id)));
    for (const base of packDraw(data, pool, 40, rng)) {
      const card: RunCard = { base, mods: [] };
      const mod = packMod(data, card, rng);
      run.deck.push(mod ? { base, mods: [mod] } : card);
    }
    run.screen = endDraft(run, data, rng);
  }
  if (opts.boon && relicDef(opts.boon) && !rules.daily && !rules.guest && !run.relics!.some((r) => r.id === opts.boon)) gainRelic(plain, run, opts.boon, rng);
  if (rules.soul === 'phantom_duelist') for (const id of relicOffers(run, rng, 1, 'rare')) gainRelic(plain, run, id, rng);
  const queue: RunScreen[] = [];
  if ((rules.perks.heirloom ?? 0) > 0) queue.push({ type: 'relic_pick', source: 'start', offers: relicOffers(run, rng, 3, 'common'), skip: 0 });
  queue.push({ type: 'crossroads', offers: landOffers(data, run, rng) });
  const scenes = opts.scenes ?? [];
  // the story first, then the card of the soul, then the packs (which look at the deck)
  const [opening, ...rest]: RunScreen[] = [
    ...scenes.map((scene): RunScreen => ({ type: 'story', scene })),
    ...(gifts.length ? [{ type: 'friend_pick', cards: gifts } as RunScreen] : []),
    run.screen,
  ];
  queue.unshift(...rest);
  run.screen = opening;
  run.queue = queue;
  run.rng = rng.state();
  return run;
}
const POLYMERIZATION = 24094653;
/** A harmful sigil the player does not carry yet (any one once they carry them all). */
function newCurse(data: JourneyData, run: JourneyRun, rng: Rng): EnvInst {
  const all = harmIds(data);
  const fresh = all.filter((id) => !owns(run, id));
  return { id: rng.pick(fresh.length ? fresh : all), tier: 0 };
}

/** The arena: no draft, the deck, sigils and relics of a won run are there from the start. */
function newArenaRun(plain: JourneyData, data: JourneyData, seed: number, now: string, opts: NewRunOptions & { rules: RunRules }, rng: Rng): JourneyRun {
  const e = opts.hall ?? fail('the arena needs a won deck');
  const deck = cleanCards(plain, e.deck);
  if (mainCount(plain, deck) < 20) fail('this deck cannot fight any more');
  const lp = e.maxLp || data.economy.player_lp_start + 3000;
  const run: JourneyRun = {
    version: RUN_VERSION,
    seed,
    rng: 0,
    startedAt: now,
    rules: { ...clone(opts.rules), soul: e.soul, hall: e.id },
    map: [],
    at: null,
    path: [],
    ...(e.packs?.length ? { packPicks: [...e.packs] } : {}),
    lp,
    maxLp: lp,
    lpBought: 0,
    env: clone(e.env.filter((x) => plain.envDefs.has(x.id))),
    gold: data.economy.gold.start,
    deck,
    // rewards look at the deck, as late in a run
    picks: 20,
    usedEnemies: [],
    usedEvents: [],
    stages: [],
    relics: e.relics.flatMap((id) => relicDef(id) ?? []).map((r) => ({ id: r.id, ...(r.charges ? { left: r.charges } : {}) })),
    queue: [],
    lives: 0,
    ...(opts.shadow ? { shadow: clone(opts.shadow) } : {}),
    screen: { type: 'map' },
    pendingDuel: false,
    stats: { fightsWon: 0, elitesWon: 0, bossesWon: 0, turns: 0, damageDealt: 0, damageTaken: 0, goldEarned: 0, cardsAdded: 0, modsAdded: 0 },
  };
  run.queue = [...(opts.scenes ?? []).map((scene): RunScreen => ({ type: 'story', scene })), { type: 'crossroads', offers: landOffers(data, run, rng) }];
  toMap(run);
  run.rng = rng.state();
  return run;
}

/** Arena: the round that comes next (1, 2, ...). */
const nextRound = (run: JourneyRun) => run.stages!.length + 1;
/** Who may be the boss of `region` as the next land. */
export function landBosses(run: JourneyRun, region: string): string[] {
  const chapter = chapterDef(run.rules!.chapter);
  if (chapter.arena && nextRound(run) % SHADOW_ROUND === 0) return ['shadow'];
  const own = stageAt(chapter, run.stages!.length)?.boss;
  return own ? [own] : regionDef(region).bosses;
}

/** Relics that only do something in the lands to come. */
const FOR_LATER = ['horn', 'treasure_map', 'compass', 'quill', 'bank', 'gem_eye'];
/** Would this relic do nothing for the rest of the run? It is not offered then. */
function tooLate(run: JourneyRun, id: string): boolean {
  const chapter = chapterDef(run.rules!.chapter);
  // the Star Gate already goes everywhere
  if (id === 'boots') return hasRelic(run, 'gate');
  // the arena knows no special enemies and hardly any elite
  if (chapter.arena && (id === 'horn' || id === 'trophy')) return true;
  return FOR_LATER.includes(id) && !!run.stages?.length && !!stageAt(chapter, run.stages.length - 1)?.final;
}

/** Lands to choose from for the next stage: ones not crossed yet; a last stage always shows all of its own. */
function landOffers(data: JourneyData, run: JourneyRun, rng: Rng): string[] {
  const chapter = chapterDef(run.rules!.chapter);
  const stage = stageAt(chapter, run.stages!.length) ?? fail('the chapter has no more lands');
  const crossed = run.stages!.map((s) => s.region);
  const last = crossed[crossed.length - 1];
  if (chapter.arena && nextRound(run) % SHADOW_ROUND === 0) return ['void'];
  let pool = stage.pool.filter((id) => !(chapter.arena ? crossed.slice(-6) : crossed).includes(id));
  if (pool.length < 2 && !stage.final) pool = stage.pool.filter((id) => id !== last);
  const want = stage.final ? pool.length : knobsOf(data).regionChoices;
  return rng.shuffle(pool).slice(0, Math.max(1, want));
}

/** What every enemy of the run carries: the mutations of a daily run, and in the tower one more per land from the 3rd on. */
export function mutationsOf(run: JourneyRun): string[] {
  const own = [...(run.rules?.mutations ?? []), ...twistMutations(run.rules?.twists)];
  if (!run.rules || !chapterDef(run.rules.chapter).endless) return own;
  const lands = run.stages?.length ?? 0;
  const n = Math.max(0, chapterDef(run.rules.chapter).arena ? Math.floor((lands - 1) / 3) : lands - 2);
  // the order differs from run to run
  const order = makeRng(run.seed ^ 0x5eed).shuffle(MUTATIONS);
  return [...new Set([...own, ...order.slice(0, n)])];
}

/** The land the player is in (or about to enter). */
export const currentStage = (run: JourneyRun) => run.stages?.[run.stages.length - 1] ?? null;

function landFoes(run: JourneyRun): LandFoes | undefined {
  const s = currentStage(run);
  if (!s) return undefined;
  const r = regionDef(s.region);
  return { pools: { fight: r.fights, elite: r.elites, boss: [s.boss] }, mutations: mutationsOf(run) };
}

/** Draws the floors of a land after the ones already on the map. */
function enterLand(data: JourneyData, run: JourneyRun, region: string, rng: Rng) {
  const chapter = chapterDef(run.rules!.chapter);
  const stage = stageAt(chapter, run.stages!.length) ?? fail('the chapter has no more lands');
  const def = regionDef(region);
  const from = run.map.length + 1;
  const to = from + stage.floors - 1;
  const boss = rng.pick(landBosses(run, region));
  run.stages!.push({ region, from, to, boss, law: lawAt(region, depthOf(chapter, from)) });
  const k = knobsOf(data);
  const specs = stageFloors(stage.floors, from, from === 1, k.treasure > 0 ? { treasure: k.treasure } : {});
  const floors = makeFloors({ floors: specs, max_edges_per_node: data.economy.map.max_edges_per_node }, rng, run.map);
  let specials = 0;
  for (const nodes of floors) {
    for (const n of nodes) {
      if (n.kind === 'event' && hasTwist(run.rules, 'casino')) n.kind = 'game';
      if (n.kind === 'fight' && n.floor > 1 && hasTwist(run.rules, 'champions')) n.kind = 'elite';
      n.depth = depthOf(chapter, n.floor);
      if (n.kind === 'boss' && stage.final) n.final = true;
      const spec = data.enemies.special;
      if (!spec || n.kind !== 'fight' || n.depth < spec.from_floor || specials > k.specials) continue;
      if (rng.next() < spec.chance * (1 + 4 * k.specials)) {
        n.special = true;
        specials++;
      }
    }
  }
  placeWonder(region, floors, rng);
  run.map.push(...floors);
  assignFoes(data, floors, rng, landFoes(run), run.usedEnemies.slice(-6));
  placeNemesis(data, run, floors, rng);
  if (hasRelic(run, 'quill')) modRandomCards(data, run, rng, 2, 'B');
  if (hasRelic(run, 'gem_eye')) run.env.push(...rollEnvs(data, giftPoolIds(data, ownedForPools(run)), 1, ratesOn(data.env.rates.reward, depthOf(chapter, from)), rng, 1));
}

/** The wonder of the land, on one of its middle floors, always with another way past it. */
function placeWonder(region: string, floors: MapNode[][], rng: Rng) {
  if (!wonderDef(region) || floors.length < 6) return;
  const spots = floors.slice(1, floors.length - 3).filter((nodes) => nodes.length > 1).flatMap((nodes) => nodes.filter((n) => !n.special));
  const soft = spots.filter((n) => n.kind === 'event' || n.kind === 'game' || n.kind === 'fight');
  if (spots.length) rng.pick(soft.length ? soft : spots).kind = 'wonder';
}

/** The enemy with a grudge waits on a fight of every land until the player takes it on: always on a floor with another
 * way, and not on the very first floors of a run. */
function placeNemesis(data: JourneyData, run: JourneyRun, floors: MapNode[][], rng: Rng) {
  const n = run.nemesis;
  const stage = currentStage(run)!;
  if (!n || n.done || stage.boss === n.id) return;
  const from = stage.from + (stage.from === 1 ? 3 : 1);
  const spots = floors.filter((nodes) => nodes.length > 1 && nodes[0].floor >= from).flatMap((nodes) => nodes.filter((x) => x.kind === 'fight' && !x.special));
  if (!spots.length) return;
  const node = rng.pick(spots);
  node.nemesis = true;
  node.foe = { enemyId: n.id, env: landEnv(data, n.id, 'elite', strengthOf(node), rng, false, mutationsOf(run)) };
  // nobody else in the land wears its face
  refreshFoes(data, floors, 0, [n.id], rng, landFoes(run));
}

/** The law land `region` would have if it were entered at floor `from`. */
export const lawFor = (run: JourneyRun, region: string, from: number): EnvInst => lawAt(region, depthOf(chapterDef(run.rules!.chapter), from));

/** Crossroads: enter land `index`. */
export function pickLand(src: JourneyRun, data: JourneyData, index: number): JourneyRun {
  const run = clone(src);
  const s = expect(run, 'crossroads');
  const region = s.offers[index] ?? fail(`no land ${index}`);
  withRng(run, (rng) => enterLand(data, run, region, rng));
  toMap(run);
  return run;
}

/** The story scene was read. */
export function storyNext(src: JourneyRun): JourneyRun {
  const run = clone(src);
  expect(run, 'story');
  toMap(run);
  return run;
}

// ---- relics

/** `n` relics the run does not have: from a chest mostly common ones, or all of one rarity. */
export function relicOffers(run: JourneyRun, rng: Rng, n: number, rarity?: RelicRarity): string[] {
  const have = new Set((run.relics ?? []).map((r) => r.id));
  const out: string[] = [];
  const left = () => RELICS.filter((r) => !have.has(r.id) && !out.includes(r.id) && !tooLate(run, r.id));
  while (out.length < n) {
    const want: RelicRarity = rarity ?? (rng.next() < 0.6 ? 'common' : 'rare');
    let pool = left().filter((r) => r.rarity === want);
    if (!pool.length) pool = left().filter((r) => r.rarity !== 'boss');
    if (!pool.length) break;
    out.push(rng.pick(pool).id);
  }
  return out;
}

/** A mod of `tier` (or the nearest lower one) on `n` random cards. */
function modRandomCards(data: JourneyData, run: JourneyRun, rng: Rng, n: number, tier: Tier): RunCard[] {
  const out: RunCard[] = [];
  for (const i of rng.shuffle(run.deck.map((_, j) => j))) {
    if (out.length >= n) break;
    if (!canAddMod(data, run.deck[i])) continue;
    const mod = modAtMost(data, run.deck[i], tier, rng);
    if (!mod) continue;
    run.deck[i] = { ...cloneCard(run.deck[i]), mods: [...run.deck[i].mods, mod] };
    run.stats.modsAdded++;
    out.push(run.deck[i]);
  }
  // a rest site or shop that is open or waits (behind a guest) may offer a mod for a card as it was before
  const now = new Set(run.deck.map(variantKey));
  const fresh = (offers: ModOffer[]) => {
    const kept = offers.filter((o) => now.has(o.key));
    if (kept.length === offers.length) return offers;
    const more = rollModOffers(data, run, rng).filter((o) => !kept.some((k) => k.key === o.key));
    return [...kept, ...more].slice(0, offers.length);
  };
  for (const x of [run.screen, ...(run.queue ?? [])]) {
    if (x?.type === 'rest') x.offers = fresh(x.offers);
    else if (x?.type === 'shop') x.modOffers = fresh(x.modOffers);
  }
  return out;
}

function gainRelic(data: JourneyData, run: JourneyRun, id: string, rng: Rng) {
  const def = relicDef(id) ?? fail(`unknown relic ${id}`);
  if (run.relics!.some((r) => r.id === id)) fail(`relic ${id} is already owned`);
  run.relics!.push({ id, ...(def.charges ? { left: def.charges } : {}) });
  switch (id) {
    case 'herb':
      raiseMaxLp(run, 1000);
      break;
    case 'pouch':
      run.gold += 200;
      run.stats.goldEarned += 200;
      break;
    case 'dragon_heart':
      raiseMaxLp(run, 3500);
      break;
    case 'feather':
      run.lives = (run.lives ?? 0) + 1;
      break;
    case 'star':
      run.lives = (run.lives ?? 0) + 1;
      run.lp = run.maxLp;
      break;
    case 'incense':
      for (const other of relicOffers(run, rng, 2)) gainRelic(data, run, other, rng);
      run.env.push(...rollEnvs(data, harmIds(data), 1, [0, 1, 0, 0], rng));
      break;
    case 'forbidden_book':
      modRandomCards(data, run, rng, 3, 'S');
      run.maxLp = Math.max(MIN_MAX_LP, run.maxLp - 1500);
      run.lp = Math.min(run.lp, run.maxLp);
      break;
  }
}

/** Take relic `index` of the offers, or leave them (null) for the gold in `skip`. */
export function relicPick(src: JourneyRun, data: JourneyData, index: number | null): JourneyRun {
  const run = clone(src);
  const s = expect(run, 'relic_pick');
  if (index === null) {
    run.gold += s.skip;
    run.stats.goldEarned += s.skip;
  } else {
    const id = s.offers[index] ?? fail(`no relic ${index}`);
    withRng(run, (rng) => gainRelic(data, run, id, rng));
    note(run, { k: 'relic', id });
  }
  toMap(run);
  return run;
}

/** Pharaoh's Memory: take God card `index`, or the sigil (null). */
export function blessingPick(src: JourneyRun, index: number | null): JourneyRun {
  const run = clone(src);
  const s = expect(run, 'blessing');
  if (index === null) takeSigil(run, s.env);
  else {
    addCards(run, [{ base: s.cards[index] ?? fail(`no card ${index}`), mods: [] }]);
    note(run, { k: 'god', c: s.cards[index] });
  }
  toMap(run);
  return run;
}
const GODS = [10000000, 10000020, 10000010];

// ---- shadow games

export function gameAct(src: JourneyRun, data: JourneyData, action: GameAction): JourneyRun {
  const run = clone(src);
  const s = expect(run, 'game');
  if (s.game.kind === 'slots' && 'spin' in action) {
    if (run.gold < SLOT_BET) fail('not enough gold');
  }
  withRng(run, (rng) => {
    const k = knobsOf(data);
    const step = playGame(s.game, data, action, rng, k.luck);
    s.game = step.game;
    if (step.bet) run.gold -= step.bet;
    if (step.hurt) run.lp = Math.max(1, run.lp - lpShare(run, step.hurt));
    if (step.relic) {
      const offers = relicOffers(run, rng, k.relicChoices);
      if (offers.length) (run.queue ??= []).push({ type: 'relic_pick', source: 'chest', offers, skip: 60 });
    }
    if (s.game.over) {
      s.game.pot = Math.round((s.game.pot * (100 + k.gamePct)) / 100);
      run.gold += s.game.pot;
      run.stats.goldEarned += s.game.pot;
      // walking past a table is no story
      if (s.game.puzzle) {
        if (s.game.ok !== undefined) note(run, { k: 'endgame', id: s.game.puzzle, ok: s.game.ok });
      } else if (s.game.step || s.game.open.length) note(run, { k: 'game', id: s.game.kind, n: s.game.pot });
    }
  });
  return run;
}

/** Leaves a finished game; `take`: the card of the prize (memory), 2 copies. */
export function gameLeave(src: JourneyRun, take: number | null = null): JourneyRun {
  const run = clone(src);
  const s = expect(run, 'game');
  if (!s.game.over) fail('the game is not over');
  if (take !== null) {
    const base = s.game.prize?.[take] ?? fail(`no prize ${take}`);
    addCards(run, [{ base, mods: [] }, { base, mods: [] }]);
  }
  toMap(run);
  return run;
}

/** After a lost duel with a star left: the same enemy again. */
export function secondChance(src: JourneyRun): JourneyRun {
  const run = clone(src);
  const s = expect(run, 'second_chance');
  run.screen = { type: 'duel', nodeId: s.nodeId, enemy: s.duel.enemy, ...(s.duel.challenge ? { challenge: true } : {}), ...(s.duel.trial ? { trial: true } : {}) };
  return run;
}
/** A lost duel in the lands: a star (or feather) pays for it; false when there is none. */
function loseStar(run: JourneyRun, s: Extract<RunScreen, { type: 'duel' }>): boolean {
  if (!run.rules || !run.lives || run.lives <= 0) return false;
  run.lives--;
  note(run, { k: 'star', id: s.enemy.enemyId });
  run.lp = Math.max(run.lp, Math.floor(run.maxLp / 2));
  run.lastGold = undefined;
  run.lastContract = null;
  run.screen = {
    type: 'second_chance',
    nodeId: s.nodeId,
    by: chapterDef(run.rules.chapter).lives || hasTwist(run.rules, 'nine') ? 'star' : 'relic',
    left: run.lives,
    duel: { enemy: s.enemy, ...(s.challenge ? { challenge: true } : {}), ...(s.trial ? { trial: true } : {}) },
  };
  return true;
}

/** The nemesis is beaten: take back what it took, or let it keep the cards for its help against the next boss. */
export function revenge(src: JourneyRun, choice: 'cards' | 'peace'): JourneyRun {
  const run = clone(src);
  const s = expect(run, 'revenge');
  if (run.nemesis) run.nemesis.done = choice;
  note(run, { k: choice === 'cards' ? 'took' : 'peace', id: s.enemyId });
  if (choice === 'cards') addCards(run, s.cards);
  else {
    run.ally = s.enemyId;
    run.bonusShards = (run.bonusShards ?? 0) + PEACE_SHARDS * (run.nemesis?.wins ?? 1);
  }
  toMap(run);
  return run;
}
/** Shards for making peace, per run the nemesis had ended. */
export const PEACE_SHARDS = 15;

/** Sign contract `index` of the duel screen, or none (null). */
export function signContract(src: JourneyRun, index: number | null): JourneyRun {
  const run = clone(src);
  const s = expect(run, 'duel');
  if (index !== null && !s.contracts?.[index]) fail(`no contract ${index}`);
  s.contract = index;
  return run;
}
const signed = (s: Extract<RunScreen, { type: 'duel' }>) => (s.contract === null || s.contract === undefined ? null : (s.contracts?.[s.contract] ?? null));
/** LP of the enemy with the contract signed. */
export function duelEnemyLp(s: Extract<RunScreen, { type: 'duel' }>): number {
  const c = signed(s);
  return Math.round((s.enemy.lp * (100 + (c ? (contractDef(c.id)?.lp ?? 0) : 0))) / 100);
}

/** Plans the enemy of a duel node with everything the land adds. */
function landEnemy(data: JourneyData, run: JourneyRun, node: MapNode, kind: FightKind, rng: Rng): EnemyPlan {
  const foes = landFoes(run);
  if (!foes) return planEnemy(data, kind, node.floor, run.usedEnemies, rng, node.foe, undefined, !!node.special);
  const enemy = planEnemy(data, kind, node.floor, run.usedEnemies, rng, node.foe, undefined, !!node.special, { depth: strengthOf(node), ...foes, final: node.final });
  const stage = currentStage(run)!;
  if (!stage.quiet) enemy.law = { ...stage.law };
  if (kind === 'boss' && stage.bossLp) enemy.lp = Math.round((enemy.lp * (100 + stage.bossLp)) / 100);
  if (node.nemesis && run.nemesis) armNemesis(data, enemy, run.nemesis, enemyDef(data, enemy.enemyId).ace_card);
  if (kind === 'boss' && run.ally) {
    enemy.ally = run.ally;
    enemy.lp = Math.round((enemy.lp * (100 - ALLY_PCT)) / 100);
    delete run.ally;
  }
  if (enemy.enemyId === 'shadow' && run.shadow && mainCount(data, run.shadow.deck) >= 20) {
    // the player's own last winning deck, with the sigils an enemy can use
    const cards = run.shadow.deck.filter((c) => data.cards.has(c.base)).map((c) => ({ base: c.base, mods: c.mods.filter((m) => data.mods.has(m.id) && !data.mods.get(m.id)!.player_only) }));
    enemy.main = cards.filter((c) => !isExtraDeck(cardOf(data, c.base)));
    enemy.extra = [...enemy.extra, ...cards.filter((c) => isExtraDeck(cardOf(data, c.base)))];
    const own = new Set(enemy.env.map((e) => e.id));
    const usable = run.shadow.env.filter((e) => {
      const d = data.envDefs.get(e.id);
      return d && d.kind === 'pool' && !d.player_only && !d.grow && !d.per_gold && !own.has(e.id);
    });
    enemy.env.splice(2, 0, ...[...usable].sort((a, b) => b.tier - a.tier).slice(0, 5).map((e) => ({ id: e.id, tier: e.tier })));
  }
  return enemy;
}

// ---------------------------------------------------------------- starting packs

/** How many of each pack were opened. */
export function packCounts(run: JourneyRun): Map<string, number> {
  const counts = new Map<string, number>();
  for (const id of run.packPicks ?? []) counts.set(id, (counts.get(id) ?? 0) + 1);
  return counts;
}

/** How many DIFFERENT packs of each family were opened (the same pack again does not count). */
export function traitCounts(run: JourneyRun, data: JourneyData): Map<string, number> {
  const counts = new Map<string, number>();
  for (const id of packCounts(run).keys()) {
    for (const t of data.packs.find((p) => p.id === id)?.traits ?? []) counts.set(t, (counts.get(t) ?? 0) + 1);
  }
  return counts;
}

/** The families followed most: all that share the highest count. */
function topTraits(run: JourneyRun, data: JourneyData): Set<string> {
  const counts = traitCounts(run, data);
  const best = Math.max(0, ...counts.values());
  return new Set([...counts].filter(([, n]) => n === best).map(([id]) => id));
}

/** The family step reached by `count` different packs (-1: none). */
export function traitStep(data: JourneyData, count: number): number {
  return data.economy.start_packs.traits.steps.reduce((step, s, i) => (count >= s.at ? i : step), -1);
}

/** Sigils the finished draft gives by itself: one per family that reached a step, and the missing own sigils of a
 * pack opened every round. Called after the combo gifts. */
export function draftSigils(run: JourneyRun, data: JourneyData): EnvInst[] {
  const { traits, awaken } = data.economy.start_packs;
  const counts = traitCounts(run, data);
  const out: EnvInst[] = [];
  for (const t of data.traits) {
    const step = traitStep(data, counts.get(t.id) ?? 0);
    if (step >= 0) out.push({ id: t.sigil, tier: traits.steps[step].tier });
  }
  for (const [id, n] of packCounts(run)) {
    if (n < awaken.at) continue;
    for (const sigil of data.packs.find((p) => p.id === id)?.sigils ?? []) out.push({ id: sigil, tier: awaken.tier });
  }
  const owned = new Set(run.env.map((e) => e.id));
  return out.filter((e) => data.envDefs.has(e.id) && !owned.has(e.id));
}

/** `choices` different packs to choose from; after the first round `keep` of them are the packs opened most. */
function packOffers(data: JourneyData, rng: Rng, run?: JourneyRun, avoid: readonly string[] = []): string[] {
  const sp = data.economy.start_packs;
  const n = Math.min(sp.choices, data.packs.length);
  const known = new Set(data.packs.map((p) => p.id));
  // ties are broken at random: shuffled first, the sort keeps that order among equals
  const kept = rng
    .shuffle([...(run ? packCounts(run) : new Map<string, number>())].filter(([id]) => known.has(id)))
    .sort((a, b) => b[1] - a[1])
    .slice(0, Math.min(sp.keep ?? 1, n))
    .map(([id]) => id);
  const others = data.packs.map((p) => p.id).filter((id) => !kept.includes(id));
  // `avoid` (a roll of round 1): the packs just shown only come back when too few others exist
  const fresh = others.filter((id) => !avoid.includes(id));
  const pool = fresh.length >= n - kept.length ? fresh : others;
  const rest = rng.shuffle(pool).slice(0, n - kept.length);
  const packOf = (id: string) => data.packs.find((p) => p.id === id)!;
  /** Makes sure at least `count` of the free places hold a pack that `fits`; `keep` is never pushed out. */
  const ensure = (count: number, fits: (id: string) => boolean, keep: (id: string) => boolean = () => false) => {
    const extra = rng.shuffle(pool.filter((id) => fits(id) && !rest.includes(id)));
    while (rest.filter(fits).length < count && extra.length) {
      const i = rest.findIndex((id) => !fits(id) && !keep(id));
      if (i < 0) return;
      rest[i] = extra.pop()!;
    }
  };
  if (!kept.length) ensure(2, (id) => !!packOf(id).easy);
  else if (run) {
    // from round 2: a new pack that makes a formula with an opened one, and a new one of the family being followed
    const opened = packCounts(run);
    const top = topTraits(run, data);
    const pairs = (id: string) => formulasWith(data, opened.keys(), id).length > 0;
    ensure(1, pairs);
    ensure(1, (id) => !opened.has(id) && packOf(id).traits.some((t) => top.has(t)), (id) => pairs(id) && rest.filter(pairs).length < 2);
  }
  return rng.shuffle([...kept, ...rest]);
}

/** Round 1 only, before a pack is opened: rolls 5 other packs (no limit, free), so the start can be chosen. */
export function packReroll(src: JourneyRun, data: JourneyData): JourneyRun {
  const run = clone(src);
  const s = expect(run, 'start_pack');
  if (s.round !== 1) fail('packs can only be rolled again in the first round');
  if (s.opened) fail('the pack of this round is already open');
  s.offers = withRng(run, (rng) => packOffers(data, rng, undefined, s.offers));
  return run;
}

/** The combo step a pack opened `count` times reached (-1: none). */
export function comboStep(data: JourneyData, count: number): number {
  const steps = data.economy.start_packs.combo.steps;
  let step = -1;
  steps.forEach((s, i) => {
    if (count >= s.at) step = i;
  });
  return step;
}

/**
 * Weights of the first sigil offer: a tribe sigil follows the number of packs opened of its tribe, an attribute
 * sigil the share of that attribute among the deck's monsters. Without them they almost never show up.
 */
function startWeight(run: JourneyRun, data: JourneyData) {
  const spec = data.env.start_narrow;
  const counts = packCounts(run);
  const monsters = run.deck.map((c) => data.cards.get(c.base)).filter((c) => c && c.type & 0x1);
  return (d: JourneyData, def: EnvDef): number => {
    if (!def.narrow) return envWeight(d, def);
    if (def.attribute !== undefined) {
      const share = monsters.filter((c) => c!.attribute === def.attribute).length / Math.max(1, monsters.length);
      return spec.attribute_base + Math.max(0, share - spec.attribute_min_share) * spec.attribute_scale;
    }
    const n = Math.max(0, ...data.packs.filter((p) => p.sigil === def.id).map((p) => counts.get(p.id) ?? 0));
    return spec.tribe[Math.min(n, spec.tribe.length - 1)];
  };
}

/** A random mod of `tier` for `card`, else of the nearest lower tier the card can take. */
function modAtMost(data: JourneyData, card: RunCard, tier: Tier, rng: Rng): ModInst | null {
  for (let i = TIERS.indexOf(tier); i >= 0; i--) {
    const mod = rollNewMod(data, card, TIERS[i], rng);
    if (mod) return mod;
  }
  return null;
}

/** A random mod for a card of the last pack: the rolled tier, else the nearest lower one the card can take. */
function packMod(data: JourneyData, card: RunCard, rng: Rng): ModInst | null {
  return modAtMost(data, card, (rng.weighted(data.economy.start_packs.mod_rates) ?? 'C') as Tier, rng);
}

/** `n` different cards of a pack; high-Level monsters weigh less (level_weight), cards that work with the deck so far
 * more (link_weight per card they work with, up to link_max), so a mixed deck still holds together. */
function packDraw(data: JourneyData, cards: readonly number[], n: number, rng: Rng, deck: readonly RunCard[] = []): number[] {
  const sp = data.economy.start_packs;
  const steps = [...(sp.level_weight ?? [])].sort((a, b) => b.from - a.from);
  const pool = [...new Set(cards)];
  const weights = new Map(
    pool.map((id) => {
      const c = data.cards.get(id);
      const level = c && c.type & 0x1 ? (steps.find((s) => c.level >= s.from)?.weight ?? 1) : 1;
      return [id, level * (1 + sp.link_weight * Math.min(sp.link_max, linksIn(data, id, deck).length))];
    }),
  );
  const weight = (id: number) => weights.get(id) ?? 1;
  const out: number[] = [];
  while (out.length < n && pool.length > 0) {
    const total = pool.reduce((a, id) => a + weight(id), 0);
    let r = rng.next() * total;
    let i = 0;
    for (; i < pool.length - 1; i++) {
      r -= weight(pool[i]);
      if (r < 0) break;
    }
    out.push(pool.splice(i, 1)[0]);
  }
  return out;
}

/** Opens starting pack `index`: `cards` different random cards of it join the deck (modded in the last round). */
export function packOpen(src: JourneyRun, data: JourneyData, index: number): JourneyRun {
  const run = clone(src);
  const s = expect(run, 'start_pack');
  if (s.opened) fail('the pack of this round is already open');
  const pack = data.packs.find((p) => p.id === s.offers[index]) ?? fail(`no pack ${index}`);
  const spec = data.economy.start_packs;
  withRng(run, (rng) => {
    // different cards within one opening; the same pack opened again may give more than 3 copies (Journey has no limit).
    // Every opening brings something that destroys monsters and something that replaces itself, and later on what
    // removes Spells and Traps, when the deck has too little of it (ensureJobs)
    const linked = s.round > 1;
    const st = deckCheck(data, run.deck).roles.find((r) => r.id === 'st')?.have ?? 0;
    const want = ['kill', 'plus', ...(s.round >= 3 && st < Math.floor(s.round / 2) ? ['st'] : [])];
    const drawn = ensureJobs(data, pack, packDraw(data, pack.cards, spec.cards - (linked ? 1 : 0), rng, run.deck), want, rng);
    const cards: RunCard[] = drawn.map((base) => ({ base, mods: [] }));
    const known = formulasDone(data, packCounts(run).keys());
    (run.packPicks ??= []).push(pack.id);
    // from round 2 the last card is a link card: a bridge card of the formula this pack completed, or cards the deck
    // needs (synergy.ts linkOffers)
    let options: RunCard[] = [];
    let why: Why[] = [];
    if (linked) {
      const formula = formulasDone(data, packCounts(run).keys()).find((f) => !known.includes(f));
      const top = topTraits(run, data);
      const family = rng.shuffle(data.traits.filter((t) => top.has(t.id)))[0];
      const offers = linkOffers(data, [...run.deck, ...cards], drawn, spec.traits.link_choices, rng, formula, family);
      options = offers.map((o) => ({ base: o.id, mods: [] }));
      why = offers.map((o) => o.why);
      if (options.length) cards.push(options[0]);
    }
    if (s.round >= spec.mod_round) {
      for (const c of new Set([...cards, ...options])) {
        const mod = packMod(data, c, rng);
        if (mod) c.mods.push(mod);
      }
    }
    if (options.length) s.link = { options, pick: 0, why };
    // the starting deck itself: not counted in stats.cardsAdded
    for (const c of cards) run.deck.push(cloneCard(c));
    s.opened = cards;
    s.openedIndex = index;
  });
  return run;
}

/** Swaps the link card of the pack just opened for another option (until the next round). */
export function packLink(src: JourneyRun, data: JourneyData, option: number): JourneyRun {
  const run = clone(src);
  const s = expect(run, 'start_pack');
  if (!s.opened || !s.link) fail('no link card to choose');
  const card = s.link!.options[option] ?? fail(`no link card ${option}`);
  if (!data.cards.has(card.base)) fail(`unknown card ${card.base}`);
  s.link!.pick = option;
  s.opened![s.opened!.length - 1] = cloneCard(card);
  // the cards of the pack are the last ones of the deck, the link card the very last
  run.deck[run.deck.length - 1] = cloneCard(card);
  return run;
}

type GiftKind = 'boss' | 'mods';

/** One gift of `kind` for a combo of `pack` at `step`, or null when the pack has nothing of that kind. */
function comboGift(data: JourneyData, run: JourneyRun, pack: PackDef, kind: GiftKind, step: number, rng: Rng): ComboGift | null {
  const spec = data.economy.start_packs.combo;
  if (kind === 'boss') {
    const rule = spec.boss[step];
    const ids = rng.shuffle([...new Set(pack.boss ?? [])].filter((id) => data.cards.has(id))).slice(0, rule.count);
    if (ids.length === 0) return null;
    const cards = ids.map((base) => {
      const card: RunCard = { base, mods: [] };
      const mod = rule.mod ? modAtMost(data, card, rule.mod, rng) : null;
      if (mod) card.mods.push(mod);
      return card;
    });
    return { kind, cards };
  }
  const rule = spec.mods[step];
  const inPack = new Set(pack.cards);
  const all = run.deck.map((card, index) => ({ card, index })).filter((x) => canAddMod(data, x.card));
  const own = all.filter((x) => inPack.has(x.card.base));
  const targets: { index: number; mod: ModInst }[] = [];
  for (const x of [...rng.shuffle(own), ...rng.shuffle(all.filter((y) => !own.includes(y)))]) {
    if (targets.length >= rule.count) break;
    const mod = modAtMost(data, x.card, rule.tier, rng);
    if (mod) targets.push({ index: x.index, mod });
  }
  return targets.length ? { kind, targets } : null;
}

/** The combos of the drafted packs, biggest first: each pack opened at least `steps[0].at` times. */
export function packCombos(run: JourneyRun, data: JourneyData, rng: Rng): PackCombo[] {
  const spec = data.economy.start_packs.combo;
  const out: PackCombo[] = [];
  const found = [...packCounts(run)]
    .map(([id, count]) => ({ pack: data.packs.find((p) => p.id === id), count }))
    .filter((x): x is { pack: PackDef; count: number } => !!x.pack)
    .sort((a, b) => b.count - a.count);
  for (const { pack, count } of found) {
    const step = comboStep(data, count);
    if (step < 0) continue;
    // 2 different sigils of the pack the player does not own yet, then 1 gift of boss cards or card mods
    // (the other of the two, then the pack's third sigil, make up for a missing one)
    const owned = new Set(run.env.map((e) => e.id));
    const tier = spec.steps[step].tier;
    const sigils = rng.shuffle((pack.sigils ?? []).filter((id) => data.envDefs.has(id) && !owned.has(id)));
    const options: ComboGift[] = sigils.slice(0, 2).map((id) => ({ kind: 'sigil', env: { id, tier } }));
    for (const kind of rng.shuffle<GiftKind>(['boss', 'mods'])) {
      if (options.length >= spec.options) break;
      const gift = comboGift(data, run, pack, kind, step, rng);
      if (gift) options.push(gift);
    }
    for (const id of sigils.slice(2)) {
      if (options.length >= spec.options) break;
      options.push({ kind: 'sigil', env: { id, tier } });
    }
    if (options.length) out.push({ pack: pack.id, count, step, options });
  }
  return out;
}

/** The starting buff offer; buffs already owned (combo gifts) are left out. */
function startEnvScreen(run: JourneyRun, data: JourneyData, rng: Rng): RunScreen {
  const owned = new Set(run.env.map((e) => e.id));
  const ids = playerPoolIds(data).filter((id) => !owned.has(id));
  const k = knobsOf(data);
  const slots = rollEnvs(data, ids, 3 + k.startSigils, data.env.rates.start, rng, k.sigilMinTier, startWeight(run, data)).map((env) => ({ env, rerolled: false }));
  return { type: 'start_env', slots };
}

/** The draft is over: its free sigils, then the starting buff offer (without the sigils just received). */
function endDraft(run: JourneyRun, data: JourneyData, rng: Rng): RunScreen {
  const added = draftSigils(run, data);
  run.env.push(...added);
  const screen = startEnvScreen(run, data, rng);
  return added.length && screen.type === 'start_env' ? { ...screen, envAdded: added.map((e) => ({ ...e })) } : screen;
}

/** After looking at the opened cards: the next round, or (after the last) the combo gifts and the starting buff. */
export function packNext(src: JourneyRun, data: JourneyData): JourneyRun {
  const run = clone(src);
  const s = expect(run, 'start_pack');
  if (!s.opened) fail('open a pack first');
  withRng(run, (rng) => {
    if (s.round < data.economy.start_packs.rounds) {
      run.screen = { type: 'start_pack', round: s.round + 1, offers: packOffers(data, rng, run), opened: null };
      return;
    }
    const combos = packCombos(run, data, rng);
    run.screen = combos.length ? { type: 'start_gift', combos, index: 0 } : endDraft(run, data, rng);
  });
  return run;
}

/** Takes gift `option` of the current pack combo; after the last combo, the starting buff. */
export function giftPick(src: JourneyRun, data: JourneyData, option: number): JourneyRun {
  const run = clone(src);
  const s = expect(run, 'start_gift');
  const combo = s.combos[s.index] ?? fail('no combo left');
  const gift = combo.options[option] ?? fail(`no gift ${option}`);
  if (gift.kind === 'sigil' || gift.kind === 'mech') run.env.push({ ...gift.env });
  else if (gift.kind === 'boss') {
    // part of the starting deck: not counted in stats.cardsAdded (nor the mods below in modsAdded)
    for (const c of gift.cards) run.deck.push(cloneCard(c));
  } else if (gift.kind === 'mods') {
    for (const t of gift.targets) {
      const card = run.deck[t.index];
      // two combos may have picked the same card: a mod it can no longer take is skipped
      if (!card || !canTakeMod(data, card, t.mod)) continue;
      card.mods.push({ ...t.mod });
    }
  }
  if (s.index + 1 < s.combos.length) s.index += 1;
  else withRng(run, (rng) => (run.screen = endDraft(run, data, rng)));
  return run;
}

/** Rolls one of the starting buffs again; each of the three can be rolled again once. */
export function startReroll(src: JourneyRun, data: JourneyData, slot: number): JourneyRun {
  const run = clone(src);
  const s = expect(run, 'start_env');
  const cur = s.slots[slot] ?? fail(`no slot ${slot}`);
  if (cur.rerolled) fail('this buff was already rolled again');
  const taken = new Set([...s.slots.map((x) => x.env.id), ...(s.bonus ? [s.bonus.id] : []), ...run.env.map((e) => e.id)]);
  const [env] = withRng(run, (rng) =>
    rollEnvs(data, playerPoolIds(data).filter((id) => !taken.has(id)), 1, data.env.rates.start, rng, knobsOf(data).sigilMinTier, startWeight(run, data)),
  );
  s.slots[slot] = { env: env ?? cur.env, rerolled: true };
  return run;
}

export function startPick(src: JourneyRun, slot: number): JourneyRun {
  const run = clone(src);
  const s = expect(run, 'start_env');
  takeSigil(run, (s.slots[slot] ?? fail(`no slot ${slot}`)).env);
  // runs saved before v1.15.0 may still carry the old free tribe sigil
  if (s.bonus) run.env.push(s.bonus);
  toMap(run);
  return run;
}

/** A saved run of an older version, or on a road this version does not know, cannot be continued: it is dropped (not counted in the records). */
export function loadRun(run: JourneyRun | null | undefined): JourneyRun | null {
  return run && run.version === RUN_VERSION && roadKnown(run) ? run : null;
}

export { sanitizeRun } from './repair.ts';

export function availableNodes(run: JourneyRun): MapNode[] {
  if (run.screen.type !== 'map') return [];
  // on the wind (wonders.ts) up to the boss; the first floor of the next land follows from its own links
  return hasRelic(run, 'gate') || currentStage(run)?.wind ? nextFloor(run) : nextChoices(run.map, run.at);
}
const nextFloor = (run: JourneyRun): MapNode[] => run.map[run.at === null ? 0 : currentFloor(run)] ?? [];
/** Nodes the Blink Boots can reach now: the unlinked ones of the next floor. */
export function jumpNodes(run: JourneyRun): MapNode[] {
  if (run.screen.type !== 'map' || !run.relics?.some((r) => r.id === 'boots' && (r.left ?? 0) > 0)) return [];
  const near = new Set(availableNodes(run).map((n) => n.id));
  return nextFloor(run).filter((n) => !near.has(n.id));
}

/** Move to a linked node and open its screen. */
export function enterNode(src: JourneyRun, data: JourneyData, nodeId: string): JourneyRun {
  const run = clone(src);
  expect(run, 'map');
  let node = availableNodes(run).find((n) => n.id === nodeId);
  if (!node) {
    node = jumpNodes(run).find((n) => n.id === nodeId);
    if (!node || !useRelic(run, 'boots')) fail(`node ${nodeId} is not reachable`);
  }
  run.at = node.id;
  run.path.push(node.id);
  run.lastGold = undefined;
  delete run.lastContract;
  const at = strengthOf(node);
  withRng(run, (rng) => {
    switch (node.kind) {
      case 'fight':
      case 'elite':
      case 'boss': {
        // a special enemy is fought like an elite (LP, modded cards)
        const kind = node.special || node.nemesis ? 'elite' : node.kind;
        const enemy = landEnemy(data, run, node, kind, rng);
        run.usedEnemies.push(enemy.enemyId);
        refreshFoes(data, run.map, node.floor, run.rules ? run.usedEnemies.slice(-3) : run.usedEnemies, rng, landFoes(run));
        openDuel(data, run, rng, { type: 'duel', nodeId: node.id, enemy });
        break;
      }
      case 'rest':
        run.screen = { type: 'rest', nodeId: node.id, offers: rollModOffers(data, run, rng) };
        if (run.rules) {
          const soul = campGuest(run, rng);
          if (soul) {
            run.queue = [run.screen, ...(run.queue ?? [])];
            run.screen = { type: 'camp', nodeId: node.id, soul };
            run.metAt = run.stages!.length;
          }
        }
        break;
      case 'shop': {
        const cards = shopStock(data, run.deck, run.picks, rng, run.polySkips ?? 0, run.packPicks);
        const modOffers = rollModOffers(data, run, rng);
        run.screen = { type: 'shop', nodeId: node.id, cards, removeUsed: false, modOffers, modUsed: false, envOffer: shopEnvOffer(data, run, at, rng), lpUsed: false };
        break;
      }
      case 'treasure': {
        const offers = relicOffers(run, rng, knobsOf(data).relicChoices);
        // every relic is owned (deep in the tower): the chest holds sigils
        run.screen = offers.length ? { type: 'relic_pick', source: 'chest', offers, skip: 60 } : envPick(data, run, rng, node.id, 'event', 1);
        break;
      }
      case 'wonder': {
        const region = currentStage(run)!.region;
        run.wonders = [...new Set([...(run.wonders ?? []), region])];
        run.screen = { type: 'wonder', nodeId: node.id, region, times: 0 };
        break;
      }
      case 'game':
        run.screen = { type: 'game', nodeId: node.id, game: newGame(rng.pick(GAME_KINDS), data, run.deck, rng, { depth: node.depth, met: run.puzzles }) };
        if (run.screen.game.puzzle) run.puzzles = [...(run.puzzles ?? []), run.screen.game.puzzle];
        break;
      case 'fusion_shop':
        run.screen = { type: 'fusion_shop', nodeId: node.id, bundles: bundleStock(data, rng) };
        break;
      case 'event': {
        const comfort = knobsOf(data).eventHeal;
        if (comfort) heal(run, lpShare(run, comfort));
        const roll = rng.next();
        const altarShare = data.env.altar.share_of_events;
        const fieldShare = altarShare + data.env.field_event.share_of_events;
        if (roll < altarShare) {
          run.screen = { type: 'altar', nodeId: node.id, curse: rollCurse(data, run, at, rng) };
          break;
        }
        if (roll < fieldShare) {
          // one field buff for free: it helps the enemy as well
          const ids = fieldIds(data);
          const fresh = ids.filter((id) => !owns(run, id));
          const id = rng.pick(fresh.length ? fresh : ids);
          run.screen = { type: 'env_pick', nodeId: node.id, source: 'field', offers: [{ id, tier: rollEnvTier(ratesOn(data.env.rates.reward, at), rng) }] };
          break;
        }
        if (roll < fieldShare + data.env.trial.share_of_events && trialOpen(data, run, at)) {
          run.usedEvents.push(TRIAL);
          run.screen = { type: 'trial', nodeId: node.id };
          break;
        }
        const fits = data.events.filter((e) => eventFits(run, data, e, at));
        const fresh = fits.filter((e) => !run.usedEvents.includes(e.id));
        // deep in the tower every event was met: any but the last ones
        const recent = run.usedEvents.slice(-Math.ceil(fits.length / 2));
        const older = fits.filter((e) => !recent.includes(e.id));
        const ev = rng.pick(fresh.length ? fresh : older.length ? older : fits);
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
  } else if (t !== 'rest' && t !== 'shop' && t !== 'fusion_shop' && t !== 'altar' && t !== 'trial') {
    fail(`cannot leave screen ${t}`);
  }
  // Polymerization on offer and left behind makes the next one less likely (economy.poly)
  if (run.screen.type === 'shop' && run.screen.cards.some((o) => o.poly && !o.sold)) run.polySkips = (run.polySkips ?? 0) + 1;
  toMap(run);
  return run;
}

// ---------------------------------------------------------------- environment buffs

const floorOf = (run: JourneyRun, nodeId: string) => {
  const n = findNode(run.map, nodeId);
  return n ? strengthOf(n) : 1;
};

/**
 * Rare find: with a chance that grows with the packs the player drafted, one of `offers` becomes an own sigil of a
 * pack opened at least `chance[0].at` times (weighted by how often), one the player neither owns nor is offered.
 * The tier stays that of the replaced slot. Rolled once per screen; never for legendary, curse, gift or first offers.
 */
export function packSigilFind(data: JourneyData, run: JourneyRun, rng: Rng, offers: EnvInst[]): EnvInst[] {
  const spec = data.economy.start_packs.pack_sigil;
  const counts = packCounts(run);
  const best = Math.max(0, ...counts.values());
  const step = [...spec.chance].reverse().find((s) => best >= s.at);
  if (!step || offers.length === 0 || rng.next() >= step.p) return offers;
  const taken = new Set([...run.env.map((e) => e.id), ...offers.map((o) => o.id)]);
  const weights: Record<string, number> = {};
  for (const [packId, n] of counts) {
    if (n < spec.chance[0].at) continue;
    for (const id of data.packs.find((p) => p.id === packId)?.sigils ?? []) {
      if (data.envDefs.has(id) && !taken.has(id)) weights[id] = Math.max(weights[id] ?? 0, n);
    }
  }
  const id = rng.weighted(weights);
  if (id === null) return offers;
  const slot = Math.floor(rng.next() * offers.length);
  const out = [...offers];
  out[slot] = { id, tier: out[slot].tier };
  return out;
}

function shopEnvOffer(data: JourneyData, run: JourneyRun, floor: number, rng: Rng) {
  if (rng.next() >= data.env.shop.chance) return null;
  const rolled = rollEnvs(data, playerPoolIds(data, ownedForPools(run)), 1, ratesOn(data.env.rates.reward, floor), rng, knobsOf(data).sigilMinTier);
  const [env] = packSigilFind(data, run, rng, rolled);
  return env ? { env, price: data.env.shop.price[env.tier], sold: false } : null;
}

/** A buff of `tier` from `ids` (weighted); any of them when none exists at that tier. */
function envAt(data: JourneyData, ids: string[], tier: number, rng: Rng): EnvInst {
  const id = pickEnvAt(data, ids, tier, rng) ?? rng.pick(ids);
  return { id, tier: envDef(data, id).only_tier ?? tier };
}

/** The altar's curse: a high buff together with a harmful one a tier lower. */
function rollCurse(data: JourneyData, run: JourneyRun, floor: number, rng: Rng): { buff: EnvInst; harm: EnvInst } {
  const tier = rollEnvTier(ratesOn(data.env.rates.reward, floor), rng, data.env.altar.curse_min_tier);
  return {
    buff: envAt(data, playerPoolIds(data, ownedForPools(run)), tier, rng),
    harm: { id: rng.pick(harmIds(data)), tier: Math.max(0, tier - 1) },
  };
}

/** "Choose 1 of 3" buffs of at least `minTier`. */
function envPick(data: JourneyData, run: JourneyRun, rng: Rng, nodeId: string, source: 'elite' | 'altar' | 'event', minTier: number): RunScreen {
  const rates = ratesOn(data.env.rates.reward, floorOf(run, nodeId));
  const rolled = rollEnvs(data, playerPoolIds(data, ownedForPools(run)), data.env.altar.choices, rates, rng, Math.max(minTier, knobsOf(data).sigilMinTier));
  return { type: 'env_pick', nodeId, source, offers: packSigilFind(data, run, rng, rolled) };
}

/** The reward of a special enemy: a random top-tier buff from the player's pool (never a narrow one). */
function rollLegendary(data: JourneyData, run: JourneyRun, rng: Rng, not?: string): EnvInst {
  const ids = giftPoolIds(data, ownedForPools(run)).filter((id) => id !== not);
  return envAt(data, ids, data.env.tiers.length - 1, rng);
}

/** Roll the special enemy's reward again (once). */
export function coreReroll(src: JourneyRun, data: JourneyData): JourneyRun {
  const run = clone(src);
  const s = expect(run, 'core_reward');
  if (s.rerolled) fail('the reward was already rolled again');
  s.env = withRng(run, (rng) => rollLegendary(data, run, rng, s.env.id));
  s.rerolled = true;
  return run;
}

/** Take the special enemy's reward. */
export function coreTake(src: JourneyRun): JourneyRun {
  const run = clone(src);
  const s = expect(run, 'core_reward');
  takeSigil(run, s.env);
  toMap(run);
  return run;
}

/** Take buff `index` of an "choose 1 of 3" screen, or none (null). */
export function pickEnv(src: JourneyRun, index: number | null): JourneyRun {
  const run = clone(src);
  const s = expect(run, 'env_pick');
  if (index !== null) {
    takeSigil(run, s.offers[index] ?? fail(`no buff ${index}`));
  }
  toMap(run);
  return run;
}

// ---------------------------------------------------------------- altar

/** LP the altar takes: a share of the current LP (never the last point). */
export function altarLpCost(run: JourneyRun, data: JourneyData): number {
  return Math.min(run.lp - 1, Math.floor((run.lp * data.env.altar.lp_cost_percent) / 100));
}

export function altarSacrificeLp(src: JourneyRun, data: JourneyData): JourneyRun {
  const run = clone(src);
  const s = expect(run, 'altar');
  run.lp -= altarLpCost(run, data);
  run.screen = withRng(run, (rng) => envPick(data, run, rng, s.nodeId, 'altar', data.env.altar.sacrifice_min_tier));
  return run;
}

/** Give up cards for a buff: `cards` are deck indices, either cards_cost of them or one modified card. */
export function altarSacrificeCards(src: JourneyRun, data: JourneyData, cards: number[]): JourneyRun {
  const run = clone(src);
  const s = expect(run, 'altar');
  const unique = new Set(cards).size === cards.length;
  const oneModded = cards.length === 1 && (run.deck[cards[0]]?.mods.length ?? 0) > 0;
  if (!unique || !(oneModded || cards.length === data.env.altar.cards_cost)) {
    fail(`give ${data.env.altar.cards_cost} cards or 1 modified card`);
  }
  removeCards(data, run, cards);
  run.screen = withRng(run, (rng) => envPick(data, run, rng, s.nodeId, 'altar', data.env.altar.sacrifice_min_tier));
  return run;
}

/** An elite met off the map (altar, trial), with `more` sigils on top. */
function extraElite(data: JourneyData, run: JourneyRun, nodeId: string, rng: Rng, more: number): EnemyPlan {
  const node = findNode(run.map, nodeId)!;
  const foes = landFoes(run);
  if (!foes) return planEnemy(data, 'elite', node.floor, run.usedEnemies, rng, undefined, more ? enemySlots(data, 'elite', node.floor) + more : undefined);
  const depth = strengthOf(node);
  const enemy = planEnemy(data, 'elite', node.floor, run.usedEnemies, rng, undefined, undefined, false, { depth, ...foes });
  for (let i = 0; i < more; i++) {
    const have = new Set(enemy.env.map((e) => e.id));
    enemy.env.push(...rollEnvs(data, broadPoolIds(data).filter((id) => !have.has(id)), 1, ratesOn(data.env.rates.enemy, depth), rng));
  }
  const stage = currentStage(run)!;
  if (!stage.quiet) enemy.law = { ...stage.law };
  return enemy;
}

/** A duel against an elite with one more buff; winning gives a high buff, losing ends the run. */
export function altarChallenge(src: JourneyRun, data: JourneyData): JourneyRun {
  const run = clone(src);
  const s = expect(run, 'altar');
  withRng(run, (rng) => {
    const enemy = extraElite(data, run, s.nodeId, rng, 1);
    run.usedEnemies.push(enemy.enemyId);
    refreshFoes(data, run.map, enemy.floor, run.rules ? run.usedEnemies.slice(-3) : run.usedEnemies, rng, landFoes(run));
    openDuel(data, run, rng, { type: 'duel', nodeId: s.nodeId, enemy, challenge: true });
  });
  return run;
}

export function altarCurse(src: JourneyRun): JourneyRun {
  const run = clone(src);
  const s = expect(run, 'altar');
  takeSigil(run, s.curse.buff);
  run.env.push(s.curse.harm);
  toMap(run);
  return run;
}

// ---------------------------------------------------------------- trial (Exodia event)

/** Marks the trial in usedEvents: it comes at most once per run. */
const TRIAL = 'trial';

function trialOpen(data: JourneyData, run: JourneyRun, floor: number): boolean {
  return floor >= data.env.trial.from_floor && !run.usedEvents.includes(TRIAL);
}

/** Accept the trial: a duel against an Elite-strength enemy (losing ends the run as usual). */
export function trialFight(src: JourneyRun, data: JourneyData): JourneyRun {
  const run = clone(src);
  const s = expect(run, 'trial');
  withRng(run, (rng) => {
    const enemy = extraElite(data, run, s.nodeId, rng, 0);
    run.usedEnemies.push(enemy.enemyId);
    refreshFoes(data, run.map, enemy.floor, run.rules ? run.usedEnemies.slice(-3) : run.usedEnemies, rng, landFoes(run));
    openDuel(data, run, rng, { type: 'duel', nodeId: s.nodeId, enemy, trial: true });
  });
  return run;
}

export type TrialPrize = 'exodia' | 'gold' | 'env';

/** Take one prize of a won trial: the five Exodia cards, the gold or the offered sigil. */
export function trialTake(src: JourneyRun, data: JourneyData, prize: TrialPrize): JourneyRun {
  const run = clone(src);
  const s = expect(run, 'trial_reward');
  const trial = data.env.trial;
  if (prize === 'exodia') addCards(run, trial.cards.map((base) => ({ base, mods: [] })));
  else if (prize === 'gold') {
    run.gold += trial.gold;
    run.stats.goldEarned += trial.gold;
  } else if (prize === 'env') takeSigil(run, s.env);
  else fail(`unknown prize ${prize}`);
  toMap(run);
  return run;
}

// ---------------------------------------------------------------- duel

/**
 * Opens a duel screen. Tempering (B49) gives its random permanent mods now, before the duel is built:
 * one card per copy of the buff, nothing is shown.
 */
function openDuel(data: JourneyData, run: JourneyRun, rng: Rng, screen: Extract<RunScreen, { type: 'duel' }>) {
  const count = envValue(data, run, TEMPERING);
  if (count > 0) {
    for (const offer of modOffers(data, run.deck, count, data.economy.mod_offers.tier_rates, rng)) applyModOffer(run, offer);
  }
  run.screen = screen;
  if (run.rules) {
    const e = screen.enemy;
    screen.contracts = rollContracts(data, e.depth ?? e.floor, e.kind, rng, relicOffers(run, makeRng(1), 1).length > 0, e.final === true, { mine: run.env, theirs: e.env });
    screen.contract = null;
  }
}

export interface DuelPayloadOptions {
  slot: number;
  language: Lang;
  playerName: string;
  duelMat?: string;
  /** the player's setting; missing = from easy to hard, land by land */
  botMode?: BotModeSetting;
}

type DuelMod = [string, number] | [string, number, number] | [string, number, number, number];
export interface JourneyVariant {
  code: number;
  base: number;
  /** id, value, what a growing modifier has collected, the most that counts at once (ModDef.cap) */
  mods: DuelMod[];
  lines: string[];
  /** changes to the original ATK/DEF/Level that Java writes into run.cdb (all stat mods together) */
  stats: { atk: number; def: number; level: number };
}

const duelMod = (data: JourneyData, m: ModInst, gold: number): DuelMod => {
  const def = data.mods.get(m.id)!;
  const v = duelModValue(data, m, gold);
  const cap = modCap(data, def);
  return cap !== undefined ? [m.id, v, m.n ?? 0, cap] : def.grow ? [m.id, v, m.n ?? 0] : [m.id, v];
};

/** Codes the duel gives to the cards of the player's deck (the first variants of the payload, in deck order). */
export function deckCodes(deck: readonly RunCard[]): number[] {
  const codes = new Map<string, number>();
  return deck.map((c) => {
    if (isPlain(c)) return c.base;
    const key = variantKey(c);
    let code = codes.get(key);
    if (code === undefined) codes.set(key, (code = VARIANT_BASE + codes.size + 1));
    return code;
  });
}

/**
 * Growth the duel's scripts reported: [code, card, slot, atk, def]. `card` tells the copies of one code apart; slot 0
 * is the card itself (strength other cards gave it), slot i its i-th modifier, slot -1 the sigil with that rule code.
 * Kept for the whole run and never limited.
 */
function applyGrowth(run: JourneyRun, data: JourneyData, grow: readonly (readonly number[])[]) {
  const codes = deckCodes(run.deck);
  const copies = new Map<string, number>(); // code|card -> index in the deck
  const used = new Set<number>();
  for (const row of grow) {
    if (!Array.isArray(row)) continue;
    const [code, card, slot, atk, def] = row;
    if (![code, card, slot, atk, def].every(Number.isSafeInteger)) continue;
    if (slot === -1) {
      const e = run.env[code - RULE_BASE - 1];
      if (e && envDef(data, e.id).grow) e.n = grownBy(e.n, atk);
      continue;
    }
    const key = `${code}|${card}`;
    let i = copies.get(key);
    if (i === undefined) {
      i = codes.findIndex((c, j) => c === code && !used.has(j));
      if (i < 0) continue; // a card created in the duel (a clone): nothing to keep it on
      copies.set(key, i);
      used.add(i);
    }
    const c = run.deck[i];
    if (slot === 0) c.grow = { atk: grownBy(c.grow?.atk, atk), def: grownBy(c.grow?.def, def) };
    else if (c.mods[slot - 1] && data.mods.get(c.mods[slot - 1].id)?.grow) c.mods[slot - 1].n = grownBy(c.mods[slot - 1].n, atk);
  }
}

/** What grows with every won duel (one that took `turns`). */
function growOnWin(run: JourneyRun, data: JourneyData, turns = 99) {
  for (const c of run.deck) {
    for (const m of c.mods) if (data.mods.get(m.id)?.on_win) m.n = grownBy(m.n, modValue(data, m));
  }
  for (const e of run.env) {
    const d = envDef(data, e.id);
    if (!d.on_win || turns > (d.max_turns ?? 99)) continue;
    const more = sigilValue(data, d, e.tier, 'player');
    e.n = grownBy(e.n, more);
    if (e.id === EVERGREEN) raiseMaxLp(run, more);
  }
}

/** The launchDuel payload of docs/journey/DESIGN.md §6. Variant codes are assigned here, per duel. */
export function buildDuelPayload(run: JourneyRun, data: JourneyData, opts: DuelPayloadOptions) {
  const s = expect(run, 'duel');
  const enemy = s.enemy;
  const variants: JourneyVariant[] = [];
  const codes = new Map<string, number>();
  const codeOf = (c: RunCard): number => {
    if (isPlain(c)) return c.base;
    const key = variantKey(c);
    let code = codes.get(key);
    if (code === undefined) {
      code = VARIANT_BASE + variants.length + 1;
      codes.set(key, code);
      const orig = cardOf(data, c.base);
      const view = cardView(data, c, opts.language);
      variants.push({
        code,
        base: c.base,
        mods: c.mods.map((m) => duelMod(data, m, run.gold)),
        lines: c.mods.map((m) => duelModLine(data, c.base, m, opts.language, run.gold)),
        stats: { atk: view.atk - orig.atk, def: view.def - orig.def, level: view.level - orig.level },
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
  // Virtual Fusion pool: every Fusion Monster of the game waits in the player's Extra Deck, so Polymerization
  // (or Metamorphosis, Fusion Gate, ...) works with the right materials without owning the Fusion. A plain copy
  // of each is added to the deck's own Fusions (they may carry mods), and the FUSIONPOOL rule (journey_env.lua)
  // brings a new copy whenever one leaves the Extra Deck: copies are unlimited. The Journey duel skips the Extra
  // Deck size check.
  const poolCodes = data.bundles.fusion.filter((f) => data.cards.has(f.id)).map((f) => f.id);
  for (const code of poolCodes) {
    if (!player.extra.includes(code)) player.extra.push(code);
  }
  const bot = split([...enemy.main, ...enemy.extra]);
  // Legacy / Blessing hand out mods during the duel: they are rolled here (so the usual rules of which mod
  // fits which card apply) and each one gets a hidden variant row whose str1 is its text.
  const dummies = new Map<string, number>();
  const dummyOf = (base: number, inst: ModInst): number => {
    const key = `${base}|${inst.id}:${inst.lv}`;
    let code = dummies.get(key);
    if (code === undefined) {
      code = VARIANT_BASE + variants.length + 1;
      dummies.set(key, code);
      variants.push({
        code,
        base,
        mods: [[inst.id, duelModValue(data, inst, run.gold)]],
        lines: [duelModLine(data, base, inst, opts.language, run.gold)],
        stats: { atk: 0, def: 0, level: 0 },
      });
    }
    return code;
  };
  const runtime = runtimeModData(data, run, codeOf, dummyOf);
  const pact = signed(s);
  const pactDef = pact ? contractDef(pact.id) : undefined;
  const playerRules = ruleCards(data, run.env, 'player', opts.language, 0, run.gold).map((r) =>
    runtime[r.env] ? { ...r, data: runtime[r.env] } : r,
  );
  // after the sigils owned: applyGrowth finds those by their place. The soul's power, then what a contract asks for
  const guest = [...(run.rules ? [{ id: soulDef(run.rules.soul).power, tier: 0 }] : []), ...(pactDef?.mine ?? [])];
  playerRules.push(...ruleCards(data, guest, 'player', opts.language, playerRules.length));
  // the law of the land first: it is the ground both stand on
  const botEnv = [...(enemy.law ? [enemy.law] : []), ...enemy.env, ...(pactDef?.theirs ?? [])];
  const botRules = ruleCards(data, botEnv, 'enemy', opts.language, playerRules.length);
  // system rules belong to the player, but are no sigils: the duel never lists or shows them
  const systemRules = [
    {
      code: RULE_BASE + playerRules.length + botRules.length + 1,
      env: 'FUSIONPOOL',
      value: 0,
      name: opts.language === 'en' ? 'Fusion pool' : 'Kho Fusion',
      text: opts.language === 'en' ? 'Every Fusion Monster waits in your Extra Deck, without limit.' : 'Mọi quái Dung hợp luôn có trong Extra Deck của bạn, không giới hạn.',
      data: poolCodes,
    },
    {
      // tells the scripts who the human player is and their max LP (heals are shares of it)
      code: RULE_BASE + playerRules.length + botRules.length + 2,
      env: 'MAXLP',
      value: run.maxLp,
      name: 'LP',
      text: '',
      // endless: damage in % counts from the LP left
      ...(sharesOfLeft(data) ? { data: [1] } : {}),
    },
  ];
  const def = enemyDef(data, enemy.enemyId);
  return {
    mode: 'journey' as const,
    slot: opts.slot,
    language: opts.language,
    playerName: opts.playerName,
    botName: opts.language === 'en' ? def.name_en : def.name_vi,
    botAi: def.bot_ai,
    botDifficulty: botDifficulty(opts.botMode, journeyDifficulty(enemy.kind, enemy.depth ?? enemy.floor)),
    ...(opts.duelMat !== undefined ? { duelMat: opts.duelMat } : {}),
    matchMode: false,
    mainIds: player.main,
    extraIds: player.extra,
    sideIds: [] as number[],
    variants,
    botDeckIds: bot,
    playerLp: duelStartLp(data, run),
    botLp: duelEnemyLp(s),
    playerLpCap: run.maxLp,
    playerRules,
    botRules,
    systemRules,
    playerHandBonus: handBonus(data, run.env),
    botHandBonus: handBonus(data, botEnv),
  };
}

export type JourneyDuelPayload = ReturnType<typeof buildDuelPayload>;

/** Most mods one group of cards can get in a duel from Legacy / Blessing. */
const RUNTIME_QUEUE_MAX = 8;
/** Cards the Bottomless Chest holds: more than any duel takes out. */
const CHEST_CARDS = 40;

/**
 * Script data of the Bottomless Chest (B173): card ids. Of Legacy (B50) and Blessing (B51), as flat numbers: for each group of cards,
 * [member count, member codes..., mod count, hidden variant codes...]. The script hands out a group's mods in
 * that order. Each mod fits every card of its group, together with the mods before it (so no card gets a mod
 * twice or a second tier-S mod). Rolled with an RNG of its own, so building the payload again gives the same.
 */
function runtimeModData(
  data: JourneyData,
  run: JourneyRun,
  codeOf: (c: RunCard) => number,
  dummyOf: (base: number, inst: ModInst) => number,
): Record<string, number[]> {
  const out: Record<string, number[]> = {};
  const legacy = owns(run, LEGACY);
  const blessing = envValue(data, run, BLESSING);
  const seed = (run.seed * 31 + run.path.length * 7919 + (run.stats.duels ?? 0)) >>> 0;
  if (owns(run, CHEST)) {
    const rng = makeRng(seed ^ 0x173);
    // nothing of the Extra Deck
    const all = [...data.cards.values()].filter((c) => !(c.type & 0x40)).map((c) => c.id);
    out[CHEST] = Array.from({ length: CHEST_CARDS }, () => rng.pick(all));
  }
  if (!legacy && !blessing) return out;
  const rng = makeRng(seed);
  const rates = data.economy.mod_offers.tier_rates;
  const queue = (cards: RunCard[], length: number, top: Tier): number[] => {
    const sim = cards.map(cloneCard);
    const codes: number[] = [];
    for (let i = 0; i < length; i++) {
      const tier = (rng.weighted(rates) ?? 'C') as Tier;
      const inst = rollSharedMod(data, sim, TIERS.indexOf(tier) > TIERS.indexOf(top) ? top : tier, rng, top);
      if (!inst) break;
      for (const c of sim) c.mods.push({ ...inst });
      codes.push(dummyOf(cards[0].base, inst));
    }
    return codes;
  };
  const groupData = (members: number[], codes: number[]) => (codes.length ? [members.length, ...members, codes.length, ...codes] : []);
  if (legacy) {
    // copies share a name: alternate artworks and differently modded copies are one group
    const byName = new Map<number, RunCard[]>();
    for (const c of run.deck) {
      const id = ruleId(data, c.base);
      byName.set(id, [...(byName.get(id) ?? []), c]);
    }
    const list: number[] = [];
    for (const cards of byName.values()) {
      if (cards.length < 2) continue;
      const variantsOf = groupDeck(cards).map((g) => g.card);
      const members = [...new Set(cards.map(codeOf))];
      list.push(...groupData(members, queue(variantsOf, Math.min(RUNTIME_QUEUE_MAX, cards.length + 1), 'S')));
    }
    out[LEGACY] = list;
  }
  if (blessing) {
    const top = TIERS[Math.min(TIERS.length, blessing) - 1];
    const list: number[] = [];
    for (const g of groupDeck(run.deck)) {
      list.push(...groupData([codeOf(g.card)], queue([g.card], Math.min(RUNTIME_QUEUE_MAX, g.count + 1), top)));
    }
    out[BLESSING] = list;
  }
  return out;
}

/** Call (and save the result) right before launchDuel. */
export function markDuelStarted(src: JourneyRun, duelId?: string): JourneyRun {
  const run = clone(src);
  expect(run, 'duel');
  run.pendingDuel = true;
  run.pendingDuelId = duelId;
  return run;
}

/** After Ransom saved the run: back to the map (the node counts as passed, no reward), or the last boss again. */
export function ransomContinue(src: JourneyRun): JourneyRun {
  const run = clone(src);
  const s = expect(run, 'ransom');
  if (s.retry) run.screen = { type: 'duel', nodeId: s.nodeId, enemy: s.retry.enemy, ...(s.retry.challenge ? { challenge: true } : {}), ...(s.retry.trial ? { trial: true } : {}) };
  else toMap(run);
  return run;
}

/** The duel could not be launched at all (no duel was played): back to the duel screen, nothing lost. */
export function cancelDuelStart(src: JourneyRun): JourneyRun {
  const run = clone(src);
  expect(run, 'duel');
  run.pendingDuel = false;
  return run;
}

/** launchDuel reports a launch failure as { winner: "surrender" } with no reason. */
export function isLaunchFailure(result: { winner: string; reason?: string }): boolean {
  return result.winner === 'surrender' && !result.reason;
}

/**
 * The duel ended without a word: launchDuel says "closed" (duelLaunch.ts). Leaving it on purpose reports
 * "window_closed" or a real result, so here the engine was killed: resolveAbandonedDuel.
 */
export function isCutOff(result: { winner: string; reason?: string }): boolean {
  return result.winner === 'surrender' && result.reason === 'closed';
}

/**
 * On app start: a duel that never reported back. The first time in a run it is fought again from the start (the phone
 * or the computer may have closed the game); after that it was abandoned, which loses the run.
 */
export function resolveAbandonedDuel(src: JourneyRun, now = new Date().toISOString()): JourneyRun {
  if (!src.pendingDuel || src.screen.type === 'over') return src;
  const run = clone(src);
  run.pendingDuel = false;
  if (run.screen.type === 'duel' && !run.rescuedAt) {
    run.rescuedAt = run.screen.nodeId;
    return run;
  }
  // a star pays for a duel that was left as it pays for a lost one
  if (run.screen.type === 'duel' && loseStar(run, run.screen)) return run;
  run.stats.ended = 'abandoned';
  endRun(run, false, now);
  return run;
}

/**
 * On app start with a duel still pending: `result` is what the duel wrote while the lobby
 * was not running (the system may kill it to free memory). No result = resolveAbandonedDuel.
 */
export function resolvePendingDuel(
  src: JourneyRun,
  data: JourneyData,
  result: (DuelOutcome & { reason?: string }) | null,
  now = new Date().toISOString(),
): JourneyRun {
  if (!src.pendingDuel || src.screen.type !== 'duel') return resolveAbandonedDuel(src, now);
  if (!result || isLaunchFailure(result)) return resolveAbandonedDuel(src, now);
  return applyDuelResult(src, data, result, now);
}

export interface DuelOutcome {
  winner: 'player' | 'bot' | 'draw' | 'surrender';
  player_lp: number;
  turns?: number;
  damage_dealt?: number;
  damage_taken?: number;
  max_single_hit?: number;
  /** gold the Robber mods took during the duel */
  gold_earned?: number;
  /** permanent growth of the player's cards, modifiers and sigils (applyGrowth) */
  grow?: number[][];
}

/** A number of a duel result as the run can keep it: whole, not negative, 0 when it is missing or no number. */
const count = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) ? Math.min(2 ** 31 - 1, Math.max(0, Math.trunc(v))) : 0);

export function applyDuelResult(src: JourneyRun, data: JourneyData, raw: DuelOutcome, now = new Date().toISOString()): JourneyRun {
  // the result comes from a file: a damaged one must not spoil the run
  const result: Required<DuelOutcome> = {
    winner: raw.winner, player_lp: count(raw.player_lp), turns: count(raw.turns), damage_dealt: count(raw.damage_dealt), damage_taken: count(raw.damage_taken),
    max_single_hit: count(raw.max_single_hit), gold_earned: count(raw.gold_earned), grow: Array.isArray(raw.grow) ? raw.grow : [],
  };
  const run = clone(src);
  const s = expect(run, 'duel');
  run.pendingDuel = false;
  run.stats.turns += result.turns;
  run.stats.damageDealt += result.damage_dealt;
  run.stats.damageTaken += result.damage_taken;
  run.stats.duels = (run.stats.duels ?? 0) + 1;
  run.stats.maxHit = Math.max(run.stats.maxHit ?? 0, result.max_single_hit);
  applyGrowth(run, data, result.grow);
  if (result.winner !== 'player') {
    // Ransom: a real loss (not a surrender) with enough gold costs all the gold instead of the run, once
    const ransom = combineEnv(data, run.env).find((c) => c.id === RANSOM);
    if (ransom && !run.ransomUsed && (result.winner === 'bot' || result.winner === 'draw') && run.gold >= ransom.value) {
      const paid = run.gold;
      run.gold = 0;
      run.lp = 1;
      run.ransomUsed = true;
      run.env = run.env.filter((e) => e.id !== RANSOM);
      run.lastGold = undefined;
      // the last floor's boss must still be beaten: that duel is fought again
      const retry = (run.rules ? s.enemy.kind === 'boss' : s.enemy.floor >= lastFloor(run.map)) ? { enemy: s.enemy, challenge: s.challenge, trial: s.trial } : null;
      note(run, { k: 'ransom', id: s.enemy.enemyId, n: paid });
      run.screen = { type: 'ransom', nodeId: s.nodeId, paid, retry };
      return run;
    }
    if (loseStar(run, s)) return run;
    run.stats.lostTo = s.enemy.enemyId;
    // the winner keeps the best card (unless someone else still holds a grudge: one nemesis at a time)
    const held = run.nemesis && !run.nemesis.done ? run.nemesis : null;
    if (run.rules && !run.rules.daily && !run.rules.hall && !run.rules.guest && canBeNemesis(s.enemy.enemyId) && (!held || held.id === s.enemy.enemyId)) {
      const card = prizeCard(data, run.deck, held?.cards.map((c) => c.base));
      if (card) run.stolen = card;
    }
    run.lp = Math.max(0, Math.min(run.lp, result.player_lp));
    endRun(run, false, now);
    return run;
  }
  run.lp = Math.max(1, Math.min(run.maxLp, result.player_lp));
  // what the duel left, before the Tree of Life adds to it
  const lpPct = (run.lp * 100) / run.maxLp;
  growOnWin(run, data, result.turns || undefined); // 0 turns: nobody knows how many
  run.stats.beaten = [...(run.stats.beaten ?? []), s.enemy.enemyId];
  const kind: FightKind = s.enemy.kind;
  const won: Omit<Moment, 'f'> = {
    k: run.stats.duels === 1 ? 'first' : 'won', id: s.enemy.enemyId, lp: Math.round(lpPct), t: result.turns,
    e: s.enemy.nemesis ? 'nemesis' : s.enemy.special ? 'special' : kind,
  };
  if (notable({ ...won, f: 0 }, run.stats.duels === 1)) note(run, won);
  const tally = (run.tally ??= {});
  if (result.turns > 0 && result.turns <= 8) tally.quick = (tally.quick ?? 0) + 1;
  if (raw.damage_taken === 0) tally.clean = (tally.clean ?? 0) + 1;
  if (won.lp! <= 10) tally.narrow = (tally.narrow ?? 0) + 1;
  if (kind === 'fight') run.stats.fightsWon++;
  else if (kind === 'elite') run.stats.elitesWon++;
  else run.stats.bossesWon++;
  withRng(run, (rng) => {
    const [lo, hi] = data.economy.gold[kind];
    const fight = rng.int(lo, hi);
    const interest = Math.floor((countedGold(run.gold) * envValue(data, run, INTEREST)) / 100);
    const bounty = Math.floor((Math.min(BOUNTY_COUNTS, result.damage_dealt) * envValue(data, run, BOUNTY)) / 100);
    const loot = result.gold_earned;
    let base = fight;
    if (hasRelic(run, 'candle')) base = Math.round(base * (1 + 0.25 * run.env.filter((e) => kindOf(data, e) === 'harm').length));
    if (hasRelic(run, 'coin')) base = rng.next() < 0.5 ? base * 3 : 0;
    const gold = base + interest + bounty + loot;
    run.gold += gold;
    run.stats.goldEarned += gold;
    run.lastGold = { fight: base, interest, bounty, loot };
    if (run.rules) {
      landVictory(data, run, s, result, lpPct, rng, now);
      return;
    }
    if (s.enemy.floor >= lastFloor(run.map)) {
      endRun(run, true, now);
      return;
    }
    if (s.enemy.special) {
      run.stats.specialsWon = (run.stats.specialsWon ?? 0) + 1;
      run.screen = { type: 'core_reward', nodeId: s.nodeId, env: rollLegendary(data, run, rng), rerolled: false };
      return;
    }
    if (s.trial) {
      const tier = data.env.trial.env_tier;
      run.screen = { type: 'trial_reward', nodeId: s.nodeId, env: envAt(data, giftPoolIds(data, ownedForPools(run)), tier, rng) };
      return;
    }
    if (kind === 'elite') {
      const bonus = data.economy.elite_bonus;
      if (!s.challenge && bonus.floors.includes(s.enemy.floor)) raiseMaxLp(run, bonus.lp);
      // elites give a buff instead of a card
      run.screen = envPick(data, run, rng, s.nodeId, s.challenge ? 'altar' : 'elite', s.challenge ? data.env.altar.challenge_min_tier : 0);
      return;
    }
    const offers = rewardOffers(data, run.deck, run.picks, kind, rng, undefined, s.enemy.floor, run.polySkips ?? 0, run.packPicks);
    run.screen = { type: 'reward', nodeId: s.nodeId, source: kind, offers };
  });
  return run;
}

/** Everything a won duel brings in the lands: contract, healing, relics, the next land. */
function landVictory(data: JourneyData, run: JourneyRun, s: Extract<RunScreen, { type: 'duel' }>, result: Required<DuelOutcome>, lpPct: number, rng: Rng, now: string) {
  const k = knobsOf(data);
  const enemy = s.enemy;
  const at = enemy.depth ?? enemy.floor;
  const chapter = chapterDef(run.rules!.chapter);
  const queue: RunScreen[] = [];
  const pact = signed(s);
  if (pact) {
    const def = contractDef(pact.id);
    const ok = !def?.met || def.met({ turns: result.turns, taken: result.damage_taken, hit: result.max_single_hit, lpPct }, pact.n);
    run.lastContract = { id: pact.id, ok, pay: pact.pay };
    if (ok) {
      run.contractsWon = (run.contractsWon ?? 0) + 1;
      if ('gold' in pact.pay) {
        run.gold += pact.pay.gold;
        run.stats.goldEarned += pact.pay.gold;
      } else if ('lp' in pact.pay) raiseMaxLp(run, pact.pay.lp);
      else if ('mod' in pact.pay) modRandomCards(data, run, rng, 1, pact.pay.mod);
      else if ('shards' in pact.pay) run.bonusShards = (run.bonusShards ?? 0) + pact.pay.shards;
      else {
        const offers = relicOffers(run, rng, k.relicChoices);
        if (offers.length) queue.push({ type: 'relic_pick', source: 'contract', offers, skip: 60 });
      }
    }
  }
  if (enemy.kind === 'boss') (run.landBosses ??= []).push(enemy.enemyId);
  if (enemy.final) {
    endRun(run, true, now);
    return;
  }
  if (k.victoryHeal) heal(run, lpShare(run, k.victoryHeal));
  if (enemy.kind === 'elite' && !s.trial) {
    if (k.eliteLp) raiseMaxLp(run, k.eliteLp);
    if (chapter.lives) run.lives = Math.max(run.lives ?? 0, Math.min(5, (run.lives ?? 0) + 1));
  }
  const screens: RunScreen[] = [];
  if (enemy.kind === 'boss' && run.post?.now) screens.push({ type: 'parcel', id: run.post.now, at: 'gate' });
  if (enemy.nemesis && run.nemesis) {
    // it has sharpened the first card it took
    const cards = run.nemesis.cards.map(cloneCard);
    const mod = rollNewMod(data, cards[0], 'A', rng);
    if (mod) cards[0].mods.push(mod);
    screens.push({ type: 'revenge', nodeId: s.nodeId, enemyId: enemy.enemyId, cards });
  }
  if (enemy.special) {
    run.stats.specialsWon = (run.stats.specialsWon ?? 0) + 1;
    screens.push({ type: 'core_reward', nodeId: s.nodeId, env: rollLegendary(data, run, rng), rerolled: false });
  } else if (s.trial) {
    screens.push({ type: 'trial_reward', nodeId: s.nodeId, env: envAt(data, giftPoolIds(data, ownedForPools(run)), data.env.trial.env_tier, rng) });
  } else if (enemy.kind === 'elite') {
    screens.push(envPick(data, run, rng, s.nodeId, s.challenge ? 'altar' : 'elite', s.challenge ? data.env.altar.challenge_min_tier : 0));
  } else if (enemy.kind === 'fight') {
    screens.push(cardReward(data, run, s.nodeId, 'fight', at, rng, chapter.ante ? enemy.enemyId : undefined));
  } else {
    // the boss of a land: rest, more max LP, a boss relic, a strong card, then the crossroads
    raiseMaxLp(run, chapter.arena ? 500 : 1500);
    if (k.bossHeal) heal(run, lpShare(run, k.bossHeal));
    if (hasRelic(run, 'bank')) {
      const more = Math.min(300, Math.floor(run.gold * 0.3));
      run.gold += more;
      run.stats.goldEarned += more;
    }
    const relics = relicOffers(run, rng, k.relicChoices + 1, 'boss');
    if (relics.length) screens.push({ type: 'relic_pick', source: 'boss', offers: relics, skip: 100 });
    if (chapter.id === 'memory') {
      const cards = GODS.filter((id) => data.cards.has(id) && !run.deck.some((c) => c.base === id));
      screens.push({ type: 'blessing', cards, env: rollLegendary(data, run, rng) });
    }
    screens.push(cardReward(data, run, s.nodeId, 'boss', at, rng));
    screens.push({ type: 'crossroads', offers: landOffers(data, run, rng) });
  }
  screens.unshift(...warmEggs(data, run, rng));
  run.queue = [...screens, ...queue.splice(0)];
  // a contract's relic comes right after the duel's own reward, before the way goes on
  const roads = run.queue.findIndex((x) => x.type === 'crossroads');
  if (roads >= 0 && roads < run.queue.length - 1) run.queue.push(...run.queue.splice(roads, 1));
  toMap(run);
}

function cardReward(data: JourneyData, run: JourneyRun, nodeId: string, source: FightKind, at: number, rng: Rng, ante?: string): RunScreen {
  const offers = rewardOffers(data, run.deck, run.picks, source, rng, undefined, at, run.polySkips ?? 0, run.packPicks);
  const ace = ante ? enemyDef(data, ante).ace_card : 0;
  if (ace && data.cards.has(ace)) offers.push({ card: { base: ace, mods: [] }, tier: 'A', price: 0, sold: false, ante: true });
  return { type: 'reward', nodeId, source, offers };
}

/** Other cards for this reward: free, a limited number of times each (the ante stays). */
export function rewardReroll(src: JourneyRun, data: JourneyData): JourneyRun {
  const run = clone(src);
  const s = expect(run, 'reward');
  if (s.source === 'event') fail('this reward cannot be rolled again');
  if ((s.rolled ?? 0) >= knobsOf(data).rewardRerolls) fail('no rolls left');
  const ante = s.offers.filter((o) => o.ante);
  const node = findNode(run.map, s.nodeId)!;
  s.offers = withRng(run, (rng) => [...rewardOffers(data, run.deck, run.picks, s.source, rng, undefined, strengthOf(node), run.polySkips ?? 0, run.packPicks), ...ante]);
  s.rolled = (s.rolled ?? 0) + 1;
  return run;
}

// ---------------------------------------------------------------- rewards

/** Copies the player gets for picking `card` as a fight reward, an event reward or in a shop. */
export function pickCopies(run: JourneyRun, data: JourneyData, card: RunCard, source: RewardSource | 'shop'): number {
  const eco = data.economy;
  if (source === 'event') return eco.copies_per_pick;
  const id = ruleId(data, card.base);
  if (run.deck.some((c) => ruleId(data, c.base) === id)) return eco.copies_owned;
  if (source !== 'shop' && strengthNow(run) <= eco.copies_early.to_floor) return eco.copies_early.copies;
  return eco.copies_per_pick;
}

/** Take reward `index`: pickCopies copies go into the deck. */
export function takeReward(src: JourneyRun, data: JourneyData, index: number): JourneyRun {
  const run = clone(src);
  const s = expect(run, 'reward');
  const offer = s.offers[index] ?? fail(`no reward ${index}`);
  addCards(run, Array.from({ length: offer.ante || offer.found ? 1 : pickCopies(run, data, offer.card, s.source) }, () => offer.card));
  run.picks++;
  // taking Polymerization resets its odds; taking another card while it was on offer lowers them
  if (offer.poly) run.polySkips = 0;
  else if (s.offers.some((o) => o.poly)) run.polySkips = (run.polySkips ?? 0) + 1;
  toMap(run);
  return run;
}

export function skipReward(src: JourneyRun, data?: JourneyData): JourneyRun {
  const run = clone(src);
  const s = expect(run, 'reward');
  const gold = data ? knobsOf(data).skipGold : 0;
  run.gold += gold;
  run.stats.goldEarned += gold;
  if (s.offers.some((o) => o.poly)) run.polySkips = (run.polySkips ?? 0) + 1;
  toMap(run);
  return run;
}

// ---------------------------------------------------------------- adding mods (rest, shop, events)

/** Smith (B52): every tier one step up (S stays S). */
function raiseRates(rates: Record<Tier, number>): Record<Tier, number> {
  return { C: 0, B: rates.C ?? 0, A: rates.B ?? 0, S: (rates.A ?? 0) + (rates.S ?? 0) };
}
const raiseTier = (t: Tier): Tier => TIERS[Math.min(TIERS.length - 1, TIERS.indexOf(t) + 1)];

/** "Add a mod" offers: with the Smith one more offer, one tier higher. */
function rollModOffers(data: JourneyData, run: JourneyRun, rng: Rng, count = data.economy.mod_offers.count): ModOffer[] {
  const smith = owns(run, SMITH);
  const rates = data.economy.mod_offers.tier_rates;
  return modOffers(data, run.deck, smith ? count + 1 : count, smith ? raiseRates(rates) : rates, rng);
}

/** Price of an offer in the shop (by the tier of the new mod). */
export function modOfferPrice(data: JourneyData, offer: ModOffer): number {
  return data.economy.shop.add_mod_price[offer.tier];
}

/** Gives the offer's mod to its card (one copy). Mods are permanent: never raised or removed. */
function applyModOffer(run: JourneyRun, offer: ModOffer): RunCard {
  let i = offer.index;
  if (!run.deck[i] || variantKey(run.deck[i]) !== offer.key) i = run.deck.findIndex((c) => variantKey(c) === offer.key);
  if (i < 0) fail('the card of this offer is no longer in the deck');
  run.deck[i] = cloneCard(offer.result);
  run.stats.modsAdded++;
  return cloneCard(offer.result);
}

// ---------------------------------------------------------------- rest

export function restHeal(src: JourneyRun, data: JourneyData): JourneyRun {
  const run = clone(src);
  const s = expect(run, 'rest');
  if (s.done?.includes('heal')) fail('already rested here');
  heal(run, lpShare(run, data.economy.rest.heal_pct));
  restDone(run, data, 'heal');
  return run;
}

/** Take one of the rest site's "add a mod" offers (instead of healing). */
export function restAddMod(src: JourneyRun, offerIndex: number, data?: JourneyData): JourneyRun {
  const run = clone(src);
  const s = expect(run, 'rest');
  if (s.done?.includes('mod')) fail('a mod was already added here');
  applyModOffer(run, s.offers[offerIndex] ?? fail(`no offer ${offerIndex}`));
  if (data && knobsOf(data).restBoth) heal(run, lpShare(run, data.economy.rest.heal_pct / 2));
  restDone(run, data, 'mod');
  return run;
}

// ---- guests at the campfire

/** Who sits at this rest site already, if anybody: one guest per land, nobody twice, nobody the player fights here. */
function campGuest(run: JourneyRun, rng: Rng): string | null {
  if (run.metAt === run.stages!.length || rng.next() >= GUEST_CHANCE) return null;
  const not = new Set([run.rules!.soul, currentStage(run)!.boss, run.nemesis?.id, ...Object.keys(run.met ?? {})]);
  const pool = Object.keys(GUESTS).filter((id) => !not.has(id));
  return pool.length ? rng.pick(pool) : null;
}

/** Why offer `index` cannot be taken now. */
export function campBlocked(run: JourneyRun, index: number): 'gold' | 'lp' | null {
  const s = run.screen as Extract<RunScreen, { type: 'camp' }>;
  const deal = GUESTS[s.soul].deals[index];
  if ((deal.gold ?? 0) < 0 && run.gold < -deal.gold!) return 'gold';
  if ((deal.lp ?? 0) < 0 && run.lp <= lpShare(run, -deal.lp!)) return 'lp';
  if ((deal.maxLp ?? 0) < 0 && run.maxLp + deal.maxLp! < 1500) return 'lp';
  return null;
}

/** Take offer `index` of the guest, or only sit together (null). */
export function campChoose(src: JourneyRun, data: JourneyData, index: number | null): JourneyRun {
  const run = clone(src);
  const s = expect(run, 'camp');
  if (s.result) fail('the evening is over');
  const out: CampResult = { choice: index, bond: index === null ? SIT_BOND : OFFER_BOND, gold: 0, lp: 0, maxLp: 0, shards: 0, modded: [], cards: [], env: [] };
  if (index !== null) {
    const deal = GUESTS[s.soul].deals[index] ?? fail(`no offer ${index}`);
    if (campBlocked(run, index)) fail('this offer cannot be paid');
    withRng(run, (rng) => {
      campGain(data, run, s.nodeId, deal, out, rng);
      if (deal.odds) {
        out.lucky = rng.next() * 100 < deal.odds.pct + knobsOf(data).luck;
        campGain(data, run, s.nodeId, out.lucky ? deal.odds.good : deal.odds.bad, out, rng);
      }
    });
  }
  run.met = { ...(run.met ?? {}), [s.soul]: out.bond };
  note(run, { k: index === null ? 'alone' : 'guest', id: s.soul, ...(out.lucky === undefined ? {} : { ok: out.lucky }) });
  s.result = out;
  return run;
}

function campGain(data: JourneyData, run: JourneyRun, nodeId: string, g: CampGain, out: Omit<CampResult, 'bond' | 'choice'>, rng: Rng) {
  const before = { gold: run.gold, lp: run.lp, maxLp: run.maxLp };
  if (g.gold) {
    run.gold += g.gold;
    if (g.gold > 0) run.stats.goldEarned += g.gold;
  }
  if (g.maxLp) {
    run.maxLp += g.maxLp;
    run.lp = Math.max(1, Math.min(run.maxLp, run.lp + Math.max(0, g.maxLp)));
  }
  if (g.lp) run.lp = Math.max(1, Math.min(run.maxLp, run.lp + lpShare(run, g.lp)));
  if (g.shards) run.bonusShards = (run.bonusShards ?? 0) + g.shards;
  if (g.mods) out.modded.push(...modRandomCards(data, run, rng, g.mods[0], g.mods[1]).map(cloneCard));
  if (g.card && data.cards.has(g.card[0])) {
    const card: RunCard = { base: g.card[0], mods: [] };
    const mod = modAtMost(data, card, g.card[1], rng);
    if (mod) card.mods.push(mod);
    addCards(run, [card]);
    out.cards.push(cloneCard(card));
  }
  const envs: EnvInst[] = [];
  if (g.sigil !== undefined) envs.push(envAt(data, giftPoolIds(data, ownedForPools(run)), g.sigil, rng));
  if (g.curse) envs.push(newCurse(data, run, rng));
  run.env.push(...envs);
  out.env.push(...envs.map((e) => ({ ...e })));
  const next: RunScreen[] = [];
  if (g.relic) {
    const offers = relicOffers(run, rng, knobsOf(data).relicChoices);
    if (offers.length) next.push({ type: 'relic_pick', source: 'guest', offers, skip: 60 });
  }
  if (g.reward) next.push(cardReward(data, run, nodeId, g.reward, strengthNow(run), rng));
  if (next.length) run.queue = [...next, ...(run.queue ?? [])];
  out.gold += run.gold - before.gold;
  out.lp += run.lp - before.lp;
  out.maxLp += run.maxLp - before.maxLp;
  out.shards += g.shards ?? 0;
}

/** On to the rest site, after anything the guest left to choose. */
export function campLeave(src: JourneyRun): JourneyRun {
  const run = clone(src);
  if (!expect(run, 'camp').result) fail('choose something first');
  toMap(run);
  return run;
}

// ---- parcels

/** After the second stop of a land somebody may ask for a favour; never in the last land, where nobody would wait at the gate. */
function parcelOffer(run: JourneyRun): RunScreen | null {
  const stage = currentStage(run);
  const land = run.stages?.length ?? 0;
  if (!run.rules || !stage || stage.to - stage.from < 5 || currentFloor(run) !== stage.from + 1) return null;
  if (run.post?.now || run.post?.asked === land || stageAt(chapterDef(run.rules.chapter), land - 1)?.final) return null;
  const seen = run.post?.seen ?? [];
  const rng = derivedRng(run.seed, 'parcel', land);
  run.post = { asked: land, seen };
  if (rng.next() >= PARCEL_CHANCE) return null;
  const not = new Set([run.rules.soul, stage.boss, run.nemesis?.id]);
  const pool = PARCELS.filter((p) => !seen.includes(p.id) && !not.has(p.from) && !not.has(p.to));
  if (!pool.length) return null;
  const { id } = rng.pick(pool);
  run.post.seen = [...seen, id];
  return { type: 'parcel', id, at: 'road' };
}

/** On the road: carry it or not. */
export function parcelTake(src: JourneyRun, data: JourneyData, yes: boolean): JourneyRun {
  const run = clone(src);
  const s = expect(run, 'parcel');
  if (s.at !== 'road') fail('the parcel is already here');
  if (yes) {
    addCards(run, parcelDef(s.id)!.cards.filter((id) => data.cards.has(id)).map((base): RunCard => ({ base, mods: [], parcel: true })));
    run.post!.now = s.id;
  }
  toMap(run);
  return run;
}

/** Cards of the parcel that are still in the deck: [left, all]. */
export const parcelLeft = (run: JourneyRun, id: string): [number, number] => {
  const all = parcelDef(id)!.cards.length;
  return [Math.min(all, run.deck.filter((c) => c.parcel).length), all];
};

/** At the gate: hand it over for the pay, or keep the cards and take the price. */
export function parcelGive(src: JourneyRun, data: JourneyData, give: boolean): JourneyRun {
  const run = clone(src);
  const s = expect(run, 'parcel');
  if (s.at !== 'gate' || s.result) fail('no parcel to give');
  const def = parcelDef(s.id)!;
  const [left, all] = parcelLeft(run, s.id);
  const out: ParcelResult = { how: !give ? 'kept' : left < all ? 'light' : 'given', gold: 0, lp: 0, maxLp: 0, shards: 0, modded: [], cards: [], env: [] };
  if (give) {
    // copies made on the way stay with the player
    let n = all;
    run.deck = run.deck.filter((c) => !c.parcel || n-- <= 0);
  }
  for (const c of [...run.deck, ...(run.lost ?? [])]) delete c.parcel;
  delete run.post!.now;
  withRng(run, (rng) => campGain(data, run, run.at!, !give ? KEEP_PRICE : left < all ? LIGHT_PAY : def.pay, out, rng));
  note(run, { k: give ? 'parcel' : 'kept', id: s.id });
  s.result = out;
  return run;
}
export function parcelLeave(src: JourneyRun): JourneyRun {
  const run = clone(src);
  if (!expect(run, 'parcel').result) fail('choose something first');
  toMap(run);
  return run;
}

// ---- wonders

const bossNode = (run: JourneyRun) => run.map[currentStage(run)!.to - 1]?.find((n) => n.kind === 'boss');
/** The last stop before the boss: the floor the private lift goes to. */
const liftFloor = (run: JourneyRun) => currentStage(run)!.to - 2;
/** % of max LP deal `i` costs now, and its odds: both get worse every time it is done again. */
export function wonderPrice(run: JourneyRun, data: JourneyData, i: number): { lp: number; pct: number | null } {
  const s = run.screen as Extract<RunScreen, { type: 'wonder' }>;
  const deal = wonderDef(s.region)!.deals[i];
  const more = deal.again ? s.times : 0;
  const lp = (deal.lp ?? 0) - more * (deal.again?.lp ?? 0);
  return { lp, pct: deal.odds ? Math.max(5, Math.min(100, deal.odds.pct + knobsOf(data).luck - more * (deal.again?.pct ?? 0))) : null };
}
/** Why deal `i` cannot be done now. */
export function wonderBlocked(run: JourneyRun, data: JourneyData, i: number): 'gold' | 'lp' | 'late' | 'none' | 'offer' | null {
  const s = run.screen as Extract<RunScreen, { type: 'wonder' }>;
  const deal = wonderDef(s.region)!.deals[i];
  if ((deal.gold ?? 0) < 0 && run.gold < -deal.gold!) return 'gold';
  const { lp } = wonderPrice(run, data, i);
  if (lp < 0 && run.lp <= lpShare(run, -lp)) return 'lp';
  if ((deal.maxLp ?? 0) < 0 && run.maxLp + deal.maxLp! < 1500) return 'lp';
  if (deal.leap && currentFloor(run) >= liftFloor(run)) return 'late';
  if (deal.dig && !run.lost?.length) return 'none';
  if ((deal.pick?.what === 'offer' || deal.pick?.what === 'split') && !run.deck.some((c) => wonderCardFits(data, deal.pick!.what, c))) return 'offer';
  return null;
}
/** Can this card be chosen for `what`? */
export function wonderCardFits(data: JourneyData, what: string, c: RunCard): boolean {
  if (what === 'offer') return c.mods.some((m) => !isDebuff(data, m));
  if (what === 'mod' || what === 'split') return canAddMod(data, c);
  return true;
}

/** Do deal `index` of the wonder, with the chosen `cards` when it asks for some. */
export function wonderChoose(src: JourneyRun, data: JourneyData, index: number, cards: number[] = []): JourneyRun {
  const run = clone(src);
  const s = expect(run, 'wonder');
  const deal = wonderDef(s.region)!.deals[index] ?? fail(`no deal ${index}`);
  if (s.result && !(deal.again && s.result.choice === index && s.result.lucky)) fail('the wonder has given what it gives');
  if (wonderBlocked(run, data, index)) fail('this cannot be done now');
  if (deal.pick ? cards.length !== deal.pick.n || new Set(cards).size !== cards.length || cards.some((i) => !run.deck[i] || !wonderCardFits(data, deal.pick!.what, run.deck[i])) : cards.length) fail('choose other cards');
  if (deal.opens) {
    note(run, { k: 'wonder', id: s.region });
    withRng(run, (rng) => {
      if (deal.opens === 'duel') {
        const enemy = extraElite(data, run, s.nodeId, rng, 0);
        run.usedEnemies.push(enemy.enemyId);
        refreshFoes(data, run.map, enemy.floor, run.usedEnemies.slice(-3), rng, landFoes(run));
        openDuel(data, run, rng, { type: 'duel', nodeId: s.nodeId, enemy, trial: true });
      } else if (deal.opens === 'quiz') run.screen = { type: 'game', nodeId: s.nodeId, game: newGame('guess', data, run.deck, rng) };
      else run.screen = { type: 'fusion_shop', nodeId: s.nodeId, bundles: bundleStock(data, rng) };
    });
    return run;
  }
  const out: WonderResult = { choice: index, gold: 0, lp: 0, maxLp: 0, shards: 0, modded: [], cards: [], env: [], gone: [], cleansed: [], boss: 0 };
  const { lp, pct } = wonderPrice(run, data, index);
  withRng(run, (rng) => {
    if (deal.pick) wonderCards(data, run, deal.pick.what, deal.pick.tier ?? 'A', cards, out, rng);
    wonderGain(data, run, s.nodeId, { ...deal, lp }, out, rng);
    if (deal.odds) {
      out.lucky = rng.next() * 100 < pct!;
      wonderGain(data, run, s.nodeId, out.lucky ? deal.odds.good : deal.odds.bad, out, rng);
    }
    if (deal.dig) {
      const best = [...run.lost!].sort((a, b) => b.mods.length - a.mods.length).slice(0, 3);
      const offers = best.map((c): Offer => {
        const card = cloneCard(c);
        const mod = canAddMod(data, card) ? modAtMost(data, card, 'A', rng) : null;
        if (mod) card.mods.push(mod);
        return { card, tier: cardTier(data, card), price: 0, sold: false, found: true };
      });
      run.queue = [{ type: 'reward', nodeId: s.nodeId, source: 'event', offers }, ...(run.queue ?? [])];
    }
  });
  s.times++;
  s.result = out;
  note(run, { k: 'wonder', id: s.region, ...(out.lucky === undefined ? {} : { ok: out.lucky }) });
  return run;
}

/** What happens to the chosen cards. */
function wonderCards(data: JourneyData, run: JourneyRun, what: string, tier: Tier, cards: number[], out: WonderResult, rng: Rng) {
  const i = cards[0];
  const card = cloneCard(run.deck[i]);
  const withMod = (c: RunCard, t: Tier): RunCard => {
    const mod = canAddMod(data, c) ? modAtMost(data, c, t, rng) : null;
    if (mod) run.stats.modsAdded++;
    return mod ? { ...c, mods: [...c.mods, mod] } : c;
  };
  const give = (list: RunCard[]) => {
    addCards(run, list);
    out.cards.push(...list.map(cloneCard));
  };
  switch (what) {
    case 'copy':
      give([card]);
      break;
    case 'mod':
      run.deck[i] = withMod(card, tier);
      out.modded.push(cloneCard(run.deck[i]));
      break;
    case 'redraw': {
      const next = randomThemedCard(data, run.deck, run.picks, rng);
      if (!next) break;
      const kept = card.mods.filter((m) => modFits(data, data.mods.get(m.id)!, next.base) && !(data.mods.get(m.id)!.once && next.mods.some((x) => x.id === m.id)));
      run.deck[i] = { base: next.base, mods: [...kept.map((m) => ({ ...m })), ...next.mods] };
      out.gone.push(card);
      out.cards.push(cloneCard(run.deck[i]));
      break;
    }
    case 'split': {
      const half = Math.ceil(card.mods.length / 2);
      // the strength it collected stays with the first half
      run.deck[i] = withMod({ ...card, mods: card.mods.slice(0, half) }, 'B');
      out.modded.push(cloneCard(run.deck[i]));
      give([withMod({ base: card.base, mods: card.mods.slice(half) }, 'B')]);
      break;
    }
    case 'bury': {
      removeCards(data, run, [i]);
      out.gone.push(card);
      const to = rng.shuffle(run.deck.map((_, k) => k)).sort((a, b) => fitCount(data, card, run.deck[b]) - fitCount(data, card, run.deck[a]))[0];
      const heir = cloneCard(run.deck[to]);
      for (const m of card.mods) if (!isDebuff(data, m) && modFits(data, data.mods.get(m.id)!, heir.base) && !(data.mods.get(m.id)!.once && heir.mods.some((x) => x.id === m.id))) heir.mods.push({ ...m });
      run.deck[to] = withMod(heir, 'A');
      out.modded.push(cloneCard(run.deck[to]));
      break;
    }
    case 'bet':
      out.lucky = rng.next() * 100 < 50 + knobsOf(data).luck;
      if (out.lucky) give([card, cloneCard(card)]);
      else out.gone.push(...removeCards(data, run, [i]));
      break;
    case 'offer': {
      out.gone.push(...removeCards(data, run, [i]));
      wonderGain(data, run, run.at!, { relic: true }, out, rng);
      break;
    }
    default:
      out.gone.push(...removeCards(data, run, cards));
  }
}
const fitCount = (data: JourneyData, from: RunCard, to: RunCard) => from.mods.filter((m) => modFits(data, data.mods.get(m.id)!, to.base)).length + (canAddMod(data, to) ? 0.5 : 0);

function wonderGain(data: JourneyData, run: JourneyRun, nodeId: string, g: WonderGain, out: WonderResult, rng: Rng) {
  if (g.oneOf) return wonderGain(data, run, nodeId, rng.pick(g.oneOf), out, rng);
  campGain(data, run, nodeId, g, out, rng);
  const stage = currentStage(run)!;
  if (g.boss) {
    stage.bossLp = Math.max(-60, (stage.bossLp ?? 0) + g.boss);
    out.boss += g.boss;
  }
  if (g.unpower) {
    const node = bossNode(run);
    const power = node?.foe?.env.find((e) => e.id === POWER_OF[stage.boss]);
    if (power) {
      node!.foe!.env = node!.foe!.env.filter((e) => e !== power);
      out.power = { ...power };
    }
    stage.unpowered = true;
  }
  if (g.law === 'sleep') {
    stage.quiet = true;
    out.law = null;
  } else if (g.law === 'swap') {
    const from = rng.pick(REGIONS.filter((r) => r.law !== stage.law.id));
    stage.law = { id: from.law, tier: stage.law.tier };
    delete stage.quiet;
    out.law = { ...stage.law };
  }
  if (g.wind) stage.wind = out.wind = true;
  if (g.leap) {
    run.at = run.map[liftFloor(run) - 1][0].id;
    stage.wind = out.leap = true;
  }
  if (g.egg) {
    run.eggs = [...(run.eggs ?? []), EGG_FIGHTS];
    out.egg = true;
  }
  if (g.cleanse) {
    const curses = run.env.filter((e) => kindOf(data, e) === 'harm');
    if (curses.length) {
      const gone = rng.pick(curses);
      run.env.splice(run.env.indexOf(gone), 1);
      out.cleansed.push({ ...gone });
    }
  }
}

/** Go on from the wonder, with or without having done something. */
export function wonderLeave(src: JourneyRun): JourneyRun {
  const run = clone(src);
  expect(run, 'wonder');
  toMap(run);
  return run;
}

/** One duel is won: the eggs carried along get warmer. */
function warmEggs(data: JourneyData, run: JourneyRun, rng: Rng): RunScreen[] {
  if (!run.eggs?.length) return [];
  const left = run.eggs.map((n) => n - 1);
  const ready = left.filter((n) => n <= 0).length;
  run.eggs = left.filter((n) => n > 0);
  if (!run.eggs.length) delete run.eggs;
  return Array.from({ length: ready }, (): RunScreen => {
    const card: RunCard = { base: rng.pick(HATCHLINGS.filter((id) => data.cards.has(id))), mods: [] };
    for (const tier of ['S', 'A'] as Tier[]) {
      const mod = canAddMod(data, card) ? modAtMost(data, card, tier, rng) : null;
      if (mod) card.mods = [...card.mods, mod];
    }
    return { type: 'hatch', card };
  });
}
/** Take what came out of the egg. */
export function hatchTake(src: JourneyRun): JourneyRun {
  const run = clone(src);
  const { card } = expect(run, 'hatch');
  addCards(run, [card]);
  note(run, { k: 'egg', c: card.base });
  toMap(run);
  return run;
}

/** One thing was done at a rest site: stay while relics allow another. */
function restDone(run: JourneyRun, data: JourneyData | undefined, what: 'heal' | 'mod' | 'forge' | 'remove') {
  const s = expect(run, 'rest');
  s.done = [...(s.done ?? []), what];
  const left = new Set(run.deck.map(variantKey));
  s.offers = s.offers.filter((o) => left.has(o.key));
  if (!data || s.done.length >= knobsOf(data).restActions) toMap(run);
}

/** Lands: move every modifier of card `from` onto card `to` (which must be able to carry them); the first one is
 * destroyed. */
export function restForge(src: JourneyRun, data: JourneyData, from: number, to: number): JourneyRun {
  const run = clone(src);
  const s = expect(run, 'rest');
  if (!run.rules) fail('only in the lands');
  if (s.done?.includes('forge')) fail('already forged here');
  const moved = forgePreview(run, data, from, to) ?? fail('these cards cannot be forged');
  run.deck[to] = moved;
  removeCards(data, run, [from]);
  restDone(run, data, 'forge');
  return run;
}
/** The card forging `from` into `to` gives, or null when nothing can be moved. */
export function forgePreview(run: JourneyRun, data: JourneyData, from: number, to: number): RunCard | null {
  const a = run.deck[from];
  const b = run.deck[to];
  if (!a || !b || from === to || !a.mods.length) return null;
  const out = cloneCard(b);
  let any = false;
  for (const m of a.mods) {
    const def = data.mods.get(m.id);
    if (!def || !modFits(data, def, out.base)) continue;
    if (def.once && out.mods.some((x) => x.id === m.id)) continue;
    out.mods.push({ ...m });
    any = true;
  }
  return any ? out : null;
}

/** Lands: throw one card into the fire. */
export function restRemove(src: JourneyRun, data: JourneyData, index: number): JourneyRun {
  const run = clone(src);
  const s = expect(run, 'rest');
  if (!run.rules) fail('only in the lands');
  if (s.done?.includes('remove')) fail('a card was already removed here');
  removeCards(data, run, [index]);
  restDone(run, data, 'remove');
  return run;
}

// ---------------------------------------------------------------- shop

export function shopBuyCard(src: JourneyRun, data: JourneyData, index: number): JourneyRun {
  const run = clone(src);
  const s = expect(run, 'shop');
  const offer = s.cards[index] ?? fail(`no shop card ${index}`);
  if (offer.sold) fail('already sold');
  pay(run, data, offer.price);
  offer.sold = true;
  addCards(run, Array.from({ length: pickCopies(run, data, offer.card, 'shop') }, () => offer.card));
  run.picks++;
  if (offer.poly) run.polySkips = 0;
  return run;
}

/** Buy one of the shop's "add a mod" offers (once per visit). */
export function shopAddMod(src: JourneyRun, data: JourneyData, offerIndex: number): JourneyRun {
  const run = clone(src);
  const s = expect(run, 'shop');
  if (s.modUsed) fail('a mod was already bought in this shop');
  const offer = s.modOffers[offerIndex] ?? fail(`no offer ${offerIndex}`);
  pay(run, data, modOfferPrice(data, offer));
  applyModOffer(run, offer);
  s.modUsed = true;
  return run;
}

/** Remove one card (once per shop visit). */
export function shopRemoveCard(src: JourneyRun, data: JourneyData, cardIndex: number): JourneyRun {
  const run = clone(src);
  const s = expect(run, 'shop');
  if (s.removeUsed) fail('card removal already used in this shop');
  const price = data.economy.shop.remove_card;
  if (lpPrice(run, data, price) === null) fail('not enough gold');
  removeCards(data, run, [cardIndex]);
  pay(run, data, price);
  s.removeUsed = true;
  // an "add a mod" offer for a card that is now gone cannot be bought any more
  const left = new Set(run.deck.map(variantKey));
  s.modOffers = s.modOffers.filter((o) => left.has(o.key));
  return run;
}

export function shopHeal(src: JourneyRun, data: JourneyData): JourneyRun {
  const run = clone(src);
  expect(run, 'shop');
  const { pct, price } = data.economy.shop.heal;
  if (run.gold < price) fail('not enough gold');
  if (run.lp >= run.maxLp) fail('LP already at the maximum');
  run.gold -= price;
  heal(run, lpShare(run, pct));
  return run;
}

/** Max LP for sale in the shop on this floor, and its price now. */
export function lpOffer(run: JourneyRun, data: JourneyData): { lp: number; price: number } {
  const spec = data.economy.shop.lp;
  const floor = strengthNow(run);
  const amount = spec.amounts.find((a) => floor <= a.to_floor) ?? spec.amounts[spec.amounts.length - 1];
  return { lp: amount.lp, price: spec.price + spec.price_step * run.lpBought };
}

export function shopBuyLp(src: JourneyRun, data: JourneyData): JourneyRun {
  const run = clone(src);
  const s = expect(run, 'shop');
  if (s.lpUsed) fail('max LP was already bought in this shop');
  const { lp, price } = lpOffer(run, data);
  pay(run, data, price);
  raiseMaxLp(run, lp);
  run.lpBought++;
  s.lpUsed = true;
  return run;
}

export function shopBuyEnv(src: JourneyRun, data?: JourneyData): JourneyRun {
  const run = clone(src);
  const s = expect(run, 'shop');
  const offer = s.envOffer ?? fail('this shop sells no buff');
  if (offer.sold) fail('already sold');
  if (data) pay(run, data, offer.price);
  else {
    if (run.gold < offer.price) fail('not enough gold');
    run.gold -= offer.price;
  }
  offer.sold = true;
  takeSigil(run, offer.env);
  return run;
}

// ---- breaking a sigil for gold

/** Part of the shop price a broken sigil pays, in steps of 5: Common 60, Rare 90, Epic 130, Legendary 180. */
const BREAK_PCT = 40;
/** Gold for breaking a sigil of the player. */
export const breakGold = (data: JourneyData, e: EnvInst): number => Math.round((data.env.shop.price[e.tier] * BREAK_PCT) / 500) * 5;

/** Why a sigil cannot be broken, or null. A curse stays until something lifts it; before a duel the terms are set. */
export function breakBlocked(run: JourneyRun, data: JourneyData, index: number): 'curse' | 'duel' | 'none' | null {
  const e = run.env[index];
  if (!e || run.screen.type === 'over') return 'none';
  if (kindOf(data, e) === 'harm') return 'curse';
  return run.screen.type === 'duel' ? 'duel' : null;
}

/** The player breaks sigil `index` (`id`: which one was on the screen) and gets its gold. */
export function breakSigil(src: JourneyRun, data: JourneyData, index: number, id: string): JourneyRun {
  if (src.env[index]?.id !== id) fail('the sigils have changed');
  const why = breakBlocked(src, data, index);
  if (why) fail(`this sigil cannot be broken: ${why}`);
  const run = clone(src);
  const [gone] = run.env.splice(index, 1);
  const gold = breakGold(data, gone);
  run.gold += gold;
  run.stats.goldEarned += gold;
  return run;
}

export function buyBundle(src: JourneyRun, data: JourneyData, index: number): JourneyRun {
  const run = clone(src);
  const s = expect(run, 'fusion_shop');
  const offer = s.bundles[index] ?? fail(`no bundle ${index}`);
  if (offer.sold) fail('already sold');
  pay(run, data, offer.price);
  offer.sold = true;
  addCards(run, bundleCards(data, offer));
  // a Fusion bundle carries Polymerization: its odds start over
  if (offer.kind === 'fusion' && data.bundles.fusion.find((b) => b.id === offer.id)?.spells.length) run.polySkips = 0;
  return run;
}

// ---------------------------------------------------------------- events

/** Events never push the max LP below this. */
const MIN_MAX_LP = 1000;

const kindOf = (data: JourneyData, e: EnvInst) => envDef(data, e.id).kind;
const upgradable = (data: JourneyData, e: EnvInst) =>
  kindOf(data, e) === 'pool' && nextTier(envDef(data, e.id), e.tier) !== null;

/** Whether the run can meet this event on this floor. */
export function eventFits(run: JourneyRun, data: JourneyData, ev: EventDef, floor: number): boolean {
  if (floor < (ev.from_floor ?? 1)) return false;
  switch (ev.requires) {
    case 'harm':
      return run.env.some((e) => kindOf(data, e) === 'harm');
    case 'debuff':
      return run.deck.some((c) => hasDebuff(data, c));
    case 'env':
      return run.env.some((e) => kindOf(data, e) === 'pool');
    case 'hurt':
      return run.lp * 100 < run.maxLp * 60;
    default:
      return true;
  }
}

/** Why a choice cannot be taken now, or null when it can. */
export function eventChoiceBlocked(run: JourneyRun, data: JourneyData, effect: EventEffect): string | null {
  if (effect.lose_pct && run.lp <= lpShare(run, effect.lose_pct)) return 'lp';
  const cost = (effect.cost_gold ?? 0) + (effect.coin?.cost_gold ?? 0);
  if (cost > run.gold) return 'gold';
  if (effect.max_lp && effect.max_lp < 0 && run.maxLp + effect.max_lp < MIN_MAX_LP) return 'maxlp';
  const lost = (effect.remove_card ?? 0) + (effect.lose_cards ?? 0);
  if (lost && mainCount(data, run.deck) - lost < MIN_MAIN_DECK) return 'deck';
  if ((effect.add_mod_choose || effect.add_mod_random) && !run.deck.some((c) => canAddMod(data, c))) return 'mod';
  if (effect.cleanse_card && !run.deck.some((c) => hasDebuff(data, c))) return 'debuff';
  if (effect.env_cleanse && !run.env.some((e) => kindOf(data, e) === 'harm')) return 'harm';
  if (effect.env_upgrade && !run.env.some((e) => upgradable(data, e))) return 'env';
  if (effect.env_lose && !run.env.some((e) => kindOf(data, e) === 'pool')) return 'env';
  // a gamble is offered only when the run can bear either result
  if (effect.chance) return eventChoiceBlocked(run, data, effect.chance.win) ?? eventChoiceBlocked(run, data, effect.chance.lose);
  return null;
}

function emptyOutcome(): EventOutcome {
  return { goldDelta: 0, lpDelta: 0, cardsAdded: [], cardsRemoved: [], modded: [] };
}

/** Removes up to `count` random owned buffs that match; returns them. */
function takeEnvs(run: JourneyRun, count: number, rng: Rng, match: (e: EnvInst) => boolean): EnvInst[] {
  const taken: EnvInst[] = [];
  for (let n = 0; n < count; n++) {
    const found = run.env.map((e, i) => (match(e) ? i : -1)).filter((i) => i >= 0);
    if (!found.length) break;
    taken.push(...run.env.splice(rng.pick(found), 1));
  }
  return taken;
}

/** Every part of an effect that needs no answer from the player. */
function applyInstant(data: JourneyData, run: JourneyRun, rng: Rng, effect: EventEffect, out: EventOutcome, floor: number) {
  if (effect.cost_gold) run.gold -= effect.cost_gold;
  if (effect.lose_pct) run.lp = Math.max(1, run.lp - lpShare(run, effect.lose_pct));
  if (effect.max_lp) {
    const before = run.maxLp;
    if (effect.max_lp > 0) raiseMaxLp(run, effect.max_lp);
    else {
      run.maxLp = Math.max(MIN_MAX_LP, run.maxLp + effect.max_lp);
      run.lp = Math.min(run.lp, run.maxLp);
    }
    out.maxLpDelta = (out.maxLpDelta ?? 0) + run.maxLp - before;
  }
  if (effect.heal_pct) heal(run, lpShare(run, effect.heal_pct));
  // with a removal the gold is paid for the cards, once they are handed over
  if (effect.gain_gold && !effect.remove_card) run.gold += effect.gain_gold;
  if (effect.coin) {
    run.gold -= effect.coin.cost_gold;
    const win = rng.next() < 0.5 + knobsOf(data).luck / 100;
    if (win) run.gold += effect.coin.win_gold;
    out.coin = win ? 'win' : 'lose';
  }

  if (effect.lose_cards) {
    for (let i = 0; i < effect.lose_cards; i++) {
      const index = rng.int(0, run.deck.length - 1);
      if (mainCount(data, run.deck.filter((_, k) => k !== index)) < MIN_MAIN_DECK) break;
      out.cardsRemoved.push(...removeCards(data, run, [index]));
    }
  }
  if (effect.bundle) {
    const list = effect.bundle === 'fusion' ? data.bundles.fusion : data.bundles.ritual;
    const cards = bundleCards(data, { kind: effect.bundle, id: rng.pick(list).id });
    addCards(run, cards);
    out.cardsAdded.push(...cards.map(cloneCard));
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
  if (effect.add_mod_random) {
    for (let i = 0; i < effect.add_mod_random; i++) {
      // one random mod: the Smith raises its tier but adds no choice
      const [offer] = eventModOffers(data, run, rng, effect, 1).slice(0, 1);
      if (!offer) break;
      out.modded.push(applyModOffer(run, offer));
    }
  }
  if (effect.cursed_card) {
    for (let i = 0; i < effect.cursed_card; i++) {
      // an on-theme card without its reward buff, carrying one debuff instead
      for (let tries = 0; tries < 10; tries++) {
        const themed = randomThemedCard(data, run.deck, run.picks, rng);
        if (!themed) break;
        const debuff = rollDebuff(data, { base: themed.base, mods: [] }, rng);
        if (!debuff) continue;
        const card = { base: themed.base, mods: [debuff] };
        addCards(run, [card]);
        out.cardsAdded.push(cloneCard(card));
        break;
      }
    }
  }
  if (effect.debuff_random) {
    let left = effect.debuff_random;
    // cards without a debuff first
    const order = rng.shuffle(run.deck.map((_, i) => i)).sort((a, b) => Number(hasDebuff(data, run.deck[a])) - Number(hasDebuff(data, run.deck[b])));
    for (const i of order) {
      if (left <= 0) break;
      const debuff = rollDebuff(data, run.deck[i], rng);
      if (!debuff) continue;
      run.deck[i] = { ...cloneCard(run.deck[i]), mods: [...run.deck[i].mods, debuff] };
      out.modded.push(cloneCard(run.deck[i]));
      left--;
    }
  }

  if (effect.env_cleanse) (out.envRemoved ??= []).push(...takeEnvs(run, effect.env_cleanse, rng, (e) => kindOf(data, e) === 'harm'));
  if (effect.env_lose) (out.envRemoved ??= []).push(...takeEnvs(run, effect.env_lose, rng, (e) => kindOf(data, e) === 'pool'));
  if (effect.env_upgrade) {
    for (let n = 0; n < effect.env_upgrade; n++) {
      const found = run.env.map((e, i) => (upgradable(data, e) ? i : -1)).filter((i) => i >= 0);
      if (!found.length) break;
      const i = rng.pick(found);
      run.env[i] = { ...run.env[i], tier: nextTier(envDef(data, run.env[i].id), run.env[i].tier)! };
      (out.envUpgraded ??= []).push({ ...run.env[i] });
    }
  }
  const gain = (ids: string[], count: number) => {
    const rolled = rollEnvs(data, ids, count, ratesOn(data.env.rates.reward, floor), rng);
    run.env.push(...rolled);
    (out.envAdded ??= []).push(...rolled.map((e) => ({ ...e })));
  };
  if (effect.env_random) gain(giftPoolIds(data, ownedForPools(run)), effect.env_random);
  if (effect.harm_random) gain(harmIds(data), effect.harm_random);

  if (effect.chance) {
    const win = rng.next() * 100 < effect.chance.pct + knobsOf(data).luck;
    out.chance = win ? 'win' : 'lose';
    applyInstant(data, run, rng, win ? effect.chance.win : effect.chance.lose, out, floor);
  }
}

/** Mod offers of an event: of one tier when the effect names it (one tier higher with the Smith). */
function eventModOffers(data: JourneyData, run: JourneyRun, rng: Rng, effect: EventEffect, count = data.economy.mod_offers.count): ModOffer[] {
  if (!effect.mod_tier) return rollModOffers(data, run, rng, count);
  const smith = owns(run, SMITH);
  const tier = smith ? raiseTier(effect.mod_tier) : effect.mod_tier;
  const rates: Record<Tier, number> = { C: 0, B: 0, A: 0, S: 0, [tier]: 1 };
  return modOffers(data, run.deck, smith ? count + 1 : count, rates, rng);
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
  const floor = floorOf(run, s.nodeId);

  withRng(run, (rng) => {
    applyInstant(data, run, rng, effect, out, floor);
    if (effect.add_mod_choose) {
      const offers = eventModOffers(data, run, rng, effect);
      if (offers.length) s.pick = { action: 'add_mod', count: 1, offers };
    }
    // these two replace the event screen with a "choose one" screen
    if (effect.reward_tier) {
      run.screen = {
        type: 'reward',
        nodeId: s.nodeId,
        source: 'event',
        offers: rewardOffers(data, run.deck, run.picks, 'event', rng, effect.reward_tier as Tier, undefined, undefined, run.packPicks),
      };
    } else if (effect.env_choose !== undefined) {
      run.screen = envPick(data, run, rng, s.nodeId, 'event', effect.env_choose);
    }
  });
  out.lpDelta = run.lp - lp0;
  out.goldDelta = run.gold - gold0;
  if (run.screen.type === 'reward' || run.screen.type === 'env_pick') {
    // the event's result panel is skipped: the next screen tells which sigils came or went
    if (out.envAdded?.length) run.screen.envAdded = out.envAdded;
    if (out.envRemoved?.length) run.screen.envRemoved = out.envRemoved;
    return run;
  }

  if (effect.duplicate_card) s.pick = { action: 'duplicate', count: effect.duplicate_card };
  else if (effect.remove_card) s.pick = { action: 'remove', count: effect.remove_card };
  else if (effect.transform_card) s.pick = { action: 'transform', count: Math.min(effect.transform_card, run.deck.length) };
  else if (effect.cleanse_card) {
    const debuffed = run.deck.filter((c) => hasDebuff(data, c)).length;
    s.pick = { action: 'cleanse', count: Math.min(effect.cleanse_card, debuffed) };
  }
  s.outcome = out;
  return run;
}

/** Answer the event's card choice (every action but add_mod): `cards` are deck indices, exactly pick.count of them. */
export function eventPick(src: JourneyRun, data: JourneyData, cards: number[]): JourneyRun {
  const run = clone(src);
  const s = expect(run, 'event');
  const pick = s.pick ?? fail('the event is not waiting for a card choice');
  if (pick.action === 'add_mod') fail('use eventAddMod for this choice');
  const ev = data.events.find((e) => e.id === s.eventId)!;
  const effect = ev.choices[s.choice!].effect;
  if (cards.length !== pick.count || new Set(cards).size !== cards.length) fail(`choose exactly ${pick.count} different cards`);
  const out = s.outcome ?? emptyOutcome();
  const at = (i: number) => run.deck[i] ?? fail(`no card ${i}`);
  if (pick.action === 'duplicate') {
    const copies = cards.map((i) => cloneCard(at(i)));
    addCards(run, copies);
    out.cardsAdded.push(...copies);
  } else if (pick.action === 'remove') {
    out.cardsRemoved.push(...removeCards(data, run, cards));
    if (effect.gain_gold) {
      run.gold += effect.gain_gold;
      out.goldDelta += effect.gain_gold;
    }
  } else if (pick.action === 'cleanse') {
    for (const i of cards) {
      if (!hasDebuff(data, at(i))) fail('this card has no debuff');
      run.deck[i] = { ...run.deck[i], mods: run.deck[i].mods.filter((m) => !isDebuff(data, m)) };
      out.modded.push(cloneCard(run.deck[i]));
    }
  } else {
    // transform: one new card takes the place of each chosen one
    withRng(run, (rng) => {
      for (const i of cards) {
        const old = at(i);
        const card = randomThemedCard(data, run.deck, run.picks, rng);
        if (!card) continue;
        out.cardsRemoved.push(old);
        run.deck[i] = cloneCard(card);
        out.cardsAdded.push(cloneCard(card));
        run.stats.cardsAdded++;
      }
    });
  }
  s.pick = null;
  s.outcome = out;
  return run;
}

/** Answer an event's "add a mod" choice: take offer `offerIndex`. */
export function eventAddMod(src: JourneyRun, offerIndex: number): JourneyRun {
  const run = clone(src);
  const s = expect(run, 'event');
  const pick = s.pick ?? fail('the event is not waiting for a card choice');
  if (pick.action !== 'add_mod' || !pick.offers) fail('this event choice is not an "add a mod" choice');
  const out = s.outcome ?? emptyOutcome();
  out.modded.push(applyModOffer(run, pick.offers[offerIndex] ?? fail(`no offer ${offerIndex}`)));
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

/** The summary of a finished run kept in the history. */
export function summarizeRun(run: JourneyRun): JourneyRunSummary {
  const won = run.screen.type === 'over' && run.screen.won;
  const st = run.stats;
  const nodes: Partial<Record<NodeKind, number>> = {};
  for (const id of run.path) {
    const node = findNode(run.map, id);
    if (node) nodes[node.kind] = (nodes[node.kind] ?? 0) + 1;
  }
  const top = run.deck
    .filter((c) => c.mods.length > 0)
    .sort((a, b) => b.mods.length - a.mods.length)
    .filter((c, i, list) => list.findIndex((o) => variantKey(o) === variantKey(c)) === i)
    .slice(0, 5)
    .map(cloneCard);
  const beaten = st.beaten ?? [];
  return {
    seed: run.seed,
    startedAt: run.startedAt,
    endedAt: run.endedAt ?? run.startedAt,
    won,
    end: won ? 'win' : st.ended ?? (st.lostTo ? 'duel' : 'gaveup'),
    floor: currentFloor(run),
    floors: run.rules ? (chapterFloors(chapterDef(run.rules.chapter)) ?? currentFloor(run)) : lastFloor(run.map),
    foe: won ? beaten[beaten.length - 1] : st.lostTo,
    fights: st.fightsWon,
    elites: st.elitesWon,
    bosses: st.bossesWon,
    turns: st.turns,
    damageDealt: st.damageDealt,
    damageTaken: st.damageTaken,
    gold: st.goldEarned,
    goldLeft: run.gold,
    cardsAdded: st.cardsAdded,
    modsAdded: st.modsAdded,
    maxHit: st.maxHit ?? 0,
    lp: run.lp,
    maxLp: run.maxLp,
    deckSize: run.deck.length,
    modded: run.deck.filter((c) => c.mods.length > 0).length,
    env: run.env.map((e) => ({ ...e })),
    top,
    nodes,
    ...(run.rules
      ? {
          chapter: run.rules.chapter,
          level: run.rules.level,
          soul: run.rules.soul,
          regions: (run.stages ?? []).map((x) => x.region),
          relics: (run.relics ?? []).map((r) => r.id),
          ...(run.rules.daily ? { daily: run.rules.daily } : {}),
        }
      : {}),
  };
}

function addCount<K extends string>(map: Partial<Record<K, number>> | undefined, key: K, n = 1): Partial<Record<K, number>> {
  const next = { ...(map ?? {}) } as Partial<Record<K, number>>;
  next[key] = (next[key] ?? 0) + n;
  return next;
}

function recordRun(rec: JourneyRecords, run: JourneyRun): JourneyRecords {
  const sum = summarizeRun(run);
  const won = sum.won;
  const fights = sum.fights + sum.elites + sum.bosses;
  const t = rec.totals;
  let nodes = { ...(t?.nodes ?? {}) };
  for (const [k, v] of Object.entries(sum.nodes)) nodes = addCount(nodes, k as NodeKind, v ?? 0);
  const enemies = { ...(rec.enemies ?? {}) };
  for (const id of run.stats.beaten ?? []) enemies[id] = { beaten: (enemies[id]?.beaten ?? 0) + 1, lostTo: enemies[id]?.lostTo ?? 0 };
  if (!won && run.stats.lostTo) {
    const id = run.stats.lostTo;
    enemies[id] = { beaten: enemies[id]?.beaten ?? 0, lostTo: (enemies[id]?.lostTo ?? 0) + 1 };
  }
  const sigils = { ...(rec.sigils ?? {}) };
  for (const id of new Set(run.env.map((e) => e.id))) {
    const old = sigils[id] ?? { runs: 0, wins: 0, floors: 0 };
    sigils[id] = { runs: old.runs + 1, wins: old.wins + (won ? 1 : 0), floors: old.floors + sum.floor };
  }
  let mods = rec.mods ?? {};
  for (const c of run.deck) for (const m of c.mods) mods = addCount(mods, m.id) as Record<string, number>;
  const cards = { ...(rec.cards ?? {}) };
  for (const base of new Set(run.deck.map((c) => c.base))) {
    const old = cards[base] ?? { runs: 0, wins: 0 };
    cards[base] = { runs: old.runs + 1, wins: old.wins + (won ? 1 : 0) };
  }
  const ends = { duel: 0, gaveup: 0, abandoned: 0, ...(rec.ends ?? {}) };
  if (!won) ends[sum.end as 'duel' | 'gaveup' | 'abandoned']++;
  const playMs = Math.max(0, Date.parse(sum.endedAt) - Date.parse(sum.startedAt)) || 0;
  const streak = won ? (rec.streak ?? 0) + 1 : 0;
  return {
    runs: rec.runs + 1,
    wins: rec.wins + (won ? 1 : 0),
    losses: rec.losses + (won ? 0 : 1),
    bestFloor: Math.max(rec.bestFloor, sum.floor),
    bestWinLp: won ? Math.max(rec.bestWinLp, run.lp) : rec.bestWinLp,
    mostFightsWon: Math.max(rec.mostFightsWon, fights),
    totals: {
      floors: (t?.floors ?? 0) + sum.floor,
      duels: (t?.duels ?? 0) + (run.stats.duels ?? fights + (run.stats.lostTo ? 1 : 0)),
      fights: (t?.fights ?? 0) + sum.fights,
      elites: (t?.elites ?? 0) + sum.elites,
      bosses: (t?.bosses ?? 0) + sum.bosses,
      turns: (t?.turns ?? 0) + sum.turns,
      damageDealt: (t?.damageDealt ?? 0) + sum.damageDealt,
      damageTaken: (t?.damageTaken ?? 0) + sum.damageTaken,
      gold: (t?.gold ?? 0) + sum.gold,
      cards: (t?.cards ?? 0) + sum.cardsAdded,
      mods: (t?.mods ?? 0) + sum.modsAdded,
      maxHit: Math.max(t?.maxHit ?? 0, sum.maxHit),
      nodes,
      playMs: (t?.playMs ?? 0) + playMs,
    },
    history: [sum, ...(rec.history ?? [])].slice(0, JOURNEY_HISTORY_MAX),
    enemies,
    sigils,
    mods,
    cards,
    deaths: won ? rec.deaths ?? {} : addCount(rec.deaths, String(sum.floor)) as Record<string, number>,
    ends,
    streak,
    bestStreak: Math.max(rec.bestStreak ?? 0, streak),
    fastestWinTurns: won && sum.turns > 0 ? Math.min(rec.fastestWinTurns || Infinity, sum.turns) : rec.fastestWinTurns,
    mostDamage: Math.max(rec.mostDamage ?? 0, sum.damageDealt),
    biggestDeck: Math.max(rec.biggestDeck ?? 0, sum.deckSize),
    mostMods: Math.max(rec.mostMods ?? 0, run.deck.reduce((n, c) => n + c.mods.length, 0)),
  };
}

/**
 * Store a new state of the run in the journey profile. Records are updated once, when the run
 * reaches its end screen. Pass null to close a finished run (or give up an unfinished one, a loss).
 */
export function commitRun(profile: JourneyProfile | undefined, run: JourneyRun | null, now = new Date().toISOString()): JourneyProfile {
  const prev = profile ?? emptyJourneyProfile();
  let records = prev.records;
  let meta = prev.meta;
  let next = run;
  if (run === null && prev.run && !prev.run.endedAt) {
    // giving up a run in progress counts as a loss
    const lost = clone(prev.run);
    lost.stats.ended = 'gaveup';
    endRun(lost, false, now);
    records = recordRun(records, lost);
    meta = settleRun(meta, lost, records);
  } else if (run && run.endedAt && !(prev.run && prev.run.endedAt && prev.run.seed === run.seed)) {
    records = recordRun(records, run);
    meta = settleRun(meta, run, records);
  }
  // the relic that waited (raid.ts) went along on this run
  if (run && meta?.boon && prev.run?.seed !== run.seed && !run.endedAt && !run.rules?.daily && !run.rules?.guest && run.relics?.some((r) => r.id === meta!.boon)) {
    const { boon: _, ...rest } = meta;
    meta = rest;
  }
  return { ...prev, run: next, records, ...(meta ? { meta } : {}) };
}

/** Enemy shown on the duel screen. */
export function duelEnemy(run: JourneyRun): EnemyPlan | null {
  return run.screen.type === 'duel' ? run.screen.enemy : null;
}
