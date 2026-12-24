// The data a run really uses: economy, sigil and enemy tables with everything its chapter, darkness, soul, perks and
// relics change. Run logic and screens read the result like the plain data and never ask who changed a number.

import type { EnemiesFile, Knobs, JourneyData, JourneyRun } from './types.ts';
import { chapterDef, chapterFloors, depthOf, type ChapterDef } from './world.ts';
import { fusionPrices, goldGain, relicDef, shopPrices, type RelicTune } from './relics.ts';
import { twistDef } from './twists.ts';
import { perkDef } from './meta.ts';

export const BASE_KNOBS: Readonly<Knobs> = {
  rewardRerolls: 0, victoryHeal: 0, bossHeal: 40, eventHeal: 0, eliteLp: 0, regionChoices: 2, relicChoices: 2,
  contractPct: 100, shardPct: 100, skipGold: 0, payWithLp: false, restBoth: false, restActions: 1, freeWalk: false,
  sigilMinTier: 0, treasure: 0, specials: 0, luck: 0, gamePct: 0, startSigils: 0,
  fightTricks: 0, allTricks: 0, enemyMods: 0, enemyAtk: false, bossLp: 0, finalLp: 0, abyss: 0, sigilDepth: 0,
};
export const knobsOf = (data: JourneyData): Knobs => data.knobs ?? BASE_KNOBS;

const copy = <T,>(x: T): T => JSON.parse(JSON.stringify(x));

interface Tuned extends RelicTune {
  enemies: EnemiesFile;
}

/** What the lands change for every chapter: bosses come every 6 or 8 floors, so they start weaker than the one
 * boss of the classic journey and carry their law and power instead of many random sigils. */
function lands(t: Tuned) {
  const e = t.economy;
  e.gold.boss = [160, 200];
  e.elite_bonus = { floors: [], lp: 0 };
  e.enemy_lp.max = 1_000_000;
  e.enemy_lp.elite_mult = 1.1;
  e.enemy_lp.elite_first = 0.85;
  e.enemy_lp.boss_mult = 1.1;
  e.enemy_lp.boss_first = 0.8;
  t.knobs.finalLp += 10;
  t.enemies.mods.boss = [
    { to_floor: 9, count: [1, 3], tiers: ['B'] },
    { to_floor: 17, count: [4, 5], tiers: ['B', 'A'], second: 1 },
    { to_floor: 999, count: [6, 8], tiers: ['B', 'A', 'S'], second: 3, third: 1 },
  ];
  t.enemies.mods.elite = [
    { to_floor: 8, count: [2, 3], tiers: ['B'] },
    { to_floor: 16, count: [3, 5], tiers: ['C', 'B', 'A'] },
    { to_floor: 999, count: [4, 6], tiers: ['B', 'A'], second: 1 },
  ];
  // the first chapter without darkness: a common enemy only has its own sigil, an elite one more, a boss its power.
  // Everything else comes with the later chapters (CHAPTER_RULES) and the levels of darkness (DARK).
  t.env.enemy_slots = [3.5, LAND_2, 10, 17, 26, 999].map((to_floor) => ({ to_floor, fight: 0, elite: 1, boss: 0 }));
}

/** Depth after which every floor belongs to the second land of a chapter or a later one. */
const LAND_2 = 7.05;
/** `n` more sigils for enemies of `kind` deeper than `after`. */
function sigils(t: Tuned, kind: 'fight' | 'elite' | 'boss', after = 0, n = 1) {
  for (const r of t.env.enemy_slots) if (r.to_floor > after) r[kind] += n;
}

const SOUL_GIFTS: Record<string, (t: Tuned) => void> = {
  yugi: (t) => void (t.knobs.rewardRerolls += 1),
  jonouchi: (t) => { t.knobs.luck += 15; t.knobs.gamePct += 50; },
  anzu: (t) => void (t.knobs.victoryHeal += 5),
  kaiba: (t) => { goldGain(t.economy, 50); t.economy.rest.heal_pct = Math.round(t.economy.rest.heal_pct / 2); },
  mai: (t) => shopPrices(t.economy, -20),
  haga: (t) => void (t.knobs.treasure += 1),
  kajiki: (t) => void (t.economy.rest.heal_pct += 20),
  rebecca: (t) => void (t.economy.mod_offers.count += 1),
  solomon: (t) => { t.env.shop.chance = 1; t.economy.shop.cards_offered += 1; },
  ishizu: (t) => void (t.knobs.regionChoices += 1),
  judai: (t) => { fusionPrices(t.economy, -50); t.economy.poly.chance *= 2; t.economy.poly.chance_owned *= 2; },
  shadi: (t) => void (t.knobs.contractPct += 50),
  pegasus: (t) => { t.env.altar.choices += 1; t.economy.player_lp_start -= 500; },
  marik: (t) => void (t.knobs.payWithLp = true),
  phantom_duelist: (t) => enemyLp(t, 10),
};

function enemyLp(t: Tuned, p: number) {
  t.economy.enemy_lp.base *= 1 + p / 100;
  t.economy.enemy_lp.per_floor *= 1 + p / 100;
}
function earlierDecks(t: Tuned) {
  const d = t.enemies.deck_by_floor;
  if (d.easy) d.easy = [1, 3];
  if (d.mid) d.mid = [4, 10];
  if (d.full) d.full = [11, 999];
  if (t.enemies.late_from) t.enemies.late_from = { fight: 15, elite: 13 };
}

/** Darkness level i+1 (world.ts DARKNESS). Level 8 (a curse at the start) is in run.ts. The enemies' sigils grow a
 * little with almost every level, so the last one is the first to show them all. */
const DARK: ((t: Tuned) => void)[] = [
  (t) => enemyLp(t, 10),
  (t) => sigils(t, 'elite'),
  (t) => void (t.economy.rest.heal_pct = Math.max(5, t.economy.rest.heal_pct - 10)),
  (t) => sigils(t, 'fight', LAND_2),
  (t) => { t.economy.player_lp_start -= 500; sigils(t, 'boss'); },
  earlierDecks,
  (t) => { shopPrices(t.economy, 25); sigils(t, 'elite'); },
  (t) => sigils(t, 'boss'),
  (t) => { enemyLp(t, 15); sigils(t, 'fight', 3.5); },
  (t) => { goldGain(t.economy, -25); sigils(t, 'elite'); },
  (t) => { t.knobs.enemyMods += 2; sigils(t, 'boss'); },
  (t) => void (t.knobs.fightTricks += 1),
  (t) => { t.knobs.finalLp += 30; sigils(t, 'boss'); },
  (t) => void (t.knobs.enemyAtk = true),
  (t) => void (t.knobs.allTricks += 1),
];

/** The enemies of the chapters after the first know a little more, whatever the level. */
function wiser(t: Tuned) {
  sigils(t, 'fight', LAND_2);
  sigils(t, 'elite');
  sigils(t, 'boss', 10);
}
/** No levels in the endless chapters: their enemies learn as the road gets longer. What the player collects there
 * multiplies, so past the depth of a finished journey the enemies grow the same way: LP, ATK and DEF by `pace` (enemies.ts
 * ABYSS), more and better modifiers on their cards, sigils of higher tiers. Not more sigils: nobody could read them. */
const endless = (pace: number) => (t: Tuned) => {
  for (const after of [LAND_2, 17, 26]) for (const kind of ['fight', 'elite', 'boss'] as const) sigils(t, kind, after);
  t.knobs.abyss = pace;
  t.env.rates.enemy = [
    ...t.env.rates.enemy,
    { to_floor: 36, rates: [5, 35, 40, 20] },
    { to_floor: 54, rates: [0, 20, 50, 30] },
    { to_floor: 78, rates: [0, 0, 50, 50] },
    { to_floor: 9999, rates: [0, 0, 20, 80] },
  ];
  const { fight, elite, boss } = t.enemies.mods;
  t.enemies.mods = {
    fight: [
      ...fight,
      { to_floor: 36, count: [7, 9], tiers: ['B', 'A', 'S'], second: 2 },
      { to_floor: 54, count: [9, 12], tiers: ['B', 'A', 'S'], second: 4, third: 2 },
      { to_floor: 78, count: [11, 15], tiers: ['A', 'S'], second: 8, third: 4 },
      { to_floor: 9999, count: [14, 18], tiers: ['A', 'S'], second: 12, third: 8 },
    ],
    elite: [
      ...elite.slice(0, -1),
      { ...elite[elite.length - 1], to_floor: 24 },
      { to_floor: 36, count: [8, 10], tiers: ['B', 'A', 'S'], second: 3, third: 1 },
      { to_floor: 54, count: [10, 13], tiers: ['B', 'A', 'S'], second: 6, third: 3 },
      { to_floor: 78, count: [13, 17], tiers: ['A', 'S'], second: 10, third: 6 },
      { to_floor: 9999, count: [16, 20], tiers: ['S'], second: 14, third: 10 },
    ],
    boss: [
      ...boss.slice(0, -1),
      { ...boss[boss.length - 1], to_floor: 24 },
      { to_floor: 36, count: [9, 11], tiers: ['B', 'A', 'S'], second: 4, third: 2 },
      { to_floor: 54, count: [12, 15], tiers: ['A', 'S'], second: 8, third: 4 },
      { to_floor: 78, count: [15, 19], tiers: ['A', 'S'], second: 12, third: 8 },
      { to_floor: 9999, count: [18, 24], tiers: ['S'], second: 18, third: 14 },
    ],
  };
};

const CHAPTER_RULES: Record<string, (t: Tuned) => void> = {
  battle_city: wiser,
  academy: (t) => {
    fusionPrices(t.economy, -50);
    t.economy.poly.chance = Math.min(0.6, t.economy.poly.chance * 2);
    wiser(t);
  },
  memory: (t) => { sigils(t, 'fight', LAND_2); sigils(t, 'elite'); sigils(t, 'boss'); },
  last_page: (t) => { sigils(t, 'fight'); sigils(t, 'elite'); sigils(t, 'boss'); },
  tower: endless(1),
  // a round of the arena is 3 floors deep but holds one duel and one stop: the deck there grows slower
  arena: endless(0.6),
};

/** How many levels of darkness a chapter counts as when it comes to the safety nets of its enemies. */
const HARDNESS: Record<string, number> = { battle_city: 1, academy: 1, memory: 4, last_page: 5 };
/** From where on enemies may turn a duel they are losing (env.enemy_rage): not at all on an easy road, then only at its very
 * end, and one floor in ten earlier with every level. */
export function rageFrom(ch: ChapterDef, level: number): { strong: number; wrath: number } {
  const floors = chapterFloors(ch);
  if (floors === null) return { strong: 17, wrath: 26 };
  const hard = level + (HARDNESS[ch.id] ?? 0);
  const from = (first: number) => (hard < first ? 999 : depthOf(ch, floors) * Math.max(0, 1 - (hard - first + 1) / 10));
  return { strong: from(4), wrath: from(8) };
}

const cache = new WeakMap<JourneyData, Map<string, JourneyData>>();
const plainOf = new WeakMap<JourneyData, JourneyData>();

/** The data for `run`; the plain data itself for a classic run or none. Cheap to call again (kept per setup). */
export function runData(data: JourneyData, run: Pick<JourneyRun, 'rules' | 'relics' | 'stages'> | null | undefined): JourneyData {
  const plain = plainOf.get(data) ?? data;
  const rules = run?.rules;
  if (!rules) return plain;
  const relics = (run?.relics ?? []).map((r) => r.id);
  const chapter = chapterDef(rules.chapter);
  // a land at a time: the numbers of the sigils do not change under the player's eyes on every floor
  const land = chapter.endless ? run?.stages?.[run.stages.length - 1] : undefined;
  const sigilDepth = land ? depthOf(chapter, land.from) : 0;
  const key = JSON.stringify([sigilDepth, rules.chapter, rules.level, rules.soul, rules.perks, rules.twists ?? [], relics]);
  let known = cache.get(plain);
  if (!known) cache.set(plain, (known = new Map()));
  const have = known.get(key);
  if (have) return have;
  const t: Tuned = { economy: copy(plain.economy), env: { ...copy({ ...plain.env, defs: [] }), defs: plain.env.defs }, knobs: { ...BASE_KNOBS }, enemies: { ...plain.enemies, mods: { ...plain.enemies.mods }, deck_by_floor: copy(plain.enemies.deck_by_floor) } };
  lands(t);
  t.knobs.sigilDepth = sigilDepth;
  CHAPTER_RULES[chapter.id]?.(t);
  for (const [id, rank] of Object.entries(rules.perks)) if (rank > 0) perkDef(id)?.tune?.(t, rank);
  SOUL_GIFTS[rules.soul]?.(t);
  for (let i = 0; i < Math.min(rules.level, DARK.length); i++) DARK[i](t);
  t.env.enemy_rage = rageFrom(chapter, rules.level);
  for (const id of rules.twists ?? []) twistDef(id)?.tune?.(t);
  for (const id of relics) relicDef(id)?.tune?.(t);
  t.economy.player_lp_start = Math.max(1000, t.economy.player_lp_start);
  const out: JourneyData = { ...plain, economy: t.economy, env: t.env, enemies: t.enemies, knobs: t.knobs };
  plainOf.set(out, plain);
  // relics change as the run goes on: only a few setups are worth keeping
  if (known.size > 40) known.clear();
  known.set(key, out);
  return out;
}
