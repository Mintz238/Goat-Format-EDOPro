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
  OpponentRecord,
  PlayerStats,
  ProfileData,
  Rarity,
  RecentMatchEntry,
} from '../types';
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
  };
}

export interface RecordDuelInput {
  deck: DeckData;
  character: CharacterDef;
  source: 'campaign' | 'free_duel';
  matchMode: boolean;
  result: DuelResult;
  dpEarned: number;
  idx: CatalogIndex;
}

export function recordDuelInStats(
  prevStats: Partial<PlayerStats> | undefined,
  input: RecordDuelInput
): PlayerStats {
  const s = ensurePlayerStats(prevStats);
  const { deck, character, source, matchMode, result, dpEarned, idx } = input;
  const now = new Date().toISOString();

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
  };
  s.recentMatches = [entry, ...s.recentMatches].slice(0, 20);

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

export interface AchievementItem {
  id: string;
  icon: string;
  title_vi: string;
  title_en: string;
  desc_vi: string;
  desc_en: string;
  unlocked: boolean;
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

  let hasSssOrAlt = false;
  for (const c of catalog.cards) {
    const r = normalizeRarity(c.rarity);
    if (r === 'SSS' && getOwnedCountForCard(c, profile.inventory) > 0) {
      hasSssOrAlt = true;
      break;
    }
    for (const altId of c.alt_ids || []) {
      if (FINISH_ORDER.some((f) => (profile.inventory[invKey(altId, f)] || 0) > 0)) {
        hasSssOrAlt = true;
        break;
      }
    }
    if (hasSssOrAlt) break;
  }

  const pct25Goal = Math.ceil(col.totalUnique * 0.25);
  const pct50Goal = Math.ceil(col.totalUnique * 0.5);
  const clearedOpponents = campaign.characters.filter(
    (ch) => profile.campaignCleared?.[ch.id] || (profile.characterWins[ch.id] || 0) > 0
  ).length;

  return [
    {
      id: 'first_victory',
      icon: '⚔',
      title_vi: 'Chiến Thắng Đầu Tiên',
      title_en: 'First Victory',
      desc_vi: 'Giành chiến thắng đầu tiên trong đấu trường',
      desc_en: 'Win your very first duel',
      unlocked: profile.totalWins >= 1,
      progressLabel: `${Math.min(1, profile.totalWins)}/1`,
      pct: profile.totalWins >= 1 ? 100 : 0,
    },
    {
      id: 'win_streak_5',
      icon: '🔥',
      title_vi: 'Chuỗi Thắng 5 Trận',
      title_en: '5-Win Streak',
      desc_vi: 'Thắng liên tiếp 5 trận đấu không thua',
      desc_en: 'Win 5 duels in a row',
      unlocked: s.bestWinStreak >= 5,
      progressLabel: `${Math.min(5, s.bestWinStreak)}/5`,
      pct: Math.min(100, Math.round((s.bestWinStreak / 5) * 100)),
    },
    {
      id: 'high_winrate',
      icon: '👑',
      title_vi: 'Bậc Thầy Chiến Thuật',
      title_en: 'Master Tactician',
      desc_vi: 'Đạt tỉ lệ thắng ≥ 70% (tối thiểu 5 trận)',
      desc_en: 'Reach ≥ 70% win rate (min 5 duels)',
      unlocked: totalDuels >= 5 && winRate >= 70,
      progressLabel: totalDuels >= 5 ? `${Math.round(winRate)}% / 70%` : `${totalDuels}/5 trận`,
      pct: totalDuels < 5 ? Math.round((totalDuels / 5) * 50) : Math.min(100, Math.round((winRate / 70) * 100)),
    },
    {
      id: 'flawless_win',
      icon: '🛡',
      title_vi: 'Chiến Thắng Hoàn Hảo',
      title_en: 'Flawless Victory',
      desc_vi: 'Thắng trận mà không mất điểm LP nào (Full 8000 LP)',
      desc_en: 'Win a duel with full 8000 LP intact',
      unlocked: s.perfectWins >= 1,
      progressLabel: `${Math.min(1, s.perfectWins)}/1`,
      pct: s.perfectWins >= 1 ? 100 : 0,
    },
    {
      id: 'blitz_win',
      icon: '⚡',
      title_vi: 'Hạ Gục Chớp Nhoáng',
      title_en: 'Blitz Finisher',
      desc_vi: 'Chiến thắng trận đấu trong ≤ 5 lượt',
      desc_en: 'Win a duel in 5 turns or fewer',
      unlocked: s.blitzWins >= 1,
      progressLabel: `${Math.min(1, s.blitzWins)}/1`,
      pct: s.blitzWins >= 1 ? 100 : 0,
    },
    {
      id: 'clutch_win',
      icon: '💎',
      title_vi: 'Lội Ngược Dòng',
      title_en: 'Heart of the Cards',
      desc_vi: 'Giành chiến thắng khi LP còn ≤ 2000',
      desc_en: 'Win a duel with 2000 LP or less remaining',
      unlocked: s.clutchWins >= 1,
      progressLabel: `${Math.min(1, s.clutchWins)}/1`,
      pct: s.clutchWins >= 1 ? 100 : 0,
    },
    {
      id: 'heavy_hit',
      icon: '💥',
      title_vi: 'Đòn Đánh Hủy Diệt',
      title_en: 'Heavy Hitter',
      desc_vi: 'Gây sát thương đơn ≥ 3,000 trong 1 đòn',
      desc_en: 'Deal 3,000+ damage in a single hit',
      unlocked: s.highestSingleHit >= 3000,
      progressLabel: `${Math.min(3000, s.highestSingleHit).toLocaleString()}/3,000`,
      pct: Math.min(100, Math.round((s.highestSingleHit / 3000) * 100)),
    },
    {
      id: 'collector_25',
      icon: '📖',
      title_vi: 'Nhà Sưu Tập Tập Sự',
      title_en: 'Card Collector',
      desc_vi: 'Sở hữu 25% tổng số thẻ bài trong Catalog',
      desc_en: 'Collect 25% of all unique cards',
      unlocked: col.unlockedUnique >= pct25Goal,
      progressLabel: `${col.unlockedUnique}/${pct25Goal}`,
      pct: Math.min(100, Math.round((col.unlockedUnique / Math.max(1, pct25Goal)) * 100)),
    },
    {
      id: 'collector_50',
      icon: '🏛',
      title_vi: 'Thư Viện Hoàng Gia',
      title_en: 'Master Collector',
      desc_vi: 'Sở hữu 50% tổng số thẻ bài trong Catalog',
      desc_en: 'Collect 50% of all unique cards',
      unlocked: col.unlockedUnique >= pct50Goal,
      progressLabel: `${col.unlockedUnique}/${pct50Goal}`,
      pct: Math.min(100, Math.round((col.unlockedUnique / Math.max(1, pct50Goal)) * 100)),
    },
    {
      id: 'legend_hunter',
      icon: '✨',
      title_vi: 'Thợ Săn Huyền Thoại',
      title_en: 'Legend Hunter',
      desc_vi: 'Sở hữu ít nhất 1 thẻ SSS hoặc Alt-Art hiếm',
      desc_en: 'Own at least 1 SSS or Alt-Art card',
      unlocked: hasSssOrAlt,
      progressLabel: hasSssOrAlt ? '1/1' : '0/1',
      pct: hasSssOrAlt ? 100 : 0,
    },
    {
      id: 'campaign_conqueror',
      icon: '🏆',
      title_vi: 'Chinh Phục Ngai Vàng',
      title_en: 'Campaign Conqueror',
      desc_vi: 'Đạt Hạng 7 — Ngai Vàng Pharaoh',
      desc_en: 'Reach Rank 7 — Throne of the Pharaoh',
      unlocked: profile.rank >= 7,
      progressLabel: `Rank ${profile.rank}/7 (${clearedOpponents}/${campaign.characters.length})`,
      pct: Math.min(100, Math.round((profile.rank / 7) * 100)),
    },
    {
      id: 'pack_opener',
      icon: '🎴',
      title_vi: 'Tay Khui Pack Đam Mê',
      title_en: 'Booster Enthusiast',
      desc_vi: 'Mở tổng cộng ít nhất 10 Booster Pack',
      desc_en: 'Open at least 10 Booster Packs',
      unlocked: s.packsOpened >= 10,
      progressLabel: `${Math.min(10, s.packsOpened)}/10`,
      pct: Math.min(100, Math.round((s.packsOpened / 10) * 100)),
    },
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
