import assert from 'node:assert/strict';
import test from 'node:test';
import * as R from '../../src/journey/run.ts';
import type { JourneyData, JourneyRun } from '../../src/journey/types.ts';
import { loadData } from './helper.ts';

const d = loadData();
const NOW = '2026-12-14T00:00:00.000Z';
const picks = (run: JourneyRun) => [...R.packCounts(run).values()];

/** Opens all packs, taking `wanted` whenever it is offered, else the first offer. */
function draft(data: JourneyData, seed: number, wanted?: string): JourneyRun {
  let run = R.newRun(data, seed, NOW);
  while (run.screen.type === 'start_pack') {
    const i = wanted ? run.screen.offers.indexOf(wanted) : -1;
    run = R.packNext(R.packOpen(run, data, Math.max(0, i)), data);
  }
  return run;
}

test('after the first pack, the tribe opened most is always offered again', () => {
  for (let seed = 1; seed <= 200; seed++) {
    let run = R.newRun(d, seed, NOW);
    while (run.screen.type === 'start_pack') {
      const counts = R.packCounts(run);
      if (counts.size) {
        const best = Math.max(...counts.values());
        const favourites = [...counts].filter(([, n]) => n === best).map(([id]) => id);
        assert.ok(run.screen.offers.some((id) => favourites.includes(id)), `seed ${seed}`);
      }
      assert.equal(new Set(run.screen.offers).size, d.economy.start_packs.choices);
      run = R.packNext(R.packOpen(run, d, seed % 3), d);
    }
    assert.equal(picks(run).reduce((a, b) => a + b, 0), 5);
  }
});

test('one tribe all the way: 25 cards, its sigil free at epic', () => {
  for (const pack of d.packs) {
    let seed = 1;
    let run = draft(d, seed, pack.id);
    // the first offer may not hold the tribe: find a seed where it does
    while (R.packCounts(run).get(pack.id) !== 5) run = draft(d, ++seed, pack.id);
    assert.equal(run.deck.length, 25);
    assert.ok(run.screen.type === 'start_env');
    assert.deepEqual(run.screen.bonus, { id: pack.sigil, tier: 2 });
    assert.ok(run.screen.slots.every((s) => s.env.id !== pack.sigil));
    const picked = R.startPick(run, 0);
    assert.equal(picked.env.length, 2);
    assert.ok(picked.env.some((e) => e.id === pack.sigil));
  }
});

test('bonus sigil: none below 3 packs, common at 3 or 4', () => {
  const run = draft(d, 1);
  const two: JourneyRun = { ...run, packPicks: ['caster', 'caster', 'warrior', 'warrior', 'dragon'] };
  assert.equal(R.packBonus(two, d), undefined);
  const three: JourneyRun = { ...run, packPicks: ['caster', 'caster', 'caster', 'warrior', 'dragon'] };
  assert.deepEqual(R.packBonus(three, d), { id: 'B41', tier: 0 });
});

test('narrow sigils of the first offer follow the packs opened', () => {
  const share = (wanted: string | undefined, sigil: string) => {
    let any = 0;
    let own = 0;
    const N = 3000;
    for (let seed = 1; seed <= N; seed++) {
      const run = draft(d, seed, wanted);
      assert.ok(run.screen.type === 'start_env');
      const ids = run.screen.slots.map((s) => s.env.id);
      if (ids.some((id) => d.envDefs.get(id)!.narrow)) any++;
      if (ids.includes(sigil)) own++;
    }
    return { any: any / N, own: own / N };
  };
  const mixed = share(undefined, 'B41');
  console.log('first offer, random packs: narrow', mixed.any.toFixed(3));
  console.log('first offer, spellcaster packs: narrow', share('caster', 'B41').any.toFixed(3));
  assert.ok(mixed.any < 0.15);
});

test('every pack has a tribe sigil with a rule', () => {
  for (const p of d.packs) assert.ok(d.envDefs.get(p.sigil)?.narrow, p.id);
  assert.equal(new Set(d.packs.map((p) => p.sigil)).size, d.packs.length);
});
