import type { CardEntry, CatalogData, DeckCardRef, DeckData, Finish } from '../types';

export const FINISH_ORDER: Finish[] = ['normal', 'foil', 'gold', 'prismatic', 'millennium'];

export function invKey(cardId: number, finish: Finish): string {
  return `${cardId}:${finish}`;
}

export function parseInvKey(key: string): { cardId: number; finish: Finish } {
  const [idStr, finish] = key.split(':');
  return { cardId: Number(idStr), finish: (finish as Finish) || 'normal' };
}

export interface CatalogIndex {
  byId: Map<number, CardEntry>;
  byAnyId: Map<number, CardEntry>; // maps base ID AND alt_ids -> canonical CardEntry
}

export function buildCatalogIndex(catalog: CatalogData): CatalogIndex {
  const byId = new Map<number, CardEntry>();
  const byAnyId = new Map<number, CardEntry>();
  for (const c of catalog.cards) {
    byId.set(c.id, c);
    byAnyId.set(c.id, c);
    for (const alt of c.alt_ids || []) {
      byAnyId.set(alt, c);
    }
  }
  return { byId, byAnyId };
}

export function isFusionCard(card: CardEntry): boolean {
  return (card.type & 0x40) !== 0;
}

export function isMonsterCard(card: CardEntry): boolean {
  return (card.type & 0x1) !== 0;
}

export function isSpellCard(card: CardEntry): boolean {
  return (card.type & 0x2) !== 0;
}

export function isTrapCard(card: CardEntry): boolean {
  return (card.type & 0x4) !== 0;
}

export function getCardLimit(card: CardEntry, allowForbidden: boolean): number {
  return allowForbidden ? card.limit_traditional : card.limit_strict;
}

export function getOwnedCountForArtId(artId: number, inventory: Record<string, number>): number {
  let total = 0;
  for (const f of FINISH_ORDER) {
    total += inventory[invKey(artId, f)] || 0;
  }
  return total;
}

export function getDeckVariantCount(deck: DeckData, cardId: number, _finish?: Finish): number {
  let n = 0;
  for (const list of [deck.main, deck.extra, deck.side]) {
    for (const ref of list) {
      if (ref.id === cardId) n++;
    }
  }
  return n;
}

export function getDeckAliasCount(deck: DeckData, ruleAlias: number, idx: CatalogIndex): number {
  let n = 0;
  for (const list of [deck.main, deck.extra, deck.side]) {
    for (const ref of list) {
      const c = idx.byAnyId.get(ref.id);
      if (c && c.rule_alias === ruleAlias) n++;
    }
  }
  return n;
}

export interface DeckValidationResult {
  valid: boolean;
  errors: string[];
  mainCount: number;
  extraCount: number;
  sideCount: number;
  forbiddenViolations: number;
}

export function validateDeck(
  deck: DeckData,
  inventory: Record<string, number>,
  allowForbidden: boolean,
  idx: CatalogIndex
): DeckValidationResult {
  const errors: string[] = [];
  const mainCount = deck.main.length;
  const extraCount = deck.extra.length;
  const sideCount = deck.side.length;

  if (mainCount < 40 || mainCount > 60) {
    errors.push(`MAIN_SIZE:${mainCount}`);
  }
  if (sideCount > 15) {
    errors.push(`SIDE_SIZE:${sideCount}`);
  }

  const aliasCounts = new Map<number, number>();
  const artCounts = new Map<number, number>();

  for (const [zoneName, list] of [
    ['main', deck.main],
    ['extra', deck.extra],
    ['side', deck.side],
  ] as [string, DeckCardRef[]][]) {
    for (const ref of list) {
      const card = idx.byAnyId.get(ref.id);
      if (!card) {
        errors.push(`UNKNOWN:${ref.id}`);
        continue;
      }
      if (zoneName === 'main' && isFusionCard(card)) {
        errors.push(`FUSION_IN_MAIN:${card.name_en}`);
      }
      if (zoneName === 'extra' && !isFusionCard(card)) {
        errors.push(`NONFUSION_IN_EXTRA:${card.name_en}`);
      }
      aliasCounts.set(card.rule_alias, (aliasCounts.get(card.rule_alias) || 0) + 1);
      artCounts.set(ref.id, (artCounts.get(ref.id) || 0) + 1);
    }
  }

  let forbiddenViolations = 0;
  for (const [alias, cnt] of aliasCounts.entries()) {
    const sample = idx.byAnyId.get(alias);
    if (!sample) continue;
    const lim = getCardLimit(sample, allowForbidden);
    if (cnt > lim) {
      if (lim === 0) forbiddenViolations++;
      errors.push(`LIMIT:${sample.id}:${cnt}:${lim}`);
    }
  }

  for (const [artId, cnt] of artCounts.entries()) {
    const owned = getOwnedCountForArtId(artId, inventory);
    if (cnt > owned) {
      errors.push(`OWNED:${artId}:${cnt}:${owned}`);
    }
  }

  return {
    valid: errors.length === 0,
    errors,
    mainCount,
    extraCount,
    sideCount,
    forbiddenViolations,
  };
}

/** The errors of validateDeck in words, for the player who has to repair the deck. */
export function deckProblems(errors: readonly string[], idx: CatalogIndex, vi: boolean): string[] {
  const name = (id: string) => idx.byAnyId.get(Number(id))?.name_en ?? `#${id}`;
  return errors.map((e) => {
    const [kind, a = '', b = '', c = ''] = e.split(':');
    const rest = e.slice(kind.length + 1);
    switch (kind) {
      case 'MAIN_SIZE':
        return Number(a) < 40
          ? vi ? `Main có ${a} lá, còn thiếu ${40 - Number(a)} lá (cần 40 đến 60)` : `Main has ${a} cards, ${40 - Number(a)} short (40 to 60 needed)`
          : vi ? `Main có ${a} lá, thừa ${Number(a) - 60} lá (tối đa 60)` : `Main has ${a} cards, ${Number(a) - 60} too many (60 at most)`;
      case 'SIDE_SIZE':
        return vi ? `Side có ${a} lá, tối đa 15` : `Side has ${a} cards, 15 at most`;
      case 'FUSION_IN_MAIN':
        return vi ? `${rest} là Dung Hợp, phải nằm ở Fusion` : `${rest} is a Fusion Monster: it belongs in Fusion`;
      case 'NONFUSION_IN_EXTRA':
        return vi ? `${rest} không phải Dung Hợp, phải nằm ở Main` : `${rest} is not a Fusion Monster: it belongs in Main`;
      case 'LIMIT':
        return c === '0'
          ? vi ? `${name(a)} đang bị cấm` : `${name(a)} is forbidden`
          : vi ? `${name(a)}: có ${b} lá, chỉ được ${c}` : `${name(a)}: ${b} copies, only ${c} allowed`;
      case 'OWNED':
        return vi ? `${name(a)}: bộ bài có ${b} lá, kho chỉ có ${c}` : `${name(a)}: ${b} in the deck, you own ${c}`;
      default:
        return vi ? `Có lá bài lạ (${rest})` : `Unknown card (${rest})`;
    }
  });
}

export function getOwnedCountForCard(card: CardEntry, inventory: Record<string, number>): number {
  let total = 0;
  const ids = [card.id, ...(card.alt_ids || [])];
  for (const cid of ids) {
    for (const f of FINISH_ORDER) {
      total += inventory[invKey(cid, f)] || 0;
    }
  }
  return total;
}

export function getCollectionStats(catalog: CatalogData, inventory: Record<string, number>) {
  let unlockedUnique = 0;
  let unlockedAltArts = 0;
  let totalAltArts = 0;
  let totalCopies = 0;

  for (const c of catalog.cards) {
    if (getOwnedCountForCard(c, inventory) > 0) unlockedUnique++;
    for (const alt of c.alt_ids || []) {
      totalAltArts++;
      const hasAlt = FINISH_ORDER.some((f) => (inventory[invKey(alt, f)] || 0) > 0);
      if (hasAlt) unlockedAltArts++;
    }
  }
  for (const cnt of Object.values(inventory)) {
    totalCopies += cnt;
  }

  const pct = catalog.total_unique > 0 ? Math.round((unlockedUnique / catalog.total_unique) * 1000) / 10 : 0;
  return {
    unlockedUnique,
    totalUnique: catalog.total_unique,
    pct,
    unlockedAltArts,
    totalAltArts,
    totalCopies,
  };
}
