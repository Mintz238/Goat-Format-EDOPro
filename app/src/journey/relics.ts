// Relics: they work outside duels only, for the whole run (sigils are for the duels). What a relic changes in numbers
// is in `tune`; what needs code is a knob (types.ts Knobs) or is named in run.ts.

import type { EconomyFile, EnvFile, Knobs, Tier } from './types.ts';
import type { Text } from './world.ts';

export type RelicRarity = 'common' | 'rare' | 'boss';

export interface RelicTune {
  economy: EconomyFile;
  env: EnvFile;
  knobs: Knobs;
}

export interface RelicDef {
  id: string;
  icon: string;
  rarity: RelicRarity;
  name: Text;
  text: Text;
  tune?: (t: RelicTune) => void;
  /** used up a number of times instead of lasting (RelicInst.left) */
  charges?: number;
}

const T = (vi: string, en: string): Text => ({ vi, en });
const pct = (n: number, p: number) => Math.round((n * (100 + p)) / 100);

/** Every price of the shops changes by p percent. */
export function shopPrices(e: EconomyFile, p: number) {
  const s = e.shop;
  for (const k of Object.keys(s.card_price) as Tier[]) s.card_price[k] = pct(s.card_price[k]!, p);
  for (const k of Object.keys(s.add_mod_price) as Tier[]) s.add_mod_price[k] = pct(s.add_mod_price[k], p);
  s.remove_card = pct(s.remove_card, p);
  s.heal.price = pct(s.heal.price, p);
  s.lp.price = pct(s.lp.price, p);
  fusionPrices(e, p);
}
export function fusionPrices(e: EconomyFile, p: number) {
  e.fusion_shop.fusion_price = pct(e.fusion_shop.fusion_price, p);
  e.fusion_shop.ritual_price = pct(e.fusion_shop.ritual_price, p);
}
export function goldGain(e: EconomyFile, p: number) {
  for (const k of ['fight', 'elite', 'boss'] as const) e.gold[k] = [pct(e.gold[k][0], p), pct(e.gold[k][1], p)];
}
/** Moves part of a tier table one tier up. */
export function raiseTiers(rates: Record<Tier, number>, share: number) {
  const { C, B, A } = rates;
  rates.C = C * (1 - share);
  rates.B = B * (1 - share) + C * share;
  rates.A = A * (1 - share) + B * share;
  rates.S += A * share;
}

export const RELICS: RelicDef[] = [
  // ---- common
  { id: 'purse', icon: '💰', rarity: 'common', name: T('Túi Vàng Kaiba', "Kaiba's Purse"), text: T('Vàng rơi từ trận đấu nhiều hơn 30%.', 'Fights give 30% more gold.'), tune: (t) => goldGain(t.economy, 30) },
  { id: 'tea', icon: '🍵', rarity: 'common', name: T('Trà Của Ông', "Grandpa's Tea"), text: T('Hồi 6% LP tối đa sau mỗi trận thắng.', 'Recover 6% of max LP after every won duel.'), tune: (t) => void (t.knobs.victoryHeal += 6) },
  { id: 'coupon', icon: '🎟', rarity: 'common', name: T('Phiếu Giảm Giá', 'Coupon Book'), text: T('Mọi cửa hàng rẻ hơn 25%.', 'Every shop is 25% cheaper.'), tune: (t) => shopPrices(t.economy, -25) },
  { id: 'tent', icon: '⛺', rarity: 'common', name: T('Lều Trại', 'Tent'), text: T('Nghỉ chân hồi thêm 20% LP tối đa.', 'Rest sites heal 20% of max LP more.'), tune: (t) => void (t.economy.rest.heal_pct += 20) },
  { id: 'herb', icon: '🌿', rarity: 'common', name: T('Thảo Dược', 'Healing Herb'), text: T('LP tối đa +1000 ngay lập tức.', '+1000 max LP at once.') },
  { id: 'pouch', icon: '💎', rarity: 'common', name: T('Túi Ngọc', 'Pouch of Gems'), text: T('Nhận ngay 200 vàng.', '200 gold at once.') },
  { id: 'scissors', icon: '✂', rarity: 'common', name: T('Kéo Bạc', 'Silver Scissors'), text: T('Bỏ lá ở cửa hàng không mất vàng.', 'Removing a card in a shop is free.'), tune: (t) => void (t.economy.shop.remove_card = 0) },
  { id: 'bell', icon: '🔔', rarity: 'common', name: T('Chuông Gió', 'Wind Chime'), text: T('Mỗi lần gặp sự kiện: hồi 8% LP tối đa.', 'Every event you enter: recover 8% of max LP.'), tune: (t) => void (t.knobs.eventHeal += 8) },
  { id: 'horn', icon: '📯', rarity: 'common', name: T('Tù Và Thách Đấu', 'Challenge Horn'), text: T('Kẻ địch đặc biệt xuất hiện nhiều hơn hẳn ở các vùng sau.', 'Special enemies show up far more often in the lands to come.'), tune: (t) => void (t.knobs.specials += 1) },
  { id: 'treasure_map', icon: '🗺', rarity: 'common', name: T('Bản Đồ Kho Báu', 'Treasure Map'), text: T('Thêm nhiều rương cổ vật ở các vùng sau.', 'More relic chests in the lands to come.'), tune: (t) => void (t.knobs.treasure += 0.8) },
  { id: 'glass', icon: '🔍', rarity: 'common', name: T('Kính Lúp', 'Magnifier'), text: T('Phần thưởng lá bài có thêm 1 lựa chọn.', 'Card rewards show 1 more card.'), tune: (t) => void (t.economy.reward_choices += 1) },
  { id: 'seal', icon: '📜', rarity: 'common', name: T('Ấn Sáp', 'Wax Seal'), text: T('Khế ước trả nhiều hơn 50%.', 'Contracts pay 50% more.'), tune: (t) => void (t.knobs.contractPct += 50) },
  { id: 'mirror_shard', icon: '🔮', rarity: 'common', name: T('Mảnh Gương Ký Ức', 'Memory Mirror'), text: T('Mảnh ký ức cuối lượt chơi nhiều hơn 25%.', '25% more memory shards at the end of the run.'), tune: (t) => void (t.knobs.shardPct += 25) },
  { id: 'candle', icon: '🕯', rarity: 'common', name: T('Nến Đen', 'Black Candle'), text: T('Mỗi lời nguyền đang mang: vàng rơi nhiều hơn 25%.', 'Fights give 25% more gold for each curse you carry.') },
  { id: 'crown_card', icon: '🃏', rarity: 'common', name: T('Hộp Bài Đôi', 'Twin Deck Box'), text: T('Mỗi lá chọn từ phần thưởng được thêm 1 bản.', 'Cards picked as a reward come with 1 more copy.'), tune: (t) => { t.economy.copies_per_pick += 1; t.economy.copies_early.copies += 1; t.economy.copies_owned += 1; } },
  // ---- rare
  { id: 'dice', icon: '🎲', rarity: 'rare', name: T('Xúc Xắc May Mắn', 'Lucky Die'), text: T('Mỗi phần thưởng lá bài được đổi thêm 1 lần.', 'Every card reward can be rolled again 1 more time.'), tune: (t) => void (t.knobs.rewardRerolls += 1) },
  { id: 'boots', icon: '👢', rarity: 'rare', charges: 3, name: T('Giày Dịch Chuyển', 'Blink Boots'), text: T('3 lần: đi tới bất kỳ ô nào của tầng kế, không cần đường nối.', '3 times: step to any node of the next floor, linked or not.') },
  { id: 'anvil', icon: '⚒', rarity: 'rare', name: T('Đe Sắt', 'Iron Anvil'), text: T('Thêm modify lúc nghỉ chân cũng hồi nửa lượng LP.', 'Adding a modifier at a rest site heals half as much as resting.'), tune: (t) => void (t.knobs.restBoth = true) },
  { id: 'trophy', icon: '🏆', rarity: 'rare', name: T('Cúp Tinh Anh', 'Elite Trophy'), text: T('Mỗi Tinh Anh bị hạ: LP tối đa +800.', '+800 max LP for every elite you beat.'), tune: (t) => void (t.knobs.eliteLp += 800) },
  { id: 'compass', icon: '🧭', rarity: 'rare', name: T('La Bàn Cổ', 'Ancient Compass'), text: T('Mỗi ngã ba mở thêm 1 vùng đất để chọn.', '1 more land to choose from at every crossroads.'), tune: (t) => void (t.knobs.regionChoices += 1) },
  { id: 'magnet', icon: '🧲', rarity: 'rare', name: T('Nam Châm Ấn Ký', 'Sigil Magnet'), text: T('Mỗi lần chọn ấn ký có thêm 1 lựa chọn.', '1 more choice whenever you pick a sigil.'), tune: (t) => void (t.env.altar.choices += 1) },
  { id: 'feather', icon: '🦚', rarity: 'rare', name: T('Lông Phượng Hoàng', 'Phoenix Feather'), text: T('Thêm 1 lần được đấu lại khi thua, với ít nhất nửa LP tối đa.', '1 more lost duel may be fought again, with at least half your maximum LP.') },
  { id: 'whetstone', icon: '🔪', rarity: 'rare', name: T('Đá Mài', 'Whetstone'), text: T('Modify được mời chào thường cao hơn 1 hạng.', 'Offered modifiers are often one tier higher.'), tune: (t) => raiseTiers(t.economy.mod_offers.tier_rates, 0.45) },
  { id: 'poly_charm', icon: '🌀', rarity: 'rare', name: T('Bùa Dung Hợp', 'Fusion Charm'), text: T('Dung Hợp dễ gặp gấp đôi, tiệm Dung Hợp rẻ hơn 40%.', 'Polymerization shows up twice as often, Fusion shops are 40% cheaper.'), tune: (t) => { t.economy.poly.chance *= 2; t.economy.poly.chance_owned *= 2; fusionPrices(t.economy, -40); } },
  { id: 'bank', icon: '🏦', rarity: 'rare', name: T('Sổ Tiết Kiệm', 'Savings Book'), text: T('Hạ trùm vùng: thêm 30% số vàng đang có (tối đa 300).', 'Beating a land boss: 30% of your gold on top (300 at most).') },
  { id: 'quill', icon: '🖋', rarity: 'rare', name: T('Bút Lông Vũ', 'Feather Quill'), text: T('Vào mỗi vùng đất mới: 2 lá ngẫu nhiên nhận 1 modify Hiếm.', 'Entering a new land: 2 random cards gain a Rare modifier.') },
  { id: 'badge', icon: '🏷', rarity: 'rare', name: T('Thẻ Khách Quen', 'Regular Customer'), text: T('Cửa hàng nào cũng bán ấn ký, giá rẻ hơn 30%.', 'Every shop sells a sigil, 30% cheaper.'), tune: (t) => { t.env.shop.chance = 1; t.env.shop.price = t.env.shop.price.map((p) => pct(p, -30)); } },
  { id: 'twin_mirror', icon: '👯', rarity: 'rare', charges: 1, name: T('Gương Song Sinh', 'Twin Mirror'), text: T('Ấn ký tiếp theo bạn chọn được nhân đôi.', 'The next sigil you pick is doubled.') },
  { id: 'key', icon: '🗝', rarity: 'rare', name: T('Chìa Khóa Vạn Năng', 'Skeleton Key'), text: T('Rương mở ra thêm 1 cổ vật để chọn.', 'Chests show 1 more relic to choose from.'), tune: (t) => void (t.knobs.relicChoices += 1) },
  { id: 'ledger', icon: '📒', rarity: 'rare', name: T('Sổ Đen', 'Black Ledger'), text: T('Bỏ qua phần thưởng lá bài: nhận 60 vàng.', 'Skipping a card reward gives 60 gold.'), tune: (t) => void (t.knobs.skipGold += 60) },
  // ---- boss relics: strong, most with a price
  { id: 'crown', icon: '👑', rarity: 'boss', name: T('Vương Miện Nứt', 'Cracked Crown'), text: T('Phần thưởng lá bài cao hơn 1 hạng, nhưng bớt 1 lựa chọn.', 'Card rewards are one tier higher, but show 1 card less.'), tune: (t) => { for (const k of ['fight', 'elite', 'boss', 'event'] as const) raiseTiers(t.economy.tier_rates[k], 0.8); raiseTiers(t.economy.tier_rates_late.fight, 0.8); t.economy.reward_choices = Math.max(1, t.economy.reward_choices - 1); } },
  { id: 'dragon_heart', icon: '💗', rarity: 'boss', name: T('Trái Tim Rồng', 'Dragon Heart'), text: T('LP tối đa +3500. Nghỉ chân chỉ còn hồi một nửa.', '+3500 max LP. Rest sites heal half as much.'), tune: (t) => void (t.economy.rest.heal_pct = Math.round(t.economy.rest.heal_pct / 2)) },
  { id: 'blood_pact', icon: '🩸', rarity: 'boss', name: T('Khế Ước Máu', 'Blood Pact'), text: T('Thiếu vàng ở cửa hàng thì trả bằng LP (10 LP cho 1 vàng), và cửa hàng rẻ hơn 20%.', 'Pay with LP when short of gold (10 LP for 1 gold), and shops are 20% cheaper.'), tune: (t) => { t.knobs.payWithLp = true; shopPrices(t.economy, -20); } },
  { id: 'third_eye', icon: '👁', rarity: 'boss', name: T('Con Mắt Thứ Ba', 'Third Eye'), text: T('Ấn ký được mời chào luôn từ hạng Hiếm trở lên. Địch có thêm 10% LP.', 'Offered sigils are always Rare or better. Enemies have 10% more LP.'), tune: (t) => { t.knobs.sigilMinTier = Math.max(t.knobs.sigilMinTier, 1); t.economy.enemy_lp.base *= 1.1; t.economy.enemy_lp.per_floor *= 1.1; } },
  { id: 'incense', icon: '⚱', rarity: 'boss', name: T('Lư Hương Cổ', 'Old Censer'), text: T('Nhận ngay 2 cổ vật ngẫu nhiên và 1 lời nguyền.', '2 random relics and 1 curse at once.') },
  { id: 'gate', icon: '🌌', rarity: 'boss', name: T('Cổng Không Gian', 'Star Gate'), text: T('Luôn đi được tới bất kỳ ô nào của tầng kế. Tinh Anh có thêm 20% LP.', 'You can always step to any node of the next floor. Elites have 20% more LP.'), tune: (t) => { t.knobs.freeWalk = true; t.economy.enemy_lp.elite_mult *= 1.2; } },
  { id: 'forbidden_book', icon: '📕', rarity: 'boss', name: T('Sách Cấm', 'Forbidden Book'), text: T('3 lá ngẫu nhiên nhận 1 modify Huyền thoại. LP tối đa giảm 1500.', '3 random cards gain a Legendary modifier. -1500 max LP.') },
  { id: 'furnace', icon: '🔥', rarity: 'boss', name: T('Lò Luyện Đôi', 'Twin Furnace'), text: T('Nghỉ chân được làm 2 việc. Nghỉ chân hồi ít hơn 10%.', 'Do 2 things at every rest site. Rest sites heal 10% less.'), tune: (t) => { t.knobs.restActions += 1; t.economy.rest.heal_pct = Math.min(t.economy.rest.heal_pct, Math.max(10, t.economy.rest.heal_pct - 10)); } },
  { id: 'star', icon: '🌟', rarity: 'boss', name: T('Ngôi Sao Rơi', 'Fallen Star'), text: T('Thêm 1 lần được đấu lại khi thua, và hồi đầy LP ngay.', '1 more lost duel may be fought again, and LP are restored at once.') },
  { id: 'coin', icon: '🌗', rarity: 'boss', name: T('Đồng Xu Hai Mặt', 'Two-Faced Coin'), text: T('Mỗi trận thắng: 50% gấp ba vàng, 50% không có vàng.', 'After every won duel: 50% triple gold, 50% none.') },
  { id: 'gem_eye', icon: '💠', rarity: 'boss', name: T('Ngọc Tham Lam', 'Greedy Gem'), text: T('Mỗi vùng mới cho 1 ấn ký ngẫu nhiên từ hạng Hiếm. Không còn hồi LP khi hạ trùm.', 'Each new land gives a random sigil, Rare or better. Beating a boss no longer heals.'), tune: (t) => void (t.knobs.bossHeal = 0) },
];

const byId = new Map(RELICS.map((r) => [r.id, r]));
export function relicDef(id: string): RelicDef | undefined {
  return byId.get(id);
}
