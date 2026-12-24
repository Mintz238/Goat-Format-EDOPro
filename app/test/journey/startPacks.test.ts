import assert from 'node:assert/strict';
import test from 'node:test';
import * as R from '../../src/journey/run.ts';
import * as E from '../../src/journey/env.ts';
import { formulasWith, synergyOf } from '../../src/journey/synergy.ts';
import { makeRng } from '../../src/journey/rng.ts';
import type { JourneyData, JourneyRun } from '../../src/journey/types.ts';
import { loadData } from './helper.ts';

const d = loadData();
const NOW = '2026-12-18T00:00:00.000Z';
const spec = d.economy.start_packs;
const picks = (run: JourneyRun) => [...R.packCounts(run).values()];

/** Opens all packs, taking `wanted` whenever it is offered, else the first offer. */
function draft(data: JourneyData, seed: number, wanted?: string): JourneyRun {
  let run = R.newRun(data, seed, NOW);
  while (run.screen.type === 'start_pack') {
    const i = wanted ? run.screen.offers.indexOf(wanted) : -1;
    run = R.packNext(R.packOpen(run, data, Math.max(0, i)), data);
  }
  return run;
}

/** A drafted run whose packs were `packPicks` (the deck stays the one drafted). */
const withPicks = (seed: number, packPicks: string[]): JourneyRun => ({ ...draft(d, seed), packPicks, env: [] });

test('6 rounds of 1 out of 5 packs; from round 2 the 2 packs opened most are always offered', () => {
  assert.equal(spec.rounds, 6);
  assert.equal(spec.choices, 5);
  for (let seed = 1; seed <= 200; seed++) {
    let run = R.newRun(d, seed, NOW);
    while (run.screen.type === 'start_pack') {
      const counts = [...R.packCounts(run)].sort((a, b) => b[1] - a[1]);
      const offers = run.screen.offers;
      assert.equal(new Set(offers).size, spec.choices);
      if (counts.length) {
        const best = counts[0][1];
        assert.ok(offers.some((id) => R.packCounts(run).get(id) === best), `seed ${seed}: the favourite`);
        const opened = offers.filter((id) => R.packCounts(run).has(id)).length;
        assert.ok(opened >= Math.min(spec.keep, counts.length), `seed ${seed}: ${spec.keep} opened packs`);
      }
      run = R.packNext(R.packOpen(run, d, seed % spec.choices), d);
    }
    assert.equal(picks(run).reduce((a, b) => a + b, 0), 6);
  }
});

test('pack cards never name another card; every pack has its sigils and boss cards', () => {
  const lua = new Set(d.env.defs.map((x) => x.id));
  for (const p of d.packs) {
    for (const id of p.cards) assert.deepEqual(d.links[String(id)] ?? [], [], `${p.id}: ${d.cards.get(id)?.name_en} names a card`);
    assert.equal(p.sigils.length, 3, `${p.id}: 3 sigils`);
    assert.equal(new Set(p.sigils).size, 3, `${p.id}: different sigils`);
    for (const id of p.sigils) {
      assert.ok(lua.has(id), `${p.id} ${id}`);
      assert.ok(d.envDefs.get(id)!.combo && d.envDefs.get(id)!.unique, `${p.id}: ${id} is combo-only and unique`);
    }
    assert.ok((p.boss ?? []).length >= 2 && p.boss!.every((id) => d.cards.has(id)), `${p.id} bosses`);
    assert.ok(p.cards.length >= 20 && p.cards.length <= 28, `${p.id}: ${p.cards.length} cards`);
  }
  assert.equal(d.packs.length, 22);
  assert.equal(new Set(d.packs.map((p) => p.id)).size, 22);
  const tribes = d.packs.filter((p) => p.kind === 'tribe');
  assert.equal(tribes.length, 12);
  for (const p of tribes) {
    assert.ok(d.envDefs.get(p.sigil!)?.narrow, p.id);
    assert.ok(p.sigils.every((id) => d.envDefs.get(id)!.narrow && d.envDefs.get(id)!.player_only), `${p.id}: own sigils are narrow and player-only`);
    const levels = p.cards.map((id) => d.cards.get(id)!).filter((c) => c.type & 1).map((c) => c.level);
    assert.ok(levels.filter((l) => l >= 5).length >= 4, `${p.id}: Level 5+`);
    assert.ok(levels.filter((l) => l <= 3).length >= 5, `${p.id}: Level 1-3`);
  }
  assert.equal(new Set(tribes.map((p) => p.sigil)).size, tribes.length);
  // no sigil is shared between packs: 22 packs x 3
  assert.equal(new Set(d.packs.flatMap((p) => p.sigils)).size, 66);
  for (const p of d.packs.filter((x) => x.kind === 'deck')) assert.equal(p.sigil, undefined, `${p.id}: a deck pack has no stat sigil`);
  // the tribe packs keep their old mechanic sigil as the first one
  assert.deepEqual(tribes.map((p) => p.sigils[0]).sort(), ['B70', 'B71', 'B72', 'B73', 'B74', 'B75', 'B76', 'B77', 'B78', 'B79', 'B80', 'B81']);
});

test('combo-only sigils are never offered at random', () => {
  const combo = d.env.defs.filter((x) => x.combo).map((x) => x.id);
  // 22 packs x 3 own sigils and one per family
  assert.equal(combo.length, 66 + d.traits.length);
  for (const pool of [E.playerPoolIds(d), E.giftPoolIds(d), E.broadPoolIds(d)]) assert.ok(combo.every((id) => !pool.includes(id)));
});

test('high-Level monsters come out of a pack less often', () => {
  const pack = d.packs.find((p) => p.id === 'dragon')!;
  const high = new Set(pack.cards.filter((id) => (d.cards.get(id)!.level ?? 0) >= 5));
  let got = 0;
  let total = 0;
  for (let seed = 1; seed <= 400; seed++) {
    let run = R.newRun(d, seed, NOW);
    if (run.screen.type !== 'start_pack') continue;
    const i = run.screen.offers.indexOf('dragon');
    if (i < 0) continue;
    run = R.packOpen(run, d, i);
    const opened = (run.screen as { opened: { base: number }[] }).opened;
    got += opened.filter((c) => high.has(c.base)).length;
    total += opened.length;
  }
  const share = got / total;
  console.log('dragon pack: Level 5+ share', share.toFixed(3), 'of the list', (high.size / pack.cards.length).toFixed(3));
  assert.ok(total > 100);
  assert.ok(share < (high.size / pack.cards.length) * 0.8);
});

test('combos: 2 packs = small gift, 3-4 = big, 5-6 = big one tier up; several combos at once', () => {
  const run = withPicks(3, ['dragon', 'dragon', 'dragon', 'warrior', 'warrior', 'fairy']);
  const combos = R.packCombos(run, d, makeRng(1));
  assert.deepEqual(
    combos.map((c) => [c.pack, c.count, c.step]),
    [
      ['dragon', 3, 1],
      ['warrior', 2, 0],
    ],
  );
  assert.deepEqual(R.packCombos(withPicks(3, ['dragon', 'warrior', 'fairy', 'sea', 'sky', 'earth']), d, makeRng(1)), []);
  const five = R.packCombos(withPicks(3, ['zoo', 'zoo', 'zoo', 'zoo', 'zoo', 'goat']), d, makeRng(2));
  assert.deepEqual(five.map((c) => [c.pack, c.step]), [['zoo', 2]]);
  const four = R.packCombos(withPicks(3, ['zoo', 'zoo', 'zoo', 'zoo', 'goat', 'goat']), d, makeRng(2));
  assert.deepEqual(four.map((c) => [c.pack, c.step]), [['zoo', 1], ['goat', 0]]);
  for (let seed = 1; seed <= 60; seed++) {
    for (const c of R.packCombos(run, d, makeRng(seed))) {
      const pack = d.packs.find((p) => p.id === c.pack)!;
      assert.equal(c.options.length, spec.combo.options);
      // 2 different sigils of the pack, then 1 gift of boss cards or card mods
      const sigils = c.options.filter((g) => g.kind === 'sigil');
      assert.equal(sigils.length, 2, 'two sigils');
      assert.equal(new Set(sigils.map((g) => (g.kind === 'sigil' ? g.env.id : ''))).size, 2, 'different sigils');
      assert.ok(['boss', 'mods'].includes(c.options.find((g) => g.kind !== 'sigil')!.kind));
      const tier = spec.combo.steps[c.step].tier;
      for (const g of c.options) {
        if (g.kind === 'sigil') {
          assert.ok(pack.sigils.includes(g.env.id), `${g.env.id} belongs to ${pack.id}`);
          assert.equal(g.env.tier, tier);
        }
        if (g.kind === 'boss') {
          assert.equal(g.cards.length, spec.combo.boss[c.step].count);
          assert.ok(g.cards.every((x) => pack.boss!.includes(x.base)));
        }
        if (g.kind === 'mods') {
          assert.equal(g.targets.length, spec.combo.mods[c.step].count);
          assert.equal(new Set(g.targets.map((x) => x.index)).size, g.targets.length);
        }
      }
    }
  }
});

test('combo sigils the player already owns are never offered again; a missing one is made up for', () => {
  const run = withPicks(3, ['zoo', 'zoo', 'zoo', 'zoo', 'zoo', 'goat']);
  const zoo = d.packs.find((p) => p.id === 'zoo')!;
  for (let seed = 1; seed <= 40; seed++) {
    // owns one of the three: the other two are offered
    const own1 = { ...run, env: [{ id: zoo.sigils[seed % 3], tier: 0 }] };
    const [c1] = R.packCombos(own1, d, makeRng(seed));
    const ids1 = c1.options.flatMap((g) => (g.kind === 'sigil' ? [g.env.id] : []));
    assert.equal(ids1.length, 2);
    assert.ok(!ids1.includes(zoo.sigils[seed % 3]));
    // owns two: one sigil is left, the other two gifts fill the choice
    const own2 = { ...run, env: zoo.sigils.slice(0, 2).map((id) => ({ id, tier: 0 })) };
    const [c2] = R.packCombos(own2, d, makeRng(seed));
    assert.equal(c2.options.length, spec.combo.options);
    assert.deepEqual(
      c2.options.flatMap((g) => (g.kind === 'sigil' ? [g.env.id] : [])),
      [zoo.sigils[2]],
    );
    assert.deepEqual(c2.options.map((g) => g.kind).filter((k) => k !== 'sigil').sort(), ['boss', 'mods']);
  }
});

test('an own sigil of a drafted pack sometimes replaces an offer: 0% under 2 packs, then 8% / 12% / 16%', () => {
  const offers = [
    { id: 'B05', tier: 0 },
    { id: 'B07', tier: 1 },
    { id: 'B09', tier: 2 },
  ];
  const rate = (picks: string[], env: { id: string; tier: number }[] = []) => {
    const run = { ...withPicks(3, picks), env };
    let hit = 0;
    const N = 6000;
    for (let seed = 1; seed <= N; seed++) {
      const out = R.packSigilFind(d, run, makeRng(seed), offers);
      assert.equal(out.length, 3);
      const changed = out.map((o, i) => (o.id !== offers[i].id ? i : -1)).filter((i) => i >= 0);
      assert.ok(changed.length <= 1);
      if (changed.length) {
        hit++;
        const o = out[changed[0]];
        assert.equal(o.tier, offers[changed[0]].tier, 'the tier of the replaced slot');
        const owner = d.packs.filter((p) => p.sigils.includes(o.id)).map((p) => p.id);
        assert.ok(owner.some((id) => R.packCounts(run).get(id)! >= 2), `${o.id} comes from a pack opened twice`);
        assert.ok(!env.some((e) => e.id === o.id));
      }
    }
    return hit / N;
  };
  assert.equal(rate(['zoo', 'goat', 'fairy', 'sea', 'sky', 'earth']), 0);
  assert.equal(rate([]), 0);
  const two = rate(['zoo', 'zoo', 'goat', 'fairy', 'sea', 'sky']);
  const three = rate(['zoo', 'zoo', 'zoo', 'goat', 'fairy', 'sea']);
  const five = rate(['zoo', 'zoo', 'zoo', 'zoo', 'zoo', 'goat']);
  console.log('own sigil encounter rates:', two.toFixed(3), three.toFixed(3), five.toFixed(3));
  assert.ok(Math.abs(two - 0.08) < 0.02 && Math.abs(three - 0.12) < 0.02 && Math.abs(five - 0.16) < 0.02);
  // everything of the pack is owned: nothing to find
  const zoo = d.packs.find((p) => p.id === 'zoo')!;
  assert.equal(rate(['zoo', 'zoo', 'zoo', 'zoo', 'zoo', 'zoo'], zoo.sigils.map((id) => ({ id, tier: 0 }))), 0);
});

test('combo gifts: chosen one by one, then the starting buff without the sigils already owned', () => {
  let found = 0;
  for (let seed = 1; seed <= 300 && found < 40; seed++) {
    let run = draft(d, seed, 'dragon');
    if (run.screen.type !== 'start_gift') continue;
    found++;
    const n = run.screen.combos.length;
    let i = 0;
    while (run.screen.type === 'start_gift') {
      const s = run.screen;
      assert.equal(s.index, i);
      const option = (seed + i) % s.combos[s.index].options.length;
      const gift = s.combos[s.index].options[option];
      const before = run;
      run = R.giftPick(run, d, option);
      if (gift.kind === 'sigil' || gift.kind === 'mech') assert.ok(run.env.some((x) => x.id === gift.env.id && x.tier === gift.env.tier));
      if (gift.kind === 'boss') assert.equal(run.deck.length, before.deck.length + gift.cards.length);
      if (gift.kind === 'mods') {
        const added = run.deck.reduce((a, c) => a + c.mods.length, 0) - before.deck.reduce((a, c) => a + c.mods.length, 0);
        assert.ok(added >= 1 && added <= gift.targets.length);
      }
      i++;
    }
    assert.equal(i, n);
    assert.ok(run.screen.type === 'start_env');
    const owned = new Set(run.env.map((e) => e.id));
    assert.ok(run.screen.slots.every((x) => !owned.has(x.env.id)));
    const picked = R.startPick(run, 0);
    assert.equal(picked.env.length, run.env.length + 1);
    assert.equal(picked.stats.cardsAdded, 0);
  }
  assert.ok(found >= 20, `${found} drafts with combos`);
});

test('one pack all the way: 30 cards and one combo of the top step', () => {
  for (const pack of d.packs) {
    let seed = 1;
    let run = draft(d, seed, pack.id);
    // the first offer may not hold the pack: find a seed where it does
    while (R.packCounts(run).get(pack.id) !== 6) run = draft(d, ++seed, pack.id);
    assert.equal(run.deck.length, 30);
    assert.ok(run.screen.type === 'start_gift');
    assert.deepEqual(run.screen.combos.map((c) => [c.pack, c.step]), [[pack.id, 2]]);
  }
});

test('narrow sigils of the first offer follow the packs opened', () => {
  const share = (wanted: string | undefined, sigil: string) => {
    let any = 0;
    let own = 0;
    const N = 2000;
    for (let seed = 1; seed <= N; seed++) {
      let run = draft(d, seed, wanted);
      while (run.screen.type === 'start_gift') run = R.giftPick(run, d, 0);
      assert.ok(run.screen.type === 'start_env');
      const ids = run.screen.slots.map((s) => s.env.id);
      if (ids.some((id) => d.envDefs.get(id)!.narrow)) any++;
      if (ids.includes(sigil)) own++;
    }
    return { any: any / N, own: own / N };
  };
  const mixed = share(undefined, 'B41');
  console.log('first offer, random packs: narrow', mixed.any.toFixed(3));
  console.log('first offer, spellcaster packs: narrow', share('caster', 'B41').any.toFixed(3));
  // (a pack no longer hands out its tribe's stat sigil as a gift, so it can be offered here: a bit above v1.15.0's 0.13)
  assert.ok(mixed.any < 0.2);
});

test('a run saved mid-draft before v1.15.0 goes on: 3 offers, round 5 of the old 5, an old free sigil', () => {
  let run = R.newRun(d, 9, NOW);
  assert.ok(run.screen.type === 'start_pack');
  run = { ...run, screen: { ...run.screen, offers: run.screen.offers.slice(0, 3) } };
  for (let round = 1; run.screen.type === 'start_pack'; round++) run = R.packNext(R.packOpen(run, d, 0), d);
  assert.equal(run.deck.length, 30);
  const old: JourneyRun = { ...run, env: [], screen: { type: 'start_env', slots: [{ env: { id: 'B05', tier: 0 }, rerolled: false }], bonus: { id: 'B42', tier: 0 } } };
  assert.deepEqual(R.startPick(old, 0).env, [
    { id: 'B05', tier: 0 },
    { id: 'B42', tier: 0 },
  ]);
});

test('round 1 packs can be rolled again without limit; from round 2 and after opening they cannot', () => {
  let run = R.newRun(d, 77, NOW);
  const seen = new Set<string>(run.screen.type === 'start_pack' ? run.screen.offers : []);
  for (let i = 0; i < 12; i++) {
    const before = run.screen.type === 'start_pack' ? run.screen.offers : [];
    run = R.packReroll(run, d);
    assert.equal(run.screen.type, 'start_pack');
    const now = run.screen.type === 'start_pack' ? run.screen.offers : [];
    assert.equal(now.length, spec.choices);
    assert.equal(new Set(now).size, spec.choices);
    assert.ok(now.every((id) => !before.includes(id)), 'a roll shows 5 other packs');
    assert.equal(run.screen.type === 'start_pack' && run.screen.round, 1);
    now.forEach((id) => seen.add(id));
  }
  assert.ok(seen.size > spec.choices * 2, 'rolling reaches many packs');
  // the same seed rolls the same way
  assert.deepEqual(R.packReroll(R.newRun(d, 9, NOW), d).screen, R.packReroll(R.newRun(d, 9, NOW), d).screen);
  const opened = R.packOpen(run, d, 0);
  assert.throws(() => R.packReroll(opened, d), /already open/);
  const round2 = R.packNext(opened, d);
  assert.equal(round2.screen.type === 'start_pack' && round2.screen.round, 2);
  assert.throws(() => R.packReroll(round2, d), /first round/);
  assert.throws(() => R.packReroll(R.packNext(R.packOpen(R.newRun(d, 5, NOW), d, 0), d), d), /first round/);
});

test('families: 6 of them, balanced, 2 per pack, each with a sigil and enough link cards', () => {
  assert.equal(d.traits.length, 6);
  const sizes = d.traits.map((t) => d.packs.filter((p) => p.traits.includes(t.id)).length);
  assert.ok(Math.max(...sizes) - Math.min(...sizes) <= 1, `family sizes ${sizes}`);
  for (const p of d.packs) assert.equal(new Set(p.traits).size, 2, p.id);
  for (const t of d.traits) {
    const def = d.envDefs.get(t.sigil)!;
    assert.ok(def.combo && def.unique && def.player_only, t.sigil);
    assert.ok(t.cards.length >= 10 && t.cards.every((id) => d.cards.has(id)), t.id);
    for (const id of t.cards) assert.deepEqual(d.links[String(id)] ?? [], [], `${t.id}: ${d.cards.get(id)?.name_en} names a card`);
  }
});

test('family sigils: 3 different packs, 5 for the stronger one; the same pack again does not count', () => {
  const sigils = (picks: string[]) => R.draftSigils(withPicks(3, picks), d);
  assert.deepEqual(sigils(['dragon', 'sea', 'monarch', 'equip', 'caster', 'zombie']).map((e) => [e.id, e.tier]).sort(), [
    ['B137', 0], // caster, sea, zombie
    ['B138', 0], // caster, monarch, equip
    ['B139', 0], // dragon, sea, monarch
  ]);
  assert.deepEqual(sigils(['dragon', 'dragon', 'dragon', 'warrior', 'warrior', 'goat']), []);
  assert.deepEqual(sigils(['dragon', 'dragon', 'dragon', 'sea', 'monarch', 'goat']), [{ id: 'B139', tier: 0 }]);
  assert.ok(sigils(['dragon', 'warrior', 'beast', 'equip', 'zoo', 'zoo']).some((e) => e.id === 'B136' && e.tier === 2));
});

test('one pack 6 times: all 3 own sigils, the missing ones Common; 5 times gives none', () => {
  const zoo = d.packs.find((p) => p.id === 'zoo')!;
  const six = withPicks(3, Array(6).fill('zoo'));
  assert.deepEqual(R.draftSigils(six, d).map((e) => e.id), zoo.sigils);
  const owned = { ...six, env: [{ id: zoo.sigils[1], tier: 2 }] };
  assert.deepEqual(R.draftSigils(owned, d), [{ id: zoo.sigils[0], tier: 0 }, { id: zoo.sigils[2], tier: 0 }]);
  assert.deepEqual(R.draftSigils(withPicks(3, [...Array(5).fill('zoo'), 'goat']), d), []);
});

test('the finished draft owns its free sigils and the starting offer shows them', () => {
  let shown = 0;
  for (let seed = 1; seed <= 200; seed++) {
    let run = draft(d, seed);
    while (run.screen.type === 'start_gift') run = R.giftPick(run, d, 0);
    assert.ok(run.screen.type === 'start_env');
    for (const e of run.screen.envAdded ?? []) {
      shown++;
      assert.equal(run.env.filter((x) => x.id === e.id).length, 1, 'owned once');
    }
    assert.deepEqual(R.draftSigils(run, d), [], 'nothing left to give');
  }
  assert.ok(shown > 0);
});

test('link card: from round 2, 1 of 3, each with a reason; it can be swapped until Continue', () => {
  for (let seed = 1; seed <= 120; seed++) {
    let run = R.newRun(d, seed, NOW);
    while (run.screen.type === 'start_pack') {
      const round = run.screen.round;
      run = R.packOpen(run, d, seed % spec.choices);
      assert.ok(run.screen.type === 'start_pack');
      const link = run.screen.link;
      if (round === 1) assert.equal(link, undefined);
      else {
        assert.equal(link!.options.length, spec.traits.link_choices);
        assert.equal(link!.why!.length, link!.options.length);
        const counts = R.traitCounts(run, d);
        const best = Math.max(...counts.values());
        link!.why!.forEach((w, i) => {
          const id = link!.options[i].base;
          if (w.k === 'family') assert.ok(counts.get(w.trait) === best && d.traits.find((t) => t.id === w.trait)!.cards.includes(id));
          if (w.k === 'role') assert.ok(synergyOf(d, id).r!.includes(w.role));
          if (w.k === 'formula') {
            // both packs are open and this one completed it
            const f = d.synergy.formulas.find((x) => x.id === w.id)!;
            assert.ok(f.cards.includes(id) && f.packs.every((p) => R.packCounts(run).has(p)) && f.packs.includes(run.packPicks!.at(-1)!));
          }
        });
        const size = run.deck.length;
        for (const i of [2, 1]) {
          run = R.packLink(run, d, i);
          assert.ok(run.screen.type === 'start_pack');
          assert.equal(run.deck.length, size);
          assert.deepEqual(run.deck.at(-1), link!.options[i]);
          assert.deepEqual(run.screen.opened!.at(-1), link!.options[i]);
          assert.equal(new Set(run.screen.opened!.map((c) => c.base)).size, spec.cards);
          assert.equal(link!.options[i].mods.length, round === spec.mod_round ? 1 : 0);
        }
      }
      run = R.packNext(run, d);
      if (run.screen.type === 'start_pack') {
        // at least one pack not opened yet shares a family with the deck
        const counts = R.traitCounts(run, d);
        const best = Math.max(...counts.values());
        const news = run.screen.offers.filter((id) => !R.packCounts(run).has(id));
        assert.ok(news.some((id) => d.packs.find((p) => p.id === id)!.traits.some((t) => counts.get(t) === best)), `seed ${seed}`);
        // and at least one makes a formula with an opened pack, while such a pack is left
        const pairs = (id: string) => formulasWith(d, R.packCounts(run).keys(), id).length > 0;
        assert.ok(news.some(pairs) || !d.packs.some((p) => pairs(p.id)), `seed ${seed}: no formula on offer`);
      }
    }
  }
});
