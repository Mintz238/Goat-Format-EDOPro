import { test } from 'node:test';
import assert from 'node:assert/strict';
import { shownSlots } from '../../src/utils/profileSlots.ts';
import type { ProfileData } from '../../src/types.ts';

const who = (...slots: number[]) => [1, 2, 3, 4, 5, 6].map((s) => (slots.includes(s) ? ({ slot: s } as ProfileData) : null));

test('the login page: three slots, and one more for every profile that came with a merged branch', () => {
  assert.deepEqual(shownSlots([]), [1, 2, 3]);
  assert.deepEqual(shownSlots([null, null, null]), [1, 2, 3], 'a host that knows three slots only');
  assert.deepEqual(shownSlots(who(1, 2)), [1, 2, 3]);
  assert.deepEqual(shownSlots(who(1, 5)), [1, 2, 3, 5]);
  assert.deepEqual(shownSlots(who(1, 2, 3, 4, 5, 6)), [1, 2, 3, 4, 5, 6]);
});
