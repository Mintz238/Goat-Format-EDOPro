// What stays between runs: memory shards, the tree they buy, awakened souls, darkness levels opened, feats.

import type { EnvInst, HallEntry, JourneyRecords, JourneyRun, Nemesis, RunCard } from './types.ts';
import { CHAPTERS, chapterDef, MAX_DARKNESS, type Text } from './world.ts';
import { SOULS } from './heroes.ts';
import { bondLevelOf, bondPoints, BOND_STEPS, runBond } from './bonds.ts';
import { hallEntry, hallOf, keepInHall } from './hall.ts';
import type { PuzzleState } from './puzzles.ts';
import { keepTale, type Tale } from './chronicle.ts';
import { settleNotes, type NotesState } from './notes.ts';
import type { RaidState } from './raid.ts';
import { twistPoints } from './twists.ts';
import { grudgeAfter } from './nemesis.ts';
import { fusionPrices, goldGain, raiseTiers, shopPrices, type RelicTune } from './relics.ts';

const T = (vi: string, en: string): Text => ({ vi, en });

export interface JourneyMeta {
  shards: number;
  /** shards earned in all runs */
  earned: number;
  /** ranks of the perks bought */
  perks: Record<string, number>;
  /** souls awakened (besides the ones there from the start) */
  souls: string[];
  /** highest darkness level won per chapter */
  best: Record<string, number>;
  wins: Record<string, number>;
  /** scenes already seen */
  story: string[];
  relics: string[];
  regions: string[];
  /** bosses of lands beaten */
  bosses: Record<string, number>;
  feats: string[];
  /** the last won run: its deck and sigils become the Shadow of the last chapter */
  lastWin?: { deck: RunCard[]; env: EnvInst[]; soul: string; at: string };
  /** best floor of the endless tower */
  tower?: number;
  /** decks of won runs, newest first (hall.ts) */
  hall?: HallEntry[];
  /** most bosses beaten in one arena run */
  arena?: number;
  /** best score per date */
  daily?: Record<string, number>;
  /** rules of the last written page */
  twists?: string[];
  /** what was chosen last, to start there next time */
  pick?: { chapter: string; level: number; soul: string; hall?: string };
  /** what the last finished run brought (shown on its end screen) */
  gains?: RunGains;
  /** who ended a run and waits for the next one (nemesis.ts) */
  nemesis?: Nemesis;
  /** bond points per soul (bonds.ts) */
  bond?: Record<string, number>;
  /** lands whose wonder was visited (wonders.ts) */
  wonders?: string[];
  /** small wishes of the Keeper (notes.ts) */
  notes?: NotesState;
  /** the last runs, as the book tells them (chronicle.ts) */
  tales?: Tale[];
  /** the boss of the week, how often it was beaten, and the relic it left for the next journey (raid.ts) */
  raid?: RaidState;
  raidWins?: number;
  boon?: string;
  /** endgames tried (puzzles.ts) */
  puzzles?: Record<string, PuzzleState>;
  /** entries of the handbook that were opened during a run (handbook.ts) */
  hand?: string[];
}

export interface RunGains {
  seed: number;
  shards: number;
  parts: { label: string; n: number }[];
  souls: string[];
  feats: string[];
  /** darkness level opened */
  level?: { chapter: string; level: number };
  chapters: string[];
  /** the enemy who now holds a grudge, and the card it took this time */
  nemesis?: { id: string; wins: number; card?: RunCard };
  /** the soul of the run: points gained, bond level before and after */
  bond?: { soul: string; n: number; from: number; to: number };
  /** bond points with the guests of the campfire */
  met?: Record<string, number>;
  /** bosses beaten in the arena */
  arena?: number;
  /** notes in the margin that this run answered */
  notes?: string[];
  score: number;
  best: boolean;
}

export const emptyMeta = (): JourneyMeta => ({ shards: 0, earned: 0, perks: {}, souls: [], best: {}, wins: {}, story: [], relics: [], regions: [], bosses: {}, feats: [] });

// ---------------------------------------------------------------- the tree

export type Branch = 'body' | 'purse' | 'wit' | 'fate';
export const BRANCHES: { id: Branch; name: Text; icon: string; hue: string }[] = [
  { id: 'body', name: T('Thể Chất', 'Body'), icon: '❤️', hue: '#e0605a' },
  { id: 'purse', name: T('Tiền Tài', 'Purse'), icon: '💰', hue: '#e0b24a' },
  { id: 'wit', name: T('Trí Tuệ', 'Wit'), icon: '🧠', hue: '#5aa0e0' },
  { id: 'fate', name: T('Vận Mệnh', 'Fate'), icon: '🌙', hue: '#a86fe0' },
];

export interface PerkDef {
  id: string;
  branch: Branch;
  /** row in its branch, from the root */
  row: number;
  icon: string;
  name: Text;
  /** {n}: the number at the shown rank */
  text: Text;
  /** price of each rank */
  cost: number[];
  /** number shown for a rank (1..) */
  n?: (rank: number) => number;
  /** needs at least 1 rank of this perk */
  needs?: string;
  tune?: (t: RelicTune, rank: number) => void;
}

export const PERKS: PerkDef[] = [
  { id: 'vigor', branch: 'body', row: 0, icon: '💪', name: T('Sinh Lực', 'Vigor'), text: T('Bắt đầu với thêm {n} LP.', 'Start with {n} more LP.'), cost: [30, 60, 90, 130], n: (r) => r * 400, tune: (t, r) => void (t.economy.player_lp_start += r * 400) },
  { id: 'breath', branch: 'body', row: 1, icon: '🌬️', needs: 'vigor', name: T('Hồi Sức', 'Second Breath'), text: T('Hồi {n}% LP tối đa sau mỗi trận thắng.', 'Recover {n}% of max LP after every won duel.'), cost: [50, 90, 140], n: (r) => r * 2, tune: (t, r) => void (t.knobs.victoryHeal += r * 2) },
  { id: 'sleep', branch: 'body', row: 2, icon: '😴', needs: 'breath', name: T('Ngủ Sâu', 'Deep Sleep'), text: T('Nghỉ chân hồi thêm {n}%.', 'Rest sites heal {n}% more.'), cost: [60, 100], n: (r) => r * 8, tune: (t, r) => void (t.economy.rest.heal_pct += r * 8) },
  { id: 'scar', branch: 'body', row: 3, icon: '🩹', needs: 'sleep', name: T('Vết Sẹo', 'Scars'), text: T('Mỗi Tinh Anh bị hạ: LP tối đa +{n}.', '+{n} max LP for every elite beaten.'), cost: [90, 140], n: (r) => r * 300, tune: (t, r) => void (t.knobs.eliteLp += r * 300) },
  { id: 'will', branch: 'body', row: 4, icon: '🔥', needs: 'scar', name: T('Ý Chí Bất Diệt', 'Undying Will'), text: T('Mỗi lượt chơi được đấu lại 1 trận thua.', 'One lost duel per run may be fought again.'), cost: [350] },

  { id: 'coins', branch: 'purse', row: 0, icon: '💵', name: T('Vốn Liếng', 'Seed Money'), text: T('Bắt đầu với thêm {n} vàng.', 'Start with {n} more gold.'), cost: [25, 50, 80], n: (r) => r * 50, tune: (t, r) => void (t.economy.gold.start += r * 50) },
  { id: 'haggle', branch: 'purse', row: 1, icon: '🤝', needs: 'coins', name: T('Mặc Cả', 'Haggling'), text: T('Mọi cửa hàng rẻ hơn {n}%.', 'Every shop is {n}% cheaper.'), cost: [45, 80, 120], n: (r) => r * 6, tune: (t, r) => shopPrices(t.economy, -6 * r) },
  { id: 'loot', branch: 'purse', row: 2, icon: '🎒', needs: 'haggle', name: T('Chiến Lợi Phẩm', 'Spoils'), text: T('Vàng rơi nhiều hơn {n}%.', 'Fights give {n}% more gold.'), cost: [70, 120], n: (r) => r * 12, tune: (t, r) => goldGain(t.economy, 12 * r) },
  { id: 'shelves', branch: 'purse', row: 3, icon: '🏪', needs: 'loot', name: T('Kệ Hàng Đầy', 'Full Shelves'), text: T('Cửa hàng bày thêm {n} lá.', 'Shops show {n} more card(s).'), cost: [80, 130], n: (r) => r, tune: (t, r) => void (t.economy.shop.cards_offered += r) },
  { id: 'fuse', branch: 'purse', row: 4, icon: '🌀', needs: 'shelves', name: T('Bạn Hàng Dung Hợp', 'Fusion Partner'), text: T('Tiệm Dung Hợp rẻ hơn {n}%, có thêm 1 gói.', 'Fusion shops are {n}% cheaper and offer 1 more bundle.'), cost: [150], n: () => 25, tune: (t) => { fusionPrices(t.economy, -25); t.economy.fusion_shop.bundles_offered += 1; } },

  { id: 'choice', branch: 'wit', row: 0, icon: '🃏', name: T('Mở Lời', 'Opening Words'), text: T('Ấn ký đầu tiên có {n} lựa chọn.', 'The first sigil has {n} choices.'), cost: [40, 90], n: (r) => 3 + r, tune: (t, r) => void (t.knobs.startSigils += r) },
  { id: 'tinker', branch: 'wit', row: 1, icon: '🔧', needs: 'choice', name: T('Thợ Khéo', 'Tinkerer'), text: T('Modify được mời chào thường cao hơn hạng ({n}%).', 'Offered modifiers are more often a tier higher ({n}%).'), cost: [60, 110], n: (r) => r * 15, tune: (t, r) => raiseTiers(t.economy.mod_offers.tier_rates, 0.15 * r) },
  { id: 'packs', branch: 'wit', row: 2, icon: '📦', needs: 'tinker', name: T('Sành Gói Bài', 'Pack Lover'), text: T('Mỗi vòng mở gói có {n} gói để chọn.', '{n} packs to choose from in every draft round.'), cost: [110], n: () => 6, tune: (t) => void (t.economy.start_packs.choices += 1) },
  { id: 'lawyer', branch: 'wit', row: 3, icon: '📜', needs: 'packs', name: T('Đọc Kỹ Hợp Đồng', 'Fine Print'), text: T('Khế ước trả nhiều hơn {n}%.', 'Contracts pay {n}% more.'), cost: [80, 130], n: (r) => r * 20, tune: (t, r) => void (t.knobs.contractPct += 20 * r) },
  { id: 'library', branch: 'wit', row: 4, icon: '📚', needs: 'lawyer', name: T('Thư Viện', 'The Library'), text: T('Phần thưởng lá bài có thêm 1 lựa chọn.', 'Card rewards show 1 more card.'), cost: [300], tune: (t) => void (t.economy.reward_choices += 1) },

  { id: 'star', branch: 'fate', row: 0, icon: '⭐', name: T('Sao Chiếu Mệnh', 'Lucky Star'), text: T('Mảnh ký ức nhiều hơn {n}%.', '{n}% more memory shards.'), cost: [40, 80, 130], n: (r) => r * 10, tune: (t, r) => void (t.knobs.shardPct += 10 * r) },
  { id: 'omen', branch: 'fate', row: 1, icon: '🌠', needs: 'star', name: T('Điềm Lành', 'Good Omen'), text: T('Ấn ký đầu tiên dễ có hạng cao hơn ({n}%).', 'The first sigil is more often a tier higher ({n}%).'), cost: [60, 110], n: (r) => r * 20, tune: (t, r) => {
    const s = t.env.rates.start;
    for (let i = s.length - 1; i > 0; i--) { s[i] += s[i - 1] * 0.2 * r; s[i - 1] *= 1 - 0.2 * r; }
  } },
  { id: 'nose', branch: 'fate', row: 2, icon: '👃', needs: 'omen', name: T('Đánh Hơi', 'Treasure Nose'), text: T('Nhiều rương cổ vật hơn trên bản đồ.', 'More relic chests on the map.'), cost: [90, 140], tune: (t, r) => void (t.knobs.treasure += 0.35 * r) },
  { id: 'heirloom', branch: 'fate', row: 3, icon: '🎁', needs: 'nose', name: T('Của Gia Truyền', 'Heirloom'), text: T('Bắt đầu bằng việc chọn 1 trong 3 cổ vật thường.', 'Start by choosing 1 of 3 common relics.'), cost: [220] },
  { id: 'reroll', branch: 'fate', row: 4, icon: '🎲', needs: 'heirloom', name: T('Đổi Vận', 'Turn of Fate'), text: T('Mỗi phần thưởng lá bài được đổi thêm 1 lần.', 'Every card reward can be rolled 1 more time.'), cost: [320], tune: (t) => void (t.knobs.rewardRerolls += 1) },
];
const byPerk = new Map(PERKS.map((p) => [p.id, p]));
export const perkDef = (id: string) => byPerk.get(id);

export function perkState(meta: JourneyMeta, p: PerkDef) {
  const rank = meta.perks[p.id] ?? 0;
  const max = rank >= p.cost.length;
  const open = !p.needs || (meta.perks[p.needs] ?? 0) > 0;
  const price = max ? 0 : p.cost[rank];
  return { rank, max, open, price, can: open && !max && meta.shards >= price };
}

export function buyPerk(meta: JourneyMeta, id: string): JourneyMeta {
  const p = byPerk.get(id);
  if (!p) throw new Error(`Journey: unknown perk ${id}`);
  const s = perkState(meta, p);
  if (!s.can) throw new Error(`Journey: perk ${id} cannot be bought`);
  return { ...meta, shards: meta.shards - s.price, perks: { ...meta.perks, [id]: s.rank + 1 } };
}
/** Gives every shard back: the tree can be rebuilt at any time between runs. */
export function resetPerks(meta: JourneyMeta): JourneyMeta {
  let back = 0;
  for (const [id, rank] of Object.entries(meta.perks)) back += (byPerk.get(id)?.cost ?? []).slice(0, rank).reduce((a, b) => a + b, 0);
  return { ...meta, shards: meta.shards + back, perks: {} };
}

// ---------------------------------------------------------------- what is open

export const soulAwake = (meta: JourneyMeta, id: string) => SOULS.some((s) => s.id === id && (s.price === 0 || meta.souls.includes(id)));
export function wakeSoul(meta: JourneyMeta, id: string): JourneyMeta {
  const s = SOULS.find((x) => x.id === id);
  if (!s || soulAwake(meta, id) || meta.shards < s.price) throw new Error(`Journey: soul ${id} cannot be awakened`);
  return { ...meta, shards: meta.shards - s.price, souls: [...meta.souls, id] };
}
export const chapterOpen = (meta: JourneyMeta, id: string) => (!chapterDef(id).arena || hallOf(meta).length > 0) && chapterDef(id).needs.every((n) => (meta.wins[n] ?? 0) > 0);
/** Highest darkness level that can be chosen. */
export const levelOpen = (meta: JourneyMeta, id: string) => Math.min(chapterDef(id).levels, MAX_DARKNESS, (meta.best[id] ?? -1) + 1);

// ---------------------------------------------------------------- feats

export interface FeatDef {
  id: string;
  icon: string;
  name: Text;
  text: Text;
  shards: number;
  got: (run: JourneyRun, meta: JourneyMeta, rec: JourneyRecords, won: boolean) => boolean;
}
const bossesOf = (run: JourneyRun) => run.stats.bossesWon;
const chapterOf = (run: JourneyRun) => run.rules?.chapter;
export const FEATS: FeatDef[] = [
  { id: 'first_land', icon: '🚩', shards: 20, name: T('Trang Đầu Tiên', 'The First Page'), text: T('Hạ trùm của một vùng đất.', 'Beat the boss of a land.'), got: (r) => bossesOf(r) >= 1 },
  { id: 'win_kingdom', icon: '⭐', shards: 40, name: T('Khách Của Pegasus', "Pegasus's Guest"), text: T('Thắng chương Vương Quốc Đấu Sĩ.', 'Win Duelist Kingdom.'), got: (r, _m, _c, w) => w && chapterOf(r) === 'kingdom' },
  { id: 'win_city', icon: '🏙️', shards: 60, name: T('Vua Đường Phố', 'King of the Streets'), text: T('Thắng chương Thành Phố Quyết Đấu.', 'Win Battle City.'), got: (r, _m, _c, w) => w && chapterOf(r) === 'battle_city' },
  { id: 'win_academy', icon: '🎓', shards: 60, name: T('Tốt Nghiệp', 'Graduation'), text: T('Thắng chương Học Viện GX.', 'Win Duel Academy GX.'), got: (r, _m, _c, w) => w && chapterOf(r) === 'academy' },
  { id: 'win_memory', icon: '👑', shards: 80, name: T('Tên Của Pharaoh', "The Pharaoh's Name"), text: T('Thắng chương Ký Ức Pharaoh.', "Win The Pharaoh's Memory."), got: (r, _m, _c, w) => w && chapterOf(r) === 'memory' },
  { id: 'win_last', icon: '📖', shards: 150, name: T('Khép Sách Lại', 'Closing the Book'), text: T('Hạ cái bóng của chính mình.', 'Beat your own shadow.'), got: (r, _m, _c, w) => w && chapterOf(r) === 'last_page' },
  { id: 'dark5', icon: '🌑', shards: 80, name: T('Quen Bóng Tối', 'Used to the Dark'), text: T('Thắng ở Bóng Tối 5.', 'Win at Darkness 5.'), got: (r, _m, _c, w) => w && (r.rules?.level ?? 0) >= 5 },
  { id: 'dark10', icon: '🕳️', shards: 150, name: T('Nhìn Xuyên Đêm', 'Night Eyes'), text: T('Thắng ở Bóng Tối 10.', 'Win at Darkness 10.'), got: (r, _m, _c, w) => w && (r.rules?.level ?? 0) >= 10 },
  { id: 'dark15', icon: '👁️‍🗨️', shards: 300, name: T('Chính Là Bóng Tối', 'The Dark Itself'), text: T('Thắng ở Bóng Tối 15.', 'Win at Darkness 15.'), got: (r, _m, _c, w) => w && (r.rules?.level ?? 0) >= 15 },
  { id: 'tower24', icon: '🗼', shards: 80, name: T('Trên Mây', 'Above the Clouds'), text: T('Tới tầng 24 của Tháp Vô Tận.', 'Reach floor 24 of the Endless Tower.'), got: (r) => chapterOf(r) === 'tower' && floorOf(r) >= 24 },
  { id: 'tower48', icon: '🌌', shards: 200, name: T('Hết Không Khí', 'Out of Air'), text: T('Tới tầng 48 của Tháp Vô Tận.', 'Reach floor 48 of the Endless Tower.'), got: (r) => chapterOf(r) === 'tower' && floorOf(r) >= 48 },
  { id: 'big_hit', icon: '💥', shards: 40, name: T('Một Đòn', 'One Blow'), text: T('Gây 8000 sát thương trong một đòn.', 'Deal 8000 damage in one hit.'), got: (r) => (r.stats.maxHit ?? 0) >= 8000 },
  { id: 'rich', icon: '💰', shards: 40, name: T('Ví Dày', 'Fat Wallet'), text: T('Có 1000 vàng cùng lúc.', 'Hold 1000 gold at once.'), got: (r) => r.gold >= 1000 },
  { id: 'relics8', icon: '🏺', shards: 40, name: T('Nhà Sưu Tầm', 'Collector'), text: T('Mang 8 cổ vật trong một lượt chơi.', 'Carry 8 relics in one run.'), got: (r) => (r.relics?.length ?? 0) >= 8 },
  { id: 'relics_all', icon: '🏛️', shards: 200, name: T('Bảo Tàng', 'The Museum'), text: T('Từng sở hữu 30 cổ vật khác nhau.', 'Have owned 30 different relics.'), got: (_r, m) => m.relics.length >= 30 },
  { id: 'contracts', icon: '📜', shards: 50, name: T('Người Giữ Lời', 'A Man of His Word'), text: T('Hoàn thành 5 khế ước trong một lượt chơi.', 'Fulfil 5 contracts in one run.'), got: (r) => (r.contractsWon ?? 0) >= 5 },
  { id: 'pure', icon: '🕊️', shards: 60, name: T('Thuần Khiết', 'Pure'), text: T('Thắng một chương mà không có cổ vật nào.', 'Win a chapter without a single relic.'), got: (r, _m, _c, w) => w && !!r.rules && (r.relics?.length ?? 0) === 0 },
  { id: 'small', icon: '🃏', shards: 60, name: T('Ít Mà Chất', 'Lean'), text: T('Thắng một chương với bộ bài không quá 30 lá.', 'Win a chapter with a deck of 30 cards or fewer.'), got: (r, _m, _c, w) => w && !!r.rules && r.deck.length <= 30 },
  { id: 'big', icon: '📚', shards: 40, name: T('Ôm Cả Thư Viện', 'The Whole Library'), text: T('Thắng một chương với bộ bài từ 70 lá.', 'Win a chapter with a deck of 70 cards or more.'), got: (r, _m, _c, w) => w && !!r.rules && r.deck.length >= 70 },
  { id: 'lands', icon: '🌍', shards: 120, name: T('Đi Khắp Thế Gian', 'Around the World'), text: T('Đặt chân lên đủ 16 vùng đất.', 'Set foot in all 16 lands.'), got: (_r, m) => m.regions.length >= 16 },
  { id: 'souls', icon: '👥', shards: 150, name: T('Không Còn Cô Đơn', 'Never Alone'), text: T('Đánh thức 12 linh hồn.', 'Awaken 12 souls.'), got: (_r, m) => m.souls.length + SOULS.filter((s) => s.price === 0).length >= 12 },
  { id: 'last_stand', icon: '💔', shards: 50, name: T('Suýt Nữa Thì', 'By a Thread'), text: T('Thắng một chương khi còn dưới 500 LP.', 'Win a chapter with less than 500 LP left.'), got: (r, _m, _c, w) => w && !!r.rules && r.lp < 500 },
  { id: 'payback', icon: '⚔️', shards: 40, name: T('Món Nợ Đã Trả', 'Paid in Full'), text: T('Thắng kẻ thù truyền kiếp và lấy lại lá bài bị cướp.', 'Beat your nemesis and take your cards back.'), got: (r) => r.nemesis?.done === 'cards' },
  { id: 'mercy', icon: '🤝', shards: 40, name: T('Bắt Tay', 'Handshake'), text: T('Thắng kẻ thù truyền kiếp rồi làm hòa.', 'Beat your nemesis and make peace.'), got: (r) => r.nemesis?.done === 'peace' },
  { id: 'arena5', icon: '🏟️', shards: 60, name: T('Khán Giả Đứng Dậy', 'Standing Ovation'), text: T('Hạ 5 trùm trong một lần lên võ đài.', 'Beat 5 bosses in one arena run.'), got: (r) => !!r.rules?.hall && bossesOf(r) >= 5 },
  { id: 'arena10', icon: '🏆', shards: 150, name: T('Không Ai Gõ Chuông', 'Nobody Rings the Bell'), text: T('Hạ 10 trùm trong một lần lên võ đài.', 'Beat 10 bosses in one arena run.'), got: (r) => !!r.rules?.hall && bossesOf(r) >= 10 },
  { id: 'kindred', icon: '💞', shards: 60, name: T('Tri Kỷ', 'Kindred'), text: T('Thân hết mức với một linh hồn.', 'Reach the highest bond with a soul.'), got: (_, m) => Object.values(m.bond ?? {}).some((n) => n >= BOND_STEPS[3]) },
  { id: 'circle', icon: '⭕', shards: 100, name: T('Vòng Tròn Bạn Bè', 'A Circle of Friends'), text: T('Làm bạn đường với 8 linh hồn.', 'Become companions with 8 souls.'), got: (_, m) => Object.values(m.bond ?? {}).filter((n) => n >= BOND_STEPS[1]).length >= 8 },
  { id: 'wonders6', icon: '🗿', shards: 40, name: T('Khách Phương Xa', 'Sightseer'), text: T('Ghé 6 kỳ quan khác nhau.', 'Visit 6 different wonders.'), got: (_, m) => (m.wonders?.length ?? 0) >= 6 },
  { id: 'wonders16', icon: '🌠', shards: 150, name: T('Mười Sáu Kỳ Quan', 'The Sixteen Wonders'), text: T('Ghé đủ 16 kỳ quan.', 'Visit all 16 wonders.'), got: (_, m) => (m.wonders?.length ?? 0) >= 16 },
  // given by puzzleTried (puzzles.ts) at once: a run has nothing to do with them
  { id: 'puzzles8', icon: '♟️', shards: 40, name: T('Kỳ Thủ', 'Endgame Player'), text: T('Giải 8 thế cờ.', 'Solve 8 endgames.'), got: () => false },
  { id: 'puzzles24', icon: '♚', shards: 200, name: T('Không Thế Nào Bí', 'Always a Way'), text: T('Giải mọi thế cờ.', 'Solve every endgame.'), got: () => false },
  // given by raidHit (raid.ts)
  { id: 'eater1', icon: '🐛', shards: 80, name: T('Khó Tiêu', 'Indigestion'), text: T('Hạ Kẻ Nuốt Trang.', 'Bring down the Page Eater.'), got: () => false },
  { id: 'eater4', icon: '🧻', shards: 200, name: T('Nhổ Ra Hết', 'Spit It All Out'), text: T('Hạ Kẻ Nuốt Trang trong 4 tuần khác nhau.', 'Bring down the Page Eater in 4 different weeks.'), got: () => false },
  { id: 'grudge3', icon: '🔗', shards: 100, name: T('Dứt Mối Thù', 'The Feud Ends'), text: T('Thắng một kẻ thù truyền kiếp từng hạ bạn 3 lần.', 'Beat a nemesis that had ended 3 of your runs.'), got: (r) => !!r.nemesis?.done && r.nemesis.wins >= 3 },
  { id: 'veteran', icon: '🎖️', shards: 100, name: T('Lão Làng', 'Old Hand'), text: T('Chơi 25 lượt Hành Trình.', 'Play 25 runs.'), got: (_r, _m, c) => c.runs >= 25 },
];
export const featDef = (id: string) => FEATS.find((f) => f.id === id);

const floorOf = (run: JourneyRun) => (run.at ? Number(run.at.split('-')[0]) : 0);

/** Points of a run, for daily runs and the tower. */
export function runScore(run: JourneyRun, won: boolean): number {
  const st = run.stats;
  return floorOf(run) * 100 + st.fightsWon * 50 + st.elitesWon * 150 + st.bossesWon * 400 + (run.relics?.length ?? 0) * 40 + (run.contractsWon ?? 0) * 80 + (won ? 1000 + Math.round((run.lp / Math.max(1, run.maxLp)) * 300) : 0) + (run.rules?.level ?? 0) * 150;
}

/** Shards a finished run is worth, in parts. */
export function runShards(run: JourneyRun, won: boolean, shardPct = 100): { label: string; n: number }[] {
  const st = run.stats;
  const floor = floorOf(run);
  const parts = [
    { label: 'floors', n: floor * 2 },
    { label: 'fights', n: st.fightsWon },
    { label: 'elites', n: st.elitesWon * 4 },
    { label: 'bosses', n: st.bossesWon * 10 },
    { label: 'win', n: won ? 30 : 0 },
    { label: 'found', n: run.bonusShards ?? 0 },
  ].filter((p) => p.n > 0);
  const sum = parts.reduce((a, p) => a + p.n, 0);
  const pct = shardPct - 100 + (run.rules?.level ?? 0) * 10;
  const n = Math.round((sum * pct) / 100);
  if (n) parts.push({ label: n > 0 ? 'bonus' : 'easier', n });
  return parts;
}

/** The end of a run with rules (or a classic one, which only brings shards). `records` already counts it. */
export function settleRun(meta0: JourneyMeta | undefined, run: JourneyRun, records: JourneyRecords): JourneyMeta {
  const meta: JourneyMeta = { ...emptyMeta(), ...(meta0 ?? {}) };
  const won = run.screen.type === 'over' && run.screen.won;
  const rules = run.rules;
  // the same numbers tune.ts puts into knobs.shardPct
  const written = twistPoints(rules?.twists);
  // easier pages and those of a friend open nothing and set no records
  const counts = written >= 0 && !rules?.guest;
  const pct = 100 + written + (rules?.perks.star ?? 0) * 10 + (run.relics?.some((r) => r.id === 'mirror_shard') ? 25 : 0);
  const parts = runShards(run, won, pct);
  const gains: RunGains = { seed: run.seed, shards: 0, parts, souls: [], feats: [], chapters: [], score: runScore(run, won), best: false };
  meta.relics = [...new Set([...meta.relics, ...(run.relics ?? []).map((r) => r.id)])];
  meta.regions = [...new Set([...meta.regions, ...(run.stages ?? []).map((s) => s.region)])];
  if (run.wonders?.length) meta.wonders = [...new Set([...(meta.wonders ?? []), ...run.wonders])];
  if (rules) {
    const bosses = { ...meta.bosses };
    for (const id of run.landBosses ?? []) {
      bosses[id] = (bosses[id] ?? 0) + 1;
      if (SOULS.some((s) => s.id === id) && !soulAwake(meta, id)) {
        meta.souls = [...meta.souls, id];
        gains.souls.push(id);
      }
    }
    meta.bosses = bosses;
    if (won && !rules.daily && counts) {
      const before = CHAPTERS.filter((c) => chapterOpen(meta, c.id)).map((c) => c.id);
      const open = levelOpen(meta, rules.chapter);
      meta.wins = { ...meta.wins, [rules.chapter]: (meta.wins[rules.chapter] ?? 0) + 1 };
      meta.best = { ...meta.best, [rules.chapter]: Math.max(meta.best[rules.chapter] ?? -1, rules.level) };
      gains.chapters = CHAPTERS.filter((c) => chapterOpen(meta, c.id) && !before.includes(c.id)).map((c) => c.id);
      const now = levelOpen(meta, rules.chapter);
      if (now > open) gains.level = { chapter: rules.chapter, level: now };
    }
    if (rules.chapter === 'tower' && !rules.daily && counts) {
      const f = floorOf(run);
      gains.best = f > (meta.tower ?? 0);
      meta.tower = Math.max(meta.tower ?? 0, f);
    }
    if (rules.hall) {
      const n = run.landBosses?.length ?? 0;
      gains.best = n > (meta.arena ?? 0);
      gains.arena = n;
      meta.arena = Math.max(meta.arena ?? 0, n);
      meta.hall = hallOf(meta).map((e) => (e.id === rules.hall ? { ...e, best: Math.max(e.best ?? 0, n) } : e));
    }
    if (rules.daily) {
      gains.best = gains.score > (meta.daily?.[rules.daily] ?? 0);
      const daily = { ...(meta.daily ?? {}), [rules.daily]: Math.max(meta.daily?.[rules.daily] ?? 0, gains.score) };
      // the newest 30 days are enough
      meta.daily = Object.fromEntries(Object.entries(daily).sort((a, b) => (a[0] < b[0] ? 1 : -1)).slice(0, 30));
    }
  }
  if (rules && !rules.daily && !rules.hall && !rules.guest) {
    let open: Nemesis | undefined;
    if (run.nemesis && !run.nemesis.done) {
      const { done: _, ...rest } = run.nemesis;
      open = rest;
    }
    const by = !won && !run.stats.ended ? run.stats.lostTo : undefined;
    const next = by ? grudgeAfter(open, { id: by, card: run.stolen, chapter: rules.chapter, floor: floorOf(run), at: run.endedAt ?? run.startedAt }) : open;
    if (next && next !== open) gains.nemesis = { id: next.id, wins: next.wins, ...(run.stolen ? { card: run.stolen } : {}) };
    if (next) meta.nemesis = next;
    else delete meta.nemesis;
  }
  const closer = rules && !rules.daily ? runBond(run, won) : 0;
  if (rules && closer > 0) {
    const had = bondPoints(meta, rules.soul);
    meta.bond = { ...(meta.bond ?? {}), [rules.soul]: had + closer };
    gains.bond = { soul: rules.soul, n: closer, from: bondLevelOf(had), to: bondLevelOf(had + closer) };
  }
  if (rules && !rules.daily && run.met && Object.keys(run.met).length) {
    meta.bond = { ...(meta.bond ?? {}) };
    for (const [id, n] of Object.entries(run.met)) meta.bond[id] = (meta.bond[id] ?? 0) + n;
    gains.met = { ...run.met };
  }
  if (won) {
    const first = !hallOf(meta).length;
    meta.hall = keepInHall(hallOf(meta), hallEntry(run));
    if (first) gains.chapters.push('arena');
  }
  meta.tales = keepTale(meta.tales, run);
  if (won) meta.lastWin = { deck: run.deck, env: run.env, soul: rules?.soul ?? 'yugi', at: run.endedAt ?? run.startedAt };
  for (const f of FEATS) {
    if (written < 0 || meta.feats.includes(f.id) || !f.got(run, meta, records, won)) continue;
    meta.feats = [...meta.feats, f.id];
    gains.feats.push(f.id);
  }
  let wishes = 0;
  if (counts) {
    const { notes, gain } = settleNotes(meta, run, won);
    meta.notes = notes;
    wishes = gain.shards;
    if (gain.done.length) gains.notes = gain.done;
  }
  gains.shards = parts.reduce((a, p) => a + p.n, 0) + gains.feats.reduce((a, id) => a + featDef(id)!.shards, 0) + wishes;
  meta.shards += gains.shards;
  meta.earned += gains.shards;
  meta.gains = gains;
  return meta;
}
