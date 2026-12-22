// The page the player writes: rules switched on for one run, harder ones for more shards, easier ones for fewer.
// docs/journey/AI_MODIFY.md, "Written pages". Rules that need code are named in run.ts.

import { goldGain, type RelicTune } from './relics.ts';
import type { RunRules } from './types.ts';
import { MUTATIONS, type Text } from './world.ts';

const T = (vi: string, en: string): Text => ({ vi, en });

export interface TwistDef {
  id: string;
  icon: string;
  /** a mutation has the name and text of its sigil */
  name?: Text;
  text?: Text;
  mutation?: string;
  /** % more (or fewer) memory shards */
  pts: number;
  tune?: (t: RelicTune) => void;
}

const enemyLp = (t: RelicTune, p: number) => {
  t.economy.enemy_lp.base *= 1 + p / 100;
  t.economy.enemy_lp.per_floor *= 1 + p / 100;
};
const myLp = (t: RelicTune, x: number) => void (t.economy.player_lp_start = Math.round((t.economy.player_lp_start * x) / 100) * 100);

/** Only ever add at the end: page codes store places in this list. */
export const TWISTS: TwistDef[] = [
  { id: 'glass', icon: '💔', pts: 25, name: T('Tim Thủy Tinh', 'Heart of Glass'), text: T('LP đầu lượt của bạn giảm một nửa.', 'You start with half the LP.'), tune: (t) => myLp(t, 0.5) },
  { id: 'broke', icon: '🕳️', pts: 20, name: T('Túi Thủng', 'Hole in the Pocket'), text: T('Thắng trận không được vàng.', 'Won duels give no gold.'), tune: (t) => goldGain(t.economy, -100) },
  { id: 'awake', icon: '☕', pts: 15, name: T('Mất Ngủ', 'Sleepless'), text: T('Nghỉ chân chỉ hồi 5% LP.', 'Rest sites heal only 5% of max LP.'), tune: (t) => void (t.economy.rest.heal_pct = 5) },
  { id: 'champions', icon: '⚔️', pts: 25, name: T('Toàn Cao Thủ', 'Champions Only'), text: T('Mọi trận thường thành trận Tinh Anh.', 'Every common fight is an Elite one.') },
  { id: 'onecard', icon: '☝️', pts: 15, name: T('Không Được Kén', 'No Picking'), text: T('Phần thưởng lá bài chỉ có 1 lựa chọn.', 'Card rewards show a single card.'), tune: (t) => void (t.economy.reward_choices = 1) },
  { id: 'tough', icon: '🐘', pts: 25, name: T('Da Voi', 'Thick Skin'), text: T('LP của mọi kẻ địch nhiều hơn 40%.', 'Every enemy has 40% more LP.'), tune: (t) => enemyLp(t, 40) },
  { id: 'tricky', icon: '🎭', pts: 20, name: T('Ai Cũng Có Bài Tẩy', 'Everyone Has a Trick'), text: T('Mọi kẻ địch có thêm 1 ấn ký riêng của địch.', 'Every enemy has 1 more enemy-only sigil.'), tune: (t) => void (t.knobs.allTricks += 1) },
  { id: 'rich', icon: '💰', pts: -15, name: T('Của Hồi Môn', 'Dowry'), text: T('Bắt đầu với thêm 800 vàng.', 'Start with 800 more gold.') },
  { id: 'packed', icon: '🎒', pts: -20, name: T('Ba Lô Đầy', 'Full Backpack'), text: T('Bắt đầu với 3 cổ vật ngẫu nhiên.', 'Start with 3 random relics.') },
  { id: 'legend', icon: '👑', pts: -25, name: T('Con Nhà Nòi', 'Born Legendary'), text: T('Bắt đầu với 1 ấn ký huyền thoại.', 'Start with a legendary sigil.') },
  { id: 'nine', icon: '🐈', pts: -40, name: T('Mèo Chín Mạng', 'Nine Lives'), text: T('Có 9 ngôi sao: thua trận mất 1 sao và đấu lại.', '9 stars: a lost duel costs one and is fought again.') },
  { id: 'gods', icon: '☀️', pts: -20, name: T('Ba Vị Thần', 'Three Gods'), text: T('Bộ bài đầu lượt có cả ba lá bài thần Ai Cập.', 'All three Egyptian gods are in the starting deck.') },
  { id: 'spill', icon: '🌪️', pts: 0, name: T('Đổ Hộp Bài', 'Spilled Box'), text: T('Không mở gói. Bộ bài là 40 lá ngẫu nhiên, lá nào cũng có 1 modify.', 'No packs. Your deck is 40 random cards, each with a modifier.') },
  { id: 'giants', icon: '🗿', pts: 0, name: T('Khổng Lồ', 'Giants'), text: T('LP của cả hai bên gấp đôi.', 'Both sides have twice the LP.'), tune: (t) => { myLp(t, 2); enemyLp(t, 100); } },
  { id: 'flash', icon: '⚡', pts: 0, name: T('Chớp Nhoáng', 'Lightning Duels'), text: T('LP của cả hai bên còn một nửa.', 'Both sides have half the LP.'), tune: (t) => { myLp(t, 0.5); enemyLp(t, -50); } },
  { id: 'casino', icon: '🎰', pts: 0, name: T('Đêm Sòng Bài', 'Casino Night'), text: T('Mọi sự kiện thành trò chơi bóng tối.', 'Every event is a shadow game.') },
  ...MUTATIONS.map((m): TwistDef => ({ id: `m:${m}`, icon: '🧬', pts: 10, mutation: m })),
];

const byId = new Map(TWISTS.map((t) => [t.id, t]));
export const twistDef = (id: string) => byId.get(id);
export const hasTwist = (rules: RunRules | undefined, id: string) => !!rules?.twists?.includes(id);
/** Known twists in the order of the list, each once. */
export const cleanTwists = (ids: readonly string[] = []) => TWISTS.filter((t) => ids.includes(t.id)).map((t) => t.id);
/** % more or fewer shards for a set of twists. */
export const twistPoints = (ids: readonly string[] = []) => Math.max(-80, ids.reduce((n, id) => n + (byId.get(id)?.pts ?? 0), 0));
export const twistMutations = (ids: readonly string[] = []) => ids.flatMap((id) => byId.get(id)?.mutation ?? []);

// ---------------------------------------------------------------- page codes

/** Places in these lists are part of every code: only add at the end. */
const CHAPTERS = ['kingdom', 'battle_city', 'academy', 'memory', 'tower', 'last_page'];
const SOULS = ['yugi', 'jonouchi', 'anzu', 'kaiba', 'mai', 'haga', 'kajiki', 'rebecca', 'solomon', 'ishizu', 'judai', 'shadi', 'pegasus', 'bakura', 'marik', 'phantom_duelist'];
const LETTERS = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
const VERSION = 1;
const WIDTHS = [3, 4, 4, 5, 26, 32];

export interface Page {
  seed: number;
  rules: Pick<RunRules, 'chapter' | 'level' | 'soul'> & { twists: string[] };
}

const checksum = (bits: string) => {
  let h = 7;
  for (const c of bits) h = (h * 31 + (c === '1' ? 5 : 2)) % 61;
  return h.toString(2).padStart(6, '0');
};

/** A run as 16 letters, for a friend to play the same page; null for runs that cannot be shared. */
export function pageCode(rules: RunRules | undefined, seed: number): string | null {
  if (!rules || rules.daily || rules.hall) return null;
  const chapter = CHAPTERS.indexOf(rules.chapter);
  const soul = SOULS.indexOf(rules.soul);
  if (chapter < 0 || soul < 0) return null;
  const mask = TWISTS.reduce((n, t, i) => (rules.twists?.includes(t.id) ? n + 2 ** i : n), 0);
  const bits = [VERSION, chapter, rules.level, soul, mask, seed >>> 0].map((n, i) => n.toString(2).padStart(WIDTHS[i], '0')).join('');
  const all = bits + checksum(bits);
  const out = Array.from({ length: 16 }, (_, i) => LETTERS[parseInt(all.slice(i * 5, i * 5 + 5), 2)]).join('');
  return out.replace(/(.{4})(?=.)/g, '$1-');
}

/** Reads a code back; null when it is not one. Small letters, spaces and mixed up 0/O or 1/I/L are fine. */
export function readCode(text: string): Page | null {
  const s = text.toUpperCase().replace(/[^0-9A-Z]/g, '').replace(/O/g, '0').replace(/[IL]/g, '1');
  if (s.length !== 16 || [...s].some((c) => !LETTERS.includes(c))) return null;
  const all = [...s].map((c) => LETTERS.indexOf(c).toString(2).padStart(5, '0')).join('');
  const bits = all.slice(0, 74);
  if (all.slice(74) !== checksum(bits)) return null;
  let at = 0;
  const [version, chapter, level, soul, mask, seed] = WIDTHS.map((w) => parseInt(bits.slice(at, (at += w)), 2));
  if (version !== VERSION || !CHAPTERS[chapter] || !SOULS[soul] || mask >= 2 ** TWISTS.length) return null;
  const twists = TWISTS.filter((_, i) => Math.floor(mask / 2 ** i) % 2 === 1).map((t) => t.id);
  return { seed, rules: { chapter: CHAPTERS[chapter], level, soul: SOULS[soul], twists } };
}
