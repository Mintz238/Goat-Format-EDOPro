import { test } from 'node:test';
import assert from 'node:assert/strict';
import { foldLooks } from '../../src/ui/looks.ts';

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
