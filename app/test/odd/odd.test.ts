import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { loadData } from '../journey/helper.ts';
import { buildCube } from '../../src/draft/cup.ts';
import * as O from '../../src/odd/odd.ts';

const read = (p: string) => JSON.parse(readFileSync(new URL(`../../../data/${p}`, import.meta.url), 'utf8'));
const cards = read('catalog.json').cards;
const people = (read('campaign.json').characters as any[]).filter((c) => !c.is_mystery_boss);
const ctx: O.OddCtx = {
  cards: new Map(cards.map((c: any) => [c.id, c])),
  cube: buildCube(read('draft/cube.json'), cards),
  data: loadData(),
  foes: people.map((c) => ({ id: c.id, rank: c.rank })),
  deckOf: (id) => { const t = people.find((c) => c.id === id)!.tier_decks['3']; return { main: t.deck_main_strict, extra: t.deck_extra_strict }; },
};
const own = ctx.deckOf('yugi');
const days = Array.from({ length: 60 }, (_, i) => new Date(Date.UTC(2026, 11, 20 + i)).toISOString().slice(0, 10));

test('the calendar: every game once in twelve days, never twice running, the same for everybody', () => {
  const list = days.map((d) => O.oddOf(d).id);
  for (let i = 1; i < list.length; i++) assert.notEqual(list[i], list[i - 1], days[i]);
  const start = days.findIndex((d) => O.dayNumber(d) % 12 === 0);
  for (let i = start; i + 12 <= 60; i += 12) assert.equal(new Set(list.slice(i, i + 12)).size, 12);
  assert.equal(O.dayNumber('1970-01-02'), 1);
});

test('every game of every day has decks of 40 and more, cards of the pool, no card too often, clean rule texts', () => {
  for (const day of days.slice(0, 24))
    for (const def of O.ODDS) {
      const d = O.oddDay(ctx, day, def.id);
      assert.equal(d.offers.length, def.choice ? 3 : 0);
      assert.ok(!d.offers.includes(def.choice === 'tribe' ? d.foeClan : d.foe));
      for (const pick of def.choice ? d.offers : [undefined])
        for (const lang of ['vi', 'en'] as const) {
          const x = O.oddDuel(ctx, d, { pick, own, lang, try: 1 });
          for (const deck of [x.me, x.foe]) {
            assert.ok(deck.main.length >= 40 && deck.main.length <= 60, `${def.id} ${pick} ${deck.main.length}`);
            for (const id of new Set([...deck.main, ...deck.extra])) {
              const c = ctx.cards.get(id)!;
              assert.ok(c, `${def.id} ${id}`);
              assert.ok([...deck.main, ...deck.extra].filter((y) => y === id).length <= c.limit_strict, `${def.id} ${pick} ${(c as any).name_en}`);
            }
            for (const id of deck.main) assert.ok(!(ctx.cards.get(id)!.type & 0x40));
          }
          const rules = [...x.playerRules, ...x.botRules];
          for (const r of rules) assert.ok(r.name && !/[{}]|undefined|NaN/.test(r.name + r.text), r.text);
          assert.equal(new Set([...rules, ...x.systemRules].map((r) => r.code)).size, rules.length + x.systemRules.length);
          assert.equal(x.systemRules.length, rules.length ? 1 : 0);
        }
    }
});

test('the rules of the games are what their texts say', () => {
  const at = (id: string, o = {}) => O.oddDuel(ctx, O.oddDay(ctx, '2026-12-23', id), { own, lang: 'vi', ...o });
  const d = O.oddDay(ctx, '2026-12-23', 'swap');
  assert.deepEqual([at('swap').me, at('swap').foe], [ctx.deckOf(d.foe), own]);
  assert.deepEqual([at('mirror').me, at('mirror').foe], [own, own]);
  assert.equal(at('sudden').lp, 2000);
  assert.equal(at('rich').hand, 4);
  assert.deepEqual([at('roles').playerRules.length, at('roles').botRules.length], [1, 1]);
  assert.equal(at('lands').botRules.length, 2);
  const mon = (deck: O.Deck) => deck.main.map((id) => ctx.cards.get(id)!).filter((c) => c.type & 1);
  assert.ok(mon(at('plain').me).every((c) => c.type & 0x10));
  assert.ok(mon(at('giants').foe).every((c) => c.level >= 5));
  assert.ok(at('mines').me.main.filter((id) => ctx.cards.get(id)!.type & 4).length > 20);
  assert.ok(mon(at('flip').me).filter((c) => c.type & 0x200000).length >= 20);
  assert.notDeepEqual(at('chaos').me, at('chaos').foe);
  assert.notDeepEqual(at('chaos').me, at('chaos', { try: 1 }).me);
  assert.deepEqual(at('chaos').me, at('chaos').me);
});

test('pay and stamps: once a day in full, a stamp once, the album at the end', () => {
  const today = '2026-12-23';
  const id = O.oddOf(today).id;
  let s = O.emptyOdd();
  assert.ok(O.oddOpen(s, id, today));
  const other = O.ODDS.find((o) => o.id !== id)!.id;
  assert.ok(!O.oddOpen(s, other, today));
  let r = O.oddPlayed(s, id, today, false);
  assert.deepEqual([r.gain.dp, r.state.stamps.length, r.state.plays], [20, 0, 1]);
  r = O.oddPlayed(r.state, id, today, true);
  assert.deepEqual([r.gain.dp, r.gain.first, r.gain.stamp, r.gain.album], [600, true, true, false]);
  r = O.oddPlayed(r.state, id, today, true);
  assert.deepEqual([r.gain.dp, r.gain.first, r.gain.stamp], [60, false, false]);
  s = { ...r.state, stamps: O.ODDS.map((o) => o.id).filter((x) => x !== id) };
  r = O.oddPlayed(s, id, today, true);
  assert.deepEqual([r.gain.dp, r.gain.album], [60 + 200 + 3000, true]);
  assert.ok(O.oddOpen(r.state, other, today));
});
