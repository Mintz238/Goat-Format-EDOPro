// Enemies: who you fight on a node, their LP and deck (Elite/Boss get modded cards).

import type { EnemyDef, EnemyModRow, EnemyPlan, FightKind, JourneyData, MapNode, RunCard } from './types.ts';
import type { Rng } from './rng.ts';
import { canGetAnyMod, rollDebuff, rollNewMod } from './cards.ts';
import { enemyEnv, enemyExtra, enemyFitIds } from './env.ts';
import { knobsOf } from './tune.ts';
import { POWER_OF, realmTier } from './world.ts';

/** Strength of a node: its depth in the lands, its floor in the classic journey. */
export const strengthOf = (n: { floor: number; depth?: number }) => n.depth ?? n.floor;

/** base + per_floor × (floor − 1), × elite_mult / boss_mult, capped (data/journey/economy.json enemy_lp). */
export function enemyLp(data: JourneyData, kind: FightKind, floor: number): number {
  const e = data.economy.enemy_lp;
  // the bosses of the first lands are not yet the walls the last ones are
  const boss = e.boss_first ? e.boss_first + (e.boss_mult - e.boss_first) * Math.min(1, floor / 20) : e.boss_mult;
  const mult = kind === 'elite' ? e.elite_mult : kind === 'boss' ? boss : 1;
  return Math.min(e.max, Math.round((e.base + e.per_floor * (floor - 1)) * mult));
}

/** Enemies whose buffs reduce damage get a bit less LP, so the duel does not drag. */
export function buffedLp(data: JourneyData, kind: FightKind, floor: number, env: { id: string }[]): number {
  const f = data.env.enemy_lp_factor;
  const lp = enemyLp(data, kind, floor);
  return env.some((x) => f.ids.includes(x.id)) ? Math.round(lp * f.mult) : lp;
}

export function enemyDef(data: JourneyData, id: string): EnemyDef {
  const e = data.enemies.enemies.find((x) => x.id === id);
  if (!e) throw new Error(`Journey: unknown enemy ${id}`);
  return e;
}

/** The mod row of enemies.json that applies to `kind` on `floor`. */
export function modRow(data: JourneyData, kind: FightKind, floor: number): EnemyModRow {
  const rows = data.enemies.mods[kind];
  return rows.find((r) => floor <= r.to_floor) ?? rows[rows.length - 1];
}

/** Which of an enemy's deck lists to use on this floor (fight enemies have easy/mid, the rest one full list). */
export function deckKeyFor(data: JourneyData, enemy: EnemyDef, floor: number, kind: FightKind = 'fight'): string {
  // a common enemy who waits as an elite or as the boss of a land never plays the weak lists
  if (kind !== 'fight' && enemy.kind === 'fight' && enemy.decks.full) return enemy.decks.late && floor >= (kind === 'boss' ? 14 : 17) ? 'late' : 'full';
  // from late_from on: the deck with the strongest staples of the format in it
  if (enemy.decks.late && floor >= (data.enemies.late_from?.[enemy.kind] ?? Infinity)) return 'late';
  const keys = Object.keys(enemy.decks).filter((k) => k !== 'late');
  if (keys.length === 1) return keys[0];
  let last = keys[0];
  for (const [key, [lo, hi]] of Object.entries(data.enemies.deck_by_floor)) {
    if (!enemy.decks[key]) continue;
    if (floor >= lo && floor <= hi) return key;
    last = key;
  }
  return last; // above the last range: hardest list
}

const isFight = (kind: string): kind is FightKind => kind === 'fight' || kind === 'elite' || kind === 'boss';

/** Who may wait on a fight node: the special pool on special nodes. */
function poolFor(data: JourneyData, n: MapNode, pools: Pools): string[] {
  return n.special ? (data.enemies.special?.pool ?? []) : pools[n.kind as FightKind];
}
type Pools = Record<FightKind, string[]>;
/** Set for the floors of a land: who may wait there and what everyone carries. */
export interface LandFoes {
  pools: Pools;
  mutations: readonly string[];
}

/** A few fight nodes from enemies.special.from_floor on become special nodes (rolled before assignFoes). */
export function placeSpecials(data: JourneyData, map: MapNode[][], rng: Rng) {
  const spec = data.enemies.special;
  if (!spec || spec.pool.length === 0) return;
  let placed = 0;
  for (const nodes of map) {
    for (const n of nodes) {
      if (placed >= spec.max) return;
      if (n.kind !== 'fight' || n.floor < spec.from_floor) continue;
      if (rng.next() < spec.chance) {
        n.special = true;
        placed++;
      }
    }
  }
}

/** Sigils that fit the deck an enemy plays on `floor` (env.enemyFitIds). */
export function fitFor(data: JourneyData, enemyId: string, floor: number, kind: FightKind = 'fight'): string[] {
  const enemy = enemyDef(data, enemyId);
  return enemyFitIds(data, enemy.decks[deckKeyFor(data, enemy, floor, kind)] ?? []);
}

/** How many sigils of each sort an enemy of `kind` gets beyond the tables, by darkness. */
function darkExtra(data: JourneyData, kind: FightKind) {
  const k = knobsOf(data);
  return { sigils: kind === 'elite' ? k.eliteSigils : kind === 'boss' ? k.bossSigils : 0, tricks: k.allTricks + (kind === 'fight' ? k.fightTricks : 0) };
}

/** Sigils of an enemy of the lands: its own, the power of a boss, random ones, tricks, rage (enemyEnv), and whatever
 * the darkness and the mutations of the run add to everyone. */
export function landEnv(data: JourneyData, enemyId: string, kind: FightKind, depth: number, rng: Rng, final: boolean, mutations: readonly string[]) {
  const extra = darkExtra(data, kind);
  const env = enemyEnv(data, enemyId, kind, depth, rng, enemyExtra(data, kind, depth) + extra.sigils, fitFor(data, enemyId, depth, kind), enemyDef(data, enemyId).rage, extra.tricks);
  const power = kind === 'boss' ? POWER_OF[enemyId] : undefined;
  if (power) env.splice(1, 0, { id: power, tier: Math.min(3, realmTier(depth) + (final ? 1 : 0)) });
  if (knobsOf(data).enemyAtk) env.push({ id: 'B05', tier: 1 });
  const seen = new Set(env.map((e) => e.id));
  for (const id of mutations) if (!seen.has(id) && data.envDefs.has(id)) env.push({ id, tier: data.envDefs.get(id)!.only_tier ?? Math.min(3, realmTier(depth)) });
  return env;
}

/** Buffs of the enemy on node n. A special enemy (elite fight) gets what a normal fight gets, plus its extra_env. */
function foeEnv(data: JourneyData, n: MapNode, enemyId: string, rng: Rng, land?: LandFoes) {
  const at = strengthOf(n);
  const fit = fitFor(data, enemyId, at);
  if (land && !n.special) return landEnv(data, enemyId, n.kind as FightKind, at, rng, !!n.final, land.mutations);
  return n.special
    ? enemyEnv(data, enemyId, 'elite', at, rng, enemyExtra(data, 'fight', at) + (data.enemies.special?.extra_env ?? 0), fit)
    : enemyEnv(data, enemyId, n.kind as FightKind, n.floor, rng, undefined, fit, enemyDef(data, enemyId).rage);
}

/**
 * Rolls who waits on every fight node, with their buffs, so the player can see them on the map.
 * No enemy repeats along a path while the pool has others left.
 */
export function assignFoes(data: JourneyData, map: MapNode[][], rng: Rng, land?: LandFoes, used: readonly string[] = []) {
  const seen = new Map<string, Set<string>>(); // node id -> enemies met on some path up to and including it
  let previous: MapNode[] = [];
  for (const nodes of map) {
    for (const n of nodes) {
      const parents = previous.filter((p) => p.next.includes(n.id));
      const met = new Set(parents.flatMap((p) => [...seen.get(p.id)!]));
      if (isFight(n.kind)) {
        const pool = poolFor(data, n, land?.pools ?? data.enemies.pools);
        let fresh = pool.filter((id) => !met.has(id) && !used.includes(id));
        // the small pools of a land: not the same face on the whole floor either, a relic lets the player leave the paths
        const near = land ? [...previous, ...nodes].flatMap((x) => (x.foe ? [x.foe.enemyId] : [])) : [];
        if (land && fresh.length < 2) fresh = pool.filter((id) => !met.has(id) && !near.includes(id));
        if (!fresh.length) fresh = pool.filter((id) => !met.has(id));
        if (!fresh.length) fresh = pool.filter((id) => !parents.some((p) => p.foe?.enemyId === id));
        const enemyId = rng.pick(fresh.length ? fresh : pool);
        n.foe = { enemyId, env: foeEnv(data, n, enemyId, rng, land) };
        met.add(enemyId);
      }
      seen.set(n.id, met);
    }
    previous = nodes;
  }
}

/**
 * After a fight starts: nodes further up that hold an enemy already met get a new one (and new buffs),
 * as long as the pool has someone else. The map keeps showing what the player will really face.
 */
export function refreshFoes(data: JourneyData, map: MapNode[][], fromFloor: number, used: string[], rng: Rng, land?: LandFoes) {
  for (const n of map.slice(fromFloor).flat()) {
    if (!n.foe || n.nemesis || !isFight(n.kind) || !used.includes(n.foe.enemyId)) continue;
    const fresh = poolFor(data, n, land?.pools ?? data.enemies.pools).filter((id) => !used.includes(id));
    if (!fresh.length) continue;
    const enemyId = rng.pick(fresh);
    n.foe = { enemyId, env: foeEnv(data, n, enemyId, rng, land) };
  }
}

/** The enemy of a fight: `foe` as rolled on the map, or a fresh one (extraEnv random buffs, default by kind). */
export function planEnemy(
  data: JourneyData,
  kind: FightKind,
  floor: number,
  used: string[],
  rng: Rng,
  foe?: MapNode['foe'],
  extraEnv?: number,
  special = false,
  /** lands: strength of the floor, who may be met, the boss that ends the chapter */
  land?: { depth: number; pools: Pools; mutations: readonly string[]; final?: boolean },
): EnemyPlan {
  const realFloor = floor;
  floor = land?.depth ?? floor;
  const pool = land?.pools[kind] ?? data.enemies.pools[kind];
  const fresh = pool.filter((id) => !used.includes(id));
  const enemy = enemyDef(data, foe?.enemyId ?? rng.pick(fresh.length ? fresh : pool));
  const env =
    foe?.env ??
    (land
      ? landEnv(data, enemy.id, kind, floor, rng, false, land.mutations)
      : enemyEnv(data, enemy.id, kind, floor, rng, extraEnv, fitFor(data, enemy.id, floor), enemy.rage));
  const main: RunCard[] = enemy.decks[deckKeyFor(data, enemy, floor, kind)].map((base) => ({ base, mods: [] }));
  const extra: RunCard[] = enemy.extra.map((base) => ({ base, mods: [] }));

  // Mods scale with kind and floor (enemies.json mods): early fights have none; later ones, elites and bosses more of them, of higher tiers.
  const spec = modRow(data, kind, floor);
  const count = rng.int(spec.count[0], spec.count[1]) + (spec.count[1] > 0 ? knobsOf(data).enemyMods : 0);
  const tiers = spec.tiers;
  if (count > 0 && tiers.length) {
    const ids = [...new Set(main.map((c) => c.base))].filter((id) => canGetAnyMod(data, id));
    const order = rng.shuffle(ids);
    const ace = order.indexOf(enemy.ace_card);
    if (ace > 0) order.unshift(...order.splice(ace, 1));
    const moddedIds: number[] = [];
    for (const id of order) {
      if (moddedIds.length >= count) break;
      const mod = rollNewMod(data, { base: id, mods: [] }, rng.pick(tiers), rng, undefined, true);
      if (!mod) continue;
      for (const c of main) if (c.base === id) c.mods.push({ ...mod });
      moddedIds.push(id);
    }
    // The ace card and more modded cards (spec.second; bosses 3 by default) carry a second mod, then a third (spec.third).
    for (const extraMods of [spec.second ?? (kind === 'boss' ? 3 : 0), spec.third ?? 0]) {
      for (const id of moddedIds.slice(0, extraMods)) {
        const sample = main.find((c) => c.base === id);
        if (!sample) continue;
        const mod2 = rollNewMod(data, sample, rng.pick(tiers), rng, undefined, true);
        if (!mod2) continue;
        for (const c of main) if (c.base === id) c.mods.push({ ...mod2 });
      }
    }
  }
  // Easy fights (floors 1-2): a few random copies carry one debuff each.
  const deb = data.enemies.debuffs?.[kind];
  if (deb && floor >= deb.floors[0] && floor <= deb.floors[1]) {
    const want = rng.int(deb.count[0], deb.count[1]);
    let done = 0;
    for (const i of rng.shuffle(main.map((_, j) => j))) {
      if (done >= want) break;
      const debuff = rollDebuff(data, main[i], rng);
      if (!debuff) continue;
      main[i].mods.push(debuff);
      done++;
    }
  }
  const k = knobsOf(data);
  const more = kind !== 'boss' ? 0 : land?.final ? k.finalLp : k.bossLp;
  const lp = Math.round(buffedLp(data, kind, floor, env) * (enemy.lp_factor ?? 1) * (1 + more / 100));
  return {
    enemyId: enemy.id,
    kind,
    floor: realFloor,
    lp,
    main,
    extra,
    env,
    ...(special ? { special: true } : {}),
    ...(land ? { depth: floor } : {}),
    ...(land?.final ? { final: true } : {}),
  };
}
