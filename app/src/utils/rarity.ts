import type { CSSProperties } from 'react';
import type { CardEntry, Language, PackDef, Rarity } from '../types';

export const RARITY_ORDER: Rarity[] = ['C', 'B', 'A', 'S', 'SS', 'SSS'];
export const RARITY_DESC: Rarity[] = ['SSS', 'SS', 'S', 'A', 'B', 'C'];

export interface RarityMeta {
  code: Rarity;
  color: string;
  border: string;
  bg: string;
  glow: string;
  refundDp: number;
  traderPrice: number;
}

export const RARITY_META: Record<Rarity, RarityMeta> = {
  C: {
    code: 'C',
    color: '#c8c3b8',
    border: '#686258',
    bg: 'rgba(54, 50, 44, 0.92)',
    glow: 'none',
    refundDp: 20,
    traderPrice: 100,
  },
  B: {
    code: 'B',
    color: '#6ec4ff',
    border: '#3b8ad9',
    bg: 'rgba(18, 52, 92, 0.92)',
    glow: '0 0 8px rgba(78, 168, 255, 0.4)',
    refundDp: 40,
    traderPrice: 250,
  },
  A: {
    code: 'A',
    color: '#d896ff',
    border: '#a552e6',
    bg: 'rgba(66, 24, 102, 0.92)',
    glow: '0 0 10px rgba(186, 98, 255, 0.45)',
    refundDp: 80,
    traderPrice: 600,
  },
  S: {
    code: 'S',
    color: '#ffe270',
    border: '#f2b824',
    bg: 'rgba(98, 66, 12, 0.95)',
    glow: '0 0 12px rgba(255, 210, 70, 0.65)',
    refundDp: 160,
    traderPrice: 1500,
  },
  SS: {
    code: 'SS',
    color: '#ff7096',
    border: '#ff2e68',
    bg: 'rgba(116, 16, 44, 0.95)',
    glow: '0 0 15px rgba(255, 56, 112, 0.72)',
    refundDp: 340,
    traderPrice: 3500,
  },
  SSS: {
    code: 'SSS',
    color: '#fff4b8',
    border: '#ffd86b',
    bg: 'linear-gradient(135deg, #b8297a 0%, #3d6be8 50%, #e69d1e 100%)',
    glow: '0 0 18px rgba(255, 224, 102, 0.85)',
    refundDp: 725,
    traderPrice: 8000,
  },
};

export function normalizeRarity(raw?: string): Rarity {
  switch (raw) {
    case 'C':
    case 'B':
    case 'A':
    case 'S':
    case 'SS':
    case 'SSS':
      return raw;
    case 'common':
      return 'C';
    case 'rare':
      return 'B';
    case 'super':
      return 'A';
    case 'ultra':
      return 'S';
    case 'secret':
      return 'SS';
    default:
      return 'C';
  }
}

export function getArtRarity(card: CardEntry, artId?: number): Rarity {
  const displayId = artId || card.id;
  if (displayId !== card.id) {
    const mapped = card.alt_rarities?.[String(displayId)];
    if (mapped) return normalizeRarity(mapped);
    return 'SS';
  }
  return normalizeRarity(card.rarity);
}

/** Every tier above C carries a foil layer (the look itself is chosen by the tier class in foil.css). */
export function isSparkleRarity(rarity: Rarity): boolean {
  return rarity !== 'C';
}

export function getCardSparkleVariant(cardId: number): number {
  const h = Math.imul(cardId ^ 0x9e3779b9, 2654435761) >>> 0;
  return h % 10;
}

export function getShimmerJitterVars(cardId: number, idx = 0): CSSProperties {
  // Deterministic non-uniform delay, speed, angle & star positions per card
  const seed = Math.abs((cardId * 2654435761) ^ ((idx + 1) * 2246822519)) >>> 0;
  const delayMs = -((seed % 4700) + 120);
  const durMs = 2150 + ((seed >>> 8) % 1450);
  const angleDeg = 95 + ((seed >>> 16) % 70);
  const hueShift = ((seed >>> 4) % 36) - 18;
  return {
    ['--shimmer-delay' as string]: `${delayMs}ms`,
    ['--shimmer-dur' as string]: `${durMs}ms`,
    ['--sparkle-angle' as string]: `${angleDeg}deg`,
    ['--sparkle-hue' as string]: `${hueShift * 2}deg`,
    ['--star-dx' as string]: `${((seed >>> 12) % 13) - 6}%`,
    ['--star-dy' as string]: `${((seed >>> 20) % 13) - 6}%`,
  };
}

// Per-slot rarity distributions for a 5-card booster pack (with guaranteed >= S in Slot 5):
// Slots 1-3 (3 cards): 70% C, 24% B, 6% A
// Slot 4 (1 card):     48% B, 36% A, 12% S, 3% SS, 1% SSS
// Slot 5 (1 card):     72% S, 21% SS, 7% SSS  (Guarantee >= S in every pack)
export const SLOT_TABLES: Record<Rarity, number>[] = [
  { C: 0.70, B: 0.24, A: 0.06, S: 0, SS: 0, SSS: 0 },
  { C: 0.70, B: 0.24, A: 0.06, S: 0, SS: 0, SSS: 0 },
  { C: 0.70, B: 0.24, A: 0.06, S: 0, SS: 0, SSS: 0 },
  { C: 0, B: 0.48, A: 0.36, S: 0.12, SS: 0.03, SSS: 0.01 },
  { C: 0, B: 0, A: 0, S: 0.72, SS: 0.21, SSS: 0.07 },
];

// Used on the final card of a 5-pack bundle (x5) -> guaranteed >= SS!
export const GUARANTEED_SS_SLOT: Record<Rarity, number> = {
  C: 0, B: 0, A: 0, S: 0, SS: 0.78, SSS: 0.22,
};

export const FALLBACK_ORDER: Rarity[] = ['S', 'A', 'B', 'C', 'SS', 'SSS'];
export const PITY_S_FALLBACK_ORDER: Rarity[] = ['S', 'SS', 'SSS', 'A', 'B', 'C'];
export const PITY_SS_FALLBACK_ORDER: Rarity[] = ['SS', 'SSS', 'S', 'A', 'B', 'C'];

function resolveSlotDistribution(
  table: Record<Rarity, number>,
  available: Set<Rarity>,
  fbOrder: Rarity[] = FALLBACK_ORDER
): Record<Rarity, number> {
  const res: Record<Rarity, number> = { C: 0, B: 0, A: 0, S: 0, SS: 0, SSS: 0 };
  for (const tier of RARITY_ORDER) {
    const p = table[tier] || 0;
    if (p <= 0) continue;
    if (available.has(tier)) {
      res[tier] += p;
    } else {
      const fb = fbOrder.find((t) => available.has(t));
      if (fb) res[fb] += p;
    }
  }
  return res;
}

export interface PackDropSummary {
  tierCounts: Record<Rarity, number>;
  tierSlotPct: Record<Rarity, number>; // share of total draws per tier (exact sum = 100%)
  tierPackChance: Record<Rarity, number>; // probability >=1 copy of tier appears in 1 pack (0..100%)
  tierExpectedCopies: Record<Rarity, number>; // expected copies of tier per pack
  perCardPackChance: Record<number, number>; // exact probability (%) a specific card drops in 1 pack
  perCardSlotPct: Record<number, number>; // exact per-draw % (sum across all cards in pack = 100%)
}

export function computePackDropRates(pack: PackDef): PackDropSummary {
  const tierCounts: Record<Rarity, number> = { C: 0, B: 0, A: 0, S: 0, SS: 0, SSS: 0 };
  const available = new Set<Rarity>();
  for (const ref of pack.cards) {
    const r = normalizeRarity(ref.rarity);
    tierCounts[r]++;
    available.add(r);
  }

  const resolvedSlots = SLOT_TABLES.map((tbl, idx) =>
    resolveSlotDistribution(tbl, available, idx === 4 ? PITY_S_FALLBACK_ORDER : FALLBACK_ORDER)
  );
  const tierSlotPct: Record<Rarity, number> = { C: 0, B: 0, A: 0, S: 0, SS: 0, SSS: 0 };
  const tierPackChance: Record<Rarity, number> = { C: 0, B: 0, A: 0, S: 0, SS: 0, SSS: 0 };
  const tierExpectedCopies: Record<Rarity, number> = { C: 0, B: 0, A: 0, S: 0, SS: 0, SSS: 0 };

  for (const tier of RARITY_ORDER) {
    let missAll = 1;
    let expected = 0;
    for (const slotDist of resolvedSlots) {
      const p = slotDist[tier];
      missAll *= 1 - p;
      expected += p;
    }
    tierPackChance[tier] = (1 - missAll) * 100;
    tierExpectedCopies[tier] = expected;
    tierSlotPct[tier] = (expected / resolvedSlots.length) * 100;
  }

  const perCardPackChance: Record<number, number> = {};
  const perCardSlotPct: Record<number, number> = {};
  for (const ref of pack.cards) {
    const r = normalizeRarity(ref.rarity);
    const n = tierCounts[r];
    if (n <= 0) {
      perCardPackChance[ref.id] = 0;
      perCardSlotPct[ref.id] = 0;
      continue;
    }
    let missAll = 1;
    for (const slotDist of resolvedSlots) {
      const pCardInSlot = slotDist[r] / n;
      missAll *= 1 - pCardInSlot;
    }
    perCardPackChance[ref.id] = (1 - missAll) * 100;
    perCardSlotPct[ref.id] = (tierExpectedCopies[r] / (resolvedSlots.length * n)) * 100;
  }

  return {
    tierCounts,
    tierSlotPct,
    tierPackChance,
    tierExpectedCopies,
    perCardPackChance,
    perCardSlotPct,
  };
}

export interface AttrVisual {
  key: 'EARTH' | 'WATER' | 'FIRE' | 'WIND' | 'LIGHT' | 'DARK' | 'DIVINE' | 'SPELL' | 'TRAP';
  label: string;
  short: string;
  bg: string;
  border: string;
}

export function getCardVisualBadge(card: CardEntry): AttrVisual {
  if ((card.type & 0x2) !== 0) {
    return { key: 'SPELL', label: 'SPELL', short: 'M', bg: '#16947e', border: '#8effe8' };
  }
  if ((card.type & 0x4) !== 0) {
    return { key: 'TRAP', label: 'TRAP', short: 'T', bg: '#b02c76', border: '#ffb6e4' };
  }
  switch (card.attribute) {
    case 0x01:
      return { key: 'EARTH', label: 'EARTH', short: 'E', bg: '#98622c', border: '#f2c480' };
    case 0x02:
      return { key: 'WATER', label: 'WATER', short: 'W', bg: '#1c7ccc', border: '#aaecff' };
    case 0x04:
      return { key: 'FIRE', label: 'FIRE', short: 'F', bg: '#c43422', border: '#ffd082' };
    case 0x08:
      return { key: 'WIND', label: 'WIND', short: 'A', bg: '#26985c', border: '#baffce' };
    case 0x10:
      return { key: 'LIGHT', label: 'LIGHT', short: 'L', bg: '#d4a82c', border: '#fffad2' };
    case 0x20:
      return { key: 'DARK', label: 'DARK', short: 'D', bg: '#762e9e', border: '#eabaff' };
    case 0x40:
      return { key: 'DIVINE', label: 'DIVINE', short: '★', bg: '#e8b226', border: '#ffffe6' };
    default:
      return { key: 'EARTH', label: 'MONSTER', short: 'M', bg: '#70583c', border: '#d8c29d' };
  }
}

/** What kind of monster: "Hiệu Ứng", "Dung Hợp", "Lật"… The words are those of the card texts and of the duel. */
export function getMonsterKind(card: CardEntry, lang: Language): string {
  const vi = lang === 'vi';
  const has = (bit: number) => (card.type & bit) !== 0;
  if (has(0x40)) return vi ? 'Dung Hợp' : 'Fusion';
  if (has(0x80)) return vi ? 'Nghi Lễ' : 'Ritual';
  if (has(0x400000)) return 'Toon';
  if (has(0x200)) return 'Spirit';
  if (has(0x400)) return 'Union';
  if (has(0x200000)) return vi ? 'Lật' : 'Flip';
  if (has(0x20)) return vi ? 'Hiệu Ứng' : 'Effect';
  return vi ? 'Thường' : 'Normal';
}

export function getCardKindTag(card: CardEntry, lang: Language): string {
  if ((card.type & 0x2) !== 0) {
    if ((card.type & 0x10000) !== 0) return lang === 'vi' ? 'Phép Nhanh' : 'Quick-Play Spell';
    if ((card.type & 0x20000) !== 0) return lang === 'vi' ? 'Phép Liên Tục' : 'Continuous Spell';
    if ((card.type & 0x40000) !== 0) return lang === 'vi' ? 'Phép Trang Bị' : 'Equip Spell';
    if ((card.type & 0x80000) !== 0) return lang === 'vi' ? 'Phép Môi Trường' : 'Field Spell';
    if ((card.type & 0x80) !== 0) return lang === 'vi' ? 'Phép Nghi Lễ' : 'Ritual Spell';
    return lang === 'vi' ? 'Phép Thường' : 'Normal Spell';
  }
  if ((card.type & 0x4) !== 0) {
    if ((card.type & 0x20000) !== 0) return lang === 'vi' ? 'Bẫy Liên Tục' : 'Continuous Trap';
    if ((card.type & 0x100000) !== 0) return lang === 'vi' ? 'Bẫy Phản Công' : 'Counter Trap';
    return lang === 'vi' ? 'Bẫy Thường' : 'Normal Trap';
  }
  return getMonsterKind(card, lang);
}

export function getQuickCardSubtype(card: CardEntry, lang: Language): { icon: string; label: string; color: string } {
  const vi = lang === 'vi';
  if ((card.type & 0x2) !== 0) {
    if ((card.type & 0x10000) !== 0) return { icon: '⚡', label: vi ? 'Nhanh' : 'Quick-Play', color: '#6effdb' };
    if ((card.type & 0x20000) !== 0) return { icon: '∞', label: vi ? 'Liên Tục' : 'Continuous', color: '#6effdb' };
    if ((card.type & 0x40000) !== 0) return { icon: '⚔', label: vi ? 'Trang Bị' : 'Equip', color: '#6effdb' };
    if ((card.type & 0x80000) !== 0) return { icon: '🌍', label: vi ? 'Môi Trường' : 'Field', color: '#6effdb' };
    if ((card.type & 0x80) !== 0) return { icon: '◈', label: vi ? 'Nghi Lễ' : 'Ritual', color: '#6effdb' };
    return { icon: '❖', label: vi ? 'Phép Thường' : 'Normal Spell', color: '#7eead2' };
  }
  if ((card.type & 0x4) !== 0) {
    if ((card.type & 0x20000) !== 0) return { icon: '∞', label: vi ? 'Liên Tục' : 'Continuous', color: '#ff96d0' };
    if ((card.type & 0x100000) !== 0) return { icon: '↩', label: vi ? 'Phản Công' : 'Counter', color: '#ff96d0' };
    return { icon: '❖', label: vi ? 'Bẫy Thường' : 'Normal Trap', color: '#f29bc9' };
  }
  return { icon: '', label: getMonsterKind(card, lang), color: '#cfe2f5' };
}

export const STAT_ICONS = {
  level: './icons/stat/level.png',
  atk: './icons/stat/atk.png',
  def: './icons/stat/def.png',
} as const;

export function getAttrIconPath(card: CardEntry): string {
  if ((card.type & 0x2) !== 0) return './icons/attr/spell.png';
  if ((card.type & 0x4) !== 0) return './icons/attr/trap.png';
  switch (card.attribute) {
    case 0x01: return './icons/attr/earth.png';
    case 0x02: return './icons/attr/water.png';
    case 0x04: return './icons/attr/fire.png';
    case 0x08: return './icons/attr/wind.png';
    case 0x10: return './icons/attr/light.png';
    case 0x20: return './icons/attr/dark.png';
    case 0x40: return './icons/attr/divine.png';
    default: return './icons/attr/earth.png';
  }
}

export function getSpellTrapIcon(card: CardEntry, lang: Language): { src: string; title: string } | null {
  const vi = lang === 'vi';
  if ((card.type & 0x2) !== 0) {
    if ((card.type & 0x10000) !== 0) return { src: './icons/st/quickplay.png', title: vi ? 'Phép Nhanh' : 'Quick-Play Spell' };
    if ((card.type & 0x20000) !== 0) return { src: './icons/st/continuous.png', title: vi ? 'Phép Liên Tục' : 'Continuous Spell' };
    if ((card.type & 0x40000) !== 0) return { src: './icons/st/equip.png', title: vi ? 'Phép Trang Bị' : 'Equip Spell' };
    if ((card.type & 0x80000) !== 0) return { src: './icons/st/field.png', title: vi ? 'Phép Môi Trường' : 'Field Spell' };
    if ((card.type & 0x80) !== 0) return { src: './icons/st/ritual.png', title: vi ? 'Phép Nghi Lễ' : 'Ritual Spell' };
    return null;
  }
  if ((card.type & 0x4) !== 0) {
    if ((card.type & 0x20000) !== 0) return { src: './icons/st/continuous.png', title: vi ? 'Bẫy Liên Tục' : 'Continuous Trap' };
    if ((card.type & 0x100000) !== 0) return { src: './icons/st/counter.png', title: vi ? 'Bẫy Phản Công' : 'Counter Trap' };
    return null;
  }
  return null;
}

export const RACE_ICON_TABLE: [number, string, string, string][] = [
  [0x1, 'warrior', 'Chiến Binh', 'Warrior'],
  [0x2, 'spellcaster', 'Pháp Sư', 'Spellcaster'],
  [0x4, 'fairy', 'Tiên Tộc', 'Fairy'],
  [0x8, 'fiend', 'Ác Quỷ', 'Fiend'],
  [0x10, 'zombie', 'Xác Sống', 'Zombie'],
  [0x20, 'machine', 'Máy Móc', 'Machine'],
  [0x40, 'aqua', 'Thủy Tộc', 'Aqua'],
  [0x80, 'pyro', 'Hỏa Tộc', 'Pyro'],
  [0x100, 'rock', 'Đá', 'Rock'],
  [0x200, 'winged_beast', 'Chim Thú', 'Winged Beast'],
  [0x400, 'plant', 'Thực Vật', 'Plant'],
  [0x800, 'insect', 'Côn Trùng', 'Insect'],
  [0x1000, 'thunder', 'Sấm Sét', 'Thunder'],
  [0x2000, 'dragon', 'Rồng', 'Dragon'],
  [0x4000, 'beast', 'Quái Thú', 'Beast'],
  [0x8000, 'beast_warrior', 'Thú Chiến Binh', 'Beast-Warrior'],
  [0x10000, 'dinosaur', 'Khủng Long', 'Dinosaur'],
  [0x20000, 'fish', 'Cá', 'Fish'],
  [0x40000, 'sea_serpent', 'Hải Xà', 'Sea Serpent'],
  [0x80000, 'reptile', 'Bò Sát', 'Reptile'],
  [0x200000, 'divine_beast', 'Thần Thú', 'Divine-Beast'],
];

export function getRaceIcon(card: CardEntry, lang: Language): { src: string; title: string } | null {
  if ((card.type & 0x1) === 0 || !card.race) return null;
  for (const [bit, file, viName, enName] of RACE_ICON_TABLE) {
    if ((card.race & bit) !== 0) {
      return {
        src: `./icons/race/${file}.png`,
        title: lang === 'vi' ? viName : enName,
      };
    }
  }
  return null;
}
