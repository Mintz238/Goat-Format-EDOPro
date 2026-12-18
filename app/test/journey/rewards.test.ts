import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadData, SEEDS } from './helper.ts';
import { makeRng } from '../../src/journey/rng.ts';
import { rankTemplates, rewardOffers, rewardTemplates, shopStock, similarity, bundleStock, bundleCards, linkedCards, canFuse, polyChance, isPoly } from '../../src/journey/rewards.ts';
import { cardTier, isExtraDeck, cardOf, ruleId } from '../../src/journey/cards.ts';
import type { RunCard } from '../../src/journey/types.ts';

const d = loadData();
const deckOf = (ids: number[]): RunCard[] => ids.map((base) => ({ base, mods: [] }));

test('similarity is 1 for the template itself and 0 for an unrelated deck', () => {
  const t = d.templates[0];
  assert.equal(similarity(d, deckOf([...t.main, ...t.extra]), t), 1);
  assert.equal(similarity(d, [], t), 0);
});

test('after the first pick, two rewards come from the two most similar templates', () => {
  const target = d.templates.find((t) => t.id === 'char:kaiba')!;
  const deck = deckOf(target.main);
  for (const seed of SEEDS.slice(0, 30)) {
    const ranked = rankTemplates(d, deck, makeRng(seed));
    assert.equal(ranked[0].id, 'char:kaiba');
    const chosen = rewardTemplates(d, deck, 1, makeRng(seed));
    assert.equal(chosen.length, 3);
    assert.equal(new Set(chosen).size, 3);
    const r = rankTemplates(d, deck, makeRng(seed));
    assert.deepEqual(chosen.slice(0, 2).map((t) => t.id), r.slice(0, 2).map((t) => t.id));
    const third = r.findIndex((t) => t.id === chosen[2].id);
    assert.ok(third >= 2 && third <= 5, `third template rank ${third + 1}`);
  }
});

test('reward offers: 3 different cards, one mod each, tiers follow the source', () => {
  const deck = deckOf(d.starter.main);
  for (const seed of SEEDS) {
    for (const source of ['fight', 'elite', 'boss', 'event'] as const) {
      const offers = rewardOffers(d, deck, seed % 2, source, makeRng(seed));
      assert.equal(offers.length, 3);
      assert.equal(new Set(offers.map((o) => ruleId(d, o.card.base))).size, 3);
      for (const o of offers) {
        assert.equal(o.card.mods.length, 1);
        assert.ok(!isExtraDeck(cardOf(d, o.card.base)));
        assert.equal(o.tier, cardTier(d, o.card));
        if (source === 'fight') assert.notEqual(o.tier, 'S');
      }
    }
  }
});

test('forced tier A (Blood Pact) gives tier-A cards when possible', () => {
  let a = 0;
  let total = 0;
  for (const seed of SEEDS) {
    for (const o of rewardOffers(d, deckOf(d.starter.main), 3, 'event', makeRng(seed), 'A')) {
      total++;
      if (o.tier === 'A') a++;
    }
  }
  assert.ok(a / total > 0.9, `${a}/${total}`);
});

test('shop sells priced cards and never tier S', () => {
  for (const seed of SEEDS) {
    const stock = shopStock(d, deckOf(d.starter.main), 2, makeRng(seed));
    assert.ok(stock.length >= 1 && stock.length <= d.economy.shop.cards_offered);
    for (const o of stock) {
      assert.notEqual(o.tier, 'S');
      assert.equal(o.price, d.economy.shop.card_price[o.tier]);
      assert.equal(o.sold, false);
    }
  }
});

test('fusion shop offers 2 bundles with materials, monster and spell', () => {
  for (const seed of SEEDS.slice(0, 50)) {
    const b = bundleStock(d, makeRng(seed));
    assert.equal(b.length, d.economy.fusion_shop.bundles_offered);
    for (const o of b) {
      assert.equal(o.price, o.kind === 'fusion' ? d.economy.fusion_shop.fusion_price : d.economy.fusion_shop.ritual_price);
      const cards = bundleCards(d, o);
      assert.ok(cards.some((c) => c.base === o.id));
      assert.ok(cards.length >= 2);
    }
  }
});

const LORD_OF_D = 17985575;
const FLUTE = 43973174;
const POLY = 24094653;

test('cards linked by name: owning Lord of D. makes the Flute show up more often, both ways', () => {
  const base = deckOf(d.starter.main);
  assert.ok(!linkedCards(d, base).includes(FLUTE));
  assert.ok(linkedCards(d, [...base, { base: LORD_OF_D, mods: [] }]).includes(FLUTE));
  assert.ok(linkedCards(d, [...base, { base: FLUTE, mods: [] }]).includes(LORD_OF_D));
  // owned already: not offered as a "link"
  assert.ok(!linkedCards(d, [...base, { base: LORD_OF_D, mods: [] }, { base: FLUTE, mods: [] }]).includes(FLUTE));
  const count = (deck: RunCard[]) => {
    let n = 0;
    for (const seed of SEEDS) n += rewardOffers(d, deck, 3, 'fight', makeRng(seed)).filter((o) => o.card.base === FLUTE).length;
    return n;
  };
  const without = count(base);
  const withLord = count([...base, { base: LORD_OF_D, mods: [] }]);
  console.log('Flute in rewards: without Lord of D.', without, 'with', withLord);
  assert.ok(withLord > without);
});

test('Polymerization: only with every material of a Fusion in the deck; 20% without it, 5% with it, halved per skip', () => {
  const f = d.bundles.fusion.find((b) => b.spells.length)!;
  const base = deckOf(d.starter.main).filter((c) => c.base !== POLY);
  const full = [...base, ...deckOf(f.materials)];
  const owned = [...full, ...deckOf([POLY])];
  assert.ok(!canFuse(d, base));
  assert.ok(!canFuse(d, [...base, ...deckOf(f.materials.slice(1))]));
  assert.ok(canFuse(d, full));
  assert.equal(polyChance(d, base, 0), 0);
  assert.equal(polyChance(d, full, 0), 0.2);
  assert.equal(polyChance(d, full, 1), 0.1);
  assert.equal(polyChance(d, full, 2), 0.05);
  assert.equal(polyChance(d, owned, 0), 0.05);
  assert.equal(polyChance(d, owned, 1), 0.025);
  const rate = (deck: RunCard[], skips: number) => {
    let n = 0;
    for (const seed of SEEDS) {
      const stock = shopStock(d, deck, 3, makeRng(seed), skips);
      const poly = stock.filter((o) => isPoly(d, o.card.base));
      assert.ok(poly.length <= 1);
      if (poly.length) {
        n++;
        assert.ok(poly[0].price > 0 && !poly[0].sold && poly[0].poly);
      }
    }
    return n / SEEDS.length;
  };
  const noFuse = rate(base, 0);
  const first = rate(full, 0);
  const skipped = rate(full, 2);
  const have = rate(owned, 0);
  console.log('shops selling Polymerization: cannot fuse', noFuse, 'first', first.toFixed(2), 'skipped twice', skipped.toFixed(2), 'owned', have.toFixed(2));
  assert.equal(noFuse, 0);
  assert.ok(first > 0.1 && first < 0.32, `first ${first}`);
  assert.ok(skipped < first / 2 + 0.05, `skipped ${skipped}`);
  assert.ok(have < first / 2, `owned ${have}`);
});

test('Polymerization never comes from rewards, events or links when the deck cannot fuse; a fight reward may carry it when it can', () => {
  const f = d.bundles.fusion.find((b) => b.spells.length)!;
  const base = deckOf(d.starter.main).filter((c) => c.base !== POLY);
  const full = [...base, ...deckOf(f.materials)];
  let withPoly = 0;
  for (const seed of SEEDS) {
    for (const src of ['fight', 'event'] as const) {
      assert.ok(!rewardOffers(d, base, 3, src, makeRng(seed), undefined, 5, 0).some((o) => isPoly(d, o.card.base)));
    }
    // an event reward (no polySkips) never carries it
    assert.ok(!rewardOffers(d, full, 3, 'event', makeRng(seed)).some((o) => isPoly(d, o.card.base)));
    // 3 offers, one of them replaced
    const offers = rewardOffers(d, full, 3, 'fight', makeRng(seed), undefined, 5, 0);
    assert.equal(offers.length, 3);
    const poly = offers.filter((o) => o.poly);
    assert.ok(poly.length <= 1);
    if (poly.length) {
      withPoly++;
      assert.ok(poly[0].card.mods.length > 0);
    }
  }
  const share = withPoly / SEEDS.length;
  console.log('fight rewards carrying Polymerization', share.toFixed(2));
  assert.ok(share > 0.1 && share < 0.32);
  for (const t of d.templates) assert.ok(!linkedCards(d, deckOf(t.main)).some((id) => isPoly(d, id)));
});
