// Enemies: who you fight on a node, their LP and deck (Elite/Boss get modded cards).

import type { EnemyDef, EnemyPlan, FightKind, JourneyData, RunCard } from './types.ts';
import type { Rng } from './rng.ts';
import { canGetAnyMod, rollDebuff, rollNewMod } from './cards.ts';

/** 2000 + 1000 × (floor − 1), ×1.5 Elite, ×2 Boss, capped at 32000. */
export function enemyLp(data: JourneyData, kind: FightKind, floor: number): number {
  const e = data.economy.enemy_lp;
  const mult = kind === 'elite' ? e.elite_mult : kind === 'boss' ? e.boss_mult : 1;
  return Math.min(e.max, Math.round((e.base + e.per_floor * (floor - 1)) * mult));
}

export function enemyDef(data: JourneyData, id: string): EnemyDef {
  const e = data.enemies.enemies.find((x) => x.id === id);
  if (!e) throw new Error(`Journey: unknown enemy ${id}`);
  return e;
}

/** Which of an enemy's deck lists to use on this floor (fight enemies have easy/mid, the rest one full list). */
export function deckKeyFor(data: JourneyData, enemy: EnemyDef, floor: number): string {
  const keys = Object.keys(enemy.decks);
  if (keys.length === 1) return keys[0];
  let last = keys[0];
  for (const [key, [lo, hi]] of Object.entries(data.enemies.deck_by_floor)) {
    if (!enemy.decks[key]) continue;
    if (floor >= lo && floor <= hi) return key;
    last = key;
  }
  return last; // above the last range: hardest list
}

export function planEnemy(data: JourneyData, kind: FightKind, floor: number, used: string[], rng: Rng): EnemyPlan {
  const pool = data.enemies.pools[kind];
  const fresh = pool.filter((id) => !used.includes(id));
  const enemy = enemyDef(data, rng.pick(fresh.length ? fresh : pool));
  const main: RunCard[] = enemy.decks[deckKeyFor(data, enemy, floor)].map((base) => ({ base, mods: [] }));
  const extra: RunCard[] = enemy.extra.map((base) => ({ base, mods: [] }));

  // Elite/Boss: `count` different cards get one mod each (every copy of that card). The ace goes first.
  const spec = data.enemies.mods[kind];
  const count = spec.tiers.length ? rng.int(spec.count[0], spec.count[1]) : 0;
  if (count > 0) {
    const ids = [...new Set(main.map((c) => c.base))].filter((id) => canGetAnyMod(data, id));
    const order = rng.shuffle(ids);
    const ace = order.indexOf(enemy.ace_card);
    if (ace > 0) order.unshift(...order.splice(ace, 1));
    let done = 0;
    for (const id of order) {
      if (done >= count) break;
      const mod = rollNewMod(data, { base: id, mods: [] }, rng.pick(spec.tiers), rng);
      if (!mod) continue;
      for (const c of main) if (c.base === id) c.mods.push({ ...mod });
      done++;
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
  return { enemyId: enemy.id, kind, floor, lp: enemyLp(data, kind, floor), main, extra };
}
