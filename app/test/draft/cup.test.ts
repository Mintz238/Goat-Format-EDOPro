import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as C from '../../src/draft/cup.ts';
import { launchDuel, type DuelHost } from '../../src/utils/duelLaunch.ts';
import { reportOf, sayTalk, VOICES } from '../../src/draft/talk.ts';

const read = (p: string) => JSON.parse(readFileSync(new URL(`../../../data/${p}`, import.meta.url), 'utf8'));
const catalog = read('catalog.json').cards as { id: number; name_en: string; type: number; level: number; race: number; attribute: number; limit_strict: number }[];
const cube = C.buildCube(read('draft/cube.json'), catalog);
const people = (read('campaign.json').characters as { id: string; rank: number }[]).map((c) => ({ id: c.id, rank: c.rank }));
const info = new Map(catalog.map((c) => [c.id, c]));
const cupOf = (seed: number, level: C.CupLevel = 1) => C.newCup(cube, { seed, level, now: '2026-12-23T00:00:00.000Z', foes: people });
/** Drafts with the hint and stops at the deck. */
function drafted(seed: number, level: C.CupLevel = 1) {
  let cup = cupOf(seed, level);
  while (cup.phase === 'draft') cup = C.take(cup, cube, C.hint(cup, cube));
  return cup;
}

test('the cube: known cards that stand on their own, enough of every kind', () => {
  for (const c of cube.cards.values()) {
    const i = info.get(c.id)!;
    assert.ok(i.limit_strict > 0 && !(i.type & (0x40 | 0x80)), i.name_en);
    assert.ok(c.n >= 1 && c.n <= i.limit_strict && c.p > 0 && c.p <= 100, i.name_en);
    assert.equal(C.isMonster(c), !(i.type & 6), i.name_en);
  }
  for (const [g, n] of Object.entries(C.PACK_MIX)) {
    const have = [...cube.cards.values()].filter((c) => c.g === g).reduce((a, c) => a + c.n, 0);
    assert.ok(have >= n * C.SEATS * C.ROUNDS, `${g} ${have}`);
  }
  for (const id of cube.extra) assert.ok(info.get(id)!.type & 0x40);
  assert.equal(cube.extra.length <= 15, true);
  for (const p of people) assert.ok(cube.tastes[p.id], p.id);
});

test('the packs: 24 of 16 cards with the same mix, no card more often than it may', () => {
  for (let seed = 1; seed <= 40; seed++) {
    const cup = cupOf(seed);
    const packs = [cup.packs, ...cup.later].flat();
    assert.equal(packs.length, 24);
    const count = new Map<number, number>();
    for (const p of packs) {
      assert.equal(p.length, C.PACK_SIZE);
      assert.equal(new Set(p).size, p.length, 'twins in one pack');
      for (const g of ['m', 'h', 's', 't'] as const) assert.equal(p.filter((id) => cube.cards.get(id)!.g === g).length, C.PACK_MIX[g]);
      for (const id of p) count.set(id, (count.get(id) ?? 0) + 1);
    }
    for (const [id, n] of count) assert.ok(n <= cube.cards.get(id)!.n);
    assert.equal(new Set(cup.seats.map((s) => s.id)).size, 8);
  }
  assert.deepEqual(cupOf(5), cupOf(5));
  assert.notDeepEqual(cupOf(5).packs, cupOf(6).packs);
});

test('passing: nothing is lost, packs go left, right, left', () => {
  let cup = cupOf(7);
  const all = [cup.packs, ...cup.later].flat(2).sort();
  for (let k = 0; cup.phase === 'draft'; k++) {
    const { round, pick } = cup;
    assert.equal(k, round * C.PICKS + pick);
    const mine = cup.packs[0];
    const next = C.take(cup, cube, [0, 1]);
    assert.deepEqual(next.seats[0].pool.slice(-2), mine.slice(0, 2));
    if (next.round === round && next.phase === 'draft') {
      const to = next.packs[C.nextSeat(round)];
      assert.deepEqual(to, mine.slice(2), 'the neighbour gets what I passed');
    }
    cup = next;
  }
  assert.ok(cup.seats.every((s) => s.pool.length === 48));
  assert.deepEqual(cup.seats.flatMap((s) => s.pool).sort(), all);
  assert.throws(() => C.take(cup, cube, [0, 1]));
  assert.throws(() => C.take(cupOf(7), cube, [0, 0]));
  assert.throws(() => C.take(cupOf(7), cube, [0]));
});

test('every seat gets a legal deck that looks like one', () => {
  for (let seed = 1; seed <= 25; seed++) {
    const cup = drafted(seed, (seed % 3) as C.CupLevel);
    for (let s = 0; s < 8; s++) {
      const deck = C.deckOf(cup, cube, s);
      assert.equal(deck.length, 40);
      const mon = deck.filter((id) => C.isMonster(cube.cards.get(id)!)).length;
      assert.ok(mon >= 17 && mon <= 27, `seat ${s} has ${mon} monsters`);
      for (const id of deck) assert.ok(deck.filter((x) => x === id).length <= info.get(id)!.limit_strict);
    }
  }
});

test('people draft what they like, and the better table drafts better', () => {
  let dragons = 0;
  let others = 0;
  let good = 0;
  let bad = 0;
  for (let seed = 1; seed <= 30; seed++) {
    const cup = C.newCup(cube, { seed, level: 1, now: '', foes: [{ id: 'mokuba', rank: 5 }, { id: 'bonz', rank: 5 }, { id: 'haga', rank: 5 }, { id: 'arkana', rank: 5 }, { id: 'honda', rank: 5 }, { id: 'keith', rank: 5 }, { id: 'kajiki', rank: 5 }] });
    let c = cup;
    while (c.phase === 'draft') c = C.take(c, cube, C.hint(c, cube));
    for (const s of c.seats.slice(1)) {
      const n = s.pool.filter((id) => cube.cards.get(id)!.race === 8192).length;
      if (s.id === 'mokuba') dragons += n;
      else others += n / 6;
    }
    const mean = (l: C.CupLevel) => {
      const d = drafted(seed, l);
      return d.seats.slice(1).reduce((a, _, i) => a + C.strength(cube, C.deckOf(d, cube, i + 1)), 0) / 7;
    };
    good += mean(2);
    bad += mean(0);
  }
  assert.ok(dragons > others * 2, `${dragons} ${others}`);
  assert.ok(good > bad, `${good} ${bad}`);
});

test('the cup: three duels to win, a loss ends it and the others play on', () => {
  let cup = C.startCup(drafted(3));
  assert.deepEqual(C.myMatch(cup), { round: 0, foe: 4 });
  for (let r = 0; r < 3; r++) {
    assert.equal(C.myMatch(cup)!.round, r);
    if (r === 1) assert.ok([1, 5].includes(C.myMatch(cup)!.foe));
    cup = C.settleMatch(cup, cube, true, 9);
  }
  assert.equal(cup.phase, 'over');
  assert.equal(C.champion(cup), 0);
  assert.deepEqual(C.prizeOf(cup), { dp: 1300, keep: 4, wins: 3 });
  assert.deepEqual(C.closeCup({ cup, stats: C.emptyStats() }), { cup: null, stats: { cups: 1, won: [0, 1, 0], duels: 3 } });

  const lost = C.settleMatch(C.settleMatch(C.startCup(drafted(4)), cube, true, 9), cube, false, 12);
  assert.equal(lost.phase, 'over');
  assert.deepEqual(lost.bracket.map((r) => r.length), [4, 2, 1]);
  assert.ok(lost.bracket.flat().every((m) => m.win === m.a || m.win === m.b));
  assert.notEqual(C.champion(lost), 0);
  assert.equal(C.prizeOf(lost).dp, 300);
  assert.equal(C.myMatch(lost), null);
  assert.throws(() => C.settleMatch(lost, cube, true, 1));
});

test('the deck: 40 cards or no cup; places that are not in the pool are ignored', () => {
  const cup = drafted(9);
  assert.throws(() => C.startCup(C.setDeck(cup, cup.deck.slice(1))));
  const all = C.setDeck(cup, [...Array(60).keys()]);
  assert.equal(all.deck.length, 48);
  assert.equal(C.startCup(all).phase, 'cup');
  assert.equal(C.deckOf(all, cube, 0).length, 48);
});

test('a saved cup is read safely', () => {
  const cup = drafted(2);
  assert.deepEqual(C.loadCup(JSON.parse(JSON.stringify(cup)), cube), cup);
  assert.equal(C.loadCup(null, cube), null);
  assert.equal(C.loadCup({ ...cup, v: 2 } as never, cube), null);
  const odd = structuredClone(cup);
  odd.seats[3].pool[0] = 1;
  assert.equal(C.loadCup(odd, cube), null);
});

test('talk: everybody has a voice, no blanks left', () => {
  const kinds = new Map<string, number>();
  for (let seed = 1; seed <= 60; seed++) {
    let cup = cupOf(seed);
    for (let k = 0; cup.phase === 'draft'; k++) {
      cup = C.take(cup, cube, k % 2 ? [0, 1] : C.hint(cup, cube));
      if (!cup.talk) continue;
      kinds.set(cup.talk.k, (kinds.get(cup.talk.k) ?? 0) + 1);
      for (const lang of ['vi', 'en'] as const) {
        const s = sayTalk(cup.talk, cup.seats[cup.talk.who].id, (id) => info.get(id)!.name_en, lang, k);
        assert.ok(s.length > 3 && !/[{}]|undefined/.test(s), s);
      }
    }
  }
  assert.deepEqual([...kinds.keys()].sort(), ['bomb', 'gift', 'idle', 'mine', 'scraps', 'stolen']);
  assert.ok(people.every((p) => VOICES.includes(p.id)), people.filter((p) => !VOICES.includes(p.id)).map((p) => p.id).join());
  for (let i = 0; i < 10; i++) for (const lang of ['vi', 'en'] as const) assert.ok(!/[{}]/.test(reportOf('A', 'B', 'C', 7, lang, i)));
});

test('nobody sits at the table twice', () => {
  for (let seed = 1; seed <= 200; seed++) {
    const ids = cupOf(seed, 2).seats.map((s) => s.id.replace(/_master$/, ''));
    assert.equal(new Set(ids).size, 8, ids.join());
  }
});

test('the duel: the opponent gets exactly the drafted deck, the rules and the replay of a Free Duel stay', async () => {
  const cup = C.startCup(drafted(12));
  const foe = C.myMatch(cup)!.foe;
  const files = new Map<string, string>();
  let cfg: Record<string, any> = {};
  const host: DuelHost = {
    info: async () => ({ platform: 'windows', goatDir: 'G', debug: false }),
    exists: async () => true,
    writeText: async (p, t) => void files.set(p, t),
    readText: async (p) => files.get(p) ?? null,
    remove: async () => {},
    cdb: async () => assert.fail('no database is needed'),
    startDuel: async (c) => ((cfg = c), JSON.stringify({ winner: 'player' })),
  };
  const deck = C.deckOf(cup, cube, foe);
  await launchDuel(host, { slot: 2, language: 'vi', mainIds: C.deckOf(cup, cube, 0), extraIds: cube.extra, sideIds: [], botName: 'B', botDeck: '', botDeckIds: { main: deck, extra: cube.extra }, botAi: 'GoatControl', botDifficulty: 7, matchMode: false, allowForbidden: false, autoSaveReplay: true });
  assert.equal(cfg.bot_deck, 'G/journey/bot.ydk');
  const lines = files.get('G/journey/bot.ydk')!.split(/\r?\n/);
  assert.deepEqual(lines.slice(lines.indexOf('#main') + 1, lines.indexOf('#extra')).map(Number), deck);
  assert.ok(!('bot_rule_cards' in cfg) && !cfg.no_check_deck && !cfg.extra_cdb);
  assert.equal(cfg.auto_save_replay, true);
});
