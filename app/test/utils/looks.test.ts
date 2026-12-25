import { test } from 'node:test';
import assert from 'node:assert/strict';
import { foldAt, foldLooks } from '../../src/ui/looks.ts';

test('up to three modifiers: one gem each, the best first, curses last', () => {
  assert.deepEqual(foldLooks([]), { show: [], more: 0, bad: false });
  assert.deepEqual(foldLooks(['XB', 'C', 'S']), { show: ['S', 'C', 'XB'], more: 0, bad: false });
});

test('more than three: the best, the worst curse or else the second best, and the number of the others', () => {
  assert.deepEqual(foldLooks(['C', 'B', 'A', 'S']), { show: ['S', 'A'], more: 2, bad: false });
  assert.deepEqual(foldLooks(['C', 'XC', 'B', 'A', 'S']), { show: ['S', 'XC'], more: 3, bad: false });
  assert.deepEqual(foldLooks(['XC', 'XB', 'C', 'B', 'S']), { show: ['S', 'XB'], more: 3, bad: true });
  assert.deepEqual(foldLooks(['XC', 'XB', 'XC', 'XC']), { show: ['XB', 'XC'], more: 2, bad: true });
});

test('the names under a small card: at most what fits, the best and the worst first, the rest a number', () => {
  assert.deepEqual(foldAt([]), { show: [], more: 0, bad: false });
  assert.deepEqual(foldAt(['C', 'S', 'XB', 'A']), { show: [1, 2], more: 2, bad: false });
  assert.deepEqual(foldAt(['C', 'S', 'XB', 'A'], 1), { show: [1], more: 3, bad: true });
  assert.deepEqual(foldAt(['B', 'A'], 1), { show: [1], more: 1, bad: false });
  assert.deepEqual(foldAt(['XB'], 1), { show: [0], more: 0, bad: false });
  for (let n = 1; n < 20; n++) for (const room of [1, 3]) {
    const { show, more } = foldAt(Array.from({ length: n }, (_, i) => (['C', 'XA', 'S', 'B'] as const)[i % 4]), room);
    assert.equal(show.length + more, n);
    assert.ok(show.length + (more ? 1 : 0) <= Math.max(room, 2) && new Set(show).size === show.length);
  }
});
