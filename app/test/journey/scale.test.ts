// Endless chapters: the fixed numbers of modifiers follow the enemies too, and no purse or blow grows by powers of itself.
import test from 'node:test';
import assert from 'node:assert/strict';
import { loadData } from './helper.ts';
import { rules } from './walker.ts';
import { cardView, duelModValue, GOLD_COUNTS, modifyLine, modValue } from '../../src/journey/cards.ts';
import { ruleCards } from '../../src/journey/env.ts';
import { ABYSS, enemyLp, pressureAt } from '../../src/journey/enemies.ts';
import { modCap } from '../../src/journey/abyss.ts';
import { runData } from '../../src/journey/tune.ts';
import type { JourneyData } from '../../src/journey/types.ts';

const plain = loadData();
const lands = new Map<string, JourneyData>();
const landAt = (chapter: string, from: number): JourneyData => {
  const key = `${chapter} ${from}`;
  if (!lands.has(key)) lands.set(key, runData(plain, { rules: rules({ chapter }), stages: [{ from }] } as never));
  return lands.get(key)!;
};
const DEPTHS = [19, 31, 49, 73, 97];
const digits = (s: string) => s.replace(/(\d)[.,](?=\d{3})/g, '$1');

test('fixed numbers of modifiers follow the enemies a land at a time, shares and counts stay', () => {
  for (const mod of plain.modifiers.modifiers) {
    const inst = { id: mod.id, lv: mod.levels.length - 1 };
    const base = mod.levels[inst.lv].v;
    const row = DEPTHS.map((at) => modValue(landAt('tower', at), inst));
    assert.equal(row[0], base, `${mod.id}: nothing before the end of a journey`);
    if (!mod.scale || mod.scale === 'cap') assert.ok(row.every((v) => v === base), mod.id);
    else if (mod.scale === 'share') assert.ok(row.slice(1).every((v) => v === row[1] && v > 0 && v < base), `${mod.id} ${row}`);
    else for (let i = 1; i < row.length; i++) assert.ok(row[i] > row[i - 1], `${mod.id} ${row}`);
    for (const chapter of ['kingdom', 'memory']) assert.equal(modValue(landAt(chapter, 25), inst), base, `${mod.id} ${chapter}`);
    // the pressure itself stays out of reach of one modifier
    if (mod.scale === 'atk') assert.ok(row[4] / base < 1 + pressureAt(landAt('tower', 97), 97) / ABYSS.sigil, mod.id);
    if (mod.scale === 'hit') assert.ok(row[4] / base <= 1.01 * enemyLp(landAt('tower', 97), 'fight', 97) / enemyLp(plain, 'fight', 20), mod.id);
    // the text says the number of the duel
    if (/\{v\}/.test(mod.text_vi)) for (const at of DEPTHS) assert.ok(digits(modifyLine(landAt('tower', at), inst, 'vi')).includes(String(modValue(landAt('tower', at), inst))), mod.id);
    assert.ok(!/\{[a-z]\}/.test(modifyLine(landAt('tower', 61), inst, 'en') + modifyLine(landAt('tower', 61), inst, 'vi')), mod.id);
  }
});

test('every modifier with a big fixed number has a scale', () => {
  for (const mod of plain.modifiers.modifiers) {
    const share = /\{v\}\s?%/.test(mod.text_en) || mod.impl === 'gold_on_battle_destroy' || mod.id === 'alchemy'; // gold does not grow
    if (!share && Math.max(...mod.levels.map((l) => l.v)) > 12) assert.ok(mod.scale, mod.id);
  }
});

test('the card shows the grown numbers', () => {
  const d = landAt('tower', 61);
  const id = 5053103; // Battle Ox
  const atk = cardView(d, { base: id, mods: [{ id: 'power', lv: 2 }] }, 'vi').atk;
  assert.equal(atk, 1700 + modValue(d, { id: 'power', lv: 2 }));
  assert.ok(atk > cardView(plain, { base: id, mods: [{ id: 'power', lv: 2 }] }, 'vi').atk);
});

test('gold: only the first 1,000 count, whatever the purse', () => {
  const inst = { id: 'gold_atk', lv: 3 };
  const v = plain.mods.get('gold_atk')!.levels[3].v;
  assert.equal(duelModValue(plain, inst, 350), 3 * v);
  assert.equal(duelModValue(plain, inst, 1_000_000), (GOLD_COUNTS / 100) * v);
  const [card] = ruleCards(plain, [{ id: 'B53', tier: 3 }], 'player', 'vi', 0, 50_000);
  assert.equal(card.value, 10 * plain.env.defs.find((x) => x.id === 'B53')!.values[3]);
  assert.match(digits(card.text), /1000 vàng/);
});

test('Bloodlust counts a blow up to its cap, which follows the enemies', () => {
  const mod = plain.mods.get('bloodlust')!;
  assert.equal(modCap(plain, mod), mod.cap);
  assert.ok(modCap(landAt('tower', 61), mod)! > mod.cap!);
  assert.match(digits(modifyLine(plain, { id: 'bloodlust', lv: 0 }, 'vi')), new RegExp(String(mod.cap)));
});

test('the second number of a sigil is told and sent, and follows the enemies', () => {
  for (const x of plain.env.defs.filter((d) => d.fixed !== undefined)) {
    const [now, deep] = [plain, landAt('tower', 61)].map((d) => ruleCards(d, [{ id: x.id, tier: 1 }], 'player', 'en')[0]);
    assert.equal(now.n, x.fixed, x.id);
    assert.ok(deep.n! > now.n!, x.id);
    assert.ok(digits(now.text).includes(String(now.n)) && digits(deep.text).includes(String(deep.n)), `${x.id}: ${deep.text}`);
  }
});

test('0 as a limit means any ATK, in every depth', () => {
  const d = landAt('tower', 61);
  for (const id of ['B98', 'E02']) assert.equal(ruleCards(d, [{ id, tier: 3 }], 'player', 'vi')[0].value, 0, id);
});
