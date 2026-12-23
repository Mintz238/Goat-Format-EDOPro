// The data a run really uses: economy, sigil and enemy tables with everything its chapter, darkness, soul, perks and
// relics change. Run logic and screens read the result like the plain data and never ask who changed a number.

import type { EnemiesFile, Knobs, JourneyData, JourneyRun } from './types.ts';
import { chapterDef } from './world.ts';
import { fusionPrices, goldGain, relicDef, shopPrices, type RelicTune } from './relics.ts';
import { twistDef } from './twists.ts';
import { perkDef } from './meta.ts';

export const BASE_KNOBS: Readonly<Knobs> = {
  rewardRerolls: 0, victoryHeal: 0, bossHeal: 40, eventHeal: 0, eliteLp: 0, regionChoices: 2, relicChoices: 2,
  contractPct: 100, shardPct: 100, skipGold: 0, payWithLp: false, restBoth: false, restActions: 1, freeWalk: false,
  sigilMinTier: 0, treasure: 0, specials: 0, luck: 0, gamePct: 0, startSigils: 0,
  eliteSigils: 0, bossSigils: 0, fightTricks: 0, allTricks: 0, enemyMods: 0, enemyAtk: false, bossLp: 0, finalLp: 0,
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
  t.env.enemy_extra = [
    { to_floor: 8, fight: 0, elite: 1, boss: 0 },
    { to_floor: 16, fight: 1, elite: 1, boss: 1 },
    { to_floor: 999, fight: 1, elite: 1, boss: 1 },
  ];
  t.env.enemy_only = [
    { to_floor: 3, fight: 0, elite: 1, boss: 0 },
    { to_floor: 8, fight: 0.5, elite: 1, boss: 1 },
    { to_floor: 16, fight: 0.5, elite: 1, boss: 1 },
    { to_floor: 999, fight: 0.7, elite: 1, boss: 1 },
  ];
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

/** Darkness level i+1 (world.ts DARKNESS). Level 8 (a curse at the start) is in run.ts. */
const DARK: ((t: Tuned) => void)[] = [
  (t) => enemyLp(t, 10),
  (t) => void (t.knobs.eliteSigils += 1),
  (t) => void (t.economy.rest.heal_pct = Math.max(5, t.economy.rest.heal_pct - 10)),
  (t) => void (t.economy.player_lp_start -= 500),
  earlierDecks,
  (t) => shopPrices(t.economy, 25),
  (t) => void (t.knobs.bossSigils += 1),
  () => {},
  (t) => enemyLp(t, 15),
  (t) => goldGain(t.economy, -25),
  (t) => void (t.knobs.enemyMods += 2),
  (t) => void (t.knobs.fightTricks += 1),
  (t) => void (t.knobs.finalLp += 30),
  (t) => void (t.knobs.enemyAtk = true),
  (t) => void (t.knobs.allTricks += 1),
];

const CHAPTER_RULES: Record<string, (t: Tuned) => void> = {
  academy: (t) => {
    fusionPrices(t.economy, -50);
    t.economy.poly.chance = Math.min(0.6, t.economy.poly.chance * 2);
  },
};

const cache = new WeakMap<JourneyData, Map<string, JourneyData>>();
const plainOf = new WeakMap<JourneyData, JourneyData>();

/** The data for `run`; the plain data itself for a classic run or none. Cheap to call again (kept per setup). */
export function runData(data: JourneyData, run: Pick<JourneyRun, 'rules' | 'relics'> | null | undefined): JourneyData {
  const plain = plainOf.get(data) ?? data;
  const rules = run?.rules;
  if (!rules) return plain;
  const relics = (run?.relics ?? []).map((r) => r.id);
  const key = JSON.stringify([rules.chapter, rules.level, rules.soul, rules.perks, rules.twists ?? [], relics]);
  let known = cache.get(plain);
  if (!known) cache.set(plain, (known = new Map()));
  const have = known.get(key);
  if (have) return have;
  const t: Tuned = { economy: copy(plain.economy), env: { ...copy({ ...plain.env, defs: [] }), defs: plain.env.defs }, knobs: { ...BASE_KNOBS }, enemies: { ...plain.enemies, mods: { ...plain.enemies.mods }, deck_by_floor: copy(plain.enemies.deck_by_floor) } };
  lands(t);
  CHAPTER_RULES[chapterDef(rules.chapter).id]?.(t);
  for (const [id, rank] of Object.entries(rules.perks)) if (rank > 0) perkDef(id)?.tune?.(t, rank);
  SOUL_GIFTS[rules.soul]?.(t);
  for (let i = 0; i < Math.min(rules.level, DARK.length); i++) DARK[i](t);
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
