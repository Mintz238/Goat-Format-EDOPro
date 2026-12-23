import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cueFor } from '../../src/music/cue.ts';
import { THEMES } from '../../src/music/themes.ts';
import { REGIONS } from '../../src/journey/world.ts';

const node = (id: string, extra = {}) => ({ id, floor: 1, index: 0, kind: 'fight', next: [], ...extra });
const run = (screen: object, region?: string, extra = {}) =>
  ({ screen, map: [[node('1-0'), node('1-1', { kind: 'boss' }), node('1-2', { nemesis: true })]], ...(region ? { rules: { chapter: 'kingdom' }, stages: [{ region }] } : {}), ...extra }) as any;

test('every place has a tune that exists', () => {
  const ids = new Set(THEMES.map((t) => t.id));
  for (const s of ['home', 'campaign', 'free', 'draft', 'odd', 'journey', 'shop', 'decks', 'settings', 'profile']) assert.ok(ids.has(cueFor(s as any, null).id), s);
  for (const r of REGIONS) assert.deepEqual(cueFor('journey', run({ type: 'map' }, r.id)), { id: r.id, mood: 'calm' });
  assert.equal(cueFor('journey', run({ type: 'map' })).id, 'road');
  assert.equal(cueFor('journey', run({ type: 'crossroads', offers: [] }, 'sea')).id, 'journey');
});

test('the mood follows the run', () => {
  const mood = (s: object) => cueFor('journey', run(s, 'sea')).mood;
  assert.equal(mood({ type: 'duel', nodeId: '1-0' }), 'fight');
  assert.equal(mood({ type: 'duel', nodeId: '1-1' }), 'boss');
  assert.equal(mood({ type: 'second_chance', nodeId: '1-2' }), 'boss');
  assert.equal(mood({ type: 'camp', nodeId: '1-0' }), 'camp');
  assert.equal(mood({ type: 'shop', nodeId: '1-0' }), 'calm');
});
