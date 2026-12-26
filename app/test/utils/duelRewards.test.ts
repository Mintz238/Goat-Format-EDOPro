import { test } from 'node:test';
import assert from 'node:assert/strict';
import { settledResult } from '../../src/utils/duelRewards.ts';
import type { DuelResult } from '../../src/types.ts';

const left = (winner: DuelResult['winner'], player_wins: number, bot_wins: number, reason = 'window_closed') =>
  ({ winner, reason, player_wins, bot_wins, player_lp: 8000, bot_lp: 0, turns: 5, damage_dealt: 8000, damage_taken: 0, max_single_hit: 3000, replay_file: '' }) as DuelResult;

test('a best of three left after one won game is no won match', () => {
  assert.equal(settledResult(left('player', 1, 0), true).winner, 'surrender');
  // won twice and closed before the last page, or a single duel closed on its result: won
  assert.equal(settledResult(left('player', 2, 1), true).winner, 'player');
  assert.equal(settledResult(left('player', 1, 0), false).winner, 'player');
  assert.equal(settledResult(left('player', 1, 1, 'completed'), true).winner, 'player');
  assert.equal(settledResult(left('bot', 0, 1), true).winner, 'bot');
});
