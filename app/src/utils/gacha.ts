import type { CardEntry, CharacterDef, Finish, PackDef, PulledCard, Rarity } from '../types';
import { type CatalogIndex, getOwnedCountForArtId, invKey } from './deckRules.ts';
import { FALLBACK_ORDER, getArtRarity, GUARANTEED_SS_SLOT, normalizeRarity, PITY_S_FALLBACK_ORDER, PITY_SS_FALLBACK_ORDER, RARITY_META, RARITY_ORDER, SLOT_TABLES } from './rarity.ts';

function pickRandom<T>(arr: T[]): T {
  return arr[Math.floor(Math.random() * arr.length)];
}

function rollFromTable(table: Record<Rarity, number>, fallback: Rarity = 'C'): Rarity {
  let r = Math.random();
  for (const tier of RARITY_ORDER) {
    const p = table[tier] || 0;
    if (p <= 0) continue;
    if (r < p) return tier;
    r -= p;
  }
  return fallback;
}

function rollSlotRarity(slotIndex: number, guaranteeSS = false): Rarity {
  if (guaranteeSS) return rollFromTable(GUARANTEED_SS_SLOT, 'SS');
  const table = SLOT_TABLES[Math.min(slotIndex, SLOT_TABLES.length - 1)];
  return rollFromTable(table, slotIndex === 4 ? 'S' : 'C');
}

function tierToFinish(rarity: Rarity): Finish {
  if (rarity === 'SSS') return 'millennium';
  if (rarity === 'SS') return 'prismatic';
  if (rarity === 'S') return 'gold';
  return 'normal';
}

function addCardToInventoryOrRefund(
  card: CardEntry,
  artId: number,
  rarity: Rarity,
  inventory: Record<string, number>
): PulledCard {
  const prev = getOwnedCountForArtId(artId, inventory);
  const finish = tierToFinish(rarity);
  const isAltArt = artId !== card.id;
  if (prev >= 3) {
    // Strictly 50% of card value (no exploit bonus)
    const refundedDp = RARITY_META[rarity].refundDp;
    return { id: artId, baseId: card.id, finish, rarity, isAltArt, isNew: false, refundedDp };
  }
  const key = invKey(artId, 'normal');
  inventory[key] = (inventory[key] || 0) + 1;
  return { id: artId, baseId: card.id, finish, rarity, isAltArt, isNew: prev === 0, refundedDp: 0 };
}

export function openBoosterPack(
  pack: PackDef,
  idx: CatalogIndex,
  inventory: Record<string, number>,
  guaranteeSSLastSlot = false
): { pulls: PulledCard[]; totalRefundDp: number } {
  const byRarity: Record<Rarity, CardEntry[]> = {
    C: [],
    B: [],
    A: [],
    S: [],
    SS: [],
    SSS: [],
  };

  for (const ref of pack.cards) {
    const c = idx.byId.get(ref.id);
    if (c) byRarity[normalizeRarity(ref.rarity)].push(c);
  }
  const allPackCards = pack.cards.map((r) => idx.byId.get(r.id)).filter(Boolean) as CardEntry[];

  const pulls: PulledCard[] = [];
  let totalRefundDp = 0;
  const count = pack.cards_per_pack || 5;

  for (let i = 0; i < count; i++) {
    const isPitySS = guaranteeSSLastSlot && i === count - 1;
    const isPityS = i === count - 1 && !isPitySS;
    let wanted = rollSlotRarity(i, isPitySS);
    let pool = byRarity[wanted];
    if (pool.length === 0) {
      const fbOrder = isPitySS ? PITY_SS_FALLBACK_ORDER : isPityS ? PITY_S_FALLBACK_ORDER : FALLBACK_ORDER;
      for (const fallback of fbOrder) {
        if (byRarity[fallback].length > 0) {
          pool = byRarity[fallback];
          wanted = fallback;
          break;
        }
      }
    }
    if (pool.length === 0) pool = allPackCards;
    const card = pickRandom(pool);

    let artId = card.id;
    let effectiveRarity = wanted;
    if (card.alt_ids && card.alt_ids.length > 0 && Math.random() < (pack.alt_art_chance || 0.12)) {
      artId = pickRandom(card.alt_ids);
      effectiveRarity = getArtRarity(card, artId);
    }

    const pulled = addCardToInventoryOrRefund(card, artId, effectiveRarity, inventory);
    totalRefundDp += pulled.refundedDp;
    pulls.push(pulled);
  }

  return { pulls, totalRefundDp };
}

export function rollOpponentRewardCard(
  character: CharacterDef,
  allowForbidden: boolean,
  idx: CatalogIndex,
  inventory: Record<string, number>
): PulledCard | null {
  const pool = allowForbidden ? character.reward_pool_traditional : character.reward_pool_strict;
  const validCards = pool.map((id) => idx.byAnyId.get(id)).filter(Boolean) as CardEntry[];
  if (validCards.length === 0) return null;

  const picked = pickRandom(validCards);
  let artId = picked.id;
  let rarity = normalizeRarity(picked.rarity);
  if (picked.alt_ids && picked.alt_ids.length > 0 && Math.random() < 0.15) {
    artId = pickRandom(picked.alt_ids);
    rarity = getArtRarity(picked, artId);
  }
  return { ...addCardToInventoryOrRefund(picked, artId, rarity, inventory), fromOpponent: true };
}

// Signature Egyptian God Card ID per character
const CHARACTER_GOD_CARD: Record<string, number> = {
  kaiba: 10000000,         // Obelisk the Tormentor
  kaiba_master: 10000000,  // Obelisk the Tormentor
  marik: 10000010,         // The Winged Dragon of Ra
  yugi: 10000020,          // Slifer the Sky Dragon
  yugi_master: 10000020,   // Slifer the Sky Dragon
};

/**
 * Preview duel victory reward cards WITHOUT mutating `inventory` yet, so the player
 * can use 1x Re-roll cleanly before claiming!
 * Rules:
 * - Campaign first clear: 5 cards from opponent's deck (guarantees Slifer/Obelisk/Ra for Yugi/Kaiba/Marik if < 3 copies owned).
 * - Free Duel Single: 1 card (40% opponent / 60% unrelated).
 * - Free Duel Match BO3: 3 cards (Slot 0 guaranteed opponent, Slots 1-2 each 40% opponent / 60% unrelated).
 * - Never grants a card if player already owns 3 copies (including pending cards in the same batch)!
 */
export function previewDuelRewardCards(
  character: CharacterDef,
  source: 'campaign' | 'free_duel',
  matchMode: boolean,
  allowForbidden: boolean,
  unlockedPackCodes: Set<string>,
  allCards: CardEntry[],
  idx: CatalogIndex,
  inventory: Record<string, number>
): PulledCard[] {
  const oppIds = allowForbidden ? character.reward_pool_traditional : character.reward_pool_strict;
  const oppPool = oppIds.map((id) => idx.byAnyId.get(id)).filter(Boolean) as CardEntry[];
  const oppIdSet = new Set(oppPool.map((c) => c.id));

  let unrelatedPool = allCards.filter(
    (c) => !oppIdSet.has(c.id) && c.packs.some((pk) => unlockedPackCodes.has(pk))
  );
  if (unrelatedPool.length === 0) {
    unrelatedPool = allCards.filter((c) => !oppIdSet.has(c.id));
  }

  // Track pending additions per artwork ID so batch never pushes any artId past 3 copies
  const pendingByArt = new Map<number, number>();
  const inThisPrize = new Set<number>(); // the same card twice in one prize is a let-down
  const canGrantArt = (artId: number) =>
    getOwnedCountForArtId(artId, inventory) + (pendingByArt.get(artId) || 0) < 3;

  const pickEligibleCard = (pool: CardEntry[]): { card: CardEntry; artId: number; rarity: Rarity; isAltArt: boolean } | null => {
    const valid = pool.filter((c) => {
      if (canGrantArt(c.id)) return true;
      return (c.alt_ids || []).some((aid) => canGrantArt(aid));
    });
    if (valid.length === 0) return null;

    const others = valid.filter((c) => !inThisPrize.has(c.id));
    const picked = pickRandom(others.length > 0 ? others : valid);
    let artId = picked.id;
    let rarity = normalizeRarity(picked.rarity);
    if (picked.alt_ids && picked.alt_ids.length > 0 && Math.random() < 0.15) {
      const availAlts = picked.alt_ids.filter((aid) => canGrantArt(aid));
      if (availAlts.length > 0) {
        artId = pickRandom(availAlts);
        rarity = getArtRarity(picked, artId);
      }
    }
    if (!canGrantArt(artId)) {
      const altOk = (picked.alt_ids || []).find((aid) => canGrantArt(aid));
      if (!altOk) return null;
      artId = altOk;
      rarity = getArtRarity(picked, artId);
    }
    return { card: picked, artId, rarity, isAltArt: artId !== picked.id };
  };

  const makePull = (chosen: { card: CardEntry; artId: number; rarity: Rarity; isAltArt: boolean }, isFromOpp: boolean): PulledCard => {
    const prevOwned = getOwnedCountForArtId(chosen.artId, inventory) + (pendingByArt.get(chosen.artId) || 0);
    pendingByArt.set(chosen.artId, (pendingByArt.get(chosen.artId) || 0) + 1);
    inThisPrize.add(chosen.card.id);
    return {
      id: chosen.artId,
      baseId: chosen.card.id,
      finish: tierToFinish(chosen.rarity),
      rarity: chosen.rarity,
      isAltArt: chosen.isAltArt,
      isNew: prevOwned === 0,
      refundedDp: 0,
      fromOpponent: isFromOpp,
    };
  };

  const results: PulledCard[] = [];

  if (source === 'campaign') {
    // 5 cards strictly from opponent's deck (with guaranteed God Card in Slot 0 if applicable & < 3 owned)
    const godId = CHARACTER_GOD_CARD[character.id];
    if (godId && canGrantArt(godId)) {
      const godCard = idx.byAnyId.get(godId);
      if (godCard) {
        results.push(
          makePull({ card: godCard, artId: godCard.id, rarity: normalizeRarity(godCard.rarity), isAltArt: false }, true)
        );
      }
    }
    while (results.length < 5) {
      let chosen = pickEligibleCard(oppPool);
      let isFromOpp = true;
      if (!chosen) {
        // Opponent's deck completely maxed at 3 copies -> substitute another un-maxed card so never > 3 copies
        chosen = pickEligibleCard(allCards);
        isFromOpp = false;
      }
      if (!chosen) break;
      results.push(makePull(chosen, isFromOpp));
    }
    return results;
  }

  // Free Duel: Single = 1 card (40% opp / 60% unrelated), Match BO3 = 3 cards (Slot 0 100% opp, Slots 1-2 40%/60%)
  const totalCount = matchMode ? 3 : 1;
  for (let slot = 0; slot < totalCount; slot++) {
    const wantOpp = (matchMode && slot === 0) || Math.random() < 0.40;
    const primaryPool = wantOpp ? oppPool : unrelatedPool;
    const secondaryPool = wantOpp ? unrelatedPool : oppPool;

    let chosen = pickEligibleCard(primaryPool);
    let isFromOpp = wantOpp;
    if (!chosen) {
      chosen = pickEligibleCard(secondaryPool);
      isFromOpp = !wantOpp;
    }
    if (!chosen) {
      chosen = pickEligibleCard(allCards);
      isFromOpp = chosen ? oppIdSet.has(chosen.card.id) : false;
    }
    if (chosen) results.push(makePull(chosen, isFromOpp));
  }
  return results;
}

export function commitPrizeCardsToInventory(
  cards: PulledCard[],
  inventory: Record<string, number>
): Record<string, number> {
  const nextInv = { ...inventory };
  for (const c of cards) {
    if (getOwnedCountForArtId(c.id, nextInv) >= 3) continue;
    const key = invKey(c.id, 'normal');
    nextInv[key] = (nextInv[key] || 0) + 1;
  }
  return nextInv;
}

export function rollDuelRewardCards(
  character: CharacterDef,
  matchMode: boolean,
  allowForbidden: boolean,
  unlockedPackCodes: Set<string>,
  allCards: CardEntry[],
  idx: CatalogIndex,
  inventory: Record<string, number>
): PulledCard[] {
  const cards = previewDuelRewardCards(character, 'free_duel', matchMode, allowForbidden, unlockedPackCodes, allCards, idx, inventory);
  Object.assign(inventory, commitPrizeCardsToInventory(cards, inventory));
  return cards;
}

export const TRADER_PRICES: Record<Rarity, number> = {
  C: RARITY_META.C.traderPrice,
  B: RARITY_META.B.traderPrice,
  A: RARITY_META.A.traderPrice,
  S: RARITY_META.S.traderPrice,
  SS: RARITY_META.SS.traderPrice,
  SSS: RARITY_META.SSS.traderPrice,
};
