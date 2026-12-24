import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { CardEntry, CharacterDef } from '../../src/types.ts';
import { previewDuelRewardCards } from '../../src/utils/gacha.ts';

const card = (id: number): CardEntry => ({ id, name_en: `Card ${id}`, rarity: 'C', packs: ['LOB'], alt_ids: [] }) as unknown as CardEntry;
const cards = [1, 2, 3, 4, 5, 6].map(card);
const idx = { byId: new Map(cards.map((c) => [c.id, c])), byAnyId: new Map(cards.map((c) => [c.id, c])) } as never;
const foe = (pool: number[]) => ({ id: 'x', reward_pool_strict: pool, reward_pool_traditional: pool }) as unknown as CharacterDef;

test('a prize never holds the same card twice while there are others', () => {
  for (let i = 0; i < 200; i++) {
    const prize = previewDuelRewardCards(foe([1, 2, 3, 4, 5]), 'campaign', false, true, new Set(['LOB']), cards, idx, {});
    assert.deepEqual(prize.map((p) => p.baseId).sort(), [1, 2, 3, 4, 5]);
  }
});

test('a small pool still gives five cards, at most three of a kind', () => {
  const prize = previewDuelRewardCards(foe([1, 2]), 'campaign', false, true, new Set(['LOB']), cards, idx, {});
  assert.equal(prize.length, 5);
  assert.ok([1, 2].every((id) => prize.filter((p) => p.baseId === id).length <= 3));
});
