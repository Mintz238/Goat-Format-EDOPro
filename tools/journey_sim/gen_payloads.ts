// Writes random Journey duel payloads (real decks with mods, enemies with debuffs, sigils on both sides) as JSON,
// for fuzz.py:  node tools/journey_sim/gen_payloads.ts <count> > payloads.json
import { loadData } from '../../app/test/journey/helper.ts';
import * as R from '../../app/src/journey/run.ts';
import { makeRng } from '../../app/src/journey/rng.ts';
import { modOffers } from '../../app/src/journey/cards.ts';
import { planEnemy } from '../../app/src/journey/enemies.ts';
import { poolIds, harmIds } from '../../app/src/journey/env.ts';

const d = loadData();
const count = Number(process.argv[2] ?? 20);
const out = [];
for (let n = 0; n < count; n++) {
  const rng = makeRng(1000 + n);
  let run = { ...R.newRun(d, 5000 + n), screen: { type: 'map' } } as ReturnType<typeof R.newRun>;
  // 14 modded cards of every tier, then 6 sigils of each kind
  for (let i = 0; i < 14; i++) {
    const [o] = modOffers(d, run.deck, 1, { C: 25, B: 30, A: 30, S: 15 }, rng);
    if (o) run.deck[o.index] = o.result;
  }
  const pool = rng.shuffle(poolIds(d)).slice(0, 6).map((id) => ({ id, tier: rng.int(0, 3) }));
  const harm = rng.shuffle(harmIds(d)).slice(0, 2).map((id) => ({ id, tier: rng.int(0, 3) }));
  run.env = [...pool, ...harm];
  const kind = (['fight', 'elite', 'boss'] as const)[n % 3];
  const floor = 1 + (n * 7) % 24;
  const enemy = planEnemy(d, kind, floor, [], rng);
  enemy.env = [...enemy.env, ...rng.shuffle(poolIds(d)).slice(0, 4).map((id) => ({ id, tier: rng.int(0, 3) }))];
  run.screen = { type: 'duel', nodeId: '1-0', enemy };
  const p = R.buildDuelPayload(run, d, { slot: 0, language: 'en', playerName: 'P' });
  out.push({
    seed: n,
    variants: p.variants.map((v) => ({ code: v.code, base: v.base, mods: v.mods })),
    deck0: [...p.mainIds, ...p.extraIds],
    deck1: [...p.botDeckIds.main, ...p.botDeckIds.extra],
    rules0: p.playerRules.map((r) => [r.env, r.value]),
    rules1: p.botRules.map((r) => [r.env, r.value]),
    enemy: enemy.enemyId,
  });
}
console.log(JSON.stringify(out));
