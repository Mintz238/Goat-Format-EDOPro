import type {
  CampaignData,
  CardEntry,
  CharacterDef,
  ColorTier,
  MysteryDeckDef,
  PackDef,
  ProfileData,
  PulledCard,
  RankDef,
  Rarity,
} from '../types';
import { type CatalogIndex, getOwnedCountForArtId, invKey } from './deckRules.ts';
import { getArtRarity, normalizeRarity, RARITY_META } from './rarity.ts';

export const PROGRESSION_VERSION = 2;
export const MAX_RANK = 10;

export interface ColorTierStyle {
  tier: ColorTier;
  key: 'white' | 'green' | 'blue' | 'yellow' | 'red';
  name_vi: string;
  name_en: string;
  short_vi: string;
  short_en: string;
  difficulty: number;
  dpMult: number;
  cardBg: string;
  borderColor: string;
  badgeBg: string;
  badgeText: string;
  accentText: string;
}

export const COLOR_TIERS: Record<ColorTier, ColorTierStyle> = {
  1: {
    tier: 1,
    key: 'white',
    name_vi: 'Trắng — Khởi Đầu',
    name_en: 'White — Starter',
    short_vi: 'Trắng',
    short_en: 'White',
    difficulty: 2,
    dpMult: 1.0,
    cardBg: 'linear-gradient(155deg, rgba(235, 238, 245, 0.14), rgba(30, 28, 26, 0.96))',
    borderColor: '#cfd6e4',
    badgeBg: 'rgba(232, 236, 244, 0.22)',
    badgeText: '#f4f7fc',
    accentText: '#e6ecf7',
  },
  2: {
    tier: 2,
    key: 'green',
    name_vi: 'Xanh Lá — Nâng Cấp',
    name_en: 'Green — Improved',
    short_vi: 'Xanh Lá',
    short_en: 'Green',
    difficulty: 4,
    dpMult: 1.25,
    cardBg: 'linear-gradient(155deg, rgba(46, 178, 98, 0.24), rgba(16, 32, 22, 0.96))',
    borderColor: '#4be084',
    badgeBg: 'rgba(46, 178, 98, 0.28)',
    badgeText: '#8cffb8',
    accentText: '#7bf2a8',
  },
  3: {
    tier: 3,
    key: 'blue',
    name_vi: 'Xanh Biển — Chiến Thuật',
    name_en: 'Blue — Tactical',
    short_vi: 'Xanh Biển',
    short_en: 'Blue',
    difficulty: 6,
    dpMult: 1.55,
    cardBg: 'linear-gradient(155deg, rgba(42, 126, 232, 0.28), rgba(14, 24, 42, 0.96))',
    borderColor: '#56a8ff',
    badgeBg: 'rgba(42, 126, 232, 0.30)',
    badgeText: '#9cd0ff',
    accentText: '#82c2ff',
  },
  4: {
    tier: 4,
    key: 'yellow',
    name_vi: 'Vàng — Cao Thủ',
    name_en: 'Yellow — Master',
    short_vi: 'Vàng',
    short_en: 'Yellow',
    difficulty: 8,
    dpMult: 1.9,
    cardBg: 'linear-gradient(155deg, rgba(235, 182, 36, 0.30), rgba(38, 28, 12, 0.96))',
    borderColor: '#ffd447',
    badgeBg: 'rgba(235, 182, 36, 0.30)',
    badgeText: '#ffea8a',
    accentText: '#ffe066',
  },
  5: {
    tier: 5,
    key: 'red',
    name_vi: 'Đỏ — Tối Thượng',
    name_en: 'Red — Apex',
    short_vi: 'Đỏ',
    short_en: 'Red',
    difficulty: 10,
    dpMult: 2.35,
    cardBg: 'linear-gradient(155deg, rgba(224, 44, 62, 0.32), rgba(40, 12, 16, 0.96))',
    borderColor: '#ff5266',
    badgeBg: 'rgba(224, 44, 62, 0.34)',
    badgeText: '#ff9ea8',
    accentText: '#ff7a8a',
  },
};

export function clampColorTier(tier?: number): ColorTier {
  if (!tier || tier <= 1) return 1;
  if (tier >= 5) return 5;
  return tier as ColorTier;
}

/**
 * Migrate legacy 7-rank saves cleanly to the 10-rank Elo RP system:
 * Keeps 100% of inventory, DP, decks, settings, stats, achievements, redeemedCodes.
 * Resets Rank progression to Rank 1 (0 RP) so players experience the full 10-rank climb & all milestone rewards.
 */
export function migrateProfileToV2(profile: ProfileData): ProfileData {
  if ((profile.progressionVersion || 0) >= PROGRESSION_VERSION && typeof profile.rp === 'number') {
    return profile;
  }
  return {
    ...profile,
    progressionVersion: PROGRESSION_VERSION,
    rank: 1,
    rp: 0,
    rankWins: { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0, 6: 0, 7: 0, 8: 0, 9: 0, 10: 0 },
    claimedRankMilestones: [],
    characterCampaignTier: {},
    characterMaxClearedTier: {},
    campaignCleared: {},
  };
}

export function getProfileRp(profile: ProfileData): number {
  return Math.max(0, Math.floor(profile.rp || 0));
}

export function getRankFromRp(rp: number, ranks: RankDef[]): number {
  let best = 1;
  for (const r of ranks) {
    if (rp >= (r.min_rp ?? 0) && r.rank >= best) {
      best = r.rank;
    }
  }
  return Math.min(MAX_RANK, Math.max(1, best));
}

export function getNextRankDef(rank: number, ranks: RankDef[]): RankDef | null {
  return ranks.find((r) => r.rank === rank + 1) || null;
}

export function getCampaignCharacterTier(profile: ProfileData, charId: string): ColorTier {
  return clampColorTier(profile.characterCampaignTier?.[charId] || 1);
}

export function getMaxClearedTier(profile: ProfileData, charId: string): number {
  return Math.max(0, Math.min(5, profile.characterMaxClearedTier?.[charId] || 0));
}

export interface CampaignUnlockCheck {
  unlocked: boolean;
  needRp: number;
  missingRp: number;
  prevChar: CharacterDef | null;
  prevCleared: boolean;
}

export function checkCampaignCharacterUnlock(
  profile: ProfileData,
  character: CharacterDef,
  allCharacters: CharacterDef[]
): CampaignUnlockCheck {
  const rp = getProfileRp(profile);
  const needRp = character.unlock_rp ?? 0;
  const missingRp = Math.max(0, needRp - rp);

  const ordered = [...allCharacters].sort((a, b) => (a.order_index ?? 0) - (b.order_index ?? 0));
  const idx = ordered.findIndex((c) => c.id === character.id);
  const prevChar = idx > 0 ? ordered[idx - 1] : null;
  const prevCleared = !prevChar || getMaxClearedTier(profile, prevChar.id) >= 1;

  // Hardcore demotion check: character rank must also be <= current rank AND RP >= unlock_rp AND prev cleared
  const unlocked = profile.rank >= character.rank && rp >= needRp && prevCleared;
  return { unlocked, needRp, missingRp, prevChar, prevCleared };
}

export interface EloRpResult {
  rpDelta: number;
  prevRp: number;
  nextRp: number;
  prevRank: number;
  nextRank: number;
  promoted: boolean;
  demoted: boolean;
  botEffectiveRating: number;
}

export function computeEloRpDelta(params: {
  playerRp: number;
  character: CharacterDef;
  colorTier: ColorTier;
  winner: 'player' | 'bot' | 'draw' | 'surrender';
  matchMode: boolean;
  currentWinStreak: number;
  ranks: RankDef[];
}): EloRpResult {
  const { playerRp, character, colorTier, winner, matchMode, currentWinStreak, ranks } = params;
  const prevRp = Math.max(0, Math.floor(playerRp));
  const prevRank = getRankFromRp(prevRp, ranks);

  // Bot effective rating scales with both its unlock_rp (rank position) and its current Color Tier (1..5)
  const baseBotRating = (character.unlock_rp ?? 0) + 45;
  const tierBonus = character.is_mystery_boss ? 260 : (colorTier - 1) * 90;
  const botEffectiveRating = baseBotRating + tierBonus;

  // Standard Elo expected score (scale 360)
  const expected = 1 / (1 + Math.pow(10, (botEffectiveRating - prevRp) / 360));
  const K = matchMode ? 96 : 58;

  let rpDelta = 0;
  if (winner === 'player') {
    const rawGain = Math.round(K * (1 - expected));
    const streakBonus = currentWinStreak >= 2 ? Math.min(12, currentWinStreak * 2) : 0;
    const minGain = matchMode ? 8 : 5;
    const maxGain = matchMode ? 95 : 58;
    rpDelta = Math.max(minGain, Math.min(maxGain, rawGain + streakBonus));
  } else if (winner === 'draw') {
    rpDelta = Math.round(K * (0.5 - expected) * 0.45);
  } else if (winner === 'bot') {
    const rawLoss = Math.round(K * expected);
    const minLoss = matchMode ? 18 : 12;
    const maxLoss = matchMode ? 82 : 52;
    rpDelta = -Math.max(minLoss, Math.min(maxLoss, rawLoss));
  } else {
    // Surrender incurs harsher penalty
    const rawLoss = Math.round(K * expected) + (matchMode ? 22 : 14);
    const minLoss = matchMode ? 28 : 20;
    const maxLoss = matchMode ? 96 : 64;
    rpDelta = -Math.max(minLoss, Math.min(maxLoss, rawLoss));
  }

  const nextRp = Math.max(0, prevRp + rpDelta);
  const nextRank = getRankFromRp(nextRp, ranks);
  return {
    rpDelta: nextRp - prevRp, // what really changes: nobody falls below zero
    prevRp,
    nextRp,
    prevRank,
    nextRank,
    promoted: nextRank > prevRank,
    demoted: nextRank < prevRank,
    botEffectiveRating,
  };
}

export interface MilestoneRewardGrant {
  rank: number;
  dp: number;
  cards: PulledCard[];
  refundDp: number;
}

export function grantRankMilestoneRewards(
  prevRank: number,
  nextRank: number,
  claimedMilestones: number[],
  campaign: CampaignData,
  packs: PackDef[],
  catalogCards: CardEntry[],
  idx: CatalogIndex,
  inventory: Record<string, number>
): { grants: MilestoneRewardGrant[]; nextClaimed: number[]; totalDp: number } {
  const claimedSet = new Set(claimedMilestones);
  const grants: MilestoneRewardGrant[] = [];
  let totalDp = 0;

  if (nextRank <= prevRank) {
    return { grants, nextClaimed: Array.from(claimedSet), totalDp };
  }

  for (let r = prevRank + 1; r <= nextRank; r++) {
    if (claimedSet.has(r)) continue;
    const rDef = campaign.ranks.find((x) => x.rank === r);
    const reward = rDef?.milestone_reward;
    if (!reward) {
      claimedSet.add(r);
      continue;
    }

    // Build pool of cards available up to rank r
    const unlockedPackCodes = new Set(packs.filter((p) => p.unlock_rank <= r).map((p) => p.code));
    const poolAll = catalogCards.filter((c) => c.packs.some((code) => unlockedPackCodes.has(code)));
    const sourcePool = poolAll.length > 0 ? poolAll : catalogCards;

    const grantedCards: PulledCard[] = [];
    let refundDp = 0;

    for (const spec of reward.cards) {
      const targetRarity = normalizeRarity(spec.rarity);
      let candidates = sourcePool.filter((c) => normalizeRarity(c.rarity) === targetRarity);
      if (candidates.length === 0) {
        candidates = sourcePool.filter((c) => ['S', 'SS', 'SSS'].includes(normalizeRarity(c.rarity)));
      }
      if (candidates.length === 0) candidates = sourcePool;

      for (let i = 0; i < spec.count; i++) {
        // Prefer cards player does not yet own 3 copies of
        const unmaxed = candidates.filter((c) => getOwnedCountForArtId(c.id, inventory) < 3);
        const pickFrom = unmaxed.length > 0 ? unmaxed : candidates;
        const picked = pickFrom[Math.floor(Math.random() * pickFrom.length)];
        if (!picked) continue;

        let artId = picked.id;
        let effRarity: Rarity = normalizeRarity(picked.rarity);
        if (picked.alt_ids && picked.alt_ids.length > 0 && Math.random() < 0.25) {
          artId = picked.alt_ids[Math.floor(Math.random() * picked.alt_ids.length)];
          effRarity = getArtRarity(picked, artId);
        }

        const prevOwned = getOwnedCountForArtId(artId, inventory);
        const finish = effRarity === 'SSS' ? 'millennium' : effRarity === 'SS' ? 'prismatic' : 'gold';
        if (prevOwned >= 3) {
          const ref = RARITY_META[effRarity].refundDp;
          refundDp += ref;
          grantedCards.push({
            id: artId,
            baseId: picked.id,
            finish,
            rarity: effRarity,
            isAltArt: artId !== picked.id,
            isNew: false,
            refundedDp: ref,
          });
        } else {
          const k = invKey(artId, 'normal');
          inventory[k] = (inventory[k] || 0) + 1;
          grantedCards.push({
            id: artId,
            baseId: picked.id,
            finish,
            rarity: effRarity,
            isAltArt: artId !== picked.id,
            isNew: prevOwned === 0,
            refundedDp: 0,
          });
        }
      }
    }

    const grantDp = reward.dp + refundDp;
    totalDp += grantDp;
    claimedSet.add(r);
    grants.push({
      rank: r,
      dp: reward.dp,
      cards: grantedCards,
      refundDp,
    });
  }

  return {
    grants,
    nextClaimed: Array.from(claimedSet).sort((a, b) => a - b),
    totalDp,
  };
}

export interface ResolvedBotDuel {
  botDeck: string;
  botAi: string;
  botDifficulty: number;
  colorTier: ColorTier;
  mysteryDeck?: MysteryDeckDef;
  mainIds: number[];
  extraIds: number[];
}

export function resolveBotDuelConfig(
  character: CharacterDef,
  colorTier: ColorTier,
  allowForbidden: boolean,
  mysteryDeckId?: string | 'random'
): ResolvedBotDuel {
  if (character.is_mystery_boss && character.mystery_decks && character.mystery_decks.length > 0) {
    let chosen: MysteryDeckDef | undefined;
    if (mysteryDeckId && mysteryDeckId !== 'random') {
      chosen = character.mystery_decks.find((d) => d.id === mysteryDeckId);
    }
    if (!chosen) {
      chosen = character.mystery_decks[Math.floor(Math.random() * character.mystery_decks.length)];
    }
    return {
      botDeck: allowForbidden ? chosen.deck_traditional : chosen.deck_strict,
      botAi: chosen.bot_ai || 'GoatControl',
      botDifficulty: 10,
      colorTier: 5,
      mysteryDeck: chosen,
      mainIds: allowForbidden ? chosen.deck_main_trad : chosen.deck_main_strict,
      extraIds: allowForbidden ? chosen.deck_extra_trad : chosen.deck_extra_strict,
    };
  }

  const tierObj = character.tier_decks?.[String(colorTier)];
  if (tierObj) {
    return {
      botDeck: allowForbidden ? tierObj.deck_traditional : tierObj.deck_strict,
      botAi: character.bot_ai,
      botDifficulty: tierObj.difficulty,
      colorTier,
      mainIds: allowForbidden ? tierObj.deck_main_trad : tierObj.deck_main_strict,
      extraIds: allowForbidden ? tierObj.deck_extra_trad : tierObj.deck_extra_strict,
    };
  }

  return {
    botDeck: allowForbidden ? character.deck_traditional : character.deck_strict,
    botAi: character.bot_ai,
    botDifficulty: COLOR_TIERS[colorTier].difficulty,
    colorTier,
    mainIds: (allowForbidden ? character.deck_main_trad : character.deck_main_strict) || [],
    extraIds: (allowForbidden ? character.deck_extra_trad : character.deck_extra_strict) || [],
  };
}
