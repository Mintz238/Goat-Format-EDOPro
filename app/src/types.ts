import type { JourneyProfile } from './journey/types.ts';
import type { JourneyDuelPayload } from './journey/run.ts';
import type { RuleCard } from './journey/env.ts';
import type { DraftProfile } from './draft/cup.ts';
import type { OddState } from './odd/odd.ts';
import type { MailState } from './mail/mail.ts';
export type Language = 'vi' | 'en';
import type { BotModeSetting } from './utils/botMode.ts';
export type Finish = 'normal' | 'foil' | 'gold' | 'prismatic' | 'millennium';
export type Rarity = 'C' | 'B' | 'A' | 'S' | 'SS' | 'SSS';
export type ColorTier = 1 | 2 | 3 | 4 | 5;
export type AspectRatioPreset = 'auto' | '16:9' | '19.5:9' | '20:9' | '21:9' | '4:3';

export interface CardEntry {
  id: number;
  rule_alias: number;
  alt_ids: number[];
  alt_rarities?: Record<string, Rarity>;
  name_en: string;
  name_vi: string;
  desc_en: string;
  desc_vi: string;
  type: number;
  ygopro_type: string;
  atk: number;
  def: number;
  level: number;
  race: number;
  attribute: number;
  category?: number;
  limit_strict: number;
  limit_traditional: number;
  pre_errata: boolean;
  rarity: Rarity;
  packs: string[];
}

export interface CatalogData {
  total_unique: number;
  total_artworks: number;
  cards: CardEntry[];
}

export interface PackCardRef {
  id: number;
  rarity: Rarity;
}

export interface PackDef {
  code: string;
  name_en: string;
  name_vi: string;
  unlock_rank: number;
  price: number;
  cards_per_pack: number;
  alt_art_chance: number;
  card_count: number;
  cards: PackCardRef[];
}

export interface RankMilestoneCardSpec {
  rarity: Rarity;
  count: number;
}

export interface RankMilestoneReward {
  dp: number;
  cards: RankMilestoneCardSpec[];
}

export interface RankDef {
  rank: number;
  name_en: string;
  name_vi: string;
  min_rp: number;
  wins_to_advance: number;
  unlock_packs: string[];
  milestone_reward?: RankMilestoneReward | null;
}

export interface StarterDef {
  id: string;
  name_en: string;
  name_vi: string;
  ydk: string;
  main: number[];
  extra: number[];
  side: number[];
}

export interface CharacterTierDeck {
  tier: ColorTier;
  difficulty: number;
  deck_strict: string;
  deck_traditional: string;
  deck_main_strict: number[];
  deck_extra_strict: number[];
  deck_main_trad: number[];
  deck_extra_trad: number[];
}

export interface MysteryDeckDef {
  id: string;
  name_en: string;
  name_vi: string;
  bot_ai: string;
  deck_strict: string;
  deck_traditional: string;
  deck_main_strict: number[];
  deck_extra_strict: number[];
  deck_main_trad: number[];
  deck_extra_trad: number[];
}

export interface CharacterDef {
  id: string;
  rank: number;
  order_index?: number;
  unlock_rp?: number;
  is_bonus_master: boolean;
  is_mystery_boss?: boolean;
  name_en: string;
  name_vi: string;
  title_en: string;
  title_vi: string;
  archetype_en: string;
  archetype_vi: string;
  ace_card_id: number;
  ace_card_name: string;
  bot_ai: string;
  difficulty: number;
  reward_dp_single: number;
  reward_dp_match: number;
  quote_vi: string;
  quote_en: string;
  portrait: string;
  deck_strict: string;
  deck_traditional: string;
  deck_main_strict?: number[];
  deck_extra_strict?: number[];
  deck_main_trad?: number[];
  deck_extra_trad?: number[];
  tier_decks?: Record<string, CharacterTierDeck>;
  mystery_decks?: MysteryDeckDef[];
  reward_pool_strict: number[];
  reward_pool_traditional: number[];
}

export interface CampaignData {
  ranks: RankDef[];
  starters: StarterDef[];
  characters: CharacterDef[];
}

export interface StaticGameData {
  catalog: CatalogData;
  packs: PackDef[];
  campaign: CampaignData;
}

export interface DeckCardRef {
  id: number;
  finish: Finish;
}

export interface DeckData {
  id: string;
  name: string;
  main: DeckCardRef[];
  extra: DeckCardRef[];
  side: DeckCardRef[];
}

/** the lobby's interfaces (src/ui/themes.ts) */
export type UiThemeId = 'classic' | 'pharaoh' | 'battle' | 'map' | 'table' | 'manga';

export interface SettingsData {
  language: Language;
  allowForbidden: boolean;
  sfxVolume: number;
  bgmVolume: number;
  /** the tunes of the lobby and the lands (src/music); missing = on */
  gameMusic?: boolean;
  duelMat: 'classic_stone' | 'duelist_kingdom' | 'battle_city' | 'pharaoh_temple' | 'ancient_tablet' | 'millennium_vault';
  autoSaveReplay?: boolean;
  /** the duel takes mandatory effects by itself, in any phase, from left to right */
  autoStandby?: boolean;
  /** cards go to the first free zone from the left without asking */
  autoPlace?: boolean;
  /** how well the bots play (utils/botMode.ts); missing = 'auto', from easy to hard */
  botMode?: BotModeSetting;
  /** set once the "ON by default" change has been applied to this profile */
  autoStandbyDefaulted?: boolean;
  autoCheckUpdate?: boolean;
  gyroFoil?: boolean;
  aspectRatio?: AspectRatioPreset;
  safeArea?: boolean;
  /** interface of the lobby and the duel; missing = classic */
  /** the interface chosen in versions 1.21 to 2.2; everybody has Battle City now (ui/themes.ts LOBBY_UI) */
  uiTheme?: UiThemeId;
  /** Free Duel arena while a new interface is on; missing or 'theme' = the interface's own background */
  duelArena?: 'theme' | SettingsData['duelMat'];
  /** Free Duel: law of a land ('' or missing = none, 'random', or its id) and the opponent's own power (journey/landDuel.ts) */
  duelLand?: string;
  duelPower?: boolean;
  /** duel effects: 2 full, 1 light, 0 off; missing = 2 */
  fxLevel?: 0 | 1 | 2;
}

/** What the duel window needs to know about the interface (saves/duel_ui.json). */
export interface DuelUi {
  theme: UiThemeId;
  fxLevel: 0 | 1 | 2;
}

export interface TraderOfferItem {
  cardId: number;
  purchased: boolean;
}

export interface TraderOfferState {
  expiresAt: number;
  items: TraderOfferItem[];
}

export interface CardDuelStat {
  duels: number;
  copiesUsed: number;
  wins: number;
  losses: number;
  draws: number;
  lastUsedAt?: string;
}

export interface DeckDuelStat {
  deckId: string;
  deckName: string;
  duels: number;
  wins: number;
  losses: number;
  draws: number;
  lastUsedAt?: string;
}

export interface OpponentRecord {
  duels: number;
  wins: number;
  losses: number;
  draws: number;
  lastPlayedAt?: string;
}

export interface RecentMatchEntry {
  timestamp: string;
  opponentId: string;
  opponentName: string;
  deckName: string;
  source: 'campaign' | 'free_duel';
  matchMode: boolean;
  winner: 'player' | 'bot' | 'draw' | 'surrender';
  turns: number;
  playerLp: number;
  botLp: number;
  damageDealt: number;
  maxSingleHit: number;
  durationSec: number;
  /** added later: older entries lack these */
  colorTier?: number;
  damageTaken?: number;
  dpEarned?: number;
}

/** Duel stats of one mode (campaign / free duel); recorded from the version that added it. */
export interface ModeDuelStats {
  duels: number;
  wins: number;
  losses: number;
  draws: number;
  surrenders: number;
  turns: number;
  durationSec: number;
  damageDealt: number;
  damageTaken: number;
  highestHit: number;
  fastestWinTurns: number;
  longestTurns: number;
  perfectWins: number;
  clutchWins: number;
  blitzWins: number;
  currentStreak: number;
  bestStreak: number;
  currentLossStreak: number;
  summons: number;
  spells: number;
  traps: number;
  destroyed: number;
  drawn: number;
  dpEarned: number;
  /** LP left summed over wins */
  lpLeftOnWins: number;
  matchWins: number;
  matchLosses: number;
  firstAt?: string;
  lastAt?: string;
  opponents: Record<string, OpponentRecord>;
  /** by color tier (1..5) */
  tiers: Record<string, { duels: number; wins: number }>;
  /** duels by local hour of day (24) */
  hours: number[];
}

export interface PlayerStats {
  totalDraws: number;
  totalSurrenders: number;
  currentWinStreak: number;
  bestWinStreak: number;
  currentLossStreak: number;
  campaignWins: number;
  campaignLosses: number;
  freeDuelWins: number;
  freeDuelLosses: number;
  matchModeWins: number;
  matchModeLosses: number;
  totalTurns: number;
  totalDurationSec: number;
  totalDamageDealt: number;
  totalDamageTaken: number;
  highestSingleHit: number;
  fastestWinTurns: number;
  longestDuelTurns: number;
  perfectWins: number;
  clutchWins: number;
  blitzWins: number;
  monstersSummoned: number;
  spellsActivated: number;
  trapsActivated: number;
  monstersDestroyed: number;
  cardsDrawn: number;
  totalDpEarned: number;
  totalDpSpent: number;
  packsOpened: number;
  traderPurchases: number;
  cardStats: Record<string, CardDuelStat>;
  deckStats: Record<string, DeckDuelStat>;
  opponentStats: Record<string, OpponentRecord>;
  recentMatches: RecentMatchEntry[];
  modes?: { campaign?: ModeDuelStats; free_duel?: ModeDuelStats };
}

/** 1-3 are the slots to create in; 4-6 only hold profiles that came with a merged update branch (GoatUpdater.joinSaves) */
export type ProfileSlot = 1 | 2 | 3 | 4 | 5 | 6;

export interface ProfileData {
  slot: ProfileSlot;
  name: string;
  starterId: string;
  dp: number;
  rank: number;
  rp?: number;
  progressionVersion?: number;
  claimedRankMilestones?: number[];
  characterCampaignTier?: Record<string, number>;
  characterMaxClearedTier?: Record<string, number>;
  rankWins: Record<number, number>;
  totalWins: number;
  totalLosses: number;
  characterWins: Record<string, number>;
  campaignCleared?: Record<string, boolean>;
  inventory: Record<string, number>; // "<cardId>:<finish>" -> count (1..3)
  decks: DeckData[];
  activeDeckId: string;
  settings: SettingsData;
  traderOffer?: TraderOfferState;
  /** cards won in the last duel, until its result is closed */
  prize?: PulledCard[];
  redeemedCodes?: string[];
  claimedAchievements?: string[];
  stats?: PlayerStats;
  journey?: JourneyProfile; // Hành Trình mode (src/journey/)
  /** the draft table (src/draft/cup.ts) */
  draft?: DraftProfile;
  /** the odd duel of the day (src/odd/odd.ts) */
  odd?: OddState;
  /** letters of the duelists (src/mail/mail.ts) */
  mail?: MailState;
  /** the what's-new window was shown; ids of the doors that were used (ui/Guide.tsx) */
  guide?: string[];
  createdAt: string;
  updatedAt: string;
}

export interface DuelResult {
  /** values of the in-duel auto-activate and auto-place boxes when the duel ended */
  auto_standby?: boolean;
  auto_place?: boolean;
  winner: 'player' | 'bot' | 'draw' | 'surrender';
  reason: string;
  player_wins: number;
  bot_wins: number;
  player_lp: number;
  bot_lp: number;
  turns: number;
  damage_dealt: number;
  damage_taken: number;
  max_single_hit: number;
  duration_sec?: number;
  monsters_summoned?: number;
  spells_activated?: number;
  traps_activated?: number;
  monsters_destroyed?: number;
  cards_drawn?: number;
  replay_file: string;
}

export interface ReplayEntry {
  name: string;
  path: string;
  size: number;
  mtimeMs: number;
  opponent?: string;
  winner?: string;
  turns?: number;
  playerLp?: number;
  botLp?: number;
}

export interface PulledCard {
  id: number;
  baseId: number;
  finish: Finish;
  rarity: Rarity;
  isAltArt: boolean;
  isNew: boolean;
  refundedDp: number;
  fromOpponent?: boolean;
}

/** A line of builds the game can be updated from; each has a save of its own (channels.json). */
export interface UpdateChannel {
  id: string;
  name: { vi: string; en: string };
  about: { vi: string; en: string };
  experimental?: boolean;
}

export interface InstalledVersionInfo {
  /** 'windows' = the Windows build (desktop/GoatPro.cpp), 'desktop' = a plain browser */
  platform: 'android' | 'windows' | 'desktop';
  repo: string;
  releasesUrl: string;
  /** update branch of this build; builds from before v1.23 do not say it */
  channel?: string;
  appVersionCode: number;
  appVersionName: string;
  contentVersion: number;
  displayVersion: string;
  canInstallPackages: boolean;
}

export interface RemoteUpdateManifest {
  channel?: string;
  /** the branches the game offers, newer than the list inside the build */
  channels?: UpdateChannel[];
  versionName?: string;
  appVersionCode?: number;
  minAppVersionCode?: number;
  /** RUN_VERSION of the release: a different number means a saved Journey run is dropped by the update */
  journeyRunVersion?: number;
  contentVersion?: number;
  releaseUrl?: string;
  changelog?: { vi?: string; en?: string };
  apk?: { url: string; fileName: string; size?: number; sha256?: string };
  patch?: { url: string; fileName: string; size?: number; sha256?: string };
}

export interface UpdateCheckResult {
  ok: boolean;
  error?: string;
  checkedAt: number;
  /** the branch that was looked at */
  channel?: string;
  installed: InstalledVersionInfo;
  remote?: RemoteUpdateManifest;
  updateAvailable: boolean;
  updateType: 'none' | 'patch' | 'apk';
  downloadUrl: string;
  fileName: string;
  fileSize: number;
  sha256: string;
  changelogVi: string;
  changelogEn: string;
  releaseUrl: string;
  targetContentVersion?: number;
  targetVersionName?: string;
}

export interface UpdateProgressEvent {
  phase: 'downloading' | 'verifying' | 'applying' | 'installing' | 'permission' | 'done' | 'cancelled' | 'error';
  percent: number;
  downloaded: number;
  total: number;
  message: string;
  needsReload: boolean;
}

export type AppScreen =
  /** start page; the classic interface has none */
  | 'home'
  | 'info'
  | 'campaign'
  | 'journey'
  | 'draft'
  | 'odd'
  | 'free_duel'
  | 'shop'
  | 'trader'
  | 'deck_builder'
  | 'album'
  | 'replays'
  | 'settings'
  | 'update';

declare global {
  interface Window {
    /** the Android app calls this for the Back button (utils/goBack.ts); 'exit' = leave the game */
    goatBack?: () => 'done' | 'exit';
    goatAPI: {
      loadStaticData: () => Promise<StaticGameData>;
      listProfiles: () => Promise<(ProfileData | null)[]>;
      saveProfile: (slot: ProfileSlot, data: ProfileData) => Promise<boolean>;
      deleteProfile: (slot: ProfileSlot) => Promise<boolean>;
      listCustomBgm: () => Promise<string[]>;
      launchDuel: (payload: {
        slot: number;
        language: Language;
        playerName: string;
        mainIds: number[];
        extraIds: number[];
        sideIds: number[];
        botName: string;
        botDeck: string;
        botAi: string;
        botDifficulty: number;
        matchMode: boolean;
        allowForbidden: boolean;
        duelMat: string;
        autoSaveReplay?: boolean;
        autoStandby?: boolean;
        autoPlace?: boolean;
        ui?: DuelUi;
        /** the opponent plays exactly these cards (draft/cup.ts) */
        botDeckIds?: { main: number[]; extra: number[] };
        playerLp?: number;
        botLp?: number;
        /** more cards in the opening hand */
        playerHandBonus?: number;
        botHandBonus?: number;
        noCheckDeck?: boolean;
        /** rule cards without a journey (journey/landDuel.ts) */
        playerRules?: RuleCard[];
        botRules?: RuleCard[];
        systemRules?: RuleCard[];
      } | (JourneyDuelPayload & { duelId?: string; ui?: DuelUi })) => Promise<DuelResult>;
      /** The stored result of a Journey duel that ended while the lobby was not running. */
      journeyDuelResult?: (slot: number, duelId: string) => Promise<DuelResult | null>;
      listReplays: () => Promise<ReplayEntry[]>;
      playReplay: (payload: { file: string; language: Language; ui?: DuelUi }) => Promise<boolean>;
      deleteReplay: (file: string) => Promise<boolean>;
      deleteAllReplays: () => Promise<boolean>;
      openFolder: (kind: 'bgm' | 'replays') => Promise<boolean>;
      /** Latest WindBot/engine logs as text (Android and Windows builds). */
      getDebugLog?: () => Promise<string>;
      /** Saves those logs to Download/GoatPro_log_*.txt; resolves with the file name, '' on failure. */
      exportDebugLog?: () => Promise<string>;
      getVersionInfo?: () => Promise<InstalledVersionInfo>;
      /** channel: another update branch; none = the one of this build */
      checkForUpdate?: (channel?: string) => Promise<UpdateCheckResult>;
      startUpdate?: (
        payload: {
          updateType: 'patch' | 'apk';
          downloadUrl: string;
          fileName: string;
          sha256?: string;
          targetContentVersion?: number;
          targetVersionName?: string;
        },
        onProgress: (ev: UpdateProgressEvent) => void
      ) => Promise<UpdateProgressEvent>;
      cancelUpdate?: () => void;
      reloadLobby?: () => void;
      openExternalUrl?: (url: string) => Promise<boolean>;
      setGyroEnabled?: (enabled: boolean) => void;
    };
  }
}
