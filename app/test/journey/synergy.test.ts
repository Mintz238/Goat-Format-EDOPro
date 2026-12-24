import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadData, SEEDS } from './helper.ts';
import * as R from '../../src/journey/run.ts';
import * as S from '../../src/journey/synergy.ts';
import { makeRng } from '../../src/journey/rng.ts';
import { rewardOffers, shopStock } from '../../src/journey/rewards.ts';
import type { JourneyRun, RunCard } from '../../src/journey/types.ts';

const d = loadData();
const byName = (name: string) => [...d.cards.values()].find((c) => c.name_en === name)!.id;
const deckOf = (...names: string[]): RunCard[] => names.map((n) => ({ base: byName(n), mods: [] }));
const roles = (id: number) => S.synergyOf(d, id).r ?? [];

/** Drafts with `pick` choosing one of the five offers. */
function draft(seed: number, pick: (run: JourneyRun, offers: string[]) => number, each?: (run: JourneyRun, round: number) => void): JourneyRun {
  let run = R.newRun(d, seed);
  while (run.screen.type === 'start_pack') {
    const round = run.screen.round;
    run = R.packOpen(run, d, Math.max(0, pick(run, run.screen.offers)));
    each?.(run, round);
    run = R.packNext(run, d);
  }
  return run;
}
const mixer = (run: JourneyRun, offers: string[]) => offers.findIndex((id) => !R.packCounts(run).has(id));

test('the table knows its roles, tags, packs and cards', () => {
  const s = d.synergy;
  const tags = new Set(s.tags.map((t) => t.id));
  const jobs = new Set(s.roles.map((r) => r.id));
  for (const [id, c] of Object.entries(s.cards)) {
    assert.ok(d.cards.has(Number(id)), id);
    assert.ok((c.r ?? []).every((x) => jobs.has(x)) && (c.g ?? []).every((x) => tags.has(x)), id);
    for (const n of c.n ?? []) assert.ok(n.t ? tags.has(n.t) : !!n.r !== !!n.a, id);
  }
  // no tag nobody gives or nobody asks for
  for (const t of tags) {
    assert.ok(Object.values(s.cards).some((c) => c.g?.includes(t)), `${t}: nobody gives it`);
    assert.ok(Object.values(s.cards).some((c) => c.n?.some((n) => n.t === t)), `${t}: nobody needs it`);
  }
});

test('every pack can destroy monsters, remove Spells/Traps and hold cards that replace themselves', () => {
  for (const p of d.packs) {
    const n = (role: string) => p.cards.filter((id) => roles(id).includes(role)).length;
    assert.ok(n('kill') >= 2, `${p.id}: ${n('kill')} removal`);
    assert.ok(n('st') >= 1, `${p.id}: no Spell/Trap removal`);
    assert.ok(n('plus') >= 2, `${p.id}: ${n('plus')} that replace themselves`);
    assert.ok(['aggro', 'big', 'control', 'burn'].includes(p.style));
  }
  assert.ok(d.packs.filter((p) => p.easy).length >= 6);
});

test('formulas: two different packs, three bridge cards that belong to them, at least two for every pack', () => {
  const pairs = new Set<string>();
  for (const f of d.synergy.formulas) {
    assert.notEqual(f.packs[0], f.packs[1]);
    assert.ok(f.packs.every((p) => d.packs.some((x) => x.id === p)), f.id);
    pairs.add([...f.packs].sort().join('+'));
    assert.equal(new Set(f.cards).size, 3, f.id);
    // each works with cards of both packs together
    const both = f.packs.flatMap((p) => d.packs.find((x) => x.id === p)!.cards);
    for (const id of f.cards) assert.ok(S.linksIn(d, id, both).length >= 3 || roles(id).length > 0, `${f.id}: ${d.cards.get(id)!.name_en}`);
    assert.ok(f.how_vi.length <= 80 && f.how_en.length <= 90, `${f.id}: too long for a phone`);
  }
  assert.equal(pairs.size, d.synergy.formulas.length);
  assert.equal(new Set(d.synergy.formulas.map((f) => f.name_vi)).size, d.synergy.formulas.length);
  for (const p of d.packs) assert.ok(d.synergy.formulas.filter((f) => f.packs.includes(p.id)).length >= 2, `${p.id}: too few partners`);
});

test('cards work together as their texts say', () => {
  const w = (a: string, b: string) => S.works(d, byName(a), byName(b));
  for (const [a, b] of [
    ['Mystic Tomato', 'Spirit Reaper'], ['Giant Rat', 'Nimble Momonga'], ['Skill Drain', 'Goblin Attack Force'], ['Book of Taiyou', 'Man-Eater Bug'],
    ['Metamorphosis', 'Scapegoat'], ['Soul Exchange', 'Zaborg the Thunder Monarch'], ['Mountain', 'Luster Dragon'], ['Armed Samurai - Ben Kei', 'Axe of Despair'],
    ['Dimension Fusion', 'Strike Ninja'], ['Wave-Motion Cannon', 'Threatening Roar'], ['Mask of Darkness', 'Sakuretsu Armor'],
  ]) {
    assert.ok(w(a, b) && w(b, a), `${a} + ${b}`);
  }
  // the ATK cap of a recruiter, another Attribute, and nothing in common
  assert.ok(!w('Mystic Tomato', 'Giant Rat'));
  assert.ok(!w('Giant Rat', 'Gemini Elf'));
  assert.ok(!w('Smashing Ground', 'Luster Dragon'));
  // copies of a card do not count as its partners
  assert.deepEqual(S.linksIn(d, byName('Giant Germ'), deckOf('Giant Germ', 'Giant Germ')), []);
});

test('check-up: a pile of attackers is aggro and lacks Spell/Trap removal; a burn deck needs no attackers', () => {
  const beat = S.deckCheck(d, deckOf('Goblin Attack Force', 'Giant Orc', 'Luster Dragon', 'Insect Knight', 'Archfiend Soldier', 'Gemini Elf', 'Axe of Despair', 'Smashing Ground', 'Sakuretsu Armor', 'Mystic Tomato', 'Giant Rat', 'Spear Dragon', 'Big Bang Shot', 'Enraged Battle Ox', 'Berserk Gorilla'));
  assert.equal(beat.style, 'aggro');
  assert.equal(beat.lacks[0], 'st');
  assert.ok(!beat.lacks.includes('threat') && !beat.tooBig);
  const burn = S.deckCheck(d, deckOf('Stealth Bird', 'Des Koala', 'Ookazi', 'Hinotama', 'Just Desserts', 'Secret Barrel', 'Wave-Motion Cannon', 'Tremendous Fire', 'Solar Flare Dragon', 'Bowganian', 'Giant Germ', 'Spirit Reaper'));
  assert.equal(burn.style, 'burn');
  assert.ok(!burn.lacks.includes('threat') || burn.roles.find((r) => r.id === 'threat')!.want <= 1);
  const heavy = S.deckCheck(d, deckOf('Summoned Skull', 'Blue-Eyes White Dragon', 'Buster Blader', 'Jinzo', 'Gemini Elf', 'Luster Dragon', 'Smashing Ground', 'Book of Moon', 'Axe of Despair', 'Trap Hole'));
  assert.ok(heavy.tooBig && heavy.big === 4);
});

test('every opening brings removal and a card that replaces itself; the finished deck lacks little', () => {
  let lacks = 0;
  let st = 0;
  for (const seed of SEEDS.slice(0, 80)) {
    const run = draft(seed, mixer, (r) => {
      assert.ok(r.screen.type === 'start_pack');
      const own = r.screen.link ? r.screen.opened!.slice(0, -1) : r.screen.opened!;
      const pack = d.packs.find((p) => p.id === r.packPicks!.at(-1))!;
      for (const role of ['kill', 'plus']) assert.ok(own.some((c) => roles(c.base).includes(role)), `seed ${seed}: ${pack.id} without ${role}`);
    });
    const check = S.deckCheck(d, run.deck);
    lacks += check.lacks.length;
    st += check.roles.find((r) => r.id === 'st')!.have;
  }
  assert.ok(lacks / 80 < 0.8, `jobs missing per deck: ${lacks / 80}`);
  assert.ok(st / 80 >= 2.5, `Spell/Trap removal per deck: ${st / 80}`);
});

test('a mixed draft holds together: most cards work with three others', () => {
  let home = 0;
  let formulas = 0;
  for (const seed of SEEDS.slice(0, 80)) {
    const run = draft(seed, mixer);
    home += run.deck.filter((c) => S.linksIn(d, c.base, run.deck).length >= 3).length / run.deck.length;
    formulas += S.formulasDone(d, R.packCounts(run).keys()).length;
  }
  assert.ok(home / 80 > 0.64, `share of cards at home: ${home / 80}`);
  assert.ok(formulas / 80 >= 1.5, `formulas per mixed draft: ${formulas / 80}`);
});

test('the first round always shows two easy packs', () => {
  for (const seed of SEEDS) {
    let run = R.newRun(d, seed);
    for (let i = 0; i < 3; i++) {
      assert.ok(run.screen.type === 'start_pack');
      assert.ok(run.screen.offers.filter((id) => d.packs.find((p) => p.id === id)!.easy).length >= 2, `seed ${seed}`);
      run = R.packReroll(run, d);
    }
  }
});

test('the first reward and the first shop card help the deck', () => {
  let good = 0;
  let n = 0;
  for (const seed of SEEDS.slice(0, 60)) {
    const run = draft(seed, mixer);
    const check = S.deckCheck(d, run.deck);
    const bridge = S.bridgeCards(d, run.packPicks!);
    const score = (id: number) => S.fitScore(d, run.deck, check, bridge, id);
    for (const offers of [rewardOffers(d, run.deck, 2, 'fight', makeRng(seed), undefined, 3, 0, run.packPicks), shopStock(d, run.deck, 2, makeRng(seed + 1), 0, run.packPicks)]) {
      n++;
      if (offers[0].poly || score(offers[0].card.base) >= 4) good++;
    }
  }
  assert.ok(good / n > 0.9, `${good}/${n}`);
});

test('the reason under a card: a formula of the packs, a job that is missing, or how many cards it works with', () => {
  const deck = deckOf('Goblin Attack Force', 'Luster Dragon', 'Gemini Elf', 'Insect Knight', 'Archfiend Soldier', 'Smashing Ground', 'Sakuretsu Armor', 'Mystic Tomato', 'Giant Rat', 'Shining Angel', 'Giant Germ', 'Trap Hole', 'Spear Dragon', 'Giant Orc', 'Book of Moon');
  assert.deepEqual(S.whyFits(d, deck, byName('Dust Tornado')), { k: 'role', role: 'st' });
  assert.deepEqual(S.whyFits(d, deck, byName('Gyaku-Gire Panda'), ['zoo', 'burn']), { k: 'formula', id: 'burn+zoo' });
  const big = S.whyFits(d, deck, byName('Big Bang Shot'));
  assert.ok(big?.k === 'links' && big.n >= 6);
  assert.equal(S.whyFits(d, deck, byName('Solemn Wishes')), null);
});
