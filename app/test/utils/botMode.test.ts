import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { botDifficulty, botLabel, botModeOf, journeyDifficulty } from '../../src/utils/botMode.ts';
import { LEVELS } from '../../src/draft/cup.ts';

const root = new URL('../../../', import.meta.url);
const read = (p: string) => fs.readFileSync(new URL(p, root), 'utf8');

test('the lobby and WindBot draw the same borders between the three modes', () => {
  const kit = read('engine/windbot/Game/AI/Decks/BotKit.cs');
  const m = /BotDifficulty <= (\d+) \? BotMode\.Easy : Program\.BotDifficulty <= (\d+) \? BotMode\.Normal/.exec(kit);
  assert.ok(m);
  assert.deepEqual([Number(m[1]), Number(m[2])], [3, 7]);
  assert.deepEqual([1, 3, 4, 7, 8, 10].map(botModeOf), ['easy', 'easy', 'normal', 'normal', 'hard', 'hard']);
});

test('everything gets harder step by step, from Easy to Hard', () => {
  const rising = (list: number[]) => {
    assert.deepEqual(list, [...list].sort((a, b) => a - b));
    assert.equal(botModeOf(list[0]) !== 'hard', true);
    assert.equal(botModeOf(list[list.length - 1]), 'hard');
  };
  const tiers = [...read('app/src/utils/rankSystem.ts').matchAll(/^ {4}difficulty: (\d+),/gm)].map((m) => Number(m[1]));
  assert.equal(tiers.length, 5);
  rising(tiers);
  rising(LEVELS.map((l) => l.difficulty));
  for (const kind of ['fight', 'elite', 'boss']) rising([1, 8, 9, 16, 17, 40].map((d) => journeyDifficulty(kind, d)));
  assert.deepEqual(LEVELS.map((l) => botModeOf(l.difficulty)), ['easy', 'normal', 'hard']);
});

test('the setting of the player beats the difficulty of the duel', () => {
  assert.equal(botDifficulty(undefined, 6), 6);
  assert.equal(botDifficulty('auto', 6), 6);
  for (const mode of ['easy', 'normal', 'hard'] as const) for (const own of [1, 5, 10]) assert.equal(botModeOf(botDifficulty(mode, own)), mode);
  assert.equal(botLabel('hard', 2, 'vi'), 'Bot Khó');
  assert.equal(botLabel(undefined, 2, 'en'), 'Easy bot');
});

test('every opponent has a bot of its own, and WindBot has that bot', () => {
  const dir = new URL('engine/windbot/Game/AI/Decks/', root);
  const code = fs.readdirSync(dir).map((f) => fs.readFileSync(new URL(f, dir), 'utf8')).join('\n');
  const known = new Set([...code.matchAll(/\[Deck\("(\w+)"/g)].map((m) => m[1]));
  const specs = JSON.parse(read('data/bot_deck_specs.json')) as { id: string; bot_ai: string }[];
  const phantoms = JSON.parse(read('data/phantom_decks.json')) as { id: string; bot_ai: string }[];
  const enemies = (JSON.parse(read('data/journey/enemies.json')) as { enemies: { id: string; bot_ai: string }[] }).enemies;
  const own = new Map<string, string>();
  for (const e of [...specs, ...phantoms, ...enemies]) {
    assert.ok(known.has(e.bot_ai), `${e.id}: no bot ${e.bot_ai}`);
    assert.ok(!own.has(e.bot_ai) || own.get(e.bot_ai) === e.id, `${e.bot_ai} plays for ${own.get(e.bot_ai)} and ${e.id}`);
    own.set(e.bot_ai, e.id);
  }
  assert.equal(own.size, known.size);
});
