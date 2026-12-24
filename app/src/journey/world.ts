// The lands, chapters and darkness levels of "The Torn Book" (docs/journey/AI_MODIFY.md). Pure data plus the small
// functions that read it. A run without `rules` is the classic 24-floor journey and never looks in here.

import type { EnvInst, FloorSpec, NodeKind } from './types.ts';

export interface Text {
  vi: string;
  en: string;
}
const T = (vi: string, en: string): Text => ({ vi, en });

// ---------------------------------------------------------------- lands

export interface RegionDef {
  id: string;
  name: Text;
  text: Text;
  /** env def of kind `law`: both players live under it in every duel of the land */
  law: string;
  /** who may wait at the end of the land (one is rolled) */
  bosses: string[];
  fights: string[];
  elites: string[];
  /** Field Spell (or other) card whose art is the scenery */
  art: number;
  /** main and deep colour of the land */
  hue: [string, string];
  icon: string;
}

export const REGIONS: RegionDef[] = [
  {
    id: 'forest', icon: '🌲', law: 'L01', art: 87430998, hue: ['#6fae4a', '#17301a'],
    name: T('Rừng Trứng', 'Egg Forest'),
    text: T('Dưới tán lá, thứ gì chết đi cũng để lại một quả trứng.', 'Under the leaves, whatever dies leaves an egg behind.'),
    bosses: ['haga'], fights: ['honda', 'anzu', 'bonz', 'rebecca', 'mokuba', 'misawa'], elites: ['jonouchi', 'strings'],
  },
  {
    id: 'sea', icon: '🌊', law: 'L02', art: 22702055, hue: ['#3a9bd0', '#0c2740'],
    name: T('Biển Triều', 'Tidal Sea'),
    text: T('Cứ vài nhịp thở, biển lại đòi về những kẻ yếu nhất.', 'Every few breaths the sea takes back the weakest.'),
    bosses: ['kajiki'], fights: ['anzu', 'mokuba', 'honda', 'mai', 'rebecca'], elites: ['espa_roba', 'strings'],
  },
  {
    id: 'canyon', icon: '🌋', law: 'L03', art: 23424603, hue: ['#d0833a', '#3a1c0c'],
    name: T('Hẻm Khủng Long', 'Dinosaur Canyon'),
    text: T('Vùng đất của những thứ to xác. Kẻ nhỏ con đi đứng nhẹ nhàng thôi.', 'A land for big things. Small ones tread softly.'),
    bosses: ['ryuzaki'], fights: ['haga', 'bonz', 'honda', 'keith', 'mokuba'], elites: ['jonouchi', 'odion'],
  },
  {
    id: 'sky', icon: '🦅', law: 'L04', art: 75782277, hue: ['#c86fb8', '#2f1840'],
    name: T('Bầu Trời Harpie', 'Harpie Sky'),
    text: T('Gió ở đây đỡ được cả hai người cùng lúc.', 'The wind here can carry two at once.'),
    bosses: ['mai'], fights: ['anzu', 'mokuba', 'kajiki', 'rebecca', 'manjoume'], elites: ['ishizu', 'jonouchi'],
  },
  {
    id: 'graveyard', icon: '⚰', law: 'L05', art: 47355498, hue: ['#8a78b8', '#1a1430'],
    name: T('Nghĩa Địa Không Ngủ', 'Restless Graveyard'),
    text: T('Để trống sân nhà ở đây, sẽ có người khác đến đứng.', 'Leave your field empty here and someone else will stand on it.'),
    bosses: ['bakura'], fights: ['bonz', 'panik', 'honda', 'solomon', 'lumis'], elites: ['strings', 'odion'],
  },
  {
    id: 'factory', icon: '⚙', law: 'L06', art: 25769732, hue: ['#9aa3ad', '#1d2228'],
    name: T('Nhà Máy Thép', 'Steel Factory'),
    text: T('Dây chuyền không dừng. Đứng trên nó càng lâu càng nặng đòn.', 'The line never stops. The longer you stand on it, the harder you hit.'),
    bosses: ['keith'], fights: ['mokuba', 'misawa', 'duke', 'rebecca', 'panik'], elites: ['espa_roba', 'chronos'],
  },
  {
    id: 'toon', icon: '🎨', law: 'L07', art: 15259703, hue: ['#e0668a', '#3a1230'],
    name: T('Thế Giới Hoạt Hình', 'Toon World'),
    text: T('Mỗi lượt họa sĩ gieo xúc xắc rồi mới vẽ tiếp.', 'Every turn the artist rolls a die before drawing on.'),
    bosses: ['pegasus'], fights: ['mai', 'duke', 'rebecca', 'panik', 'mokuba'], elites: ['arkana', 'espa_roba'],
  },
  {
    id: 'tomb', icon: '🏺', law: 'L08', art: 53569894, hue: ['#c9a24a', '#33230c'],
    name: T('Lăng Mộ Cát', 'Tomb of Sand'),
    text: T('Bẫy ở đây được giăng từ ba nghìn năm trước. Chúng không cần chờ.', 'The traps here were laid three thousand years ago. They need not wait.'),
    bosses: ['ishizu', 'odion'], fights: ['bonz', 'solomon', 'kajiki', 'ryuzaki', 'panik'], elites: ['shadi', 'odion', 'ishizu'],
  },
  {
    id: 'maze', icon: '🧱', law: 'L09', art: 67284908, hue: ['#a07a52', '#251a10'],
    name: T('Mê Cung', 'The Maze'),
    text: T('Muốn đánh ai ở đây, trước hết phải đi xuyên tường.', 'To hit anyone here you first go through a wall.'),
    bosses: ['paradox'], fights: ['panik', 'haga', 'misawa', 'solomon', 'honda'], elites: ['bakura', 'arkana'],
  },
  {
    id: 'casino', icon: '🎰', law: 'L10', art: 37313786, hue: ['#d8b038', '#40100f'],
    name: T('Sòng Bạc Xúc Xắc', 'Dice Casino'),
    text: T('Nhà cái cũng phải tung đồng xu. Đó là chỗ duy nhất công bằng.', 'The house tosses the coin too. It is the only fair thing about it.'),
    bosses: ['duke'], fights: ['keith', 'mai', 'mokuba', 'honda', 'anzu'], elites: ['jonouchi', 'espa_roba'],
  },
  {
    id: 'shadow', icon: '🌑', law: 'L11', art: 95308449, hue: ['#7a3fb0', '#0d0616'],
    name: T('Cõi Bóng Tối', 'Shadow Realm'),
    text: T('Quái chết, chủ đau. Ở đây không ai đánh nhau hộ ai.', 'When a monster dies its owner hurts. Nobody fights for you here.'),
    bosses: ['marik'], fights: ['panik', 'bonz', 'solomon', 'mai', 'lumis'], elites: ['strings', 'odion', 'bakura'],
  },
  {
    id: 'tower', icon: '🐉', law: 'L12', art: 62121, hue: ['#4f8ee0', '#0b1836'],
    name: T('Tháp Kaiba', 'Kaiba Tower'),
    text: T('Chủ tháp chỉ mời những kẻ mạnh lên tầng thượng.', 'The owner invites only the strong to the top floor.'),
    bosses: ['kaiba'], fights: ['mokuba', 'keith', 'rebecca', 'duke', 'manjoume'], elites: ['espa_roba', 'jonouchi', 'arkana'],
  },
  {
    id: 'academy', icon: '🎓', law: 'L13', art: 33550694, hue: ['#d64a3a', '#2a1030'],
    name: T('Học Viện Quyết Đấu', 'Duel Academy'),
    text: T('Bài học đầu tiên: hai lá yếu ghép lại thành một lá mạnh.', 'Lesson one: two weak cards make a strong one.'),
    bosses: ['judai', 'chronos'], fights: ['misawa', 'manjoume', 'anzu', 'mokuba', 'rebecca'], elites: ['chronos', 'judai'],
  },
  {
    id: 'theatre', icon: '🎭', law: 'L14', art: 94585852, hue: ['#c23a52', '#1c0a16'],
    name: T('Nhà Hát Ảo Thuật', 'Theatre of Illusions'),
    text: T('Mỗi màn mở đầu bằng một câu thần chú, và một tiếng cưa.', 'Every act begins with a spell, and the sound of a saw.'),
    bosses: ['arkana'], fights: ['duke', 'panik', 'anzu', 'mai', 'lumis'], elites: ['strings', 'bakura'],
  },
  {
    id: 'pharaoh', icon: '👁', law: 'L15', art: 76754619, hue: ['#e0b850', '#2c1a08'],
    name: T('Cung Điện Pharaoh', "Pharaoh's Court"),
    text: T('Trái tim nào bị dồn vào chân tường sẽ đập mạnh hơn.', 'A heart with its back to the wall beats harder.'),
    bosses: ['yugi'], fights: ['solomon', 'anzu', 'honda', 'rebecca', 'ryuzaki'], elites: ['shadi', 'ishizu', 'odion'],
  },
  {
    id: 'void', icon: '📖', law: 'L16', art: 18161786, hue: ['#b8b4c8', '#14121c'],
    name: T('Trang Trắng', 'The Blank Page'),
    text: T('Chưa ai viết gì ở đây. Thứ gì viết rồi cũng sẽ bị xóa.', 'Nothing is written here yet. What is written gets erased.'),
    bosses: ['phantom_duelist'], fights: ['lumis', 'solomon', 'misawa', 'panik', 'manjoume'], elites: ['shadi', 'paradox', 'arkana', 'bakura'],
  },
];

const byRegion = new Map(REGIONS.map((r) => [r.id, r]));
export function regionDef(id: string): RegionDef {
  const r = byRegion.get(id);
  if (!r) throw new Error(`Journey: unknown land ${id}`);
  return r;
}

/** The power sigil of a boss of the lands (environments.json kind `power`), if they have one. */
export const POWER_OF: Record<string, string> = {
  haga: 'X01', kajiki: 'X02', ryuzaki: 'X03', mai: 'X04', bakura: 'X05', keith: 'X06', pegasus: 'X07', ishizu: 'X08', odion: 'X20',
  paradox: 'X09', duke: 'X10', marik: 'X11', kaiba: 'X12', yugi: 'X13', chronos: 'X14', arkana: 'X15', judai: 'X16', manjoume: 'X17',
  misawa: 'X18', lumis: 'X19', shadi: 'X20', phantom_duelist: 'X21', shadow: 'X22', solomon: 'X23', kaiba_master: 'X12', yugi_master: 'X13',
};

// ---------------------------------------------------------------- chapters

export interface StageDef {
  floors: 2 | 6 | 8;
  /** lands to choose from; the run offers `regionChoices` of those it has not crossed */
  pool: string[];
  /** the last stage: its boss ends the chapter */
  final?: boolean;
  /** the boss of the final stage, when it is not one of the land's own */
  boss?: string;
}

export interface ChapterDef {
  id: string;
  name: Text;
  text: Text;
  /** what is special here, one short line each */
  notes: Text[];
  icon: string;
  art: number;
  hue: [string, string];
  /** strength of floor f: from + (f - 1) * scale, on the scale of the classic 24 floors */
  scale: number;
  /** `endless`: the last stage repeats for ever */
  stages: StageDef[];
  endless?: boolean;
  /** strength of floor 1 (1 when absent) */
  from?: number;
  /** a deck of the hall against boss after boss: no draft, every land is one round */
  arena?: boolean;
  /** duels that may be lost before the run ends (star chips): lost ones are fought again */
  lives?: number;
  /** a won fight also offers the beaten enemy's ace card */
  ante?: boolean;
  /** chapters that must have been won once (all of them) */
  needs: string[];
  /** no land, no law: the classic journey */
  classic?: boolean;
  /** highest darkness level */
  levels: number;
}

const ALL = REGIONS.map((r) => r.id);
const without = (...ids: string[]) => ALL.filter((id) => !ids.includes(id));

export const CHAPTERS: ChapterDef[] = [
  {
    id: 'kingdom', icon: '⭐', art: 15259703, hue: ['#e0668a', '#1a1030'], scale: 1.1, lives: 3, needs: [], levels: 15,
    name: T('Vương Quốc Đấu Sĩ', 'Duelist Kingdom'),
    text: T('Hòn đảo của Pegasus. Ngắn, ồn ào, và có sao để cược mạng.', "Pegasus's island. Short, loud, and played for stars."),
    notes: [T('12 tầng, 2 vùng đất', '12 floors, 2 lands'), T('3 ngôi sao: thua trận mất 1 sao và đấu lại', '3 stars: a lost duel costs one and is fought again'), T('Trùm cuối: Pegasus', 'Last boss: Pegasus')],
    stages: [
      { floors: 6, pool: ['forest', 'sea', 'canyon', 'sky', 'graveyard', 'factory'] },
      { floors: 6, pool: ['toon'], final: true },
    ],
  },
  {
    id: 'battle_city', icon: '🏙', art: 62121, hue: ['#4f8ee0', '#101a30'], scale: 1, ante: true, needs: ['kingdom'], levels: 15,
    name: T('Thành Phố Quyết Đấu', 'Battle City'),
    text: T('Ba khu phố, luật cược bài. Kẻ thua để lại lá mạnh nhất.', 'Three districts and the ante rule. The loser leaves their best card.'),
    notes: [T('24 tầng, 3 vùng đất', '24 floors, 3 lands'), T('Luật cược: thắng trận thường được lấy lá át của địch', 'Ante: a won fight also offers the ace of the beaten enemy'), T('Trùm cuối: Kaiba hoặc Marik', 'Last boss: Kaiba or Marik')],
    stages: [
      { floors: 8, pool: ['casino', 'factory', 'theatre', 'sea', 'canyon'] },
      { floors: 8, pool: ['graveyard', 'maze', 'tomb', 'sky'] },
      { floors: 8, pool: ['tower', 'shadow'], final: true },
    ],
  },
  {
    id: 'academy', icon: '🎓', art: 33550694, hue: ['#d64a3a', '#241034'], scale: 1.2, needs: ['kingdom'], levels: 15,
    name: T('Học Viện GX', 'Duel Academy GX'),
    text: T('Khóa học cấp tốc về Dung Hợp, giảng viên khó tính.', 'A crash course in Fusion with a very strict teacher.'),
    notes: [T('18 tầng, 3 vùng đất', '18 floors, 3 lands'), T('Khởi đầu với 2 Dung Hợp, tiệm Dung Hợp giảm nửa giá', 'Start with 2 Polymerization; Fusion shops at half price'), T('Trùm cuối: Judai hoặc Chronos', 'Last boss: Judai or Chronos')],
    stages: [
      { floors: 6, pool: ['forest', 'sky', 'factory', 'casino'] },
      { floors: 6, pool: ['maze', 'graveyard', 'theatre', 'canyon'] },
      { floors: 6, pool: ['academy'], final: true },
    ],
  },
  {
    id: 'memory', icon: '👑', art: 76754619, hue: ['#e0b850', '#241406'], scale: 0.8, needs: ['battle_city'], levels: 15,
    name: T('Ký Ức Pharaoh', "The Pharaoh's Memory"),
    text: T('Hành trình dài nhất, xuyên qua những gì Pharaoh đã quên.', 'The longest road, through what the Pharaoh forgot.'),
    notes: [T('32 tầng, 4 vùng đất', '32 floors, 4 lands'), T('Mỗi trùm vùng để lại một Thần Bài hoặc ấn ký huyền thoại', 'Each land boss leaves an Egyptian God or a legendary sigil'), T('Trùm cuối: Yugi', 'Last boss: Yugi')],
    stages: [
      { floors: 8, pool: ['canyon', 'sea', 'forest', 'sky'] },
      { floors: 8, pool: ['tomb', 'maze', 'theatre'] },
      { floors: 8, pool: ['graveyard', 'shadow', 'tower'] },
      { floors: 8, pool: ['pharaoh'], final: true, boss: 'yugi_master' },
    ],
  },
  {
    id: 'tower', icon: '♾', art: 94256039, hue: ['#8a78b8', '#120c20'], scale: 1, endless: true, needs: ['battle_city'], levels: 0,
    name: T('Tháp Vô Tận', 'The Endless Tower'),
    text: T('Không có tầng cuối. Chỉ có tầng cao nhất bạn từng tới.', 'There is no last floor. Only the highest one you reached.'),
    notes: [T('Không có điểm dừng', 'No end'), T('Từ vùng thứ 3, mỗi vùng mới thêm một biến dị', 'From the third land on every land adds a mutation'), T('Qua tầng 20, kẻ địch mạnh lên theo cấp số nhân', 'Past floor 20 the enemies grow exponentially'), T('Tính điểm theo tầng', 'Scored by floor')],
    stages: [{ floors: 6, pool: without('void') }],
  },
  {
    id: 'arena', icon: '🏟', art: 40737112, hue: ['#e08a3a', '#1c0f08'], scale: 1.5, from: 12, endless: true, arena: true, needs: [], levels: 0,
    name: T('Võ Đài Ký Ức', 'The Memory Arena'),
    text: T('Bộ bài đã thắng chưa chịu nghỉ. Hãy cho nó đấu tới khi gục.', 'A deck that has won does not want to rest. Let it fight until it falls.'),
    notes: [T('Chọn một bộ bài đã thắng trong sảnh', 'Take a won deck from the hall'), T('Mỗi vòng: một chỗ dừng chân, rồi một trùm mạnh hơn trùm trước', 'Every round: one stop, then a boss stronger than the last'), T('Mỗi 5 vòng, Cái Bóng mang một bộ bài khác của bạn tới', 'Every 5 rounds the Shadow brings another deck of yours')],
    stages: [{ floors: 2, pool: without('void') }],
  },
  {
    id: 'last_page', icon: '📖', art: 18161786, hue: ['#b8b4c8', '#0e0c16'], scale: 1.05, needs: ['kingdom', 'battle_city', 'academy', 'memory'], levels: 15,
    name: T('Trang Cuối Cùng', 'The Last Page'),
    text: T('Người Giữ Sách không muốn bạn đọc trang này.', 'The Keeper does not want you to read this page.'),
    notes: [T('24 tầng, 3 vùng đất', '24 floors, 3 lands'), T('Trùm cuối dùng chính bộ bài lần thắng gần nhất của bạn', 'The last boss plays the deck of your last won run')],
    stages: [
      { floors: 8, pool: without('void', 'toon', 'academy') },
      { floors: 8, pool: without('void', 'forest', 'sea') },
      { floors: 8, pool: ['void'], final: true, boss: 'shadow' },
    ],
  },
  {
    id: 'classic', icon: '🗺', art: 50913601, hue: ['#8aa06a', '#1a2014'], scale: 1, classic: true, stages: [], needs: [], levels: 0,
    name: T('Đường Xưa', 'The Old Road'),
    text: T('Hành Trình 24 tầng như trước khi cuốn sách bị xé.', 'The 24-floor journey as it was before the book was torn.'),
    notes: [T('24 tầng, bản đồ thấy trước toàn bộ', '24 floors, the whole map in view'), T('Không vùng đất, không linh hồn, không cổ vật', 'No lands, no souls, no relics')],
  },
];

const byChapter = new Map(CHAPTERS.map((c) => [c.id, c]));
export function chapterDef(id: string): ChapterDef {
  const c = byChapter.get(id);
  if (!c) throw new Error(`Journey: unknown chapter ${id}`);
  return c;
}

/** Stage number `i` (0-based) of a chapter; an endless one repeats its last stage. */
export function stageAt(ch: ChapterDef, i: number): StageDef | undefined {
  return ch.stages[i] ?? (ch.endless ? ch.stages[ch.stages.length - 1] : undefined);
}
/** Floors of the whole chapter (null: endless). */
export const chapterFloors = (ch: ChapterDef): number | null => (ch.endless ? null : ch.stages.reduce((n, s) => n + s.floors, 0));

/** Strength of floor `floor`, on the scale of the classic journey's floors (1..24, more in the endless tower). */
export const depthOf = (ch: ChapterDef, floor: number) => Math.round(((ch.from ?? 1) + (floor - 1) * ch.scale) * 10) / 10;

/** Tier of laws and powers at a depth. */
export const realmTier = (depth: number) => (depth <= 8 ? 0 : depth <= 16 ? 1 : depth <= 26 ? 2 : 3);
export const lawAt = (region: string, depth: number): EnvInst => ({ id: regionDef(region).law, tier: realmTier(depth) });

// ---------------------------------------------------------------- floors of a land

type Types = Partial<Record<NodeKind, number>>;
const F = (lo: number, hi: number, types: Types) => ({ nodes: [lo, hi] as [number, number], types });

const STAGE_FLOORS: Record<2 | 6 | 8, { nodes: [number, number]; types: Types }[]> = {
  2: [F(3, 3, { rest: 1.4, shop: 1, treasure: 0.7, event: 0.7, fusion_shop: 0.4, game: 0.4 }), F(1, 1, { boss: 1 })],
  6: [
    F(2, 3, { fight: 3, event: 1 }),
    F(2, 4, { fight: 2, event: 1.5, game: 0.8 }),
    F(2, 4, { fight: 1.5, elite: 1.2, shop: 0.8, treasure: 0.5 }),
    F(2, 4, { fight: 2, event: 1, fusion_shop: 0.8, game: 0.5, treasure: 0.3 }),
    F(2, 3, { rest: 2, shop: 1 }),
    F(1, 1, { boss: 1 }),
  ],
  8: [
    F(2, 3, { fight: 3, event: 1 }),
    F(2, 4, { fight: 2, event: 1.5, game: 0.8 }),
    F(2, 4, { fight: 2, elite: 1, shop: 0.8 }),
    F(2, 4, { fight: 1.5, event: 1, fusion_shop: 0.8, treasure: 0.6 }),
    F(2, 4, { elite: 1.5, fight: 1, rest: 0.7 }),
    F(2, 4, { fight: 2, event: 1, game: 0.8, treasure: 0.3 }),
    F(2, 3, { rest: 2, shop: 1 }),
    F(1, 1, { boss: 1 }),
  ],
};

/** The floor specs of a stage that starts at floor `from`. `more`: extra weight of node kinds (relics, perks). */
export function stageFloors(floors: 2 | 6 | 8, from: number, first: boolean, more: Types = {}): FloorSpec[] {
  return STAGE_FLOORS[floors].map((f, i) => {
    const types: Types = { ...f.types };
    // the first floor of a run is a plain fight, as it always was
    if (first && i === 0 && floors > 2) return { floor: from, nodes: [1, 2] as [number, number], types: { fight: 1 } };
    if (!types.boss) for (const [k, w] of Object.entries(more)) if (i > 0) types[k as NodeKind] = (types[k as NodeKind] ?? 0) + (w ?? 0);
    return { floor: from + i, nodes: f.nodes, types };
  });
}

// ---------------------------------------------------------------- darkness

/** Each level keeps the rules of the ones below it. What they do is in tune.ts and run.ts. */
export const DARKNESS: Text[] = [
  T('Địch có thêm 10% LP.', 'Enemies have 10% more LP.'),
  T('Tinh Anh có thêm 1 ấn ký.', 'Elites have 1 more sigil.'),
  T('Nghỉ chân hồi ít hơn 10%.', 'Rest sites heal 10% less.'),
  T('Từ vùng đất thứ hai, địch thường có thêm 1 ấn ký.', 'From the second land on, common enemies have 1 more sigil.'),
  T('Bắt đầu với ít hơn 500 LP. Trùm có thêm 1 ấn ký.', 'Start with 500 LP less. Bosses have 1 more sigil.'),
  T('Địch dùng bộ bài mạnh sớm hơn.', 'Enemies play their strong decks earlier.'),
  T('Cửa hàng đắt hơn 25%. Tinh Anh có thêm 1 ấn ký.', 'Shops cost 25% more. Elites have 1 more sigil.'),
  T('Bắt đầu với một lời nguyền. Trùm có thêm 1 ấn ký.', 'Start with a curse. Bosses have 1 more sigil.'),
  T('Địch có thêm 15% LP nữa. Trừ mấy tầng đầu, địch thường có thêm 1 ấn ký.', 'Enemies have another 15% LP. After the first floors, common enemies have 1 more sigil.'),
  T('Vàng rơi ít hơn 25%. Tinh Anh có thêm 1 ấn ký.', 'Fights give 25% less gold. Elites have 1 more sigil.'),
  T('Địch có thêm 2 lá mang modify. Trùm có thêm 1 ấn ký.', 'Enemies carry 2 more modded cards. Bosses have 1 more sigil.'),
  T('Địch thường có thêm 1 mánh riêng.', 'Common enemies know 1 more trick.'),
  T('Trùm cuối có thêm 30% LP. Mọi trùm có thêm 1 ấn ký.', 'The last boss has 30% more LP. Every boss has 1 more sigil.'),
  T('Quái địch thêm 200 công.', 'Enemy monsters gain 200 ATK.'),
  T('Mọi kẻ địch có thêm 1 mánh riêng.', 'Every enemy knows 1 more trick.'),
];
export const MAX_DARKNESS = DARKNESS.length;

// ---------------------------------------------------------------- mutations of the endless tower

/** Sigils every enemy of the tower gets, one more per land from the third on. */
export const MUTATIONS: string[] = ['B05', 'B07', 'E15', 'E17', 'F05', 'B08', 'E02', 'B03', 'E08', 'F09'];
