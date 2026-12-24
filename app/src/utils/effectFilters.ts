export interface EffectCategoryDef {
  bit: number;
  label_vi: string;
  label_en: string;
}

// Exact EDOPro `datas.category` 32-bit flags (matching strings.conf !system 1100..1130)
export const EDOPRO_EFFECT_FILTERS: EffectCategoryDef[] = [
  { bit: 0x1, label_vi: 'Phá quái thú', label_en: 'Destroy monsters' },
  { bit: 0x2, label_vi: 'Phá Phép/Bẫy', label_en: 'Destroy Spells/Traps' },
  { bit: 0x4, label_vi: 'Xay bộ bài', label_en: 'Mill the Deck' },
  { bit: 0x8, label_vi: 'Phá bài trên tay', label_en: 'Discard' },
  { bit: 0x10, label_vi: 'Đưa xuống Mộ', label_en: 'Send to GY' },
  { bit: 0x20, label_vi: 'Đưa về tay', label_en: 'Return to hand' },
  { bit: 0x40, label_vi: 'Đưa về bộ bài', label_en: 'Return to Deck' },
  { bit: 0x80, label_vi: 'Trục xuất', label_en: 'Banish' },
  { bit: 0x100, label_vi: 'Rút bài', label_en: 'Draw' },
  { bit: 0x200, label_vi: 'Tìm bài', label_en: 'Search' },
  { bit: 0x400, label_vi: 'Đổi ATK/DEF', label_en: 'Change ATK/DEF' },
  { bit: 0x800, label_vi: 'Đổi Cấp', label_en: 'Change Levels' },
  { bit: 0x1000, label_vi: 'Đổi tư thế', label_en: 'Change positions' },
  { bit: 0x2000, label_vi: 'Đánh xuyên thủ', label_en: 'Piercing' },
  { bit: 0x4000, label_vi: 'Đánh trực tiếp', label_en: 'Attack directly' },
  { bit: 0x8000, label_vi: 'Đánh nhiều lần', label_en: 'Attack twice or more' },
  { bit: 0x10000, label_vi: 'Vô hiệu kích hoạt', label_en: 'Negate activations' },
  { bit: 0x20000, label_vi: 'Vô hiệu hiệu ứng', label_en: 'Negate effects' },
  { bit: 0x40000, label_vi: 'Gây sát thương LP', label_en: 'Burn LP' },
  { bit: 0x80000, label_vi: 'Hồi LP', label_en: 'Gain LP' },
  { bit: 0x100000, label_vi: 'Triệu Hồi Đặc Biệt', label_en: 'Special Summon' },
  { bit: 0x400000, label_vi: 'Tạo Token', label_en: 'Tokens' },
  { bit: 0x800000, label_vi: 'Dung Hợp', label_en: 'Fusion' },
  { bit: 0x1000000, label_vi: 'Nghi Lễ', label_en: 'Ritual' },
  { bit: 0x10000000, label_vi: 'Counter', label_en: 'Counters' },
  { bit: 0x20000000, label_vi: 'Đồng xu, xúc xắc', label_en: 'Coins and dice' },
  { bit: 0x40000000, label_vi: 'Cướp quái thú', label_en: 'Take control' },
];

export function countSelectedEffects(mask: number): number {
  let n = 0;
  for (const def of EDOPRO_EFFECT_FILTERS) {
    if ((mask & def.bit) !== 0) n++;
  }
  return n;
}
