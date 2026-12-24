import test from 'node:test';
import assert from 'node:assert/strict';
import { loadData } from './helper.ts';
import { CONTRACTS, contractDef, rollContracts } from '../../src/journey/contracts.ts';
import { landEnv } from '../../src/journey/enemies.ts';
import { signatureOf, twinIds } from '../../src/journey/env.ts';
import { makeRng } from '../../src/journey/rng.ts';

const d = loadData();

test('no two sigils of the player do the same under two names', () => {
  const pool = d.env.defs.filter((x) => x.kind === 'pool' && !x.retired);
  for (const x of pool) assert.deepEqual(twinIds(d, x.id).filter((id) => pool.some((p) => p.id === id)), [x.id], x.name_en);
});

test('a contract never adds a sigil one side already has', () => {
  const horde = CONTRACTS.find((c) => c.id === 'horde')!;
  const has = { mine: [{ id: 'H02', tier: 0 }], theirs: [{ id: horde.theirs![1].id, tier: 1 }] };
  const met = new Set<string>();
  for (let i = 0; i < 300; i++) for (const c of rollContracts(d, 8, 'fight', makeRng(i), true, false, has)) met.add(c.id);
  assert.ok(!met.has('horde') && !met.has('weights'));
  assert.ok(met.has('blood') && met.has('headstart'), 'the others still come');
  for (const id of met) assert.ok(contractDef(id));
});

test('an enemy never has a sigil of the pool that does the same as its own', () => {
  const twin = d.enemies.enemies.find((e) => twinIds(d, signatureOf(d, e.id).id).length > 1);
  assert.ok(twin, 'one of them has such a sigil');
  const own = twinIds(d, signatureOf(d, twin!.id).id);
  for (let i = 0; i < 400; i++) {
    const env = landEnv(d, twin!.id, i % 2 ? 'fight' : 'elite', 4 + (i % 20), makeRng(i), false, own);
    assert.equal(env.filter((e) => own.includes(e.id)).length, 1);
  }
});
