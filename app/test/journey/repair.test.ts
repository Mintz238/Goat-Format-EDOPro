// Saved runs that name things this version does not have: they are repaired and go on, whatever screen they stand on.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadData } from './helper.ts';
import { asHall, check, setup, walk } from './walkall.ts';
import * as R from '../../src/journey/run.ts';
import { GUESTS } from '../../src/journey/camp.ts';
import { PARCELS } from '../../src/journey/parcels.ts';
import { PUZZLES } from '../../src/journey/puzzles.ts';
import { RELICS } from '../../src/journey/relics.ts';
import { makeRng, type Rng } from '../../src/journey/rng.ts';
import { SCENES } from '../../src/journey/story.ts';
import { runData } from '../../src/journey/tune.ts';
import type { JourneyRun } from '../../src/journey/types.ts';

const plain = loadData();
const names = new Set<string>([
  ...plain.mods.keys(), ...plain.envDefs.keys(), ...plain.enemies.enemies.map((e) => e.id), ...plain.events.map((e) => e.id), ...plain.packs.map((p) => p.id),
  ...RELICS.map((r) => r.id), ...Object.keys(GUESTS), ...PARCELS.map((p) => p.id), ...PUZZLES.map((p) => p.id), ...SCENES.map((s) => s.id),
]);
/** words of the state itself, and the road: a run on an unknown road is dropped (loadRun) */
const FIXED = new Set(['type', 'kind', 'source', 'action', 'k', 'e', 'chapter', 'region', 'by', 'at', 'how', 'startedAt', 'key', 'coin', 'chance', 'nodeId']);

/** The same run in a version without some of the ids it knows (each of them with this chance). */
function spoil(run: JourneyRun, rng: Rng, chance: number): JourneyRun {
  const gone = new Map<string | number, boolean>();
  const lost = (id: string | number) => gone.get(id) ?? (gone.set(id, rng.next() < chance), gone.get(id)!);
  const walk = (v: unknown): unknown => {
    if (Array.isArray(v)) return v.map(walk);
    if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, FIXED.has(k) || (k === 'offers' && (v as { type?: string }).type === 'crossroads') ? x : walk(x)]));
    if (typeof v === 'string' && names.has(v) && lost(v)) return `gone_${v}`;
    return typeof v === 'number' && v > 10_000 && plain.cards.has(v) && lost(v) ? 7 : v;
  };
  return walk(run) as JourneyRun;
}

test('a run with unknown cards, modifiers, sigils, relics, enemies, events ... goes on from every screen', () => {
  const seen = new Map<string, number>();
  let hall = null;
  let tried = 0;
  for (let k = 0; k < Number(process.env.WALK_RUNS ?? 5); k++) {
    const first = setup(plain, k + 1, hall);
    const w = walk(plain, first, k, { steps: 200, lose: 0.1, every: 0, greed: 0.9 }, (_, __, run) => {
      const n = seen.get(run.screen.type) ?? 0;
      const rng = makeRng(k * 1000 + n);
      if (run.screen.type === 'over' || (n >= 5 && rng.next() > 0.03)) return;
      seen.set(run.screen.type, n + 1);
      for (const chance of [0.03, 0.4, 1]) {
        const bad = spoil(run, rng, chance);
        const where = `seed ${k}, ${run.screen.type}, chance ${chance}`;
        try {
          const loaded = R.loadRun(bad);
          assert.ok(loaded);
          const fixed = R.sanitizeRun(loaded, plain);
          assert.equal(R.sanitizeRun(fixed, plain), fixed, 'repaired twice');
          check(fixed, runData(plain, fixed));
          walk(plain, JSON.parse(JSON.stringify(fixed)), k, { steps: 6, lose: 0, every: 0, greed: 0.8 });
          tried++;
        } catch (e) {
          (e as Error).message = `${where}: ${(e as Error).message}`;
          throw e;
        }
      }
    });
    if (w.run.deck.length >= 25) hall = asHall(plain, w.run);
  }
  if (process.env.WALK_SHOW) console.log(tried, [...seen]);
  assert.ok(seen.size >= 16, [...seen.keys()].join());
});

test('a run on a road this version does not know is dropped', () => {
  const run = setup(plain, 4, null, 'kingdom');
  assert.equal(R.loadRun(run), run);
  assert.equal(R.loadRun({ ...run, rules: { ...run.rules!, chapter: 'moon' } }), null);
  assert.equal(R.loadRun({ ...run, stages: [{ region: 'moon', from: 1, to: 6, boss: 'haga', law: { id: 'L01', tier: 0 } }] }), null);
  assert.equal(R.loadRun(null), null);
});
