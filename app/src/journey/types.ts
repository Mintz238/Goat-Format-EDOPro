// Types for the Journey (Hành Trình) mode: static data from data/journey/*.json and the saved run.
// See docs/journey/DESIGN.md §7.

import type { JourneyMeta } from './meta.ts';
import type { Why } from './synergy.ts';

export type Tier = 'C' | 'B' | 'A' | 'S';
export const TIERS: readonly Tier[] = ['C', 'B', 'A', 'S'];

export type Lang = 'vi' | 'en';

// ---------------------------------------------------------------- static data

export type ModGroup =
  | 'monster'
  | 'tribute_monster'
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
  | 'spirit_monster'
  | 'any';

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
  /** only the player's cards get it (gold mods: enemies have no gold) */
  player_only?: boolean;
  /** the card needs at least one of these tags (fx_* = what its own effect does) */
  require?: string[];
  /** helps the owner of a monster even on the opponent's field (Lava Golem gets only these) */
  for_owner?: boolean;
  /** never handed out during a duel (Legacy/Blessing sigils) */
  no_grant?: boolean;
  /** a second copy of it on the same card would do nothing: at most one per card (all others may repeat) */
  once?: boolean;
  /** grows for the whole run, without limit. What the total (ModInst.n) is: ATK, ATK and DEF, or an amount the script uses */
  grow?: 'atk' | 'both' | 'value';
  /** grows by its value after every won duel (the others report their growth from the duel) */
  on_win?: boolean;
  /** endless chapters: what its fixed number is, so it follows the enemies (abyss.ts modScaled): ATK/DEF, LP the other side loses,
   * LP of its owner, what weakens its owner's card, or `cap` alone. Written by tools/mod_scale.py */
  scale?: 'atk' | 'hit' | 'heal' | 'harm' | 'share' | 'cap';
  /** the most that counts at once ({c} in the text) */
  cap?: number;
}

export interface ModifiersFile {
  rules: { max_s_mods_per_card: number; modify_prefix: string; [k: string]: unknown };
  modifiers: ModDef[];
}

export type FightKind = 'fight' | 'elite' | 'boss';
export type NodeKind =
  | FightKind
  | 'rest'
  | 'shop'
  | 'event'
  | 'fusion_shop'
  /** a chest: choose a relic (lands only) */
  | 'treasure'
  /** the one place of its kind in a land (wonders.ts) */
  | 'wonder'
  /** a shadow game (games.ts, lands only) */
  | 'game';
export type RewardSource = FightKind | 'event';

export interface FloorSpec {
  floor: number;
  nodes: [number, number];
  types: Partial<Record<NodeKind, number>>;
}

export interface FloorRates {
  to_floor: number;
  rates: number[]; // per environment tier 0..3
}

/** One environment buff (data/journey/environments.json). */
export interface EnvDef {
  id: string;
  /** enemy: only enemies have them; rage: the safety net of an elite or a boss, used when its LP run low (both rolled/set with the enemy) */
  kind:
    | 'pool'
    | 'harm'
    | 'signature'
    | 'core'
    | 'enemy'
    | 'rage'
    /** lands of the Torn Book: the law of a land (both sides), the power of a boss, the soul that guides the player */
    | 'law'
    | 'power'
    /** endless chapters: what every enemy there gains as the road gets longer (enemies.ts withPressure) */
    | 'pressure'
    | 'soul';
  /** signature / core / power / soul: the character who always has it (cores belong to the special enemies only) */
  enemy?: string;
  /** affects both sides: the player only gets it from the field event, enemies may roll it */
  field?: boolean;
  /** how duplicates combine: numbers add, percentages multiply, max keeps the highest */
  combine: 'add' | 'reduce' | 'increase' | 'max';
  values: number[]; // per tier 0..3
  /** the enemy's own numbers, when a value is meant for the player (heals are shares of max LP) */
  values_enemy?: number[];
  /** picture and colours of its cut-in in the duel (gframe): burn heal draw destroy atkup atkdown shield ... */
  fx?: string;
  /** grows for the whole run, without limit: {n} in its text is the total so far (EnvInst.n) */
  grow?: boolean;
  /** grows by its value after every won duel */
  on_win?: boolean;
  /** ... that took at most this many turns */
  max_turns?: number;
  /** enemy sigils: not before this floor */
  from_floor?: number;
  /** enemy sigils: characters it suits (rolled more often for them) */
  suits?: string[];
  /** a value this high means "for the whole duel" */
  forever?: number;
  /** attribute sigils: the monsters they help (cdb attribute bit) */
  attribute?: number;
  /** only helps decks of one attribute or type: enemies and random gifts never get it */
  narrow?: boolean;
  /** never rolled any more (balance pass); kept so saved runs that have it still work */
  retired?: boolean;
  /** only the player can have it (enemies never roll it) */
  player_only?: boolean;
  /** exists at this tier only: offered only when a roll lands on it */
  only_tier?: number;
  /** a tribe's mechanic sigil: only pack combos of the starting draft give it */
  combo?: boolean;
  /** the Types (cdb race bits) a tribe sigil is about: decks full of them make it fit an enemy */
  race?: number;
  /** a combo sigil an enemy may roll too (passive, the bot needs no plan for it) */
  enemy_ok?: boolean;
  /** never offered again while owned */
  unique?: boolean;
  /** the value is a tier (1 = the lowest): its name is shown instead of the number */
  tier_value?: boolean;
  /** roll weight (default 1, narrow buffs narrow_weight) */
  weight?: number;
  /** a safety net that can turn a duel from this tier on (0: always): enemies only have those tiers on hard roads (env.enemy_rage) */
  hard_tier?: number;
  /** rage: a small one, for easy roads */
  mild?: boolean;
  /** endless chapters: what its number is, so it grows with the depth: ATK/DEF, LP the other side loses, LP its owner gains, or
   * the highest ATK of a monster it may hit (abyss.ts scaled) */
  scale?: 'atk' | 'hit' | 'heal' | 'share' | 'limit';
  /** one more sentence in the endless chapters */
  deep_vi?: string;
  deep_en?: string;
  /** a second number that is the same at every tier ({a} in the text; the script gets it as n). It grows as `fixed_scale` (default ATK) */
  fixed?: number;
  fixed_scale?: 'atk' | 'hit' | 'heal';
  /** the value counts per 100 gold held when the duel starts; the duel gets the total and text_*_duel ({v} total, {g} gold) */
  per_gold?: boolean;
  text_vi_duel?: string;
  text_en_duel?: string;
  name_vi: string;
  name_en: string;
  text_vi: string;
  text_en: string;
  text_vi_forever?: string;
  text_en_forever?: string;
  /** a sigil that makes the player choose: the two answers */
  choice_vi?: [string, string];
  choice_en?: [string, string];
}

export interface EnemyFit {
  chance: number;
  /** share of the deck's monsters of a tribe / an Attribute that makes its sigils fit */
  race_share: number;
  attribute_share: number;
  /** count: monsters of Level 5+ ('big'), 'spell', 'trap' cards at least `min`; share: 'low' = share of
   * monsters of Level 4 or lower at least `min` */
  rules: { count?: 'big' | 'spell' | 'trap'; share?: 'low'; min: number; ids: string[] }[];
}

export interface EnvFile {
  tiers: { vi: string; en: string }[];
  hand_cap: { more: number; fewer: number };
  rates: { start: number[]; enemy: FloorRates[]; reward: FloorRates[] };
  /** sigils of an enemy besides its own (and the power of a boss), by floor and kind. This is the table of the classic
   * journey; the lands have their own, which grows with the chapter and the darkness (tune.ts) */
  enemy_slots: { to_floor: number; fight: number; elite: number; boss: number }[];
  /** an enemy with at most `slots` of them only gets sigils of at most `chars` characters */
  enemy_simple: { slots: number; chars: number };
  /** from which floor on the safety nets of enemies may turn a duel. Before `strong` a rage is a mild one (R03-R06) and nothing of
   * hard_tier shows up; from `strong` on it is R01, for bosses from `wrath` on R02. This is the table of the classic journey, the
   * lands have their own: it depends on the chapter and the darkness (tune.ts) */
  enemy_rage: { strong: number; wrath: number };
  /** sigils that fit the enemy's deck: each extra slot takes one with probability `chance` */
  enemy_fit: EnemyFit;
  enemy_lp_factor: { ids: string[]; mult: number };
  shop: { chance: number; price: number[] };
  altar: {
    share_of_events: number;
    choices: number;
    lp_cost_percent: number;
    cards_cost: number;
    challenge_min_tier: number;
    curse_min_tier: number;
    sacrifice_min_tier: number;
  };
  /** roll weight of a narrow sigil, compared with 1 for the others */
  narrow_weight: number;
  /** weights of narrow sigils in the first (starting) offer, which follow the packs opened */
  start_narrow: { tribe: number[]; attribute_base: number; attribute_min_share: number; attribute_scale: number };
  /** event that offers one field sigil for free (it helps the enemy as well) */
  field_event: { share_of_events: number };
  /** event duel at Elite strength, once per run; the winner picks the Exodia cards, gold or a sigil of env_tier */
  trial: { share_of_events: number; from_floor: number; gold: number; env_tier: number; cards: number[] };
  defs: EnvDef[];
}

/** One owned buff; tier is 0..3. */
export interface EnvInst {
  id: string;
  tier: number;
  /** what a growing sigil has collected so far */
  n?: number;
  /** cards its text names and its rule needs ({c1}, {c2}): the aces of a rage sigil */
  cards?: number[];
}

export interface EconomyFile {
  /** LP and max LP at the start of a run */
  player_lp_start: number;
  enemy_lp: { base: number; per_floor: number; elite_mult: number; boss_mult: number; /** lands: the multipliers at floor 0, growing to the ones above at strength 20 */ elite_first?: number; boss_first?: number; max: number };
  /** copies of a picked card: copies_per_pick, copies_early on early fight floors, copies_owned if already in the deck */
  copies_per_pick: number;
  copies_early: { to_floor: number; copies: number };
  copies_owned: number;
  reward_choices: number;
  reward_slots: { top_similar: number; random_rank_range: [number, number] };
  tier_rates: Record<RewardSource, Record<Tier, number>>;
  /** fight rewards from this floor on */
  tier_rates_late: { from_floor: number; fight: Record<Tier, number> };
  /** the run's deck: `rounds` times open 1 of `choices` packs, `cards` different random cards each (1 copy);
   * every card of round `mod_round` carries a random mod of a tier rolled from `mod_rates` */
  start_packs: {
    rounds: number;
    choices: number;
    /** after the first round, this many of the offers are packs already opened (those opened most) */
    keep: number;
    cards: number;
    mod_round: number;
    mod_rates: Record<Tier, number>;
    /** a monster of Level `from` or higher is drawn from a pack with this weight (others 1); highest `from` first */
    level_weight: { from: number; weight: number }[];
    /** from round 2 a card weighs this much more for every card of the deck it works with (synergy.ts), up to link_max */
    link_weight: number;
    link_max: number;
    /** opening the same pack `at` times gives a gift of step `tier` (the highest step reached counts) */
    combo: {
      steps: { at: number; tier: number }[];
      /** gifts to choose from per combo */
      options: number;
      /** per step: boss cards added, with a mod of this tier or none */
      boss: { count: number; mod: Tier | null }[];
      /** per step: cards of the pack in the deck that get a mod of this tier */
      mods: { count: number; tier: Tier }[];
    };
    /** a sigil of a pack opened `at` times (the highest step reached counts) may replace one offer of an elite
     * reward, altar, event pick or shop: chance `p` once per screen */
    pack_sigil: { chance: { at: number; p: number }[] };
    /** families: `at` DIFFERENT packs of one family give its sigil at `tier` (the highest step reached counts);
     * from round 2 one card of each pack is chosen from `link_choices` link cards of the family followed most */
    traits: { steps: { at: number; tier: number }[]; link_choices: number };
    /** the same pack opened `at` times: every own sigil of it still missing after the gift, at `tier` */
    awaken: { at: number; tier: number };
  };
  /** chance that a reward or shop card is one that names a card of the deck (Lord of D. -> Flute) */
  link_chance: number;
  /** chance that a reward or shop card is chosen because it helps the deck (synergy.ts fitScore): the first card, the others */
  fit_chance: { first: number; other: number };
  gold: { start: number } & Record<FightKind, [number, number]>;
  shop: {
    card_price: Partial<Record<Tier, number>>;
    add_mod_price: Record<Tier, number>;
    remove_card: number;
    heal: { pct: number; price: number };
    /** max LP for sale, once per visit; the price rises with every purchase of the run */
    lp: { amounts: { to_floor: number; lp: number }[]; price: number; price_step: number };
    cards_offered: number;
    sells_tier_s: boolean;
  };
  fusion_shop: { bundles_offered: number; fusion_price: number; ritual_price: number };
  /**
   * Polymerization outside the Fusion shop, only while the deck holds every material of a Fusion that needs it:
   * `chance` without Polymerization in the deck, `chance_owned` with it; every time one is offered and not taken
   * the chance is multiplied by `skip_factor` (run.polySkips), and getting one resets that count.
   */
  poly: { chance: number; chance_owned: number; skip_factor: number };
  rest: { heal_pct: number; or_add_mod: boolean };
  /** extra max LP for beating the elite on these floors */
  elite_bonus: { floors: number[]; lp: number };
  mod_offers: { count: number; tier_rates: Record<Tier, number> };
  map: { floors: FloorSpec[]; max_edges_per_node: number; allow_crossing_links: boolean };
}

export interface EventEffect {
  duplicate_card?: number;
  /** percent of max LP */
  lose_pct?: number;
  reward_tier?: Tier;
  remove_card?: number;
  gain_gold?: number;
  /** percent of max LP */
  heal_pct?: number;
  add_mod_random?: number;
  add_mod_choose?: number;
  random_card?: number;
  /** cards with one debuff each join the deck (1 copy each) */
  cursed_card?: number;
  coin?: { cost_gold: number; win_gold: number };
  cost_gold?: number;
  /** flat change of max LP (current LP follows a rise, and is capped by a drop) */
  max_lp?: number;
  /** cards lost at random */
  lose_cards?: number;
  /** debuffs put on random cards of the deck */
  debuff_random?: number;
  /** choose cards: their debuffs are removed */
  cleanse_card?: number;
  /** choose cards: each becomes a random on-theme modded card */
  transform_card?: number;
  /** tier of the mods of add_mod_random / add_mod_choose */
  mod_tier?: Tier;
  /** random buffs from the shared pool (never the narrow ones) */
  env_random?: number;
  /** random curses */
  harm_random?: number;
  /** "choose 1 of 3" buffs of at least this tier */
  env_choose?: number;
  /** curses removed, at random */
  env_cleanse?: number;
  /** random buffs go up one tier */
  env_upgrade?: number;
  /** random buffs are lost */
  env_lose?: number;
  /** a free Fusion or Ritual bundle */
  bundle?: 'fusion' | 'ritual';
  /** one of two results (`win` with `pct` percent); both hold only effects that need no choice */
  chance?: { pct: number; win: EventEffect; lose: EventEffect };
}

export interface EventDef {
  id: string;
  name_vi: string;
  name_en: string;
  text_vi: string;
  text_en: string;
  /** only met when the run has: a curse / a debuffed card / a pool buff / less than 60% LP */
  requires?: 'harm' | 'debuff' | 'env' | 'hurt';
  /** only met from this floor on */
  from_floor?: number;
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
  /** elite and boss: the cards it calls when its LP runs low (rage sigils) */
  rage?: number[];
  /** a special enemy: met only on special map nodes, carries a core */
  special?: boolean;
  /** character picture to use (default: id) */
  art?: string;
  /** LP multiplier of a deck that stalls by design (Strings' Revival Jam loop), so its duels still end in time */
  lp_factor?: number;
}

/** Special map nodes: a fight node from `from_floor` on becomes one with `chance`, at most `max` per map. */
export interface SpecialSpec {
  from_floor: number;
  chance: number;
  max: number;
  /** random pool buffs on top of the core */
  extra_env: number;
  pool: string[];
}

export interface EnemyModRow {
  to_floor: number;
  count: [number, number];
  tiers: Tier[];
  /** how many of the modded cards get a second mod (bosses 3 by default), and how many of those a third */
  second?: number;
  third?: number;
}

export interface EnemiesFile {
  pools: Record<FightKind, string[]>;
  special?: SpecialSpec;
  /** modded cards of an enemy deck by kind and floor (the first row whose to_floor reaches the floor) */
  mods: Record<FightKind, EnemyModRow[]>;
  /** debuffed enemy cards, e.g. fights on floors 1-2 */
  debuffs: Partial<Record<FightKind, { floors: [number, number]; count: [number, number] }>>;
  deck_by_floor: Record<string, [number, number]>;
  /** from this floor on an enemy plays its deck with the strongest staples in it (decks.late) */
  late_from?: Partial<Record<FightKind, number>>;
  enemies: EnemyDef[];
}

/** A family of starting packs (data/journey/traits.json): different packs of it together give its sigil. */
export interface PackTrait {
  id: string;
  icon: string;
  name_vi: string;
  name_en: string;
  sigil: string;
  /** link cards: neutral cards that work with the family */
  cards: number[];
}

/** A starting pack: its theme and every card it can give (data/journey/packs.json). */
export interface PackDef {
  id: string;
  /** tribe: monsters of some Types; deck: one Goat meta deck */
  kind?: 'tribe' | 'deck';
  /** tribe packs: the +ATK/DEF sigil of the tribe (weighs the first sigil offer by packs opened); deck packs have none */
  sigil?: string;
  /** the 3 sigils of this pack: only combos of the starting draft give them, and rare finds later in the run */
  sigils: string[];
  /** old saves (before v1.16): the pack's mechanic sigil, now one of `sigils` */
  mech?: string;
  /** strong monsters a boss-card gift picks from */
  boss?: number[];
  /** the 2 families of the pack (PackTrait ids) */
  traits: string[];
  /** how the pack wants to win */
  style: DeckStyle;
  /** easy to play for a newcomer: the first round always shows some of these */
  easy?: boolean;
  icon: string;
  name_vi: string;
  name_en: string;
  cards: number[];
}

/** aggro: attack early; big: Tribute Summon strong monsters; control: answer everything, win later; burn: damage without attacks. */
export type DeckStyle = 'aggro' | 'big' | 'control' | 'burn';

/** What a card needs around it: cards that give tag `t`, or monsters of some Types (`r`) / an Attribute (`a`) up to `cap` ATK. */
export interface SynergyNeed {
  t?: string;
  r?: number;
  a?: number;
  cap?: number;
}
export interface SynergyCard {
  /** jobs in the deck (SynergyFile.roles) */
  r?: string[];
  /** what it gives to other cards (SynergyFile.tags) */
  g?: string[];
  n?: SynergyNeed[];
}
/** Two packs that make a known deck together. */
export interface PackFormula {
  id: string;
  packs: [string, string];
  name_vi: string;
  name_en: string;
  /** how it wins, one line */
  how_vi: string;
  how_en: string;
  /** bridge cards: offered as the link card of the pack that completes it */
  cards: number[];
}
/** data/journey/synergy.json (tools/pack_synergy.py): how the cards a run can get work together. */
export interface SynergyFile {
  roles: { id: string; icon: string; name_vi: string; name_en: string; /** cards a deck of 30 wants */ want: number }[];
  tags: { id: string; icon: string; give_vi: string; give_en: string; need_vi: string; need_en: string }[];
  formulas: PackFormula[];
  cards: Record<string, SynergyCard>;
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
  attribute?: number;
  race?: number;
}

/** What chapters, souls, relics, perks and darkness change that is not a number of economy.json (tune.ts). */
export interface Knobs {
  /** free rolls of each card reward */
  rewardRerolls: number;
  /** % of max LP after every won duel / after a land's boss / on entering an event */
  victoryHeal: number;
  bossHeal: number;
  eventHeal: number;
  /** max LP per elite beaten */
  eliteLp: number;
  /** lands offered at a crossroads */
  regionChoices: number;
  /** relics in a chest and after a boss */
  relicChoices: number;
  /** % of a contract's reward / of the memory shards */
  contractPct: number;
  shardPct: number;
  /** gold for leaving a card reward */
  skipGold: number;
  /** short of gold in a shop: 10 LP pay for 1 gold */
  payWithLp: boolean;
  /** adding a mod at a rest site also heals half */
  restBoth: boolean;
  restActions: number;
  /** step to any node of the next floor */
  freeWalk: boolean;
  /** lowest tier of offered sigils */
  sigilMinTier: number;
  /** extra weight of chests / special enemies on the map */
  treasure: number;
  specials: number;
  /** % better odds of gambles in events and % more from shadow games */
  luck: number;
  gamePct: number;
  /** choices of the first sigil */
  startSigils: number;
  /** darkness: more tricks of common enemies / of all, modded cards, ATK */
  fightTricks: number;
  allTricks: number;
  enemyMods: number;
  enemyAtk: boolean;
  /** % of the LP of the boss of a land / of the last boss on top of enemyLp's boss_mult */
  bossLp: number;
  finalLp: number;
  /** endless chapters: how fast the enemies outgrow the plain tables (enemies.ts ABYSS), 0 = not at all */
  abyss: number;
  /** depth of the land the player is in: the fixed numbers of the sigils follow it there (abyss.ts sigilFactor) */
  sigilDepth: number;
}

export interface JourneyData {
  /** only on data made by tune.ts */
  knobs?: Knobs;
  starter: { main: number[]; extra: number[] };
  economy: EconomyFile;
  modifiers: ModifiersFile;
  events: EventDef[];
  enemies: EnemiesFile;
  templates: TemplateDeck[];
  packs: PackDef[];
  traits: PackTrait[];
  bundles: BundlesFile;
  tags: Record<string, string[]>;
  /** card id -> ids of the cards its text names (rewards favour them once the deck holds one) */
  links: Record<string, number[]>;
  synergy: SynergyFile;
  env: EnvFile;
  envDefs: Map<string, EnvDef>;
  cards: Map<number, JCard>;
  mods: Map<string, ModDef>;
}

// ---------------------------------------------------------------- run state (saved)

/** One modifier on one card: `lv` indexes ModDef.levels (rolled when the mod is added, never changes). */
export interface ModInst {
  id: string;
  lv: number;
  /** what a growing modifier has collected so far (never lost while the card is in the deck) */
  n?: number;
}

/** One copy of a card in a deck. Copies with the same base and mods become one variant code in a duel. */
export interface RunCard {
  base: number;
  mods: ModInst[];
  /** ATK/DEF other cards gave this copy for the whole run */
  grow?: { atk: number; def: number };
  /** belongs to the parcel that is carried through this land (parcels.ts) */
  parcel?: true;
}

export interface MapNode {
  id: string; // "<floor>-<index>"
  floor: number;
  index: number;
  kind: NodeKind;
  next: string[];
  /** fight/elite/boss: who waits there and their buffs, rolled with the map */
  foe?: { enemyId: string; env: EnvInst[] };
  /** a fight node that holds a special enemy (fought like an elite, rewarded with a legendary buff) */
  special?: boolean;
  /** lands: how strong this floor is, on the scale of the classic journey's floors (default: floor) */
  depth?: number;
  /** the boss that ends the chapter */
  final?: boolean;
  /** the enemy who beat the player in an earlier run waits here (nemesis.ts), fought like an elite */
  nemesis?: boolean;
}

/** Who ended an earlier run and what it took (nemesis.ts). */
export interface Nemesis {
  id: string;
  /** runs it ended */
  wins: number;
  /** the player's cards it holds, with their mods; the first one is the first it took */
  cards: RunCard[];
  /** where it last won */
  chapter: string;
  floor: number;
  at: string;
}

/** A relic owned; `left` counts down the uses of one with charges. */
export interface RelicInst {
  id: string;
  left?: number;
}

/** One land of the run: floors `from`..`to`. */
export interface StageState {
  region: string;
  from: number;
  to: number;
  /** who waits at the end */
  boss: string;
  law: EnvInst;
  /** what the wonder of the land changed: the law sleeps, LP of the boss in %, its power is gone, free way to every node */
  quiet?: true;
  bossLp?: number;
  unpowered?: true;
  wind?: true;
}

/** Fixed at the start of a run (docs/journey/AI_MODIFY.md). A run without rules is the classic journey. */
export interface RunRules {
  chapter: string;
  /** darkness 0..15 */
  level: number;
  soul: string;
  /** ranks of the perks owned when the run started */
  perks: Record<string, number>;
  /** arena: the deck of the hall that fights */
  hall?: string;
  /** level of the bond with the soul (bonds.ts; none in a daily run) */
  bond?: number;
  /** the date (YYYY-MM-DD) of a daily run */
  daily?: string;
  /** rules the player switched on (twists.ts) */
  twists?: string[];
  /** a page from a friend's code: no perks, and it opens nothing */
  guest?: boolean;
  /** sigils every enemy has on top (daily runs, the endless tower adds more by land) */
  mutations?: string[];
}

/** The deck of a won run, kept in the hall (hall.ts). */
export interface HallEntry {
  id: string;
  at: string;
  /** '' when it is not known any more */
  chapter: string;
  level: number;
  soul: string;
  deck: RunCard[];
  env: EnvInst[];
  relics: string[];
  /** 0: not known, the usual LP */
  maxLp: number;
  packs?: string[];
  /** most bosses it beat in the arena */
  best?: number;
}

export type ContractPay = { gold: number } | { relic: true } | { lp: number } | { mod: Tier } | { shards: number };
export interface ContractOffer {
  id: string;
  /** the number its text names */
  n: number;
  pay: ContractPay;
}

export interface EnemyPlan {
  enemyId: string;
  kind: FightKind;
  floor: number;
  lp: number;
  main: RunCard[];
  extra: RunCard[];
  env: EnvInst[];
  /** a special enemy (see MapNode.special) */
  special?: boolean;
  /** lands: strength of the floor, the law of the land, the boss that ends the chapter */
  depth?: number;
  law?: EnvInst;
  final?: boolean;
  /** the nemesis: how often it won before and the player's cards it plays */
  nemesis?: { wins: number; cards: RunCard[] };
  /** who took part of this boss's LP: a nemesis the player spared */
  ally?: string;
}

export interface Offer {
  card: RunCard;
  tier: Tier;
  price: number;
  sold: boolean;
  /** Polymerization offered by polyOffer (counts for run.polySkips) */
  poly?: boolean;
  /** the beaten enemy's ace (Battle City): 1 copy */
  ante?: boolean;
  /** dug up at the Fresh Grave: 1 copy */
  found?: boolean;
}

/** One gift of a pack combo: a sigil, boss cards (mods rolled already) or mods on cards of the deck. */
export type ComboGift =
  | { kind: 'sigil' | 'mech'; env: EnvInst }
  | { kind: 'boss'; cards: RunCard[] }
  | { kind: 'mods'; targets: { index: number; mod: ModInst }[] };

/** A pack opened `count` times: gift step `step` (0 small, 1 big, 2 big raised a tier), choose one of `options`. */
export interface PackCombo {
  pack: string;
  count: number;
  step: number;
  options: ComboGift[];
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
  action: 'duplicate' | 'remove' | 'add_mod' | 'cleanse' | 'transform';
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
  chance?: 'win' | 'lose';
  maxLpDelta?: number;
  envAdded?: EnvInst[];
  envRemoved?: EnvInst[];
  /** buffs that went up a tier (as they are now) */
  envUpgraded?: EnvInst[];
}

/** What the evening with a guest brought. `choice` null: only sat together. */
export interface CampResult {
  choice: number | null;
  bond: number;
  lucky?: boolean;
  gold: number;
  lp: number;
  maxLp: number;
  shards: number;
  modded: RunCard[];
  cards: RunCard[];
  env: EnvInst[];
}

/** What became of a parcel (parcels.ts). */
export interface ParcelResult extends Omit<CampResult, 'bond' | 'choice'> {
  how: 'given' | 'light' | 'kept';
}

/** What a wonder did (wonders.ts). */
export interface WonderResult extends Omit<CampResult, 'bond'> {
  /** cards that left the deck */
  gone: RunCard[];
  cleansed: EnvInst[];
  boss: number;
  power?: EnvInst;
  /** the law from now on; null: it sleeps */
  law?: EnvInst | null;
  wind?: true;
  leap?: true;
  egg?: true;
}

export type RunScreen =
  | { type: 'map' }
  /** opening the starting packs: `offers` are pack ids; `opened` the cards of the pack just opened (the last one is
   * the link card, which can be swapped for another of `link.options` until the next round) */
  | { type: 'start_pack'; round: number; offers: string[]; opened: RunCard[] | null; openedIndex?: number; link?: { options: RunCard[]; pick: number; /** why each option is offered */ why?: Why[] } }
  /** the soul of the run offers a friend one of its cards (bonds.ts), before the packs */
  | { type: 'friend_pick'; cards: RunCard[] }
  /** gifts of the pack combos, one combo after the other (`index`); then the starting buff */
  | { type: 'start_gift'; combos: PackCombo[]; index: number }
  | { type: 'start_env'; slots: { env: EnvInst; rerolled: boolean }[]; bonus?: EnvInst; envAdded?: EnvInst[] }
  /** challenge: the altar's duel; trial: the trial event's duel */
  | {
      type: 'duel';
      nodeId: string;
      enemy: EnemyPlan;
      challenge?: boolean;
      trial?: boolean;
      /** lands: contracts on offer and the one signed */
      contracts?: ContractOffer[];
      contract?: number | null;
    }
  /** source field: the field event, one offer */
  | { type: 'env_pick'; nodeId: string; source: 'elite' | 'altar' | 'event' | 'field'; offers: EnvInst[]; envAdded?: EnvInst[]; envRemoved?: EnvInst[] }
  /** the trial event: duel an Elite-strength enemy or walk on */
  | { type: 'trial'; nodeId: string }
  /** after winning the trial: the Exodia cards, gold or this sigil */
  | { type: 'trial_reward'; nodeId: string; env: EnvInst }
  /** after beating a special enemy: one random legendary buff, which may be rolled again once */
  | { type: 'core_reward'; nodeId: string; env: EnvInst; rerolled: boolean }
  /** Ransom (B56) saved the run after a lost duel: `paid` gold gone, LP 1; a lost boss duel is fought again */
  | { type: 'ransom'; nodeId: string; paid: number; retry: { enemy: EnemyPlan; challenge?: boolean; trial?: boolean } | null }
  | { type: 'altar'; nodeId: string; curse: { buff: EnvInst; harm: EnvInst } }
  /** envAdded / envRemoved (also of env_pick): sigils the event gave or took on the way to this screen */
  | {
      type: 'reward';
      nodeId: string;
      source: RewardSource;
      offers: Offer[];
      envAdded?: EnvInst[];
      envRemoved?: EnvInst[];
      /** free rolls used */
      rolled?: number;
    }
  /** `done`: what was already done here (relics may allow two things) */
  | { type: 'rest'; nodeId: string; offers: ModOffer[]; done?: ('heal' | 'mod' | 'forge' | 'remove')[] }
  /** the nemesis is beaten: take the cards back, or make peace (help against the next boss) */
  | { type: 'revenge'; nodeId: string; enemyId: string; cards: RunCard[] }
  /** a soul at the campfire (camp.ts): `result` once something was chosen, then the rest site itself */
  | { type: 'camp'; nodeId: string; soul: string; result?: CampResult }
  /** the wonder of a land: `result` once something was done, `times` how often the same thing was done again */
  | { type: 'parcel'; id: string; at: 'road' | 'gate'; result?: ParcelResult }
  | { type: 'wonder'; nodeId: string; region: string; times: number; result?: WonderResult }
  /** an egg from the Mother Tree hatched */
  | { type: 'hatch'; card: RunCard }
  /** choose the next land */
  | { type: 'crossroads'; offers: string[] }
  /** choose one of the relics (a chest, a beaten boss, a contract, an event) */
  | { type: 'relic_pick'; source: 'chest' | 'boss' | 'contract' | 'start' | 'guest'; offers: string[]; skip: number }
  /** a scene of the story (story.ts) */
  | { type: 'story'; scene: string }
  /** a shadow game (games.ts) */
  | { type: 'game'; nodeId: string; game: GameState }
  /** a duel was lost but a star or a feather lets it be fought again */
  | { type: 'second_chance'; nodeId: string; by: 'star' | 'relic'; left: number; duel: { enemy: EnemyPlan; challenge?: boolean; trial?: boolean } }
  /** Pharaoh's Memory: a God card or a legendary sigil */
  | { type: 'blessing'; cards: number[]; env: EnvInst }
  | {
      type: 'shop';
      nodeId: string;
      cards: Offer[];
      removeUsed: boolean;
      modOffers: ModOffer[];
      modUsed: boolean;
      envOffer: { env: EnvInst; price: number; sold: boolean } | null;
      lpUsed: boolean;
    }
  | { type: 'fusion_shop'; nodeId: string; bundles: BundleOffer[] }
  | { type: 'event'; nodeId: string; eventId: string; choice: number | null; pick: EventPick | null; outcome: EventOutcome | null }
  | { type: 'over'; won: boolean };

export interface RunStats {
  fightsWon: number;
  elitesWon: number;
  bossesWon: number;
  /** special enemies beaten (also counted in elitesWon); added later */
  specialsWon?: number;
  turns: number;
  damageDealt: number;
  damageTaken: number;
  goldEarned: number;
  cardsAdded: number;
  modsAdded: number;
  /** duels played (wins and the final loss); added later, so older runs may lack it */
  duels?: number;
  /** biggest single hit in any duel of the run */
  maxHit?: number;
  /** enemies beaten, in order */
  beaten?: string[];
  /** the enemy who won the duel that ended the run */
  lostTo?: string;
  /** how a lost run ended when no duel was lost: the player gave up / the duel was abandoned */
  ended?: 'gaveup' | 'abandoned';
}

/** Saved runs of another version are dropped (see run.ts loadRun). */
export const RUN_VERSION = 6;

export interface JourneyRun {
  version: typeof RUN_VERSION;
  seed: number;
  rng: number;
  startedAt: string;
  endedAt?: string;
  map: MapNode[][]; // map[floor - 1]
  at: string | null; // current node id (null before the first node)
  path: string[];
  /** pack ids opened while building the starting deck */
  packPicks?: string[];
  /** times Polymerization was offered (shop, fight reward) and not taken since the last one was obtained */
  polySkips?: number;
  lp: number;
  /** recovery stops here; raised by shop purchases and the two forced elites */
  maxLp: number;
  lpBought: number;
  /** the player's environment buffs (and curses), kept for the whole run */
  env: EnvInst[];
  gold: number;
  deck: RunCard[]; // main and extra together; split by card type when a duel starts
  picks: number; // reward cards taken so far (0 = rewards come from random templates)
  usedEnemies: string[];
  usedEvents: string[];
  screen: RunScreen;
  /** Set and saved just before launchDuel. Still set when the app starts = the duel was cut off (resolveAbandonedDuel). */
  pendingDuel: boolean;
  /** Names that duel to the app, so a result written while the lobby was killed can be matched. */
  pendingDuelId?: string;
  /** Node of the cut-off duel that was given back: once per run, the next one is lost. */
  rescuedAt?: string;
  stats: RunStats;
  /** Ransom (B56) was used: it is gone and never offered again */
  ransomUsed?: boolean;
  /** gold from the last won duel, by source (shown on the next screen) */
  lastGold?: DuelGold;
  // ---- the lands (AI_modify); none of these in a classic run
  rules?: RunRules;
  stages?: StageState[];
  relics?: RelicInst[];
  /** screens still to come before the map */
  queue?: RunScreen[];
  /** lost duels that may still be fought again (star chips) */
  lives?: number;
  /** shards from contracts and games, on top of the ones for the run itself */
  bonusShards?: number;
  /** what the last contract gave (shown on the next screen) */
  lastContract?: { id: string; ok: boolean; pay: ContractPay } | null;
  contractsWon?: number;
  /** bosses of lands beaten, in order */
  landBosses?: string[];
  /** the last page: deck and sigils of the player's last won run, for the Shadow */
  shadow?: { deck: RunCard[]; env: EnvInst[] };
  /** the enemy with a grudge; `done` once it was beaten */
  nemesis?: Nemesis & { done?: 'cards' | 'peace' };
  /** a spared nemesis helps against the next boss */
  ally?: string;
  /** bond points with souls met at the campfire, and the land of the last one */
  met?: Record<string, number>;
  metAt?: number;
  /** a lost run: the card the winner keeps */
  stolen?: RunCard;
  /** lands whose wonder was visited */
  wonders?: string[];
  /** duels won in 8 turns, without losing LP, with 10% LP or less (notes.ts) */
  tally?: Partial<Record<'quick' | 'clean' | 'narrow', number>>;
  /** what happened, for the tale of this run (chronicle.ts) */
  log?: Moment[];
  /** endgames solved before this run or asked in it: the next one should be another */
  puzzles?: string[];
  /** the last cards thrown away (the Fresh Grave gives one back) */
  lost?: RunCard[];
  /** eggs carried along: won duels until each hatches */
  eggs?: number[];
  /** parcels: the last land where somebody asked, those that were offered, the one that is carried */
  post?: { asked: number; seen: string[]; now?: string };
}

/** One thing that happened in a run and may be told later (chronicle.ts). */
export interface Moment {
  k: 'first' | 'won' | 'star' | 'ransom' | 'relic' | 'wonder' | 'guest' | 'alone' | 'egg' | 'god' | 'game' | 'endgame' | 'peace' | 'took' | 'parcel' | 'kept';
  /** floor */
  f: number;
  /** who or what: an enemy, a soul, a relic, the land of a wonder, a board, a kind of game */
  id?: string;
  /** a card */
  c?: number;
  /** won duels: LP left in %, turns, what kind of enemy it was */
  lp?: number;
  t?: number;
  e?: 'fight' | 'elite' | 'boss' | 'special' | 'nemesis';
  /** gold */
  n?: number;
  /** luck was with the player (absent: luck had no say) */
  ok?: boolean;
}

/** State of a shadow game, kept in the save so closing the app changes nothing. */
export interface GameState {
  kind: 'memory' | 'highlow' | 'guess' | 'slots' | 'endgame';
  /** cards of the game (memory: 12 in order; highlow: the row; guess: the answer first asked) */
  cards: number[];
  /** memory: found pairs' places; highlow: how many were guessed; guess: right answers; slots: spins done */
  open: number[];
  step: number;
  /** tries left */
  lives: number;
  pot: number;
  /** guess: names to choose from per round; slots: the last three symbols */
  options?: number[][];
  last?: number[];
  /** the last answer was right */
  ok?: boolean;
  over?: boolean;
  /** a card the winner may take */
  prize?: number[];
  /** endgame: which board (puzzles.ts); `playing` from sitting down until the duel reports back */
  puzzle?: string;
  playing?: boolean;
}

export interface DuelGold {
  fight: number;
  /** Interest (B54) */
  interest: number;
  /** Bounty Hunter (B55) */
  bounty: number;
  /** Robber mods (reported by the duel) */
  loot: number;
}

/** One finished run, kept for the profile screen. */
export interface JourneyRunSummary {
  seed: number;
  startedAt: string;
  endedAt: string;
  won: boolean;
  end: 'win' | 'duel' | 'gaveup' | 'abandoned';
  floor: number;
  floors: number;
  /** lost: who ended the run; won: the last boss beaten */
  foe?: string;
  fights: number;
  elites: number;
  bosses: number;
  turns: number;
  damageDealt: number;
  damageTaken: number;
  gold: number;
  goldLeft: number;
  cardsAdded: number;
  modsAdded: number;
  maxHit: number;
  lp: number;
  maxLp: number;
  deckSize: number;
  /** deck cards that carry at least one mod */
  modded: number;
  env: EnvInst[];
  /** the cards with the most mods (up to 5) */
  top: RunCard[];
  /** map nodes visited, by kind */
  nodes: Partial<Record<NodeKind, number>>;
  // ---- the lands
  chapter?: string;
  level?: number;
  soul?: string;
  regions?: string[];
  relics?: string[];
  shards?: number;
  daily?: string;
  score?: number;
}

export interface JourneyTotals {
  floors: number;
  duels: number;
  fights: number;
  elites: number;
  bosses: number;
  turns: number;
  damageDealt: number;
  damageTaken: number;
  gold: number;
  cards: number;
  mods: number;
  maxHit: number;
  nodes: Partial<Record<NodeKind, number>>;
  /** wall-clock time from start to end of every run */
  playMs: number;
}

export interface JourneyRecords {
  runs: number;
  wins: number;
  losses: number;
  bestFloor: number;
  bestWinLp: number;
  mostFightsWon: number;
  // everything below was added later: profiles from before keep only the counts above
  totals?: JourneyTotals;
  /** newest first, at most JOURNEY_HISTORY_MAX */
  history?: JourneyRunSummary[];
  /** per enemy: duels won against them / runs they ended */
  enemies?: Record<string, { beaten: number; lostTo: number }>;
  /** per buff or curse held at the end of a run */
  sigils?: Record<string, { runs: number; wins: number; floors: number }>;
  /** mods on the final deck (buffs and debuffs), counted per copy */
  mods?: Record<string, number>;
  /** cards in the final deck: runs they were in / runs won */
  cards?: Record<string, { runs: number; wins: number }>;
  /** lost runs by the floor they ended on */
  deaths?: Record<string, number>;
  ends?: { duel: number; gaveup: number; abandoned: number };
  streak?: number;
  bestStreak?: number;
  /** fewest duel turns in a won run */
  fastestWinTurns?: number;
  mostDamage?: number;
  biggestDeck?: number;
  mostMods?: number;
}

export const JOURNEY_HISTORY_MAX = 30;

/** Stored as ProfileData.journey. */
export interface JourneyProfile {
  run: JourneyRun | null;
  records: JourneyRecords;
  /** what stays between runs (meta.ts) */
  meta?: JourneyMeta;
}
