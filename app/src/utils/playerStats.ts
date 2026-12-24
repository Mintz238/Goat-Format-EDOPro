import { numLang } from './num';
import {
  CampaignData,
  CardDuelStat,
  CardEntry,
  CatalogData,
  CharacterDef,
  DeckData,
  DeckDuelStat,
  DuelResult,
  Language,
  ModeDuelStats,
  OpponentRecord,
  PlayerStats,
  ProfileData,
  Rarity,
  RecentMatchEntry,
} from '../types';
import type { JourneyRecords } from '../journey/types';
import { REGIONS } from '../journey/world';
import { answeredCount } from '../mail/mail';
import { WRITERS } from '../mail/letters';
import { ODDS } from '../odd/odd';
import {
  CatalogIndex,
  FINISH_ORDER,
  getCollectionStats,
  getOwnedCountForCard,
  invKey,
  isMonsterCard,
  isSpellCard,
  isTrapCard,
} from './deckRules';
import {
  AttrVisual,
  getCardVisualBadge,
  normalizeRarity,
  RARITY_DESC,
  RARITY_META,
  RARITY_ORDER,
} from './rarity';

export const RECENT_MATCHES_MAX = 40;

export function createEmptyPlayerStats(): PlayerStats {
  return {
    totalDraws: 0,
    totalSurrenders: 0,
    currentWinStreak: 0,
    bestWinStreak: 0,
    currentLossStreak: 0,
    campaignWins: 0,
    campaignLosses: 0,
    freeDuelWins: 0,
    freeDuelLosses: 0,
    matchModeWins: 0,
    matchModeLosses: 0,
    totalTurns: 0,
    totalDurationSec: 0,
    totalDamageDealt: 0,
    totalDamageTaken: 0,
    highestSingleHit: 0,
    fastestWinTurns: 0,
    longestDuelTurns: 0,
    perfectWins: 0,
    clutchWins: 0,
    blitzWins: 0,
    monstersSummoned: 0,
    spellsActivated: 0,
    trapsActivated: 0,
    monstersDestroyed: 0,
    cardsDrawn: 0,
    totalDpEarned: 0,
    totalDpSpent: 0,
    packsOpened: 0,
    traderPurchases: 0,
    cardStats: {},
    deckStats: {},
    opponentStats: {},
    recentMatches: [],
  };
}

export function ensurePlayerStats(stats?: Partial<PlayerStats>): PlayerStats {
  const base = createEmptyPlayerStats();
  if (!stats) return base;
  return {
    ...base,
    ...stats,
    cardStats: stats.cardStats ? { ...stats.cardStats } : {},
    deckStats: stats.deckStats ? { ...stats.deckStats } : {},
    opponentStats: stats.opponentStats ? { ...stats.opponentStats } : {},
    recentMatches: Array.isArray(stats.recentMatches) ? [...stats.recentMatches] : [],
    modes: stats.modes ? { ...stats.modes } : {},
  };
}

export function createEmptyModeStats(): ModeDuelStats {
  return {
    duels: 0,
    wins: 0,
    losses: 0,
    draws: 0,
    surrenders: 0,
    turns: 0,
    durationSec: 0,
    damageDealt: 0,
    damageTaken: 0,
    highestHit: 0,
    fastestWinTurns: 0,
    longestTurns: 0,
    perfectWins: 0,
    clutchWins: 0,
    blitzWins: 0,
    currentStreak: 0,
    bestStreak: 0,
    currentLossStreak: 0,
    summons: 0,
    spells: 0,
    traps: 0,
    destroyed: 0,
    drawn: 0,
    dpEarned: 0,
    lpLeftOnWins: 0,
    matchWins: 0,
    matchLosses: 0,
    opponents: {},
    tiers: {},
    hours: new Array(24).fill(0),
  };
}

export function ensureModeStats(m?: Partial<ModeDuelStats>): ModeDuelStats {
  const base = createEmptyModeStats();
  if (!m) return base;
  const hours = Array.isArray(m.hours) && m.hours.length === 24 ? [...m.hours] : base.hours;
  return { ...base, ...m, opponents: { ...(m.opponents ?? {}) }, tiers: { ...(m.tiers ?? {}) }, hours };
}

/** One duel added to the stats of its mode. */
function recordModeDuel(
  prev: ModeDuelStats | undefined,
  o: {
    winner: DuelResult['winner'];
    turns: number;
    durationSec: number;
    dmgDealt: number;
    dmgTaken: number;
    maxHit: number;
    playerLp: number;
    result: DuelResult;
    dpEarned: number;
    matchMode: boolean;
    opponentId: string;
    colorTier?: number;
    now: Date;
  }
): ModeDuelStats {
  const m = ensureModeStats(prev);
  const isWin = o.winner === 'player';
  const isDraw = o.winner === 'draw';
  const isLoss = !isWin && !isDraw;
  const iso = o.now.toISOString();
  m.duels += 1;
  if (isWin) m.wins += 1;
  else if (isDraw) m.draws += 1;
  else m.losses += 1;
  if (o.winner === 'surrender') m.surrenders += 1;
  m.turns += o.turns;
  m.durationSec += o.durationSec;
  m.damageDealt += o.dmgDealt;
  m.damageTaken += o.dmgTaken;
  m.highestHit = Math.max(m.highestHit, o.maxHit);
  m.longestTurns = Math.max(m.longestTurns, o.turns);
  if (isWin) {
    if (o.turns > 0) m.fastestWinTurns = m.fastestWinTurns > 0 ? Math.min(m.fastestWinTurns, o.turns) : o.turns;
    if (o.dmgTaken === 0 && o.playerLp >= 8000) m.perfectWins += 1;
    if (o.playerLp > 0 && o.playerLp <= 2000) m.clutchWins += 1;
    if (o.turns > 0 && o.turns <= 5) m.blitzWins += 1;
    m.lpLeftOnWins += Math.max(0, o.playerLp);
    m.currentStreak += 1;
    m.bestStreak = Math.max(m.bestStreak, m.currentStreak);
    m.currentLossStreak = 0;
  } else if (isLoss) {
    m.currentStreak = 0;
    m.currentLossStreak += 1;
  }
  if (o.matchMode) {
    if (isWin) m.matchWins += 1;
    else if (isLoss) m.matchLosses += 1;
  }
  m.summons += Math.max(0, o.result.monsters_summoned || 0);
  m.spells += Math.max(0, o.result.spells_activated || 0);
  m.traps += Math.max(0, o.result.traps_activated || 0);
  m.destroyed += Math.max(0, o.result.monsters_destroyed || 0);
  m.drawn += Math.max(0, o.result.cards_drawn || 0);
  m.dpEarned += Math.max(0, o.dpEarned || 0);
  m.firstAt = m.firstAt ?? iso;
  m.lastAt = iso;
  const opp = m.opponents[o.opponentId] ?? { duels: 0, wins: 0, losses: 0, draws: 0 };
  m.opponents[o.opponentId] = {
    duels: opp.duels + 1,
    wins: opp.wins + (isWin ? 1 : 0),
    losses: opp.losses + (isLoss ? 1 : 0),
    draws: opp.draws + (isDraw ? 1 : 0),
    lastPlayedAt: iso,
  };
  if (o.colorTier) {
    const k = String(o.colorTier);
    const tr = m.tiers[k] ?? { duels: 0, wins: 0 };
    m.tiers[k] = { duels: tr.duels + 1, wins: tr.wins + (isWin ? 1 : 0) };
  }
  m.hours[o.now.getHours()] += 1;
  return m;
}

export interface RecordDuelInput {
  deck: DeckData;
  character: CharacterDef;
  source: 'campaign' | 'free_duel';
  matchMode: boolean;
  result: DuelResult;
  dpEarned: number;
  idx: CatalogIndex;
  /** color tier the bot played at */
  colorTier?: number;
}

export function recordDuelInStats(
  prevStats: Partial<PlayerStats> | undefined,
  input: RecordDuelInput
): PlayerStats {
  const s = ensurePlayerStats(prevStats);
  const { deck, character, source, matchMode, result, dpEarned, idx, colorTier } = input;
  const nowDate = new Date();
  const now = nowDate.toISOString();

  const isWin = result.winner === 'player';
  const isDraw = result.winner === 'draw';
  const isLoss = result.winner === 'bot' || result.winner === 'surrender';

  if (isDraw) s.totalDraws += 1;
  if (result.winner === 'surrender') s.totalSurrenders += 1;

  if (isWin) {
    s.currentWinStreak += 1;
    s.bestWinStreak = Math.max(s.bestWinStreak, s.currentWinStreak);
    s.currentLossStreak = 0;
  } else if (isLoss) {
    s.currentWinStreak = 0;
    s.currentLossStreak += 1;
  }

  if (source === 'campaign') {
    if (isWin) s.campaignWins += 1;
    else if (isLoss) s.campaignLosses += 1;
  } else {
    if (isWin) s.freeDuelWins += 1;
    else if (isLoss) s.freeDuelLosses += 1;
  }

  if (matchMode) {
    if (isWin) s.matchModeWins += 1;
    else if (isLoss) s.matchModeLosses += 1;
  }

  const turns = Math.max(0, result.turns || 0);
  const durationSec = Math.max(0, result.duration_sec || 0);
  const dmgDealt = Math.max(0, result.damage_dealt || 0);
  const dmgTaken = Math.max(0, result.damage_taken || 0);
  const maxHit = Math.max(0, result.max_single_hit || 0);

  s.totalTurns += turns;
  s.totalDurationSec += durationSec;
  s.totalDamageDealt += dmgDealt;
  s.totalDamageTaken += dmgTaken;
  s.highestSingleHit = Math.max(s.highestSingleHit, maxHit);
  s.longestDuelTurns = Math.max(s.longestDuelTurns, turns);

  if (isWin && turns > 0) {
    s.fastestWinTurns = s.fastestWinTurns > 0 ? Math.min(s.fastestWinTurns, turns) : turns;
  }
  if (isWin && dmgTaken === 0 && result.player_lp >= 8000) {
    s.perfectWins += 1;
  }
  if (isWin && result.player_lp > 0 && result.player_lp <= 2000) {
    s.clutchWins += 1;
  }
  if (isWin && turns > 0 && turns <= 5) {
    s.blitzWins += 1;
  }

  s.monstersSummoned += Math.max(0, result.monsters_summoned || 0);
  s.spellsActivated += Math.max(0, result.spells_activated || 0);
  s.trapsActivated += Math.max(0, result.traps_activated || 0);
  s.monstersDestroyed += Math.max(0, result.monsters_destroyed || 0);
  s.cardsDrawn += Math.max(0, result.cards_drawn || 0);
  s.totalDpEarned += Math.max(0, dpEarned || 0);

  // Aggregate card stats across deck.main and deck.extra using canonical base IDs
  const copiesByBaseId = new Map<number, number>();
  for (const ref of [...deck.main, ...deck.extra]) {
    const baseId = idx.byAnyId.get(ref.id)?.id ?? ref.id;
    copiesByBaseId.set(baseId, (copiesByBaseId.get(baseId) || 0) + 1);
  }

  for (const [baseId, copies] of copiesByBaseId.entries()) {
    const key = String(baseId);
    const prevCard: CardDuelStat = s.cardStats[key] || {
      duels: 0,
      copiesUsed: 0,
      wins: 0,
      losses: 0,
      draws: 0,
    };
    s.cardStats[key] = {
      duels: prevCard.duels + 1,
      copiesUsed: prevCard.copiesUsed + copies,
      wins: prevCard.wins + (isWin ? 1 : 0),
      losses: prevCard.losses + (isLoss ? 1 : 0),
      draws: prevCard.draws + (isDraw ? 1 : 0),
      lastUsedAt: now,
    };
  }

  // Update deck stats
  const prevDeck: DeckDuelStat = s.deckStats[deck.id] || {
    deckId: deck.id,
    deckName: deck.name,
    duels: 0,
    wins: 0,
    losses: 0,
    draws: 0,
  };
  s.deckStats[deck.id] = {
    deckId: deck.id,
    deckName: deck.name,
    duels: prevDeck.duels + 1,
    wins: prevDeck.wins + (isWin ? 1 : 0),
    losses: prevDeck.losses + (isLoss ? 1 : 0),
    draws: prevDeck.draws + (isDraw ? 1 : 0),
    lastUsedAt: now,
  };

  // Update opponent stats
  const prevOpp: OpponentRecord = s.opponentStats[character.id] || {
    duels: 0,
    wins: 0,
    losses: 0,
    draws: 0,
  };
  s.opponentStats[character.id] = {
    duels: prevOpp.duels + 1,
    wins: prevOpp.wins + (isWin ? 1 : 0),
    losses: prevOpp.losses + (isLoss ? 1 : 0),
    draws: prevOpp.draws + (isDraw ? 1 : 0),
    lastPlayedAt: now,
  };

  // Prepend recent match entry (cap at 20)
  const entry: RecentMatchEntry = {
    timestamp: now,
    opponentId: character.id,
    opponentName: character.name_en,
    deckName: deck.name,
    source,
    matchMode,
    winner: result.winner,
    turns,
    playerLp: result.player_lp,
    botLp: result.bot_lp,
    damageDealt: dmgDealt,
    maxSingleHit: maxHit,
    durationSec,
    colorTier,
    damageTaken: dmgTaken,
    dpEarned: Math.max(0, dpEarned || 0),
  };
  s.recentMatches = [entry, ...s.recentMatches].slice(0, RECENT_MATCHES_MAX);
  s.modes = {
    ...s.modes,
    [source]: recordModeDuel(s.modes?.[source], {
      winner: result.winner,
      turns,
      durationSec,
      dmgDealt,
      dmgTaken,
      maxHit,
      playerLp: result.player_lp,
      result,
      dpEarned,
      matchMode,
      opponentId: character.id,
      colorTier,
      now: nowDate,
    }),
  };

  return s;
}

export function recordShopPurchaseInStats(
  prevStats: Partial<PlayerStats> | undefined,
  { packsCount, dpSpent, dpRefunded }: { packsCount: number; dpSpent: number; dpRefunded: number }
): PlayerStats {
  const s = ensurePlayerStats(prevStats);
  s.packsOpened += Math.max(0, packsCount);
  s.totalDpSpent += Math.max(0, dpSpent);
  s.totalDpEarned += Math.max(0, dpRefunded);
  return s;
}

export function recordTraderPurchaseInStats(
  prevStats: Partial<PlayerStats> | undefined,
  { dpSpent, isRoll }: { dpSpent: number; isRoll: boolean }
): PlayerStats {
  const s = ensurePlayerStats(prevStats);
  s.totalDpSpent += Math.max(0, dpSpent);
  if (!isRoll) {
    s.traderPurchases += 1;
  }
  return s;
}

export type SignatureCardResult =
  | {
      card: CardEntry;
      source: 'duels';
      stat: CardDuelStat;
      winRate: number;
    }
  | {
      card: CardEntry;
      source: 'decks';
      deckCopies: number;
      deckCount: number;
    };

function starterAceId(starterId: string): number {
  if (starterId.includes('kaiba')) return 89631139;
  if (starterId.includes('jonouchi')) return 74677422;
  return 46986414;
}

export function computeSignatureCard(profile: ProfileData, idx: CatalogIndex): SignatureCardResult | null {
  const s = ensurePlayerStats(profile.stats);
  const candidates: { card: CardEntry; stat: CardDuelStat }[] = [];

  for (const [idStr, stat] of Object.entries(s.cardStats)) {
    if (!stat || stat.duels <= 0) continue;
    const card = idx.byAnyId.get(Number(idStr));
    if (card) candidates.push({ card, stat });
  }

  if (candidates.length > 0) {
    candidates.sort((a, b) => {
      if (b.stat.duels !== a.stat.duels) return b.stat.duels - a.stat.duels;
      if (b.stat.copiesUsed !== a.stat.copiesUsed) return b.stat.copiesUsed - a.stat.copiesUsed;
      if (b.stat.wins !== a.stat.wins) return b.stat.wins - a.stat.wins;
      const aMon = isMonsterCard(a.card) ? 1 : 0;
      const bMon = isMonsterCard(b.card) ? 1 : 0;
      if (bMon !== aMon) return bMon - aMon;
      const rDiff =
        RARITY_ORDER.indexOf(normalizeRarity(b.card.rarity)) -
        RARITY_ORDER.indexOf(normalizeRarity(a.card.rarity));
      if (rDiff !== 0) return rDiff;
      return (b.card.atk || 0) - (a.card.atk || 0);
    });
    const top = candidates[0];
    const winRate = top.stat.duels > 0 ? Math.round((top.stat.wins / top.stat.duels) * 1000) / 10 : 0;
    return { card: top.card, source: 'duels', stat: top.stat, winRate };
  }

  // Fallback: scan profile.decks (active deck weighted 2x)
  const scoreMap = new Map<number, { score: number; copies: number; deckIds: Set<string>; card: CardEntry }>();
  for (const deck of profile.decks) {
    const isActive = deck.id === profile.activeDeckId;
    const weight = isActive ? 2 : 1;
    for (const ref of [...deck.main, ...deck.extra]) {
      const card = idx.byAnyId.get(ref.id);
      if (!card) continue;
      const prev = scoreMap.get(card.id) || {
        score: 0,
        copies: 0,
        deckIds: new Set<string>(),
        card,
      };
      prev.score += weight;
      prev.copies += 1;
      prev.deckIds.add(deck.id);
      scoreMap.set(card.id, prev);
    }
  }

  const deckList = Array.from(scoreMap.values());
  if (deckList.length > 0) {
    deckList.sort((a, b) => {
      if (b.score !== a.score) return b.score - a.score;
      const aMon = isMonsterCard(a.card) ? 1 : 0;
      const bMon = isMonsterCard(b.card) ? 1 : 0;
      if (bMon !== aMon) return bMon - aMon;
      const rDiff =
        RARITY_ORDER.indexOf(normalizeRarity(b.card.rarity)) -
        RARITY_ORDER.indexOf(normalizeRarity(a.card.rarity));
      if (rDiff !== 0) return rDiff;
      return (b.card.atk || 0) - (a.card.atk || 0);
    });
    const best = deckList[0];
    return {
      card: best.card,
      source: 'decks',
      deckCopies: best.copies,
      deckCount: best.deckIds.size,
    };
  }

  const ace = idx.byAnyId.get(starterAceId(profile.starterId));
  if (ace) {
    return { card: ace, source: 'decks', deckCopies: 1, deckCount: profile.decks.length };
  }
  return null;
}

export interface HighestWinRateCardResult {
  card: CardEntry;
  stat: CardDuelStat;
  winRate: number;
  minThreshold: number;
}

export function computeHighestWinRateCard(
  profile: ProfileData,
  idx: CatalogIndex
): HighestWinRateCardResult | null {
  const s = ensurePlayerStats(profile.stats);
  const all: { card: CardEntry; stat: CardDuelStat; winRate: number }[] = [];

  for (const [idStr, stat] of Object.entries(s.cardStats)) {
    if (!stat || stat.duels <= 0) continue;
    const card = idx.byAnyId.get(Number(idStr));
    if (!card) continue;
    const winRate = (stat.wins / stat.duels) * 100;
    all.push({ card, stat, winRate });
  }

  if (all.length === 0) return null;

  const over3 = all.filter((x) => x.stat.duels >= 3);
  const pool = over3.length > 0 ? over3 : all;
  const minThreshold = over3.length > 0 ? 3 : 1;

  pool.sort((a, b) => {
    if (Math.abs(b.winRate - a.winRate) > 0.001) return b.winRate - a.winRate;
    if (b.stat.wins !== a.stat.wins) return b.stat.wins - a.stat.wins;
    if (b.stat.duels !== a.stat.duels) return b.stat.duels - a.stat.duels;
    return (
      RARITY_ORDER.indexOf(normalizeRarity(b.card.rarity)) -
      RARITY_ORDER.indexOf(normalizeRarity(a.card.rarity))
    );
  });

  const best = pool[0];
  return {
    card: best.card,
    stat: best.stat,
    winRate: Math.round(best.winRate * 10) / 10,
    minThreshold,
  };
}

export interface TopCardEntry {
  card: CardEntry;
  stat: CardDuelStat;
  winRate: number;
}

export function computeTopCards(
  profile: ProfileData,
  idx: CatalogIndex,
  sortBy: 'most_used' | 'win_rate' | 'most_wins',
  limit = 12
): TopCardEntry[] {
  const s = ensurePlayerStats(profile.stats);
  const list: TopCardEntry[] = [];

  for (const [idStr, stat] of Object.entries(s.cardStats)) {
    if (!stat || stat.duels <= 0) continue;
    const card = idx.byAnyId.get(Number(idStr));
    if (!card) continue;
    list.push({
      card,
      stat,
      winRate: Math.round((stat.wins / stat.duels) * 1000) / 10,
    });
  }

  list.sort((a, b) => {
    if (sortBy === 'win_rate') {
      const aQualified = a.stat.duels >= 3 ? 1 : 0;
      const bQualified = b.stat.duels >= 3 ? 1 : 0;
      if (bQualified !== aQualified) return bQualified - aQualified;
      if (b.winRate !== a.winRate) return b.winRate - a.winRate;
      if (b.stat.wins !== a.stat.wins) return b.stat.wins - a.stat.wins;
      return b.stat.duels - a.stat.duels;
    }
    if (sortBy === 'most_wins') {
      if (b.stat.wins !== a.stat.wins) return b.stat.wins - a.stat.wins;
      if (b.winRate !== a.winRate) return b.winRate - a.winRate;
      return b.stat.duels - a.stat.duels;
    }
    // most_used
    if (b.stat.duels !== a.stat.duels) return b.stat.duels - a.stat.duels;
    if (b.stat.copiesUsed !== a.stat.copiesUsed) return b.stat.copiesUsed - a.stat.copiesUsed;
    return b.stat.wins - a.stat.wins;
  });

  return list.slice(0, limit);
}

export interface PlaystyleProfile {
  title_vi: string;
  title_en: string;
  subtitle_vi: string;
  subtitle_en: string;
  color: string;
  ratings: {
    key: string;
    label_vi: string;
    label_en: string;
    value: number;
    color: string;
  }[];
  preferredAttr: AttrVisual | null;
  deckMix: {
    monsters: number;
    spells: number;
    traps: number;
    total: number;
    monsterPct: number;
    spellPct: number;
    trapPct: number;
  };
}

export function computePlaystyleProfile(
  profile: ProfileData,
  idx: CatalogIndex,
  totalUniqueCards = 1620
): PlaystyleProfile {
  const s = ensurePlayerStats(profile.stats);
  const totalDuels = profile.totalWins + profile.totalLosses + s.totalDraws;
  const winRate = totalDuels > 0 ? (profile.totalWins / totalDuels) * 100 : 0;

  // Determine dynamic bilingual title
  let title_vi = 'Bài Thủ Tập Sự';
  let title_en = 'Apprentice Duelist';
  let subtitle_vi = 'Sẵn sàng bước vào đấu trường Goat 2005';
  let subtitle_en = 'Ready to enter the 2005 Goat Arena';
  let color = '#c8c3b8';

  if (profile.rank >= 7 && winRate >= 65) {
    title_vi = 'Pharaoh Tối Thượng';
    title_en = 'Supreme Pharaoh';
    subtitle_vi = 'Thống trị đỉnh cao Rank 7 với bản lĩnh bất bại';
    subtitle_en = 'Ruler of Rank 7 with commanding win ratio';
    color = '#ffe67a';
  } else if (s.bestWinStreak >= 5) {
    title_vi = 'Chiến Thần Bất Bại';
    title_en = 'Unstoppable Strategist';
    subtitle_vi = `Sở hữu chuỗi thắng ấn tượng ${s.bestWinStreak} trận liên tiếp`;
    subtitle_en = `Forged a fierce ${s.bestWinStreak}-game winning streak`;
    color = '#ff8a66';
  } else if (s.blitzWins >= 2) {
    title_vi = 'Sát Thủ Chớp Nhoáng';
    title_en = 'Blitz Tactician';
    subtitle_vi = 'Kết liễu đối thủ thần tốc trong 5 lượt đầu';
    subtitle_en = 'Ends duels decisively within 5 turns';
    color = '#7ae2ff';
  } else if (s.trapsActivated > s.spellsActivated && s.trapsActivated >= 5) {
    title_vi = 'Bậc Thầy Cạm Bẫy';
    title_en = 'Trap Master';
    subtitle_vi = 'Kiểm soát nhịp độ trận đấu bằng bẫy phản công';
    subtitle_en = 'Commands the field with cunning traps';
    color = '#e68aff';
  } else if (s.perfectWins >= 2) {
    title_vi = 'Thiết Giáp Hoàn Hảo';
    title_en = 'Flawless Guardian';
    subtitle_vi = 'Chiến thắng giữ trọn vẹn 8000 LP nguyên vẹn';
    subtitle_en = 'Claims victory with all 8000 LP intact';
    color = '#7ef2a6';
  } else if (totalDuels >= 5) {
    title_vi = 'Đấu Sĩ Kiên Cường';
    title_en = 'Seasoned Duelist';
    subtitle_vi = 'Kinh nghiệm trận mạc dày dặn trên sàn đấu cổ điển';
    subtitle_en = 'Battle-hardened veteran of the Goat arena';
    color = '#f5d16c';
  }

  // Active deck monster/spell/trap mix + preferred monster attribute
  const activeDeck =
    profile.decks.find((d) => d.id === profile.activeDeckId) || profile.decks[0] || null;
  let monsters = 0;
  let spells = 0;
  let traps = 0;
  const attrCounts = new Map<string, { count: number; visual: AttrVisual }>();

  if (activeDeck) {
    for (const ref of activeDeck.main) {
      const card = idx.byAnyId.get(ref.id);
      if (!card) continue;
      if (isMonsterCard(card)) {
        monsters++;
        const vis = getCardVisualBadge(card);
        const cur = attrCounts.get(vis.key) || { count: 0, visual: vis };
        cur.count++;
        attrCounts.set(vis.key, cur);
      } else if (isSpellCard(card)) {
        spells++;
      } else if (isTrapCard(card)) {
        traps++;
      }
    }
  }

  // Also factor top used monster cards if active deck has none
  if (attrCounts.size === 0) {
    for (const [idStr, st] of Object.entries(s.cardStats)) {
      const card = idx.byAnyId.get(Number(idStr));
      if (!card || !isMonsterCard(card)) continue;
      const vis = getCardVisualBadge(card);
      const cur = attrCounts.get(vis.key) || { count: 0, visual: vis };
      cur.count += st.duels;
      attrCounts.set(vis.key, cur);
    }
  }

  let preferredAttr: AttrVisual | null = null;
  let maxAttrCount = 0;
  for (const entry of attrCounts.values()) {
    if (entry.count > maxAttrCount) {
      maxAttrCount = entry.count;
      preferredAttr = entry.visual;
    }
  }

  const totalMix = monsters + spells + traps;
  const monsterPct = totalMix > 0 ? Math.round((monsters / totalMix) * 100) : 0;
  const spellPct = totalMix > 0 ? Math.round((spells / totalMix) * 100) : 0;
  const trapPct = totalMix > 0 ? Math.max(0, 100 - monsterPct - spellPct) : 0;

  // 5 Rating bars (0-100)
  const avgDmg = totalDuels > 0 ? s.totalDamageDealt / totalDuels : 0;
  const offenseScore = Math.min(100, Math.round((avgDmg / 8500) * 65 + Math.min(35, (s.highestSingleHit / 4000) * 35)));
  const resilienceScore =
    totalDuels > 0
      ? Math.min(100, Math.round(winRate * 0.65 + Math.min(35, (s.perfectWins + s.clutchWins) * 7)))
      : 0;
  const avgTurns = totalDuels > 0 ? s.totalTurns / totalDuels : 0;
  const speedScore =
    totalDuels > 0
      ? Math.min(100, Math.max(15, Math.round(100 - Math.max(0, avgTurns - 4) * 5 + s.blitzWins * 6)))
      : 0;

  // Collection score based on unique cards owned
  const uniqueOwnedIds = new Set<number>();
  for (const key of Object.keys(profile.inventory)) {
    if ((profile.inventory[key] || 0) > 0) {
      const cid = Number(key.split(':')[0]);
      const card = idx.byAnyId.get(cid);
      if (card) uniqueOwnedIds.add(card.id);
    }
  }
  const collectionScore = Math.min(
    100,
    Math.round((uniqueOwnedIds.size / Math.max(1, totalUniqueCards)) * 100)
  );
  const masteryScore = Math.min(
    100,
    Math.round(((profile.rank - 1) / 6) * 55 + Math.min(45, s.bestWinStreak * 6 + profile.totalWins * 1.5))
  );

  return {
    title_vi,
    title_en,
    subtitle_vi,
    subtitle_en,
    color,
    ratings: [
      { key: 'offense', label_vi: 'Tấn Công', label_en: 'Offense', value: offenseScore, color: '#ff7d66' },
      { key: 'resilience', label_vi: 'Bền Bỉ', label_en: 'Resilience', value: resilienceScore, color: '#6ee89a' },
      { key: 'speed', label_vi: 'Tốc Độ', label_en: 'Speed', value: speedScore, color: '#69cfff' },
      { key: 'collection', label_vi: 'Sưu Tập', label_en: 'Collection', value: collectionScore, color: '#d896ff' },
      { key: 'mastery', label_vi: 'Chinh Phục', label_en: 'Mastery', value: masteryScore, color: '#f5d16c' },
    ],
    preferredAttr,
    deckMix: {
      monsters,
      spells,
      traps,
      total: totalMix,
      monsterPct,
      spellPct,
      trapPct,
    },
  };
}

export interface HeadToHeadEntry {
  character: CharacterDef;
  duels: number;
  wins: number;
  losses: number;
  draws: number;
  winRate: number;
  cleared: boolean;
  lastPlayedAt?: string;
}

export interface OpponentHighlights {
  favoriteRival: HeadToHeadEntry | null;
  nemesis: HeadToHeadEntry | null;
  headToHead: HeadToHeadEntry[];
  clearedCount: number;
  totalOpponents: number;
}

export function computeOpponentHighlights(
  profile: ProfileData,
  campaign: CampaignData
): OpponentHighlights {
  const s = ensurePlayerStats(profile.stats);
  const headToHead: HeadToHeadEntry[] = [];
  let clearedCount = 0;

  for (const ch of campaign.characters) {
    const rec = s.opponentStats[ch.id];
    const legacyWins = profile.characterWins[ch.id] || 0;
    const wins = Math.max(rec?.wins || 0, legacyWins);
    const losses = rec?.losses || 0;
    const draws = rec?.draws || 0;
    const duels = Math.max(rec?.duels || 0, wins + losses + draws);
    const cleared = Boolean(profile.campaignCleared?.[ch.id] || wins > 0);
    if (cleared) clearedCount++;

    if (duels > 0) {
      headToHead.push({
        character: ch,
        duels,
        wins,
        losses,
        draws,
        winRate: duels > 0 ? Math.round((wins / duels) * 1000) / 10 : 0,
        cleared,
        lastPlayedAt: rec?.lastPlayedAt,
      });
    }
  }

  headToHead.sort((a, b) => {
    if (b.duels !== a.duels) return b.duels - a.duels;
    return b.wins - a.wins;
  });

  const withWins = [...headToHead].filter((e) => e.wins > 0).sort((a, b) => b.wins - a.wins || b.duels - a.duels);
  const withLosses = [...headToHead]
    .filter((e) => e.losses > 0)
    .sort((a, b) => b.losses - a.losses || a.winRate - b.winRate);

  return {
    favoriteRival: withWins[0] || null,
    nemesis: withLosses[0] || null,
    headToHead,
    clearedCount,
    totalOpponents: campaign.characters.length,
  };
}

export interface RarityTierBreakdown {
  tier: Rarity;
  owned: number;
  total: number;
  pct: number;
}

export interface CollectionBreakdown {
  tiers: RarityTierBreakdown[];
  unlockedUnique: number;
  totalUnique: number;
  pct: number;
  unlockedAltArts: number;
  totalAltArts: number;
  totalCopies: number;
  estimatedDpValue: number;
}

export function computeCollectionBreakdown(
  catalog: CatalogData,
  inventory: Record<string, number>
): CollectionBreakdown {
  const baseStats = getCollectionStats(catalog, inventory);
  const tierOwned: Record<Rarity, number> = { C: 0, B: 0, A: 0, S: 0, SS: 0, SSS: 0 };
  const tierTotal: Record<Rarity, number> = { C: 0, B: 0, A: 0, S: 0, SS: 0, SSS: 0 };
  let estimatedDpValue = 0;

  for (const c of catalog.cards) {
    const r = normalizeRarity(c.rarity);
    tierTotal[r]++;
    const ownedCount = getOwnedCountForCard(c, inventory);
    if (ownedCount > 0) {
      tierOwned[r]++;
    }
    const baseCopies = FINISH_ORDER.reduce((sum, f) => sum + (inventory[invKey(c.id, f)] || 0), 0);
    estimatedDpValue += baseCopies * (RARITY_META[r]?.traderPrice || 30);

    for (const altId of c.alt_ids || []) {
      const altCopies = FINISH_ORDER.reduce((sum, f) => sum + (inventory[invKey(altId, f)] || 0), 0);
      if (altCopies > 0) {
        const altRarity = normalizeRarity(c.alt_rarities?.[String(altId)] || 'SS');
        estimatedDpValue += altCopies * (RARITY_META[altRarity]?.traderPrice || 520);
      }
    }
  }

  const tiers: RarityTierBreakdown[] = RARITY_DESC.map((tier) => {
    const owned = tierOwned[tier];
    const total = tierTotal[tier];
    const pct = total > 0 ? Math.round((owned / total) * 100) : 0;
    return { tier, owned, total, pct };
  });

  return {
    tiers,
    unlockedUnique: baseStats.unlockedUnique,
    totalUnique: baseStats.totalUnique,
    pct: baseStats.pct,
    unlockedAltArts: baseStats.unlockedAltArts,
    totalAltArts: baseStats.totalAltArts,
    totalCopies: baseStats.totalCopies,
    estimatedDpValue,
  };
}

export type AchievementCategory = 'combat' | 'tactics' | 'campaign' | 'journey' | 'collection' | 'economy' | 'worlds';
export type AchievementTier = 'bronze' | 'silver' | 'gold' | 'millennium';

export interface AchievementItem {
  id: string;
  category: AchievementCategory;
  tier: AchievementTier;
  rewardDp: number;
  icon: string;
  title_vi: string;
  title_en: string;
  desc_vi: string;
  desc_en: string;
  unlocked: boolean;
  claimed: boolean;
  progressLabel: string;
  pct: number;
}

export function computeAchievements(
  profile: ProfileData,
  campaign: CampaignData,
  catalog: CatalogData
): AchievementItem[] {
  const s = ensurePlayerStats(profile.stats);
  const col = getCollectionStats(catalog, profile.inventory);
  const totalDuels = profile.totalWins + profile.totalLosses + s.totalDraws;
  const winRate = totalDuels > 0 ? (profile.totalWins / totalDuels) * 100 : 0;
  const claimedSet = new Set(profile.claimedAchievements || []);
  const jr: JourneyRecords = profile.journey?.records ?? { runs: 0, wins: 0, losses: 0, bestFloor: 0, bestWinLp: 0, mostFightsWon: 0 };

  const meta = profile.journey?.meta;
  const chaptersWon = Object.entries(meta?.wins ?? {}).reduce((a, [id, n]) => a + (id === 'classic' ? 0 : n), 0);
  const endgames = Object.values(meta?.puzzles ?? {}).filter((x) => x.won).length;
  const letters = profile.mail ? answeredCount(profile.mail) : 0;
  const cups = profile.draft?.stats.won ?? [0, 0, 0];

  const byId = new Map<number, CardEntry>();
  let uniqueSssOwned = 0;
  for (const c of catalog.cards) {
    byId.set(c.id, c);
    if (normalizeRarity(c.rarity) === 'SSS' && getOwnedCountForCard(c, profile.inventory) > 0) {
      uniqueSssOwned += 1;
    }
  }

  const owns = (cardId: number): boolean => {
    const c = byId.get(cardId);
    return c ? getOwnedCountForCard(c, profile.inventory) > 0 : false;
  };
  const countOwned = (ids: number[]): number => ids.reduce((acc, id) => acc + (owns(id) ? 1 : 0), 0);

  const exodiaCount = countOwned([33396948, 70903634, 7902349, 8124921, 44519536]);
  const godsCount = countOwned([10000000, 10000010, 10000020]);
  const acesCount = countOwned([89631139, 46986414, 74677422]);
  const trinityCount = countOwned([55144522, 79571449, 44763025]);
  const chaosCount = countOwned([72989439, 82301904]);
  const goatComboCount = countOwned([73915051, 46411259, 63519819]);
  const toonMonstersCount = countOwned([53183600, 59383041, 79875176, 42386471, 15270885, 16392422, 65458948, 91842653]);
  const toonSetScore = (owns(15259703) ? 1 : 0) + (owns(89997728) ? 1 : 0) + Math.min(3, toonMonstersCount);

  const pct10Goal = Math.ceil(col.totalUnique * 0.1);
  const pct25Goal = Math.ceil(col.totalUnique * 0.25);
  const pct50Goal = Math.ceil(col.totalUnique * 0.5);
  const pct80Goal = Math.ceil(col.totalUnique * 0.8);

  const clearedOpponents = campaign.characters.filter(
    (ch) => profile.campaignCleared?.[ch.id] || (profile.characterWins[ch.id] || 0) > 0
  ).length;
  const bonusMasters = campaign.characters.filter((ch) => ch.is_bonus_master);
  const clearedMasters = bonusMasters.filter(
    (ch) => profile.campaignCleared?.[ch.id] || (profile.characterWins[ch.id] || 0) > 0
  ).length;

  const mk = (
    id: string,
    category: AchievementCategory,
    tier: AchievementTier,
    rewardDp: number,
    icon: string,
    title_vi: string,
    title_en: string,
    desc_vi: string,
    desc_en: string,
    current: number,
    target: number,
    unlockedOverride?: boolean,
    progressOverride?: string
  ): AchievementItem => {
    const unlocked = unlockedOverride !== undefined ? unlockedOverride : current >= target;
    const clamped = Math.min(target, Math.max(0, current));
    return {
      id,
      category,
      tier,
      rewardDp,
      icon,
      title_vi,
      title_en,
      desc_vi,
      desc_en,
      unlocked,
      claimed: unlocked && claimedSet.has(id),
      progressLabel: progressOverride ?? `${clamped.toLocaleString(numLang.id)}/${target.toLocaleString(numLang.id)}`,
      pct: unlocked ? 100 : Math.min(99, Math.round((clamped / Math.max(1, target)) * 100)),
    };
  };

  return [
    // === COMBAT (13) ===
    mk('first_victory', 'combat', 'bronze', 150, '⚔', 'Chiến Thắng Đầu Tiên', 'First Victory', 'Giành chiến thắng đầu tiên trong đấu trường', 'Win your very first duel', profile.totalWins, 1),
    mk('wins_10', 'combat', 'bronze', 250, '🗡', 'Đấu Sĩ Khởi Hành', 'Seasoned Duelist', 'Thắng tổng cộng 10 trận đấu', 'Win 10 total duels', profile.totalWins, 10),
    mk('wins_25', 'combat', 'silver', 450, '🛡', 'Chiến Binh Đấu Trường', 'Arena Veteran', 'Thắng tổng cộng 25 trận đấu', 'Win 25 total duels', profile.totalWins, 25),
    mk('wins_50', 'combat', 'gold', 800, '🔱', 'Bá Chủ Sàn Đấu', 'Duel Overlord', 'Thắng tổng cộng 50 trận đấu', 'Win 50 total duels', profile.totalWins, 50),
    mk('wins_100', 'combat', 'millennium', 1500, '👑', 'Huyền Thoại Bất Bại', 'Centurion Champion', 'Thắng tổng cộng 100 trận đấu', 'Win 100 total duels', profile.totalWins, 100),
    mk('win_streak_3', 'combat', 'bronze', 200, '🔥', 'Chuỗi Thắng 3 Trận', '3-Win Streak', 'Thắng liên tiếp 3 trận không thua', 'Win 3 duels in a row', s.bestWinStreak, 3),
    mk('win_streak_5', 'combat', 'silver', 450, '🔥', 'Chuỗi Thắng 5 Trận', '5-Win Streak', 'Thắng liên tiếp 5 trận đấu không thua', 'Win 5 duels in a row', s.bestWinStreak, 5),
    mk('win_streak_10', 'combat', 'millennium', 1200, '☄', 'Chuỗi Thắng Bất Tử (10)', 'Unstoppable 10-Streak', 'Thắng liên tiếp 10 trận đấu không thua', 'Win 10 duels in a row', s.bestWinStreak, 10),
    mk(
      'high_winrate', 'combat', 'gold', 700, '🎯',
      'Bậc Thầy Chiến Thuật', 'Master Tactician',
      'Đạt tỉ lệ thắng ≥ 70% (tối thiểu 10 trận)', 'Reach ≥ 70% win rate (min 10 duels)',
      totalDuels < 10 ? totalDuels : Math.round(winRate),
      totalDuels < 10 ? 10 : 70,
      totalDuels >= 10 && winRate >= 70,
      totalDuels >= 10 ? `${Math.round(winRate)}% / 70%` : `${totalDuels}/10`
    ),
    mk('flawless_win', 'combat', 'silver', 350, '🌟', 'Chiến Thắng Hoàn Hảo', 'Flawless Victory', 'Thắng trận mà không mất LP nào (Full 8000 LP)', 'Win a duel with full 8000 LP intact', s.perfectWins, 1),
    mk('flawless_5', 'combat', 'gold', 850, '✨', 'Bất Khả Xâm Phạm (5)', 'Untouchable (5)', 'Đạt 5 trận thắng giữ nguyên 8000 LP', 'Achieve 5 flawless 8000 LP victories', s.perfectWins, 5),
    mk('clutch_win', 'combat', 'silver', 350, '💎', 'Lội Ngược Dòng', 'Heart of the Cards', 'Giành chiến thắng khi LP còn ≤ 2000', 'Win a duel with 2000 LP or less remaining', s.clutchWins, 1),
    mk('clutch_5', 'combat', 'gold', 850, '💢', 'Vua Lật Kèo (5)', 'Comeback King (5)', 'Lội ngược dòng thắng 5 trận khi LP ≤ 2000', 'Win 5 clutch duels at ≤ 2000 LP', s.clutchWins, 5),

    // === TACTICS (17) ===
    mk('blitz_win', 'tactics', 'bronze', 250, '⚡', 'Hạ Gục Chớp Nhoáng', 'Blitz Finisher', 'Chiến thắng trận đấu trong ≤ 5 lượt', 'Win a duel in 5 turns or fewer', s.blitzWins, 1),
    mk('blitz_10', 'tactics', 'gold', 750, '⚡', 'Tia Chớp Vàng (10)', 'Speed Blitz Master', 'Đạt 10 chiến thắng chớp nhoáng (≤ 5 lượt)', 'Achieve 10 blitz victories (≤ 5 turns)', s.blitzWins, 10),
    mk('marathon_duel', 'tactics', 'silver', 350, '⏳', 'Trận Chiến Trường Kỳ', 'Marathon Duelist', 'Tham gia một trận đấu kéo dài ≥ 15 lượt', 'Complete a duel lasting 15+ turns', s.longestDuelTurns, 15),
    mk('marathon_25', 'tactics', 'gold', 700, '🕰', 'Đại Chiến Bền Bỉ (25)', 'Endurance Legend', 'Tham gia một trận đấu kéo dài ≥ 25 lượt', 'Complete an epic duel lasting 25+ turns', s.longestDuelTurns, 25),
    mk('heavy_hit', 'tactics', 'bronze', 250, '💥', 'Đòn Đánh Hủy Diệt', 'Heavy Hitter', 'Gây sát thương đơn ≥ 3,000 trong 1 đòn', 'Deal 3,000+ damage in a single hit', s.highestSingleHit, 3000),
    mk('colossal_hit', 'tactics', 'silver', 500, '☄', 'Nhát Chém Phá Trời', 'Colossal Strike', 'Gây sát thương đơn ≥ 5,000 trong 1 đòn', 'Deal 5,000+ damage in a single hit', s.highestSingleHit, 5000),
    mk('god_slayer_hit', 'tactics', 'millennium', 1200, '🌩', 'Sức Mạnh Thần Linh', 'Divine Overkill', 'Gây sát thương đơn ≥ 8,000 trong 1 đòn (OTK)', 'Deal 8,000+ damage in a single hit', s.highestSingleHit, 8000),
    mk('total_dmg_100k', 'tactics', 'silver', 400, '💢', 'Bão Táp Sát Thương (100K)', '100K Damage Dealt', 'Gây tổng cộng 100,000 sát thương', 'Deal 100,000 cumulative battle damage', s.totalDamageDealt, 100000),
    mk('total_dmg_500k', 'tactics', 'gold', 900, '🌋', 'Hủy Diệt Toàn Cầu (500K)', '500K Damage Dealt', 'Gây tổng cộng 500,000 sát thương', 'Deal 500,000 cumulative battle damage', s.totalDamageDealt, 500000),
    mk('summoner_50', 'tactics', 'bronze', 250, '🐉', 'Triệu Hồi Sư (50)', 'Monster Summoner', 'Triệu hồi tổng cộng 50 quái thú trong trận', 'Summon 50 monsters in duels', s.monstersSummoned, 50),
    mk('summoner_250', 'tactics', 'gold', 700, '🐲', 'Chúa Tể Triệu Hồi (250)', 'Grand Summoner', 'Triệu hồi tổng cộng 250 quái thú trong trận', 'Summon 250 monsters in duels', s.monstersSummoned, 250),
    mk('spell_master_50', 'tactics', 'silver', 400, '🎩', 'Đại Pháp Sư (50 Phép)', 'Archmage of Spells', 'Kích hoạt 50 lá Bài Phép trong trận', 'Activate 50 Spell Cards in duels', s.spellsActivated, 50),
    mk('trap_master_30', 'tactics', 'silver', 400, '🕸', 'Bậc Thầy Phục Kích (30 Bẫy)', 'Trap Mastermind', 'Kích hoạt 30 lá Bài Bẫy trong trận', 'Activate 30 Trap Cards in duels', s.trapsActivated, 30),
    mk('destroyer_100', 'tactics', 'gold', 650, '💀', 'Thợ Săn Quái Thú (100)', 'Monster Slayer', 'Tiêu diệt 100 quái thú của đối thủ', 'Destroy 100 opponent monsters', s.monstersDestroyed, 100),
    mk('card_drawer_200', 'tactics', 'silver', 400, '🃏', 'Cỗ Máy Rút Bài (200)', 'Draw Engine', 'Rút tổng cộng 200 lá bài trong khi đấu', 'Draw 200 cards during duels', s.cardsDrawn, 200),
    mk('bo3_champion', 'tactics', 'silver', 450, '⚖', 'Chuyên Gia Match BO3 (5)', 'BO3 Competitor', 'Thắng 5 trận thể thức Match (BO3 + Side)', 'Win 5 Match (BO3 + Side) duels', s.matchModeWins, 5),
    mk('bo3_legend', 'tactics', 'millennium', 1100, '🏅', 'Nhà Vô Địch Giải Đấu (20)', 'BO3 Tournament Pro', 'Thắng 20 trận thể thức Match (BO3 + Side)', 'Win 20 Match (BO3 + Side) duels', s.matchModeWins, 20),

    // === CAMPAIGN (8) ===
    mk('rank_3', 'campaign', 'bronze', 300, '🏙', 'Tiến Vào Battle City', 'Battle City Entrant', 'Đạt Hạng 3 trong lộ trình Chiến Dịch', 'Reach Campaign Rank 3', profile.rank, 3),
    mk('rank_5', 'campaign', 'silver', 550, '👁', 'Người Gác Đền Bóng Tối', 'Shadow Keeper', 'Đạt Hạng 5 trong lộ trình Chiến Dịch', 'Reach Campaign Rank 5', profile.rank, 5),
    mk('campaign_conqueror', 'campaign', 'gold', 1000, '🏆', 'Chinh Phục Học Viện & Ngai Vàng', 'Campaign Conqueror', 'Đạt Hạng 8 — Học Viện Đấu Bài (GX)', 'Reach Rank 8 — Duel Academy', profile.rank, 8),
    mk('rank_10_apex', 'campaign', 'millennium', 2000, '🌌', 'Vực Thẳm Tháng 4/2005', 'Apex of Goat Format', 'Đạt Hạng tối đa 10 và chạm trán Kẻ Vô Danh', 'Reach max Rank 10 and face The Phantom Duelist', profile.rank, 10),
    mk('clear_10_opponents', 'campaign', 'silver', 500, '🎖', 'Kẻ Thách Thức Danh Tiếng', 'Rival Challenger', 'Đánh bại ít nhất 10 đối thủ khác nhau', 'Defeat 10 unique Campaign opponents', clearedOpponents, Math.min(10, campaign.characters.length)),
    mk('clear_all_opponents', 'campaign', 'millennium', 1500, '👑', 'Độc Cô Cầu Bại', 'All Rivals Conquered', 'Đánh bại toàn bộ đối thủ trong Chiến Dịch', 'Defeat every single Campaign opponent', clearedOpponents, campaign.characters.length),
    mk('beat_bonus_master', 'campaign', 'gold', 700, '☀', 'Khiêu Chiến Huyền Thoại', 'Master Challenger', 'Đánh bại ít nhất 1 Đấu Sư Huyền Thoại (Boss)', 'Defeat at least 1 Bonus Legend Master', clearedMasters, Math.min(1, bonusMasters.length)),
    mk('beat_all_masters', 'campaign', 'millennium', 1500, '🌌', 'Truyền Nhân Pharaoh', 'Pharaoh Successor', 'Đánh bại toàn bộ Đấu Sư Huyền Thoại', 'Defeat all Bonus Legend Masters', clearedMasters, Math.max(1, bonusMasters.length)),
    mk('free_duel_15', 'campaign', 'silver', 450, '⚡', 'Cao Thủ Đấu Tự Do (15)', 'Free Duel Regular', 'Thắng 15 trận trong chế độ Đấu Tự Do', 'Win 15 Free Duels', s.freeDuelWins, 15),

    // === COLLECTION & GOAT SETS (15) ===
    mk('collector_10', 'collection', 'bronze', 250, '📚', 'Người Khởi Đầu Sưu Tập', 'Budding Collector', 'Sở hữu 10% tổng số thẻ bài trong Catalog', 'Collect 10% of all unique cards', col.unlockedUnique, pct10Goal),
    mk('collector_25', 'collection', 'silver', 450, '📖', 'Nhà Sưu Tập Tập Sự', 'Card Collector', 'Sở hữu 25% tổng số thẻ bài trong Catalog', 'Collect 25% of all unique cards', col.unlockedUnique, pct25Goal),
    mk('collector_50', 'collection', 'gold', 900, '🏛', 'Thư Viện Hoàng Gia', 'Master Collector', 'Sở hữu 50% tổng số thẻ bài trong Catalog', 'Collect 50% of all unique cards', col.unlockedUnique, pct50Goal),
    mk('collector_80', 'collection', 'millennium', 1500, '🏺', 'Kho Tàng Ngàn Năm (80%)', 'Millennium Archive', 'Sở hữu 80% tổng số thẻ bài trong Catalog', 'Collect 80% of all unique cards', col.unlockedUnique, pct80Goal),
    mk('legend_hunter', 'collection', 'silver', 350, '✨', 'Thợ Săn Huyền Thoại', 'Legend Hunter', 'Sở hữu ít nhất 1 thẻ SSS hoặc Alt-Art hiếm', 'Own at least 1 SSS or Alt-Art card', (uniqueSssOwned > 0 || col.unlockedAltArts > 0) ? 1 : 0, 1),
    mk('sss_collector_10', 'collection', 'gold', 850, '🌠', 'Chủ Nhân Thánh Vật (10 SSS)', 'Relic Bearer (10 SSS)', 'Sở hữu 10 lá bài bậc SSS khác nhau', 'Own 10 unique SSS-tier cards', uniqueSssOwned, 10),
    mk('alt_art_5', 'collection', 'silver', 450, '🖼', 'Người Yêu Tranh Hiếm (5 Alt)', 'Alt-Art Aficionado (5)', 'Sở hữu 5 phiên bản Alt-Art khác nhau', 'Collect 5 unique Alt-Art artworks', col.unlockedAltArts, 5),
    mk('alt_art_20', 'collection', 'millennium', 1300, '🎨', 'Bảo Tàng Nghệ Thuật (20 Alt)', 'Grand Art Gallery (20)', 'Sở hữu 20 phiên bản Alt-Art khác nhau', 'Collect 20 unique Alt-Art artworks', col.unlockedAltArts, 20),
    mk('exodia_complete', 'collection', 'millennium', 1400, '🔱', 'Triệu Hồi Exodia!', 'Exodia Obliterate!', 'Thu thập đủ 5 mảnh Exodia Bị Phong Ấn', 'Collect all 5 pieces of Exodia the Forbidden One', exodiaCount, 5),
    mk('egyptian_gods', 'collection', 'millennium', 1500, '☀', 'Ba Vị Thần Ai Cập', 'Three Egyptian Gods', 'Sở hữu cả Obelisk, Ra và Slifer', 'Own Obelisk, Winged Dragon of Ra, and Slifer', godsCount, 3),
    mk('iconic_aces', 'collection', 'gold', 800, '🐉', 'Tam Đại Huyền Thoại DM', 'Original Trio Aces', 'Sở hữu Rồng Trắng, Phù Thủy Áo Đen & Rồng Đen', 'Own Blue-Eyes, Dark Magician, and Red-Eyes', acesCount, 3),
    mk('goat_trinity', 'collection', 'gold', 750, '🏺', 'Bộ Ba Phép Thuật Goat', 'Holy Trinity of 2005', 'Sở hữu Pot of Greed, Graceful Charity & Delinquent Duo', 'Own Pot of Greed, Graceful Charity & Delinquent Duo', trinityCount, 3),
    mk('chaos_envoys', 'collection', 'gold', 750, '🌓', 'Sứ Giả Hỗn Mang', 'Envoys of Chaos', 'Sở hữu cả BLS - Envoy và Chaos Emperor Dragon', 'Own both BLS - Envoy and Chaos Emperor Dragon', chaosCount, 2),
    mk('goat_control_combo', 'collection', 'silver', 500, '🐐', 'Kỹ Nghệ Goat Control', 'Goat Control Artisan', 'Sở hữu Scapegoat, Metamorphosis & Thousand-Eyes Restrict', 'Own Scapegoat, Metamorphosis & Thousand-Eyes Restrict', goatComboCount, 3),
    mk('toon_collector', 'collection', 'silver', 500, '📖', 'Thế Giới Hoạt Hình Toon', 'Toon World Curator', 'Sở hữu Toon World, Toon Table of Contents & ≥ 3 quái Toon', 'Own Toon World, Toon Table of Contents & 3+ Toon monsters', toonSetScore, 5),

    // === ECONOMY & CRAFT (6) ===
    mk('pack_opener', 'economy', 'bronze', 250, '🎴', 'Tay Khui Pack Đam Mê (10)', 'Booster Enthusiast', 'Mở tổng cộng ít nhất 10 Booster Pack', 'Open at least 10 Booster Packs', s.packsOpened, 10),
    mk('pack_opener_50', 'economy', 'silver', 500, '📦', 'Thợ Săn Pack Chuyên Nghiệp', 'Pack Collector (50)', 'Mở tổng cộng ít nhất 50 Booster Pack', 'Open at least 50 Booster Packs', s.packsOpened, 50),
    mk('pack_opener_200', 'economy', 'millennium', 1200, '💫', 'Đại Gia Khui Pack (200)', 'Pack Tycoon (200)', 'Mở tổng cộng ít nhất 200 Booster Pack', 'Open at least 200 Booster Packs', s.packsOpened, 200),
    mk('trader_regular', 'economy', 'silver', 400, '⚖', 'Khách Quen Đổi Bài Lẻ', 'Card Trader Patron', 'Mua 10 lá bài từ Bàn Trao Đổi Bài Lẻ', 'Purchase 10 singles from the Card Trader', s.traderPurchases, 10),
    mk('dp_tycoon', 'economy', 'gold', 800, '🤑', 'Tỉ Phú Duel Points (50K)', 'DP Millionaire (50K)', 'Kiếm tích lũy tổng cộng 50,000 DP', 'Earn 50,000 cumulative DP', s.totalDpEarned, 50000),
    mk('deck_architect', 'economy', 'bronze', 250, '🗂', 'Kiến Trúc Sư Bộ Bài', 'Deck Architect', 'Xây dựng và lưu ít nhất 5 bộ bài trong hồ sơ', 'Build and save at least 5 decks in your profile', profile.decks.length, 5),

    // === WORLDS: the torn book, the letters, the draft table, the odd duel (15) ===
    mk('w_lands_4', 'worlds', 'bronze', 250, '🗺', 'Người Đi Lạc', 'Pleasantly Lost', 'Đặt chân tới 4 vùng đất', 'Set foot in 4 lands', meta?.regions.length ?? 0, 4),
    mk('w_lands_16', 'worlds', 'gold', 1000, '🌍', 'Đi Hết Tấm Bản Đồ', 'Off the Map', 'Đặt chân tới cả 16 vùng đất', 'Set foot in all 16 lands', meta?.regions.length ?? 0, REGIONS.length),
    mk('w_chapter', 'worlds', 'silver', 600, '📖', 'Lật Trang', 'Turning the Page', 'Thắng 1 chương của Cuốn sách rách', 'Win 1 chapter of the Torn Book', chaptersWon, 1),
    mk('w_chapter_10', 'worlds', 'millennium', 2000, '🖋', 'Đồng Tác Giả', 'Co-Author', 'Thắng 10 chương của Cuốn sách rách', 'Win 10 chapters of the Torn Book', chaptersWon, 10),
    mk('w_relics_20', 'worlds', 'gold', 800, '🏺', 'Túi Thần Kỳ', 'Deep Pockets', 'Tìm thấy 20 cổ vật khác nhau', 'Find 20 different relics', meta?.relics.length ?? 0, 20),
    mk('w_endgames_8', 'worlds', 'silver', 500, '♟', 'Nghĩ Trước Một Nước', 'One Move Ahead', 'Giải 8 ván Cờ thế', 'Solve 8 Endgames', endgames, 8),
    mk('w_endgames_24', 'worlds', 'millennium', 1600, '♚', 'Nghĩ Trước Mọi Nước', 'Every Move Ahead', 'Giải cả 24 ván Cờ thế', 'Solve all 24 Endgames', endgames, 24),
    mk('w_raid', 'worlds', 'gold', 1000, '💀', 'Khó Tiêu', 'Indigestible', 'Hạ cả 5 mặt của Kẻ Nuốt Trang trong một tuần', 'Bring down all 5 faces of the Page Eater in one week', meta?.raidWins ?? 0, 1),
    mk('w_letters_5', 'worlds', 'bronze', 300, '✉', 'Chữ Đẹp', 'Good Handwriting', 'Trả lời 5 lá thư', 'Answer 5 letters', letters, 5),
    mk('w_letters_30', 'worlds', 'silver', 800, '📮', 'Quen Mặt Bưu Tá', 'On First Names with the Postman', 'Trả lời 30 lá thư', 'Answer 30 letters', letters, 30),
    mk('w_friends_8', 'worlds', 'gold', 1000, '💌', 'Bạn Bốn Phương', 'Friends Everywhere', 'Nhận bài tặng của 8 bạn thư', 'Receive the cards of 8 pen friends', profile.mail?.gifts.length ?? 0, 8),
    mk('w_friends_32', 'worlds', 'millennium', 3000, '📬', 'Ai Cũng Quý', 'Everybody Writes Back', 'Nhận bài tặng của cả 32 bạn thư', 'Receive the cards of all 32 pen friends', profile.mail?.gifts.length ?? 0, WRITERS.length),
    mk('w_odd_all', 'worlds', 'gold', 1200, '🎲', 'Luật Là Để Đọc', 'Read the Rules', 'Sưu tập đủ tem của mọi Trò Lạ', 'Collect the stamp of every Odd Duel', profile.odd?.stamps.length ?? 0, ODDS.length),
    mk('w_cup', 'worlds', 'gold', 900, '🏆', 'Nhặt Là Trúng', 'Good Picks', 'Vô địch 1 cúp ở Bàn draft', 'Win a cup at the Draft Table', cups[0] + cups[1] + cups[2], 1),
    mk('w_cup_top', 'worlds', 'millennium', 1800, '🥇', 'Bàn Của Các Cao Thủ', 'The High Table', 'Vô địch cúp ở bàn khó nhất', 'Win a cup at the hardest table', cups[2], 1),

    // === JOURNEY (14) ===
    mk('j_first_run', 'journey', 'bronze', 150, '🧭', 'Bước Chân Lữ Khách', 'First Steps', 'Hoàn thành (thắng hoặc thua) 1 Hành Trình', 'Finish (win or lose) 1 Journey', jr.runs, 1),
    mk('j_runs_10', 'journey', 'silver', 400, '🥾', 'Lữ Khách Bền Bỉ', 'Seasoned Traveler', 'Hoàn thành 10 Hành Trình', 'Finish 10 Journeys', jr.runs, 10),
    mk('j_runs_30', 'journey', 'gold', 800, '🗺', 'Kẻ Lang Thang Bất Tận', 'Endless Wanderer', 'Hoàn thành 30 Hành Trình', 'Finish 30 Journeys', jr.runs, 30),
    mk('j_floor_6', 'journey', 'bronze', 250, '🥾', 'Vượt Qua Chân Núi', 'Past the Foothills', 'Đặt chân tới tầng 6 trong một Hành Trình', 'Reach floor 6 in a Journey', jr.bestFloor, 6),
    mk('j_floor_12', 'journey', 'silver', 450, '⛰', 'Giữa Đường Thiên Lý', 'Halfway There', 'Đặt chân tới tầng 12 trong một Hành Trình', 'Reach floor 12 in a Journey', jr.bestFloor, 12),
    mk('j_floor_18', 'journey', 'gold', 750, '🏔', 'Sát Đỉnh Vinh Quang', 'Near the Summit', 'Đặt chân tới tầng 18 trong một Hành Trình', 'Reach floor 18 in a Journey', jr.bestFloor, 18),
    mk('j_first_win', 'journey', 'millennium', 1500, '🏁', 'Chinh Phục Hành Trình', 'Journey Conqueror', 'Thắng trọn vẹn một Hành Trình', 'Win a whole Journey', jr.wins, 1),
    mk('j_wins_5', 'journey', 'millennium', 2500, '🌠', 'Huyền Thoại Lữ Hành', 'Legend of the Road', 'Thắng 5 Hành Trình', 'Win 5 Journeys', jr.wins, 5),
    mk('j_streak_2', 'journey', 'millennium', 2000, '♾', 'Không Thể Cản Bước', 'Unstoppable Road', 'Thắng 2 Hành Trình liên tiếp', 'Win 2 Journeys in a row', jr.bestStreak ?? 0, 2),
    mk('j_fights_50', 'journey', 'silver', 450, '⚔', 'Lưỡi Kiếm Dọc Đường (50)', 'Roadside Blade (50)', 'Thắng 50 trận thường trong Hành Trình', 'Win 50 regular Journey duels', jr.totals?.fights ?? 0, 50),
    mk('j_elites_15', 'journey', 'gold', 700, '💀', 'Thợ Săn Tinh Anh (15)', 'Elite Hunter (15)', 'Đánh bại 15 đối thủ Tinh Anh', 'Defeat 15 Elite opponents', jr.totals?.elites ?? 0, 15),
    mk('j_bosses_5', 'journey', 'gold', 800, '👑', 'Kẻ Hạ Bệ Trùm (5)', 'Bossbreaker (5)', 'Đánh bại 5 Trùm trong Hành Trình', 'Defeat 5 Journey bosses', jr.totals?.bosses ?? 0, 5),
    mk('j_mods_100', 'journey', 'silver', 500, '✦', 'Thợ Rèn Ấn Chú (100)', 'Runesmith (100)', 'Thêm tổng cộng 100 modify vào bài', 'Add 100 modifiers to cards in total', jr.totals?.mods ?? 0, 100),
    mk('j_gold_5000', 'journey', 'silver', 400, '👛', 'Túi Vàng Lữ Khách', "Traveler's Purse", 'Kiếm tổng cộng 5,000 vàng trong Hành Trình', 'Earn 5,000 gold across Journeys', jr.totals?.gold ?? 0, 5000),
  ];
}

export function formatDurationHuman(sec: number, lang: Language): string {
  if (!sec || sec <= 0) return lang === 'vi' ? '0 giây' : '0s';
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = sec % 60;
  if (h > 0) return lang === 'vi' ? `${h}g ${m}p` : `${h}h ${m}m`;
  if (m > 0) return lang === 'vi' ? `${m}p ${s}s` : `${m}m ${s}s`;
  return lang === 'vi' ? `${s} giây` : `${s}s`;
}

export function formatShortDate(iso: string | undefined, lang: Language): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString(lang === 'vi' ? 'vi-VN' : 'en-US', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });
}
