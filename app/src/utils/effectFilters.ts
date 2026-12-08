export interface EffectCategoryDef {
  bit: number;
  label_vi: string;
  label_en: string;
}

// Exact EDOPro `datas.category` 32-bit flags (matching strings.conf !system 1100..1130)
export const EDOPRO_EFFECT_FILTERS: EffectCategoryDef[] = [
  { bit: 0x1, label_vi: 'Phá Quái Thú', label_en: 'Destroy Monster' },
  { bit: 0x2, label_vi: 'Phá Phép/Bẫy', label_en: 'Destroy S/T' },
  { bit: 0x4, label_vi: 'Xay Bộ Bài', label_en: 'Destroy Deck' },
  { bit: 0x8, label_vi: 'Phá Tay Bài', label_en: 'Destroy Hand' },
  { bit: 0x10, label_vi: 'Đưa Xuống Mộ', label_en: 'Send to GY' },
  { bit: 0x20, label_vi: 'Đẩy Về Tay', label_en: 'Send to Hand' },
  { bit: 0x40, label_vi: 'Đẩy Về Bộ', label_en: 'Send to Deck' },
  { bit: 0x80, label_vi: 'Trục Xuất', label_en: 'Banish' },
  { bit: 0x100, label_vi: 'Rút Bài', label_en: 'Draw' },
  { bit: 0x200, label_vi: 'Tìm Bài', label_en: 'Search' },
  { bit: 0x400, label_vi: 'Đổi ATK/DEF', label_en: 'Change ATK/DEF' },
  { bit: 0x800, label_vi: 'Đổi Cấp (Level)', label_en: 'Change Level' },
  { bit: 0x1000, label_vi: 'Đổi Tư Thế', label_en: 'Change Position' },
  { bit: 0x2000, label_vi: 'Đánh Xuyên Thủ', label_en: 'Piercing' },
  { bit: 0x4000, label_vi: 'Đánh Trực Tiếp', label_en: 'Direct Attack' },
  { bit: 0x8000, label_vi: 'Đánh Nhiều Lần', label_en: 'Multi Attack' },
  { bit: 0x10000, label_vi: 'Phủ Định Kích Hoạt', label_en: 'Negate Activation' },
  { bit: 0x20000, label_vi: 'Vô Hiệu Hóa Hiệu Ứng', label_en: 'Negate Effect' },
  { bit: 0x40000, label_vi: 'Gây Sát Thương LP', label_en: 'Damage LP' },
  { bit: 0x80000, label_vi: 'Hồi Điểm Gốc (LP)', label_en: 'Recover LP' },
  { bit: 0x100000, label_vi: 'Triệu Hồi Đặc Biệt', label_en: 'Special Summon' },
  { bit: 0x400000, label_vi: 'Sinh Token', label_en: 'Token-Related' },
  { bit: 0x800000, label_vi: 'Dung Hợp (Fusion)', label_en: 'Fusion-Related' },
  { bit: 0x1000000, label_vi: 'Nghi Lễ (Ritual)', label_en: 'Ritual-Related' },
  { bit: 0x10000000, label_vi: 'Đếm Counter', label_en: 'Counter-Related' },
  { bit: 0x20000000, label_vi: 'May Rủi (Xu/Xúc Xắc)', label_en: 'Gamble' },
  { bit: 0x40000000, label_vi: 'Cướp Quyền Điều Khiển', label_en: 'Control' },
];

export function countSelectedEffects(mask: number): number {
  let n = 0;
  for (const def of EDOPRO_EFFECT_FILTERS) {
    if ((mask & def.bit) !== 0) n++;
  }
  return n;
}
