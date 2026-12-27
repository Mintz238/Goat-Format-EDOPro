import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { HAND_GROUPS, HANDBOOK, handEntry, handFor } from '../../src/journey/handbook.ts';
import { CHAPTERS, MAX_DARKNESS } from '../../src/journey/world.ts';
import { WONDERS } from '../../src/journey/wonders.ts';
import type { JourneyRun, RunScreen } from '../../src/journey/types.ts';

test('every entry has a group, both languages, and fits its page', () => {
  assert.equal(new Set(HANDBOOK.map((e) => e.id)).size, HANDBOOK.length);
  for (const e of HANDBOOK) {
    assert.ok(HAND_GROUPS.some((g) => g.id === e.group), e.id);
    for (const lang of ['vi', 'en'] as const) {
      assert.ok(e.name[lang] && e.text[lang] && e.aside[lang], e.id);
      assert.ok(e.text[lang].length <= 180, `${e.id} ${lang}: ${e.text[lang].length}`);
      assert.ok(e.aside[lang].length <= 95, `${e.id} ${lang} aside: ${e.aside[lang].length}`);
    }
  }
});

test('its numbers are those of the game', () => {
  const eco = JSON.parse(readFileSync(new URL('../../../data/journey/economy.json', import.meta.url), 'utf8')).start_packs;
  const says = (id: string, ...n: (number | string)[]) => n.forEach((x) => assert.ok(handEntry(id)!.text.vi.includes(String(x)), `${id}: ${x}`));
  says('combo', ...eco.combo.steps.map((s: { at: number }) => s.at), ...eco.traits.steps.map((s: { at: number }) => s.at));
  says('dark', MAX_DARKNESS);
  const floors = new Set(CHAPTERS.filter((c) => !c.arena).flatMap((c) => c.stages.map((s) => s.floors)));
  assert.deepEqual([...floors].sort(), [6, 8]);
  says('land', 6, 8);
  assert.equal(Object.keys(WONDERS).length, 16);
  assert.ok(handEntry('wonder')!.aside.vi.includes('Mười sáu'));
});

test('every screen of a run has its entry', () => {
  const kinds = ['map', 'friend_pick', 'start_pack', 'start_gift', 'start_env', 'env_pick', 'trial', 'trial_reward', 'core_reward', 'ransom', 'altar', 'rest', 'revenge', 'camp', 'parcel', 'wonder', 'hatch', 'crossroads', 'relic_pick', 'story', 'game', 'second_chance', 'blessing', 'fusion_shop', 'shop', 'event', 'over'];
  for (const type of kinds) for (const rules of [undefined, { chapter: 'kingdom' }]) assert.ok(handEntry(handFor({ rules, screen: { type } as unknown as RunScreen } as unknown as JourneyRun)), type);
  const duel = (enemy: object, more = {}) => handFor({ rules: {}, screen: { type: 'duel', enemy, ...more } } as unknown as JourneyRun);
  assert.equal(duel({ kind: 'boss' }), 'power');
  assert.equal(duel({ kind: 'fight' }), 'law');
  assert.equal(duel({ kind: 'fight' }, { contracts: [{}] }), 'pact');
  assert.equal(duel({ kind: 'fight', nemesis: true }), 'nemesis');
});
