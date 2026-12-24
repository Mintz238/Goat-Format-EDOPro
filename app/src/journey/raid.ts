// The Page Eater: a boss of the week whose five faces keep their wounds from duel to duel. The decks of the hall fight
// it (each once a day), and two more the Keeper lends. docs/journey/AI_MODIFY.md, "The Page Eater". Pure.

import type { EnemyPlan, HallEntry, JourneyData, JourneyRun, RunCard } from './types.ts';
import type { JourneyMeta } from './meta.ts';
import { dayKey } from './daily.ts';
import { envDef, giftPoolIds, rollEnvs } from './env.ts';
import { cleanCards } from './nemesis.ts';
import { hallOf, shadowOf } from './hall.ts';
import { landEnv, planEnemy } from './enemies.ts';
import { makeRng, type Rng } from './rng.ts';
import { RELICS } from './relics.ts';
import { cardOf, isExtraDeck } from './cards.ts';
import { newRun } from './run.ts';
import { runData } from './tune.ts';
import { lawAt, MUTATIONS, REGIONS, regionDef, type Text } from './world.ts';

const T = (vi: string, en: string): Text => ({ vi, en });

export const FACES = 5;
/** The last face, the player's own, shows when the others are gone. */
export const LAST_FACE = FACES - 1;
export const FACE_LP = [13000, 14000, 15000, 16000, 20000];
/** Strength of the faces on the scale of the classic 24 floors. */
export const FACE_DEPTH = [18, 20, 22, 24, 26];
/** Sigils of a face besides its own and its power: the raid is for decks that have won. */
const FACE_SIGILS = 6;
const LOANS = 2;
const LOAN_DEPTH = 22;
const LOAN_LP = 12000;
export const LOAN = 'loan:';

/** Shards for 1000 LP taken off, for a face, and for the whole beast. */
export const RAID_PAY = { perK: 2, face: 25, all: 120 };

export interface RaidState {
  /** the Monday it came */
  week: string;
  /** LP left of every face */
  left: number[];
  /** deck -> the day it fought last */
  used: Record<string, string>;
  /** the duel going on right now: its result is fetched at the next start if the lobby was closed meanwhile */
  out?: { face: number; duel: string };
  /** relics it coughed up, one may be taken along on the next journey */
  spoils?: string[];
}

/** Monday of the week of `d`, yyyy-mm-dd (local time). */
export function weekKey(d = new Date()): string {
  const m = new Date(d.getFullYear(), d.getMonth(), d.getDate() - ((d.getDay() + 6) % 7));
  return dayKey(m);
}
/** Days until it goes away again (1-7). */
export const daysLeft = (d = new Date()) => 7 - ((d.getDay() + 6) % 7);

const seedOf = (text: string) => {
  // FNV-1a
  let h = 0x811c9dc5;
  for (const c of text) h = Math.imul(h ^ c.charCodeAt(0), 0x01000193) >>> 0;
  return h;
};
const rngOf = (week: string, what: string): Rng => makeRng(seedOf(`page eater ${week} ${what}`));

export interface RaidFace {
  i: number;
  region: string;
  /** the memory it wears */
  boss: string;
  lp: number;
}

const facesCache = new Map<string, RaidFace[]>();
/** The faces of a week: four bosses of four lands, and the blank page. */
export function facesOf(week: string): RaidFace[] {
  const known = facesCache.get(week);
  if (known) return known;
  const rng = rngOf(week, 'faces');
  const lands = rng.shuffle(REGIONS.filter((r) => r.id !== 'void')).slice(0, FACES - 1);
  const list = [...lands.map((r) => ({ region: r.id, boss: rng.pick(r.bosses) })), { region: 'void', boss: 'shadow' }].map((f, i) => ({ ...f, i, lp: FACE_LP[i] }));
  facesCache.set(week, list);
  return list;
}

/** This week's state: the saved one, or a beast that just arrived. */
export function raidState(meta: Pick<JourneyMeta, 'raid'>, week = weekKey()): RaidState {
  const s = meta.raid;
  if (s && s.week === week && s.left.length === FACES) return s;
  return { week, left: [...FACE_LP], used: {} };
}

export const fallen = (s: RaidState) => s.left.filter((n) => n <= 0).length;
export const raidDone = (s: RaidState) => fallen(s) === FACES;
export const raidShare = (s: RaidState) => s.left.reduce((a, n) => a + Math.max(0, n), 0) / FACE_LP.reduce((a, n) => a + n, 0);
/** Can this face be fought now? */
export const faceOpen = (s: RaidState, i: number) => s.left[i] > 0 && (i !== LAST_FACE || fallen(s) >= FACES - 1);

/** Hunger: every second face that falls gives the others one more mutation (not the thick hide, B03: it only drags). */
export const hungerOf = (s: RaidState) => rngOf(s.week, 'hunger').shuffle(MUTATIONS.filter((id) => id !== 'B03')).slice(0, Math.floor(fallen(s) / 2));

/** What waits behind a face: the deck, sigils, law and LP of the duel. */
export function raidEnemy(plain: JourneyData, s: RaidState, i: number, hall: readonly HallEntry[] = []): EnemyPlan {
  const f = facesOf(s.week)[i];
  const depth = FACE_DEPTH[i];
  const rng = rngOf(s.week, `face ${i}`);
  const mutations = hungerOf(s);
  // the deck first: it stays the same for the whole week, whatever the hunger adds later
  // it is meant to be hard: its safety nets are the strong ones, whatever the depth
  const hard = { ...plain, env: { ...plain.env, enemy_rage: { strong: 0, wrath: 0 } } };
  const env = landEnv(hard, f.boss, 'boss', depth, rng, i === LAST_FACE, mutations, FACE_SIGILS);
  const enemy = planEnemy(plain, 'boss', depth, [], rngOf(s.week, `deck ${i}`), { enemyId: f.boss, env }, undefined, false, { depth, pools: { fight: [f.boss], elite: [f.boss], boss: [f.boss] }, mutations, final: i === LAST_FACE });
  const own = i === LAST_FACE && hall.length ? hall[seedOf(s.week) % hall.length] : null;
  if (own) {
    // the page you tore out: one of your own won decks
    const cards = cleanCards(plain, own.deck).map((c) => ({ base: c.base, mods: c.mods.filter((m) => !plain.mods.get(m.id)?.player_only) }));
    const main = cards.filter((c) => !isExtraDeck(cardOf(plain, c.base)));
    if (main.length >= 20) {
      enemy.main = main;
      enemy.extra = cards.filter((c) => isExtraDeck(cardOf(plain, c.base)));
    }
  }
  enemy.lp = Math.max(1, s.left[i]);
  enemy.law = lawAt(f.region, depth);
  return enemy;
}

/** Decks the Keeper lends this week, so nobody has to watch. */
const LENDERS = ['yugi', 'kaiba', 'jonouchi', 'mai', 'judai', 'pegasus', 'bakura', 'marik', 'ishizu'];
export function loansOf(plain: JourneyData, week: string): HallEntry[] {
  const rng = rngOf(week, 'loans');
  // what helps any deck and has nothing to do with gold
  const sigils = giftPoolIds(plain, []).filter((id) => !envDef(plain, id).player_only);
  const worn = new Set(facesOf(week).map((f) => f.boss));
  return rng
    .shuffle(LENDERS.filter((id) => !worn.has(id)))
    .slice(0, LOANS)
    .map((id) => {
      const e = planEnemy(plain, 'boss', LOAN_DEPTH, [], rng, { enemyId: id, env: [] }, undefined, false, { depth: LOAN_DEPTH, pools: { fight: [id], elite: [id], boss: [id] }, mutations: [] });
      return {
        id: `${LOAN}${id}`,
        at: week,
        chapter: '',
        level: 0,
        soul: id,
        deck: [...e.main, ...e.extra],
        env: rollEnvs(plain, sigils, 5, plain.env.rates.start, rng, 1),
        relics: [],
        maxLp: LOAN_LP,
      };
    });
}

export interface RaidDeck {
  entry: HallEntry;
  loan: boolean;
  /** it has fought today */
  tired: boolean;
}
/** Who can be sent: the hall first, then the lent decks. */
export function raidDecks(plain: JourneyData, meta: JourneyMeta, s: RaidState, today = dayKey()): RaidDeck[] {
  const can = (e: HallEntry) => cleanCards(plain, e.deck).filter((c) => !isExtraDeck(cardOf(plain, c.base))).length >= 20;
  return [
    ...hallOf(meta).filter(can).map((entry) => ({ entry, loan: false })),
    ...loansOf(plain, s.week).map((entry) => ({ entry, loan: true })),
  ].map((d) => ({ ...d, tired: s.used[d.entry.id] === today }));
}

/** The duel against face `i` as a run that stands right before it (buildDuelPayload takes it from there). */
export function raidRun(plain: JourneyData, meta: JourneyMeta, s: RaidState, i: number, entry: HallEntry): { run: JourneyRun; data: JourneyData } {
  if (!faceOpen(s, i)) throw new Error('Journey: this face cannot be fought');
  const run = newRun(plain, seedOf(`${s.week} ${entry.id} ${i}`) % 0x7fffffff, `${s.week}T00:00:00.000Z`, {
    rules: { chapter: 'arena', level: 0, soul: entry.soul, perks: meta.perks },
    hall: entry,
  });
  const others = hallOf(meta);
  const enemy = raidEnemy(plain, s, i, others.length > 1 ? [shadowOf(others, entry, seedOf(s.week))] : others);
  run.screen = { type: 'duel', nodeId: '', enemy };
  run.queue = [];
  return { run, data: runData(plain, run) };
}

/** The deck goes out: spent before the duel opens, so a closed game costs the try. */
export function raidSend(meta: JourneyMeta, s: RaidState, deck: string, today = dayKey(), out?: RaidState['out']): JourneyMeta {
  return { ...meta, raid: { ...s, used: { ...s.used, [deck]: today }, ...(out ? { out } : {}) } };
}
/** The duel never started: the deck may go again. */
export function raidRecall(meta: JourneyMeta, deck: string): JourneyMeta {
  if (!meta.raid) return meta;
  const { [deck]: _, ...used } = meta.raid.used;
  const { out: _out, ...raid } = meta.raid;
  return { ...meta, raid: { ...raid, used } };
}

export interface RaidGain {
  face: number;
  dealt: number;
  /** LP of the face before and after */
  from: number;
  to: number;
  fell: boolean;
  all: boolean;
  shards: number;
  feats: string[];
}
/** What a duel did to the beast. The wounds stay, won or lost. */
export function raidHit(meta0: JourneyMeta, i: number, result: { winner: string; reason?: string; bot_lp?: number }, seed = 0): { meta: JourneyMeta; gain: RaidGain } {
  const s = raidState(meta0, meta0.raid?.week);
  const from = s.left[i];
  // a duel window that was closed reports no LP at all
  const known = typeof result.bot_lp === 'number' && result.reason !== 'closed';
  const to = result.winner === 'player' ? 0 : known ? Math.min(from, Math.max(result.winner === 'draw' ? 0 : 1, result.bot_lp!)) : from;
  const left = s.left.map((n, k) => (k === i ? to : n));
  const { out: _, ...rest } = s;
  const next: RaidState = { ...rest, left };
  const gain: RaidGain = { face: i, dealt: from - to, from, to, fell: to <= 0 && from > 0, all: to <= 0 && from > 0 && raidDone(next), shards: 0, feats: [] };
  gain.shards = Math.floor((gain.dealt / 1000) * RAID_PAY.perK) + (gain.fell ? RAID_PAY.face : 0) + (gain.all ? RAID_PAY.all : 0);
  const meta: JourneyMeta = { ...meta0, raid: next };
  if (gain.all) {
    meta.raidWins = (meta.raidWins ?? 0) + 1;
    const rng = makeRng((seedOf(s.week) ^ seed) >>> 0);
    next.spoils = rng.shuffle(RELICS.filter((r) => r.rarity === 'rare')).slice(0, 2).map((r) => r.id);
    next.spoils.push(rng.pick(RELICS.filter((r) => r.rarity === 'boss')).id);
    for (const [feat, need, shards] of RAID_FEATS) {
      if (meta.feats.includes(feat) || meta.raidWins < need) continue;
      meta.feats = [...meta.feats, feat];
      gain.feats.push(feat);
      gain.shards += shards;
    }
  }
  meta.shards += gain.shards;
  meta.earned += gain.shards;
  return { meta, gain };
}
/** At the start of the app: a duel whose result never reached the lobby. `result` null: it did not finish, the deck is spent. */
export function raidResume(meta: JourneyMeta, result: Parameters<typeof raidHit>[2] | null, seed = 0): JourneyMeta {
  const out = meta.raid?.out;
  if (!out) return meta;
  if (result) return raidHit(meta, out.face, result, seed).meta;
  const { out: _, ...raid } = meta.raid!;
  return { ...meta, raid };
}
export const RAID_FEATS: [string, number, number][] = [
  ['eater1', 1, 80],
  ['eater4', 4, 200],
];

/** One of the relics it coughed up waits at the start of the next journey. */
export function takeSpoil(meta: JourneyMeta, relic: string): JourneyMeta {
  if (!meta.raid?.spoils?.includes(relic)) return meta;
  const { spoils: _, ...raid } = meta.raid;
  return { ...meta, raid, boon: relic };
}

// ---------------------------------------------------------------- what it says

export const EATER = {
  name: T('Kẻ Nuốt Trang', 'The Page Eater'),
  text: T('Những trang bị xé không biến mất. Có thứ đã nhặt chúng lên và nuốt. Mỗi tuần nó bò về, đeo năm khuôn mặt của những ký ức vừa ăn.', 'Torn pages do not vanish. Something picked them up and swallowed them. Every week it crawls back, wearing five faces from the memories it ate.'),
  hidden: T('Khuôn mặt cuối còn úp vào trong. Hạ bốn khuôn mặt kia, nó sẽ phải quay ra.', 'The last face is still turned inward. Bring down the other four and it has to look at you.'),
  last: T('Đây là trang bạn xé. Nó nhớ bộ bài của bạn, và nhớ cả đêm hôm đó.', 'This is the page you tore out. It remembers your deck, and it remembers that night.'),
  gone: T('Nó ho ra một nắm giấy ướt rồi chìm xuống dưới gáy sách. Trên giấy có chữ viết của bạn.', 'It coughs up a fistful of wet paper and sinks below the spine of the book. The handwriting is yours.'),
};
/** What a face mutters, by its place. */
export const FACE_LINES: Text[] = [
  T('"Ta từng có tên. Nó ngon lắm."', '"I used to have a name. It was delicious."'),
  T('"Đừng rút lá đó. Ta đã đọc trận này rồi."', '"Do not draw that card. I have read this duel already."'),
  T('"Mỗi lần ngươi đánh ta, ta lại nhớ ra thêm một nước đi."', '"Every time you hit me I remember one more move."'),
  T('"Giấy cũ có vị như khói. Ngươi có vị gì?"', '"Old paper tastes like smoke. What do you taste like?"'),
  T('"Cuối cùng cũng nhận ra ta rồi à?"', '"So you recognise me at last?"'),
];
export const FELL_LINES: Text[] = [
  T('Khuôn mặt bong ra như một trang giấy ẩm.', 'The face peels off like a damp page.'),
  T('Nó nuốt ngược một tiếng rên, rồi đổi sang giọng khác.', 'It swallows a groan, and speaks on in another voice.'),
  T('Một cái tên rơi ra. Ở đâu đó có người vừa nhớ lại mình là ai.', 'A name falls out. Somewhere a person has just remembered who they are.'),
  T('Bốn khuôn mặt đã câm. Khuôn mặt cuối từ từ quay ra.', 'Four faces are silent. The last one slowly turns around.'),
];

export const faceName = (f: RaidFace) => regionDef(f.region);
export const aceOf = (deck: readonly RunCard[]) => deck[0]?.base;
