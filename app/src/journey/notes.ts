/**
 * "Lời nhắn bên lề" (Notes in the margin): three small wishes of the Keeper, open at any time. They are looked at when a
 * run ends (and when an endgame is solved), pay shards, and new ones take their place. The first three show a new
 * player around.
 */

import { derivedRng, type Rng } from './rng.ts';
import { bondPoints } from './bonds.ts';
import { SOULS, soulDef, soulName } from './heroes.ts';
import { chapterOpen, levelOpen, soulAwake, type JourneyMeta } from './meta.ts';
import { PUZZLES, puzzleLock } from './puzzles.ts';
import { chapterDef, CHAPTERS, regionDef, type Text } from './world.ts';
import type { JourneyRun, Moment } from './types.ts';

export interface OpenNote {
  /** `family` or `family:what` */
  id: string;
  n: number;
}
export interface NotesState {
  open: OpenNote[];
  done: number;
  /** the last ones finished or crossed out: not asked again at once */
  recent: string[];
  /** the day the last one was crossed out */
  crossed?: string;
}

export const NOTES_OPEN = 3;
const RECENT = 9;

interface Family {
  text: Text;
  goal: number;
  shards: number;
  /** what a run adds */
  count: (run: JourneyRun, won: boolean, what: string) => number;
  /** may it be asked now? For families with a `what`: the choices */
  fits?: (meta: JourneyMeta) => boolean;
  among?: (meta: JourneyMeta) => string[];
  /** only for the start */
  first?: boolean;
}

const T = (vi: string, en: string): Text => ({ vi, en });
const moments = (run: JourneyRun, ok: (m: Moment) => boolean) => (run.log ?? []).filter(ok).length;
const bosses = (run: JourneyRun) => run.landBosses?.length ?? 0;
const tally = (run: JourneyRun, k: 'quick' | 'clean' | 'narrow') => run.tally?.[k] ?? 0;
const open = (id: string) => (meta: JourneyMeta) => chapterOpen(meta, id);
const lands = (meta: JourneyMeta) => [...new Set(CHAPTERS.filter((c) => !c.classic && !c.arena && !c.endless && chapterOpen(meta, c.id)).flatMap((c) => c.stages.flatMap((s) => s.pool)))];

const FAMILIES: Record<string, Family> = {
  boss1: { first: true, goal: 1, shards: 20, count: bosses, text: T('Hạ trùm của một vùng đất. Nó giữ một trang giấy ta cần.', 'Beat the boss of a land. It holds a page I need.') },
  puzzle1: { first: true, goal: 1, shards: 15, count: () => 0, text: T('Ghé mục Cờ thế và giải một thế. Chỉ một lượt thôi, không lâu đâu.', 'Visit the Endgames and solve one. It is a single turn, it will not take long.') },
  wonder1: { first: true, goal: 1, shards: 15, count: (r) => r.wonders?.length ?? 0, text: T('Trên bản đồ có dấu 🗿. Ghé vào thử. Ta sẽ đứng ngoài chờ.', 'There is a 🗿 on the map. Go and look. I will wait outside.') },

  quick: { goal: 3, shards: 30, count: (r) => tally(r, 'quick'), text: T('Thắng {n} trận trong 8 lượt trở xuống. Ta còn việc khác.', 'Win {n} duels in 8 turns or less. I have other things to do.') },
  clean: { goal: 2, shards: 35, count: (r) => tally(r, 'clean'), text: T('Thắng {n} trận mà không mất giọt máu nào. Ta ghét lau mực đỏ.', 'Win {n} duels without a scratch. I hate wiping up red ink.') },
  narrow: { goal: 1, shards: 30, count: (r) => tally(r, 'narrow'), text: T('Thắng một trận khi máu còn 10% trở xuống. Độc giả thích đoạn này.', 'Win a duel with 10% LP or less. Readers love that part.') },
  hit: { goal: 1, shards: 30, count: (r) => ((r.stats.maxHit ?? 0) >= 4000 ? 1 : 0), text: T('Đánh một đòn từ 4000 sát thương. Chữ "ẦM" ta viết rất đẹp.', 'Land a single hit of 4000 damage. I draw a very nice "BOOM".') },
  elites: { goal: 5, shards: 30, count: (r) => r.stats.elitesWon, text: T('Hạ {n} Tinh Anh. Đừng đi đường vòng nữa.', 'Beat {n} elites. No more detours.') },
  bosses: { goal: 4, shards: 40, count: bosses, text: T('Hạ {n} trùm. Trang giấy của ta vẫn còn thiếu.', 'Beat {n} bosses. I am still missing pages.') },
  special: { goal: 1, shards: 35, count: (r) => r.stats.specialsWon ?? 0, text: T('Trên bản đồ có khi hiện một dấu lạ. Hạ kẻ đứng ở đó.', 'Now and then a strange sign shows on the map. Beat whoever stands there.') },
  finish: { goal: 1, shards: 50, count: (_, won) => (won ? 1 : 0), text: T('Đi hết một chương, chương nào cũng được. Ta muốn đọc một cái kết.', 'Finish a chapter, any chapter. I would like to read an ending.') },
  dark: { goal: 1, shards: 60, fits: (m) => CHAPTERS.some((c) => !c.classic && levelOpen(m, c.id) > 0 && chapterOpen(m, c.id)), count: (r, won) => (won && (r.rules?.level ?? 0) > 0 ? 1 : 0), text: T('Thắng một chương ở Bóng Tối 1 trở lên. Mang theo đèn.', 'Win a chapter at Darkness 1 or more. Bring a lamp.') },
  wonders: { goal: 3, shards: 30, count: (r) => r.wonders?.length ?? 0, text: T('Ghé {n} kỳ quan. Chạm vào, rồi kể ta nghe.', 'Visit {n} wonders. Touch them, then tell me about it.') },
  parcels: { goal: 2, shards: 35, count: (r) => moments(r, (m) => m.k === 'parcel'), text: T('Mang hộ {n} gói bài tới tận tay người nhận. Đừng mở ra xem.', 'Deliver {n} parcels to the people they are meant for. Do not look inside.') },
  guests: { goal: 3, shards: 30, count: (r) => moments(r, (m) => m.k === 'guest'), text: T('Nhận lời đề nghị của {n} vị khách bên lửa trại.', 'Take the offers of {n} guests at the campfire.') },
  alone: { goal: 1, shards: 20, count: (r) => moments(r, (m) => m.k === 'alone'), text: T('Ngồi im bên lửa với một vị khách. Không mua, không bán.', 'Sit quietly by the fire with a guest. Nothing bought, nothing sold.') },
  egg: { goal: 1, shards: 40, count: (r) => moments(r, (m) => m.k === 'egg'), text: T('Tìm một quả trứng và mang nó theo cho tới khi nở.', 'Find an egg and carry it until it hatches.') },
  contracts: { goal: 3, shards: 35, count: (r) => r.contractsWon ?? 0, text: T('Ký {n} khế ước trước trận và giữ lời.', 'Sign {n} contracts before a duel, and keep them.') },
  games: { goal: 2, shards: 25, count: (r) => moments(r, (m) => (m.k === 'game' && !!m.n) || (m.k === 'endgame' && !!m.ok)), text: T('Thắng {n} trò chơi bóng tối. Không gian lận. Ta có nhìn.', 'Win {n} shadow games. No cheating. I am watching.') },
  puzzles: { goal: 2, shards: 30, count: () => 0, fits: (m) => PUZZLES.filter((p) => !m.puzzles?.[p.id]?.won && !puzzleLock(m, p)).length >= 2, text: T('Giải {n} thế cờ mới. Chúng nằm đó lâu quá, bụi rồi.', 'Solve {n} new endgames. They have been gathering dust.') },
  daily: { goal: 1, shards: 30, count: (r) => (r.rules?.daily ? Math.min(1, bosses(r)) : 0), text: T('Hạ một trùm trên trang hôm nay. Mai nó mất rồi.', "Beat a boss on today's page. Tomorrow it is gone.") },
  relics: { goal: 1, shards: 30, count: (r) => ((r.relics?.length ?? 0) >= 6 ? 1 : 0), text: T('Mang 6 cổ vật trong cùng một lượt. Nặng thì ráng chịu.', 'Carry 6 relics in one run. If they are heavy, so be it.') },
  rich: { goal: 1, shards: 25, count: (r) => (r.stats.goldEarned >= 1500 ? 1 : 0), text: T('Kiếm 1500 vàng trong một lượt. Mực đắt lắm.', 'Earn 1500 gold in one run. Ink is expensive.') },
  again: { goal: 1, shards: 35, fits: (m) => (m.perks.will ?? 0) > 0 || chapterOpen(m, 'kingdom'), count: (r) => (moments(r, (m) => m.k === 'star' && !!r.stats.beaten?.includes(m.id ?? '')) ? 1 : 0), text: T('Thua một người, đứng dậy, rồi hạ đúng người đó.', 'Lose to somebody, get up, and beat that same somebody.') },
  tower: { goal: 1, shards: 40, fits: open('tower'), count: (r) => (r.rules?.chapter === 'tower' && floorOf(r) >= 20 ? 1 : 0), text: T('Leo Tháp Vô Tận tới tầng 20. Ta sẽ đếm từ dưới đất.', 'Climb the Endless Tower to floor 20. I will count from the ground.') },
  arena: { goal: 1, shards: 40, fits: open('arena'), count: (r) => (r.rules?.hall && bosses(r) >= 3 ? 1 : 0), text: T('Hạ 3 trùm liên tiếp trong Võ Đài Ký Ức bằng một bộ bài cũ.', 'Beat 3 bosses in a row in the Memory Arena with an old deck.') },
  twists: { goal: 1, shards: 35, count: (r) => ((r.rules?.twists?.length ?? 0) >= 2 ? Math.min(1, bosses(r)) : 0), text: T('Tự viết một trang có từ 2 luật khó hơn, rồi hạ một trùm ở đó.', 'Write a page with 2 or more harder rules, and beat a boss on it.') },
  heavy: { goal: 1, shards: 25, count: (r) => (r.deck.length >= 50 ? Math.min(1, bosses(r)) : 0), text: T('Hạ một trùm với bộ bài từ 50 lá trở lên. Xào bài cẩn thận.', 'Beat a boss with a deck of 50 cards or more. Shuffle carefully.') },
  mods: { goal: 1, shards: 30, count: (r) => (r.deck.some((c) => c.mods.length >= 3) ? 1 : 0), text: T('Cho một lá bài mang 3 modify cùng lúc. Xem nó còn nhận ra mình không.', 'Put 3 modifiers on one card. See if it still knows itself.') },
  cursed: { goal: 1, shards: 35, count: (r) => (r.env.filter((e) => e.id.startsWith('H')).length >= 2 ? Math.min(1, bosses(r)) : 0), text: T('Hạ một trùm khi đang mang 2 lời nguyền. Ai cũng cần sở thích.', 'Beat a boss while carrying 2 curses. Everyone needs a hobby.') },
  grudge: { goal: 1, shards: 40, fits: (m) => !!m.nemesis, count: (r) => moments(r, (m) => m.k === 'took' || m.k === 'peace'), text: T('Có kẻ đang giữ bài của bạn. Tìm và hạ hắn.', 'Somebody is keeping your cards. Find them and win.') },

  soul: {
    goal: 1, shards: 35, count: (r, _, id) => (r.rules?.soul === id ? Math.min(1, bosses(r)) : 0),
    text: T('Đi cùng {what} và hạ một trùm. Hai người nên nói chuyện nhiều hơn.', 'Travel with {what} and beat a boss. You two should talk more.'),
    // those the player knows least
    among: (m) => SOULS.filter((s) => soulAwake(m, s.id)).sort((a, b) => bondPoints(m, a.id) - bondPoints(m, b.id)).slice(0, 4).map((s) => s.id),
  },
  land: {
    goal: 1, shards: 35, count: (r, _, id) => (freed(r, id) ? 1 : 0),
    text: T('Hạ trùm ở {what}. Ta để quên cây bút ở đó.', 'Beat the boss of {what}. I left my pen there.'),
    among: lands,
  },
  chapter: {
    goal: 1, shards: 55, count: (r, w, id) => (w && r.rules?.chapter === id ? 1 : 0),
    text: T('Thắng một lượt ở {what}. Ta quên mất nó kết thúc thế nào.', 'Win a run in {what}. I forgot how it ends.'),
    among: (m) => CHAPTERS.filter((c) => !c.classic && !c.arena && !c.endless && chapterOpen(m, c.id)).map((c) => c.id),
  },
};

const floorOf = (run: JourneyRun) => run.map.flat().find((n) => n.id === run.at)?.floor ?? 0;
/** Did the boss of the land fall? (One boss per land, in this order.) */
function freed(run: JourneyRun, region: string): boolean {
  const i = (run.stages ?? []).findIndex((s) => s.region === region);
  return i >= 0 && bosses(run) > i;
}

const split = (id: string): [Family | undefined, string] => {
  const [family, what = ''] = id.split(':');
  return [FAMILIES[family], what];
};
export interface NoteDef {
  id: string;
  goal: number;
  shards: number;
  text: Text;
}
export function noteDef(id: string): NoteDef | null {
  const [f, what] = split(id);
  if (!f) return null;
  const family = id.split(':')[0];
  const say = (lang: 'vi' | 'en') => {
    const name = !what ? '' : family === 'soul' ? soulName(soulDef(what), lang) : family === 'land' ? regionDef(what).name[lang] : chapterDef(what).name[lang];
    return f.text[lang].replace('{n}', String(f.goal)).replace('{what}', name);
  };
  return { id, goal: f.goal, shards: f.shards, text: T(say('vi'), say('en')) };
}

/** The notes that are open now. */
export const notesOf = (meta: JourneyMeta): NotesState => meta.notes ?? { open: ['boss1', 'puzzle1', 'wonder1'].map((id) => ({ id, n: 0 })), done: 0, recent: [] };

/** New wishes until there are three. */
function fill(meta: JourneyMeta, state: NotesState, rng: Rng): NotesState {
  const out = { ...state, open: [...state.open] };
  const families = Object.entries(FAMILIES).filter(([, f]) => !f.first && (!f.fits || f.fits(meta)));
  while (out.open.length < NOTES_OPEN) {
    const used = new Set([...out.open, ...out.recent.map((id) => ({ id }))].map((o) => o.id.split(':')[0]));
    const [id, f] = rng.pick(families.filter(([k]) => !used.has(k)));
    const what = f.among?.(meta);
    if (f.among && !what?.length) {
      families.splice(families.findIndex(([k]) => k === id), 1);
      continue;
    }
    out.open.push({ id: what ? `${id}:${rng.pick(what)}` : id, n: 0 });
  }
  return out;
}

/** What the open notes would stand at if this run ended now. */
export function notesNow(meta: JourneyMeta, run: JourneyRun, won = false): (NoteDef & { n: number; was: number })[] {
  return notesOf(meta).open.flatMap((o) => {
    const [f, what] = split(o.id);
    const def = noteDef(o.id);
    return f && def ? [{ ...def, was: o.n, n: Math.min(def.goal, o.n + f.count(run, won, what)) }] : [];
  });
}

export interface NotesGain {
  /** finished now */
  done: string[];
  shards: number;
}
function settle(meta: JourneyMeta, open: OpenNote[], rng: Rng): { notes: NotesState; gain: NotesGain } {
  const state = notesOf(meta);
  const finished = open.filter((o) => o.n >= (noteDef(o.id)?.goal ?? 0));
  const notes: NotesState = {
    ...state,
    done: state.done + finished.length,
    recent: [...finished.map((o) => o.id), ...state.recent].slice(0, RECENT),
    open: open.filter((o) => !finished.includes(o)),
  };
  return { notes: fill(meta, notes, rng), gain: { done: finished.map((o) => o.id), shards: finished.reduce((n, o) => n + noteDef(o.id)!.shards, 0) } };
}

/** A run has ended. */
export function settleNotes(meta: JourneyMeta, run: JourneyRun, won: boolean): { notes: NotesState; gain: NotesGain } {
  return settle(meta, notesNow(meta, run, won).map(({ id, n }) => ({ id, n })), derivedRng(run.seed, 'notes', notesOf(meta).done));
}
/** An endgame was solved for the first time. */
export function settlePuzzleNotes(meta: JourneyMeta, puzzle: string): { notes: NotesState; gain: NotesGain } {
  const open = notesOf(meta).open.map((o) => (o.id === 'puzzle1' || o.id === 'puzzles' ? { ...o, n: o.n + 1 } : o));
  return settle(meta, open, derivedRng(notesOf(meta).done + 1, puzzle));
}
/** Once a day a wish may be crossed out for another one. */
export const canCross = (meta: JourneyMeta, day: string) => notesOf(meta).crossed !== day;
export function crossNote(meta: JourneyMeta, id: string, day: string): JourneyMeta {
  const state = notesOf(meta);
  if (!canCross(meta, day) || !state.open.some((o) => o.id === id)) throw new Error(`Journey: note ${id} cannot be crossed out`);
  const at = state.open.findIndex((o) => o.id === id);
  const next = fill(meta, { ...state, crossed: day, open: state.open.filter((o) => o.id !== id), recent: [id, ...state.recent].slice(0, RECENT) }, derivedRng(state.done, id, day));
  // the new one takes the place of the old one
  const open = next.open.slice(0, -1);
  open.splice(at, 0, next.open[next.open.length - 1]);
  return { ...meta, notes: { ...next, open } };
}

export const NOTE_FAMILIES = Object.keys(FAMILIES);
