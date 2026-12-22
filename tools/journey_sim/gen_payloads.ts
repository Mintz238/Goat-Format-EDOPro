// Writes random Journey duel payloads (real decks with mods, enemies with debuffs, sigils on both sides) as JSON,
// for fuzz.py:  node tools/journey_sim/gen_payloads.ts <count> > payloads.json
import { loadData } from '../../app/test/journey/helper.ts';
import * as R from '../../app/src/journey/run.ts';
import { makeRng } from '../../app/src/journey/rng.ts';
import { modOffers } from '../../app/src/journey/cards.ts';
import { planEnemy } from '../../app/src/journey/enemies.ts';
import { poolIds, harmIds, enemyOnlyIds, envDef } from '../../app/src/journey/env.ts';

const d = loadData();
const count = Number(process.argv[2] ?? 20);
// "runtime": the player always has the sigils that hand out mods during the duel (Legacy, Blessing S)
const runtime = process.argv[3] === 'runtime';
const out = [];
for (let n = 0; n < count; n++) {
  const rng = makeRng(1000 + n);
  let run = R.newRun(d, 5000 + n);
  while (run.screen.type === 'start_pack') run = R.packNext(R.packOpen(run, d, rng.int(0, run.screen.offers.length - 1)), d);
  while (run.screen.type === 'start_gift') run = R.giftPick(run, d, rng.int(0, run.screen.combos[run.screen.index].options.length - 1));
  run = { ...run, screen: { type: 'map' } };
  // 14 modded cards of every tier, then 6 sigils of each kind
  for (let i = 0; i < 14; i++) {
    const [o] = modOffers(d, run.deck, 1, { C: 25, B: 30, A: 30, S: 15 }, rng);
    if (o) run.deck[o.index] = o.result;
  }
  const pool = rng.shuffle(poolIds(d)).slice(0, 6).map((id) => ({ id, tier: rng.int(0, 3) }));
  const harm = rng.shuffle(harmIds(d)).slice(0, 2).map((id) => ({ id, tier: rng.int(0, 3) }));
  run.env = runtime ? [{ id: 'B50', tier: 3 }, { id: 'B51', tier: 3 }, ...pool.filter((e) => e.id !== 'B50' && e.id !== 'B51')] : [...pool, ...harm];
  const kind = (['fight', 'elite', 'boss'] as const)[n % 3];
  const floor = 1 + (n * 7) % 24;
  const enemy = planEnemy(d, kind, floor, [], rng);
  const only = rng.shuffle(enemyOnlyIds(d)).slice(0, 3).map((id) => ({ id, tier: rng.int(0, envDef(d, id).values.length - 1) }));
  enemy.env = [...enemy.env, ...only, ...rng.shuffle(poolIds(d)).slice(0, 4).map((id) => ({ id, tier: rng.int(0, 3) }))];
  run.screen = { type: 'duel', nodeId: '1-0', enemy };
  const p = R.buildDuelPayload(run, d, { slot: 0, language: 'en', playerName: 'P' });
  out.push({
    seed: n,
    variants: p.variants.map((v) => ({ code: v.code, base: v.base, mods: v.mods })),
    deck0: [...p.mainIds, ...p.extraIds],
    deck1: [...p.botDeckIds.main, ...p.botDeckIds.extra],
    rules0: [...p.playerRules, ...p.systemRules].map((r) => [r.env, r.value, r.data ?? null, r.n ?? 0]),
    rules1: p.botRules.map((r) => [r.env, r.value, r.data ?? null, r.n ?? 0]),
    enemy: enemy.enemyId,
  });
}
console.log(JSON.stringify(out));
