import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadData, SEEDS } from './helper.ts';
import { makeRng } from '../../src/journey/rng.ts';
import { rankTemplates, rewardOffers, rewardTemplates, shopStock, similarity, bundleStock, bundleCards, linkedCards, canFuse } from '../../src/journey/rewards.ts';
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

test('Polymerization: any shop may sell it once the deck holds all materials of a Fusion', () => {
  const f = d.bundles.fusion.find((b) => b.spells.length)!;
  const base = deckOf(d.starter.main);
  const full = [...base, ...deckOf(f.materials)];
  assert.ok(!canFuse(d, base));
  assert.ok(!canFuse(d, [...base, ...deckOf(f.materials.slice(1))]));
  assert.ok(canFuse(d, full));
  let withPoly = 0;
  for (const seed of SEEDS) {
    assert.ok(!shopStock(d, base, 3, makeRng(seed)).some((o) => o.card.base === POLY));
    const stock = shopStock(d, full, 3, makeRng(seed));
    const poly = stock.filter((o) => o.card.base === POLY);
    assert.ok(poly.length <= 1);
    if (poly.length) {
      withPoly++;
      assert.ok(poly[0].price > 0 && !poly[0].sold);
    }
  }
  const share = withPoly / SEEDS.length;
  console.log('shops selling Polymerization', share.toFixed(2));
  assert.ok(share > 0.1 && share < 0.7, 'a chance, not every shop');
});
