// Types for the Journey (Hành Trình) mode: static data from data/journey/*.json and the saved run.
// See docs/journey/DESIGN.md §7.

export type Tier = 'C' | 'B' | 'A' | 'S';
export const TIERS: readonly Tier[] = ['C', 'B', 'A', 'S'];

export type Lang = 'vi' | 'en';

// ---------------------------------------------------------------- static data

export type ModGroup =
  | 'monster'
  | 'spelltrap'
  | 'persistent'
  | 'equip'
  | 'continuous'
  | 'field'
  | 'quick'
  | 'normal_monster'
  | 'flip_monster'
  | 'ritual_monster'
  | 'fusion_monster'
  | 'spirit_monster';

export interface ModLevel {
  v: number;
  tier: Tier;
}

/** Buffs are what the player earns; debuffs only come on enemy cards and cursed event cards. */
export type ModKind = 'buff' | 'debuff';

export interface ModDef {
  id: string;
  kind: ModKind;
  group: ModGroup;
  impl: string;
  name_vi: string;
  name_en: string;
  text_vi: string;
  text_en: string;
  levels: ModLevel[];
  exclude: string[];
  tier_rule?: string;
  spirit_max_tier?: Tier;
  implement_last?: boolean;
}

export interface ModifiersFile {
  rules: { max_s_mods_per_card: number; modify_prefix: string; [k: string]: unknown };
  modifiers: ModDef[];
}

export type FightKind = 'fight' | 'elite' | 'boss';
export type NodeKind = FightKind | 'rest' | 'shop' | 'event' | 'fusion_shop';
export type RewardSource = FightKind | 'event';

export interface FloorSpec {
  floor: number;
  nodes: [number, number];
  types: Partial<Record<NodeKind, number>>;
}

export interface EconomyFile {
  player_lp_start: number;
  player_lp_max: number;
  enemy_lp: { base: number; per_floor: number; elite_mult: number; boss_mult: number; max: number };
  copies_per_pick: number;
  reward_choices: number;
  reward_slots: { top_similar: number; random_rank_range: [number, number] };
  tier_rates: Record<RewardSource, Record<Tier, number>>;
  gold: { start: number } & Record<FightKind, [number, number]>;
  shop: {
    card_price: Partial<Record<Tier, number>>;
    add_mod_price: Record<Tier, number>;
    remove_card: number;
    heal: { lp: number; price: number };
    cards_offered: number;
    sells_tier_s: boolean;
  };
  fusion_shop: { bundles_offered: number; fusion_price: number; ritual_price: number };
  rest: { heal_lp: number; or_add_mod: boolean };
  mod_offers: { count: number; tier_rates: Record<Tier, number> };
  map: { floors: FloorSpec[]; max_edges_per_node: number; allow_crossing_links: boolean };
}

export interface EventEffect {
  duplicate_card?: number;
  lose_lp?: number;
  reward_tier?: Tier;
  remove_card?: number;
  gain_gold?: number;
  heal_lp?: number;
  add_mod_random?: number;
  add_mod_choose?: number;
  random_card?: number;
  /** cards with one debuff each join the deck (1 copy each) */
  cursed_card?: number;
  coin?: { cost_gold: number; win_gold: number };
}

export interface EventDef {
  id: string;
  name_vi: string;
  name_en: string;
  text_vi: string;
  text_en: string;
  choices: { vi: string; en: string; effect: EventEffect }[];
}

export interface EnemyDef {
  id: string;
  kind: FightKind;
  name_en: string;
  name_vi: string;
  bot_ai: string;
  ace_card: number;
  decks: Record<string, number[]>;
  extra: number[];
}

export interface EnemiesFile {
  pools: Record<FightKind, string[]>;
  mods: Record<FightKind, { count: [number, number]; tiers: Tier[] }>;
  /** debuffed enemy cards, e.g. fights on floors 1-2 */
  debuffs: Partial<Record<FightKind, { floors: [number, number]; count: [number, number] }>>;
  deck_by_floor: Record<string, [number, number]>;
  enemies: EnemyDef[];
}

export interface TemplateDeck {
  id: string;
  source: string;
  main: number[];
  extra: number[];
}

export interface BundleDef {
  id: number;
  name_en: string;
  materials: number[];
  spells: number[];
  level?: number;
}

export interface BundlesFile {
  fusion: BundleDef[];
  ritual: BundleDef[];
}

/** The part of a catalog card that Journey needs. */
export interface JCard {
  id: number;
  rule_alias?: number;
  name_en: string;
  name_vi: string;
  type: number;
  atk: number;
  def: number;
  level: number;
}

export interface JourneyData {
  starter: { main: number[]; extra: number[] };
  economy: EconomyFile;
  modifiers: ModifiersFile;
  events: EventDef[];
  enemies: EnemiesFile;
  templates: TemplateDeck[];
  bundles: BundlesFile;
  tags: Record<string, string[]>;
  cards: Map<number, JCard>;
  mods: Map<string, ModDef>;
}

// ---------------------------------------------------------------- run state (saved)

/** One modifier on one card: `lv` indexes ModDef.levels (rolled when the mod is added, never changes). */
export interface ModInst {
  id: string;
  lv: number;
}

/** One copy of a card in a deck. Copies with the same base and mods become one variant code in a duel. */
export interface RunCard {
  base: number;
  mods: ModInst[];
}

export interface MapNode {
  id: string; // "<floor>-<index>"
  floor: number;
  index: number;
  kind: NodeKind;
  next: string[];
}

export interface EnemyPlan {
  enemyId: string;
  kind: FightKind;
  floor: number;
  lp: number;
  main: RunCard[];
  extra: RunCard[];
}

export interface Offer {
  card: RunCard;
  tier: Tier;
  price: number;
  sold: boolean;
}

export interface BundleOffer {
  kind: 'fusion' | 'ritual';
  id: number;
  price: number;
  sold: boolean;
}

/**
 * "Add a mod" offer: deck card `index` (a copy of variant `key`) would become `result`.
 * The index is re-checked against `key` when the offer is taken (the deck may change in a shop).
 */
export interface ModOffer {
  index: number;
  key: string;
  mod: ModInst;
  result: RunCard;
  tier: Tier;
}

/** Card choice an event asks for before it can finish. */
export interface EventPick {
  action: 'duplicate' | 'remove' | 'add_mod';
  count: number;
  /** add_mod: the offers to choose from */
  offers?: ModOffer[];
}

export interface EventOutcome {
  goldDelta: number;
  lpDelta: number;
  cardsAdded: RunCard[];
  cardsRemoved: RunCard[];
  /** cards that gained a mod (as they are now) */
  modded: RunCard[];
  coin?: 'win' | 'lose';
}

export type RunScreen =
  | { type: 'map' }
  | { type: 'duel'; nodeId: string; enemy: EnemyPlan }
  | { type: 'reward'; nodeId: string; source: RewardSource; offers: Offer[] }
  | { type: 'rest'; nodeId: string; offers: ModOffer[] }
  | { type: 'shop'; nodeId: string; cards: Offer[]; removeUsed: boolean; modOffers: ModOffer[]; modUsed: boolean }
  | { type: 'fusion_shop'; nodeId: string; bundles: BundleOffer[] }
  | { type: 'event'; nodeId: string; eventId: string; choice: number | null; pick: EventPick | null; outcome: EventOutcome | null }
  | { type: 'over'; won: boolean };

export interface RunStats {
  fightsWon: number;
  elitesWon: number;
  bossesWon: number;
  turns: number;
  damageDealt: number;
  damageTaken: number;
  goldEarned: number;
  cardsAdded: number;
  modsAdded: number;
}

/** Saved runs of another version are dropped (see run.ts loadRun). */
export const RUN_VERSION = 2;

export interface JourneyRun {
  version: typeof RUN_VERSION;
  seed: number;
  rng: number;
  startedAt: string;
  endedAt?: string;
  map: MapNode[][]; // map[floor - 1]
  at: string | null; // current node id (null before the first node)
  path: string[];
  lp: number;
  gold: number;
  deck: RunCard[]; // main and extra together; split by card type when a duel starts
  picks: number; // reward cards taken so far (0 = rewards come from random templates)
  usedEnemies: string[];
  usedEvents: string[];
  screen: RunScreen;
  /** Set and saved just before launchDuel. Still set when the app starts = the duel was abandoned = run lost. */
  pendingDuel: boolean;
  /** Names that duel to the app, so a result written while the lobby was killed can be matched. */
  pendingDuelId?: string;
  stats: RunStats;
}

export interface JourneyRecords {
  runs: number;
  wins: number;
  losses: number;
  bestFloor: number;
  bestWinLp: number;
  mostFightsWon: number;
}

/** Stored as ProfileData.journey. */
export interface JourneyProfile {
  run: JourneyRun | null;
  records: JourneyRecords;
}
