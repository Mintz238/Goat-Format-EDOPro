import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadData, ID } from './helper.ts';
import { makeRng } from '../../src/journey/rng.ts';
import {
  cardTier,
  cardView,
  maxLevelFor,
  modFits,
  modifyLine,
  modTier,
  modsForCard,
  newModCandidates,
  upgradeOptions,
} from '../../src/journey/cards.ts';

const d = loadData();
const mod = (id: string) => d.mods.get(id)!;

test('mods only go on cards of their group and respect exclusions', () => {
  assert.ok(modFits(d, mod('power'), ID.battleOx));
  assert.ok(!modFits(d, mod('power'), ID.potOfGreed));
  assert.ok(modFits(d, mod('blessing'), ID.potOfGreed));
  assert.ok(!modFits(d, mod('insight'), ID.potOfGreed), 'Pot of Greed draws: no Insight');
  assert.ok(!modFits(d, mod('muster'), ID.potOfGreed));
  assert.ok(modFits(d, mod('forge'), ID.amplifier));
  assert.ok(!modFits(d, mod('forge'), ID.potOfGreed));
  assert.ok(!modFits(d, mod('sturdy'), ID.potOfGreed), 'Pot of Greed does not stay on the field');
  assert.ok(modsForCard(d, ID.battleOx).every((m) => m.group === 'monster'));
});

test('Spirit monsters cap Restoration at tier C', () => {
  assert.equal(maxLevelFor(d, mod('heal_on_summon'), ID.asuraPriest), 0);
  assert.equal(maxLevelFor(d, mod('heal_on_summon'), ID.battleOx), 2);
});

test('Lightened is tier A when it lowers the number of tributes', () => {
  assert.equal(modTier(d, ID.summonedSkull, { id: 'lighten', lv: 0 }), 'C'); // 6 -> 5
  assert.equal(modTier(d, ID.summonedSkull, { id: 'lighten', lv: 1 }), 'A'); // 6 -> 4
  assert.equal(modTier(d, ID.darkMagician, { id: 'lighten', lv: 0 }), 'A'); // 7 -> 6
  assert.equal(modTier(d, ID.battleOx, { id: 'lighten', lv: 0 }), 'C'); // 4 -> 3
});

test('card view applies stats like run.cdb and writes MODIFY lines', () => {
  const v = cardView(d, { base: ID.battleOx, mods: [{ id: 'power', lv: 1 }, { id: 'armor', lv: 0 }, { id: 'lighten', lv: 1 }] }, 'en');
  assert.equal(v.atk, 1700 + 500);
  assert.equal(v.def, 1000 + 300);
  assert.equal(v.level, 2);
  assert.deepEqual(v.lines, ['MODIFY: Might — +500 ATK.', 'MODIFY: Thick Hide — +300 DEF.', 'MODIFY: Lightened — Level −2.']);
  assert.equal(v.tier, 'B');
  assert.match(modifyLine(d, { id: 'power', lv: 0 }, 'vi'), /^MODIFY: Sức Mạnh — \+300 ATK\.$/);
});

test('at most one tier-S mod per card', () => {
  const card = { base: ID.potOfGreed, mods: [{ id: 'harass', lv: 1 }] }; // harass lv1 = S
  assert.equal(cardTier(d, card), 'S');
  assert.deepEqual(newModCandidates(d, card, 'S'), []);
  const opts = upgradeOptions(d, card, makeRng(1));
  assert.ok(opts.every((o) => o.result.mods.filter((m) => modTier(d, card.base, m) === 'S').length <= 1));
});

test('upgrade raises one mod one level or adds one new mod', () => {
  const card = { base: ID.battleOx, mods: [{ id: 'power', lv: 0 }] };
  const opts = upgradeOptions(d, card, makeRng(3));
  const step = opts.find((o) => o.kind === 'step')!;
  assert.deepEqual(step.result.mods, [{ id: 'power', lv: 1 }]);
  const fresh = opts.find((o) => o.kind === 'new')!;
  assert.equal(fresh.result.mods.length, 2);
  assert.notEqual(fresh.result.mods[1].id, 'power');
  assert.deepEqual(card.mods, [{ id: 'power', lv: 0 }], 'input not changed');
  const maxed = { base: ID.battleOx, mods: [{ id: 'power', lv: 2 }] };
  assert.ok(!upgradeOptions(d, maxed, makeRng(3)).some((o) => o.kind === 'step'));
});

test('a new mod from upgrades is tier C when the card allows it', () => {
  for (let s = 0; s < 50; s++) {
    const o = upgradeOptions(d, { base: ID.battleOx, mods: [] }, makeRng(s));
    assert.equal(o.length, 1);
    assert.equal(o[0].tier, 'C');
  }
});
