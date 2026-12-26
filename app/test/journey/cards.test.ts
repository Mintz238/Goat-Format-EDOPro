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
  canAddMod,
  canTakeMod,
  modOffers,
  rollDebuff,
  newModCandidates,
  variantKey,
} from '../../src/journey/cards.ts';

const d = loadData();
const mod = (id: string) => d.mods.get(id)!;

test('mods only go on cards of their group and respect exclusions', () => {
  assert.ok(modFits(d, mod('power'), ID.battleOx));
  assert.ok(!modFits(d, mod('power'), ID.potOfGreed));
  assert.ok(modFits(d, mod('blessing'), ID.potOfGreed));
  assert.ok(!modFits(d, mod('insight'), ID.potOfGreed), 'Pot of Greed draws: no Insight');
  assert.ok(!modFits(d, mod('insight'), ID.potOfGreed));
  assert.ok(modFits(d, mod('forge'), ID.amplifier));
  assert.ok(!modFits(d, mod('forge'), ID.potOfGreed));
  assert.ok(!modFits(d, mod('sturdy'), ID.potOfGreed), 'Pot of Greed does not stay on the field');
  assert.ok(modsForCard(d, ID.battleOx).every((m) => m.group === 'monster' || m.group === 'normal_monster'), 'Level 4: no Tribute mods');
  assert.ok(modsForCard(d, ID.summonedSkull).some((m) => m.group === 'tribute_monster'));
  assert.ok(modsForCard(d, ID.battleOx).some((m) => m.group === 'normal_monster'));
  assert.ok(!modsForCard(d, ID.summonedSkull).some((m) => m.group === 'flip_monster'));
});

test('card-type groups: Continuous, Field, Quick-Play/Trap, Flip, Ritual, Fusion, Spirit', () => {
  const byName = (n: string) => [...d.cards.values()].find((c) => c.name_en === n)!.id;
  const groups = (n: string) => new Set(modsForCard(d, byName(n)).map((m) => m.group));
  assert.ok(groups('Swords of Revealing Light').has('spelltrap'));
  assert.ok(groups('Call of the Haunted').has('continuous'), 'Continuous Trap');
  assert.ok(groups('Call of the Haunted').has('quick'), 'Traps can be Chain Link 2');
  assert.ok(groups('Mystical Space Typhoon').has('quick'), 'Quick-Play Spell');
  assert.ok(!groups('Pot of Greed').has('quick'), 'Normal Spell');
  assert.ok(groups('Mountain').has('field'));
  assert.ok(!groups('Mountain').has('continuous'));
  assert.ok(groups('Magician of Faith').has('flip_monster'));
  assert.ok(groups('Relinquished').has('ritual_monster'));
  assert.ok(groups('Thousand-Eyes Restrict').has('fusion_monster'));
  assert.ok(groups('Asura Priest').has('spirit_monster'));
  assert.equal(d.modifiers.modifiers.filter((m) => m.kind === 'buff').length, 237); // 134 + Golden Card, Robber, 9 defense/Spell-Trap mods, Thick Hide back (2026-12-13), + 20 effect amplifiers (2026-12-21), + 30 new and - 9 dull ones (v1.22), + 50 (v2.8.0)
  assert.equal(d.modifiers.modifiers.filter((m) => m.kind === 'debuff').length, 26);
});

test('no modifier that would do nothing on the card (or loop for ever)', () => {
  const id = (n: string) => [...d.cards.values()].find((c) => c.name_en === n)!.id;
  const fits = (m: string, n: string) => modFits(d, mod(m), id(n));
  for (const m of ['insight', 'steadfast', 'unanswerable', 'double_cast', 'chain_salvage']) assert.ok(!fits(m, 'Dark Coffin'), `${m}: never activated`);
  assert.ok(fits('stealth', 'Dark Coffin'));
  for (const m of ['impact', 'shatter', 'twin_call']) assert.ok(!fits(m, 'Relinquished'), `${m}: a Ritual Monster is not Normal Summoned`);
  assert.ok(!fits('pierce', 'Dark Driceratops'), 'pierces already');
  assert.ok(!fits('double_attack', 'Mataza the Zapper'));
  assert.ok(!fits('ambush', 'Jinzo #7') && !fits('flank', 'Jinzo #7') && !fits('wind_wings', 'Opti-Camouflage Armor'));
  assert.ok(!fits('power', 'Chaos Necromancer'), 'its effect sets the ATK');
  assert.ok(!fits('forge', 'Paralyzing Potion'), 'goes on a monster of the opponent');
  assert.ok(!fits('heal_on_summon', 'Lava Golem') && fits('offering', 'Lava Golem'), 'given to the opponent');
  assert.ok(!fits('fx_leech', 'Fire Princess') && fits('fx_burn', 'Fire Princess'), 'LP gain -> damage -> LP gain ...');
  assert.ok(!fits('fx_ashes', 'Heavy Storm') && !fits('fx_sweep', 'Ojama Delta Hurricane!!') && !fits('fx_draw', 'Super Rejuvenation'));
  assert.ok(!fits('phoenix', 'Tyrant Dragon') && !fits('phoenix', 'Tsukuyomi') && fits('phoenix', 'Vampire Lord'), 'cannot come back from the Graveyard');
  assert.ok(!fits('effortless', 'Obelisk the Tormentor') && fits('effortless', 'Tyrant Dragon'), 'always needs 3 Tributes');
  assert.ok(!fits('twin_call', 'Kotodama') && !fits('twin_call', 'Mystic Swordsman LV4') && fits('twin_call', 'Giant Rat'));
  assert.ok(!fits('returner', 'D.D. Assailant') && !fits('returner', 'Spirit Reaper') && fits('phoenix', 'Spirit Reaper'));
  // older wording of the same effect
  for (const [m, n] of [['fx_heal', 'Dian Keto the Cure Master'], ['fx_revive_power', 'Premature Burial'], ['fx_sweep', 'Raigeki Break'], ['fx_draw', 'Morphing Jar'], ['fx_void', 'Nobleman of Crossout']])
    assert.ok(fits(m, n), `${m} on ${n}`);
  // Level 5 -> 4: no Tribute any more
  const skull = { base: id('Zaborg the Thunder Monarch'), mods: [{ id: 'regal', lv: 0 }] };
  assert.ok(!canTakeMod(d, skull, { id: 'lighten', lv: 0 }));
  assert.ok(canTakeMod(d, { ...skull, mods: [] }, { id: 'lighten', lv: 0 }));
  assert.ok(!canTakeMod(d, { ...skull, mods: [{ id: 'lighten', lv: 0 }] }, { id: 'regal', lv: 0 }));
  assert.ok(canTakeMod(d, { ...skull, mods: [{ id: 'lighten', lv: 0 }] }, { id: 'power', lv: 0 }));
  assert.ok(canTakeMod(d, { base: ID.summonedSkull, mods: [{ id: 'regal', lv: 0 }] }, { id: 'lighten', lv: 0 }), 'Level 6 -> 5 keeps its Tribute');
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

test('card view applies stats like run.cdb and writes modifier lines', () => {
  const v = cardView(d, { base: ID.battleOx, mods: [{ id: 'power', lv: 1 }, { id: 'frail', lv: 0 }, { id: 'lighten', lv: 1 }] }, 'en');
  const power = (lv: number) => mod('power').levels[lv].v;
  assert.equal(v.atk, 1700 + power(1));
  assert.equal(v.def, 1000 - 300);
  assert.equal(v.level, 2);
  assert.deepEqual(v.lines, [`+${power(1)} ATK.`, '−300 DEF.', 'Level −2.']);
  assert.equal(v.tier, 'B');
  assert.match(modifyLine(d, { id: 'power', lv: 0 }, 'vi'), new RegExp(`^\\+${power(0)} ATK\\.$`));
});

const RATES = d.economy.mod_offers.tier_rates;

test('at most one tier-S mod per card', () => {
  const card = { base: ID.potOfGreed, mods: [{ id: 'harass', lv: 1 }] }; // harass lv1 = S
  assert.equal(cardTier(d, card), 'S');
  assert.deepEqual(newModCandidates(d, card, 'S'), []);
  for (let s = 0; s < 30; s++) {
    for (const o of modOffers(d, [card], 3, { C: 0, B: 0, A: 0, S: 1 }, makeRng(s))) {
      assert.ok(o.result.mods.filter((m) => modTier(d, card.base, m) === 'S').length <= 1);
    }
  }
});

test('debuffs: stats like run.cdb, never offered to the player, do not raise the tier', () => {
  const card = { base: ID.battleOx, mods: [{ id: 'weak', lv: 1 }, { id: 'frail', lv: 0 }, { id: 'heavy', lv: 0 }] };
  const v = cardView(d, card, 'en');
  assert.deepEqual([v.atk, v.def, v.level], [1700 - 600, 1000 - 300, 5]);
  assert.equal(v.tier, 'C');
  assert.equal(cardTier(d, { base: ID.battleOx, mods: [{ id: 'weak', lv: 1 }, { id: 'pierce', lv: 0 }] }), 'C');
  assert.ok(modsForCard(d, ID.battleOx).every((m) => m.kind === 'buff'));
  assert.ok(modsForCard(d, ID.battleOx, 'debuff').length >= 5);
  for (let s = 0; s < 100; s++) {
    for (const o of modOffers(d, [{ base: ID.battleOx, mods: [] }, { base: ID.potOfGreed, mods: [] }], 3, RATES, makeRng(s))) {
      assert.equal(d.mods.get(o.mod.id)!.kind, 'buff');
    }
    const deb = rollDebuff(d, { base: ID.potOfGreed, mods: [] }, makeRng(s))!;
    assert.equal(d.mods.get(deb.id)!.group, 'spelltrap');
    assert.equal(d.mods.get(deb.id)!.kind, 'debuff');
  }
  // "Level +1" never goes above Level 12
  const top = [...d.cards.values()].filter((c) => c.type & 1).reduce((a, c) => (c.level > a.level ? c : a));
  assert.equal(maxLevelFor(d, d.mods.get('heavy')!, top.id), top.level >= 12 ? -1 : 0);
});

test('immortal mods are rare: Unyielding A/S, Sturdy A', () => {
  assert.deepEqual(d.mods.get('unyielding')!.levels.map((l) => l.tier), ['A', 'S']);
  assert.deepEqual(d.mods.get('sturdy')!.levels.map((l) => l.tier), ['A']);
});

test('mod offers: different cards of the deck, each with one new mod added at the end', () => {
  const deck = [
    { base: ID.battleOx, mods: [] },
    { base: ID.battleOx, mods: [] },
    { base: ID.summonedSkull, mods: [{ id: 'power', lv: 0 }] },
    { base: ID.potOfGreed, mods: [] },
    { base: ID.darkMagician, mods: [] },
  ];
  for (let s = 0; s < 50; s++) {
    const offers = modOffers(d, deck, 3, RATES, makeRng(s));
    assert.equal(offers.length, 3);
    assert.equal(new Set(offers.map((o) => o.key)).size, 3, 'three different cards');
    for (const o of offers) {
      const card = deck[o.index];
      assert.equal(variantKey(card), o.key);
      assert.deepEqual(o.result.mods.slice(0, -1), card.mods, 'existing mods kept as they are');
      assert.ok(!card.mods.some((m) => m.id === o.mod.id), 'the same mod is never added twice');
      assert.deepEqual(o.result.mods.at(-1), o.mod);
      assert.equal(o.tier, modTier(d, card.base, o.mod));
    }
  }
  assert.deepEqual(deck[0].mods, [], 'input not changed');
  const monsters = [ID.battleOx, ID.summonedSkull, ID.darkMagician].map((base) => ({ base, mods: [] }));
  for (let s = 0; s < 50; s++) {
    const offers = modOffers(d, monsters, 3, RATES, makeRng(s));
    assert.equal(new Set(offers.map((o) => o.mod.id)).size, 3, `seed ${s}: the offers show different mods`);
  }
});

test('a card can keep getting mods without an end; only the ones marked "once" never come twice', () => {
  let card = { base: ID.battleOx, mods: [] as { id: string; lv: number }[] };
  const rng = makeRng(4);
  for (let i = 0; i < 400; i++) {
    assert.ok(canAddMod(d, card));
    const [o] = modOffers(d, [card], 1, RATES, rng);
    card = o.result;
  }
  assert.equal(card.mods.length, 400);
  const times = new Map<string, number>();
  for (const m of card.mods) times.set(m.id, (times.get(m.id) ?? 0) + 1);
  for (const [id, n] of times) if (d.mods.get(id)!.once) assert.equal(n, 1, id);
  assert.ok([...times.values()].some((n) => n > 1), 'the others stack');
});

test('effect amplifiers only fit cards whose own effect does that; Ambush only fits cards with a base ATK under 1000', () => {
  const byName = (n: string) => [...d.cards.values()].find((c) => c.name_en === n)!.id;
  const ids = (n: string) => new Set(modsForCard(d, byName(n)).map((m) => m.id));
  assert.ok(ids('Pot of Greed').has('fx_draw'));
  assert.ok(!ids('Fissure').has('fx_draw'));
  assert.ok(ids('Hinotama').has('fx_burn'));
  assert.ok(!ids('Pot of Greed').has('fx_burn'));
  // the text says "inflict damage" / "negate" but the script never burns or negates an activation
  for (const n of ['Airknight Parshath', 'Vampire Lord', 'Fairy Meteor Crush']) assert.ok(!ids(n).has('fx_burn'), n);
  assert.ok(!ids('Skill Drain').has('fx_counter_draw'));
  assert.ok(!ids('Snatch Steal').has('fx_heal'), 'only the opponent gains LP');
  assert.ok(ids('Hane-Hane').has('fx_homeward'));
  assert.ok(ids('Hane-Hane').has('ambush'), 'Hane-Hane has 450 ATK');
  assert.ok(!ids('Battle Ox').has('ambush'), 'Battle Ox has 1700 ATK');
  assert.ok(!ids('Battle Ox').has('fx_draw'));
  assert.ok(mod('ambush').no_grant !== true);
  assert.ok(mod('fx_draw').no_grant, 'amplifiers are never handed out during a duel');
});
