import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { answer, answeredCount, BOX, canToss, emptyMail, goalOf, heartsOf, isReady, LETTER_IDS, letterOf, morning, newCount, payOf, readyCount, steps, tell, toss, type MailCtx, type MailState, type News } from '../../src/mail/mail.ts';
import { WRITERS } from '../../src/mail/letters.ts';
import { REGIONS } from '../../src/journey/world.ts';

const read = (f: string) => JSON.parse(readFileSync(new URL(`../../../data/${f}`, import.meta.url), 'utf8'));
const people: { id: string; rank: number }[] = read('campaign.json').characters;
const ranks = Object.fromEntries(people.map((c) => [c.id, c.rank]));
const ctx = (o: Partial<MailCtx> = {}): MailCtx => ({ rank: 10, ranks, open: () => true, free: true, tribe: () => 20, puzzles: 24, raid: 78000, ...o });
const day = (n: number) => new Date(Date.UTC(2026, 0, 1 + n)).toISOString().slice(0, 10);
/** News that finishes any letter. */
const all: News[] = [
  { packs: 20 },
  ...(['campaign', 'free', 'journey', 'raid', 'puzzle', 'odd', 'draft'] as const).flatMap((mode) =>
    REGIONS.flatMap((r) => ['jonouchi', 'pegasus', 'yugi', 'judai'].map((foe): News => ({ duel: { mode, won: true, foe, land: r.id, boss: true, turns: 8, lp: 9000, hit: 5000, damage: 20000, traps: 20, spells: 20, slain: 20, summoned: 20, tribe: { 1: 20, 2048: 20 } } }))),
  ),
  { duel: { mode: 'free', won: true, turns: 30, lp: 100 } },
];

test('every letter has a writer, both languages, a real wish and fits its paper', () => {
  assert.equal(WRITERS.length, 32);
  assert.equal(new Set(WRITERS.map((w) => w.id)).size, 32);
  const cards = new Map<number, { type: number }>(read('catalog.json').cards.map((c: { id: number; type: number }) => [c.id, c]));
  for (const w of WRITERS) {
    assert.ok(ranks[w.id], w.id);
    assert.ok(cards.get(w.card)!.type & 1, `${w.id}: the card is a monster of the pool`);
    assert.notDeepEqual(w.letters[0].ask, w.letters[1].ask);
    for (const { ask, text, thanks } of w.letters) {
      for (const t of [text, thanks])
        for (const s of [t.vi, t.en]) {
          assert.ok(s.length > 20 && s.length <= 150, `${w.id}: ${s.length} "${s}"`);
          assert.ok(!s.includes('—') || w.id === 'paradox', s);
        }
      if (ask.k === 'land') assert.ok(REGIONS.some((r) => r.id === ask.land), ask.land);
      if (ask.k === 'beat') assert.ok(ranks[ask.foe] && ask.foe !== w.id, ask.foe);
      assert.ok(payOf(ask) >= 100 && payOf(ask) <= 600, `${w.id} ${payOf(ask)}`);
    }
  }
  assert.equal(new Set(WRITERS.flatMap((w) => w.letters.flatMap((x) => [x.text.vi, x.thanks.vi]))).size, 128);
});

test('the postman fills the box once a day, never with the impossible', () => {
  for (let seed = 0; seed < 300; seed++) {
    const poor = ctx({ rank: 1, open: () => false, free: false, tribe: () => 0, puzzles: 0, raid: 0 });
    const s = morning(emptyMail(), poor, day(seed), seed);
    assert.equal(s.box.length, BOX);
    assert.equal(new Set(s.box.map((l) => l.id.split(':')[0])).size, BOX);
    for (const l of s.box) {
      const { writer, def } = letterOf(l.id)!;
      assert.ok(ranks[writer.id] <= 3);
      assert.ok(!['land', 'beat', 'tribe', 'puzzle', 'raid'].includes(def.ask.k), def.ask.k);
    }
    assert.equal(morning(s, poor, day(seed), seed + 1), s, 'only once a day');
  }
});

test('a letter waits until it is done, and unknown ones are dropped', () => {
  const s = morning(emptyMail(), ctx(), day(0), 7);
  const next = morning(s, ctx(), day(1), 7);
  assert.deepEqual(next.box, s.box);
  const odd: MailState = { ...s, box: [{ id: 'nobody:0', day: day(0), done: 0 }, ...s.box.slice(1)] };
  const clean = morning(odd, ctx(), day(1), 7);
  assert.equal(clean.box.length, BOX);
  assert.ok(clean.box.every((l) => letterOf(l.id)));
});

test('one letter a day may go back, another takes its place', () => {
  const s = morning(emptyMail(), ctx(), day(0), 3);
  const t = toss(s, s.box[1].id, ctx(), day(0), 3);
  assert.equal(t.box.length, BOX);
  assert.equal(t.box[0], s.box[0]);
  assert.equal(t.box[2], s.box[2]);
  assert.notEqual(t.box[1].id.split(':')[0], s.box[1].id.split(':')[0]);
  assert.ok(!canToss(t, day(0)) && canToss(t, day(1)));
  assert.equal(toss(t, t.box[0].id, ctx(), day(0), 3), t);
});

test('news moves the letters it concerns', () => {
  const duel = (o: object): News => ({ duel: { mode: 'free', won: true, ...o } as never });
  assert.equal(steps({ k: 'land', land: 'sea' }, duel({ land: 'sea' })), 1);
  assert.equal(steps({ k: 'land', land: 'sea' }, duel({ land: 'sea', won: false })), 0);
  assert.equal(steps({ k: 'quick', n: 8 }, duel({ turns: 8 })), 1);
  assert.equal(steps({ k: 'quick', n: 8 }, duel({ turns: 9 })), 0);
  assert.equal(steps({ k: 'quick', n: 8 }, duel({ mode: 'puzzle', turns: 1 })), 0, 'an endgame is no quick win');
  assert.equal(steps({ k: 'brink', n: 1000 }, duel({ lp: 1000 })), 1);
  assert.equal(steps({ k: 'hit', n: 3000 }, duel({ won: false, hit: 3100 })), 1, 'a hit counts in a lost duel');
  assert.equal(steps({ k: 'raid', n: 3000 }, duel({ mode: 'raid', won: false, damage: 1200 })), 1200);
  assert.equal(steps({ k: 'raid', n: 3000 }, duel({ damage: 1200 })), 0);
  assert.equal(steps({ k: 'free', n: 2 }, duel({ mode: 'journey' })), 0);
  const s: MailState = { ...emptyMail(), box: [{ id: 'espa_roba:0', day: day(0), done: 0 }] };
  const a = tell(s, duel({ won: false, traps: 3 }));
  assert.equal(a.state.box[0].done, 3);
  assert.deepEqual(a.ready, []);
  const b = tell(a.state, duel({ traps: 9 }));
  assert.equal(b.state.box[0].done, 5);
  assert.deepEqual(b.ready, ['espa_roba:0']);
  assert.equal(readyCount(b.state), 1);
  assert.equal(tell(b.state, duel({ traps: 9 })).state, b.state, 'a finished letter stays as it is');
});

test('playing every day: every letter comes, every friend sends their card once', () => {
  let s = emptyMail();
  const cards: number[] = [];
  let days = 0;
  while (s.gifts.length < WRITERS.length && days < 200) {
    s = morning(s, ctx(), day(days++), 11);
    for (const n of all) s = tell(s, n).state;
    for (const l of [...s.box]) {
      assert.ok(isReady(l), `${l.id} cannot be finished: ${l.done}/${goalOf(letterOf(l.id)!.def.ask)}`);
      const r = answer(s, l.id);
      s = r.state;
      assert.ok(r.reply!.dp > 0);
      if (r.reply!.card) cards.push(r.reply!.card);
    }
  }
  assert.equal(cards.length, 32);
  assert.ok(LETTER_IDS.every((id) => s.sent[id]));
  assert.ok(days <= 26, `${days} days`);
  assert.equal(heartsOf(s, 'kaiba'), 2);
  assert.ok(answeredCount(s) >= 64);
});

test('a reply cannot be opened early or twice', () => {
  const s = morning(emptyMail(), ctx(), day(0), 5);
  assert.equal(answer(s, s.box[0].id).reply, null);
  let t = s;
  for (const n of all) t = tell(t, n).state;
  const r = answer(t, t.box[0].id);
  assert.ok(r.reply);
  assert.equal(answer(r.state, t.box[0].id).reply, null);
});

test('a letter of another version is dropped, on the same day too', () => {
  const s = morning(emptyMail(), ctx(), day(0), 5);
  const odd = { ...s, box: [{ id: 'nobody:7', day: day(0), done: 0 }, ...s.box.slice(1)] };
  assert.equal(newCount(odd), s.box.length - 1);
  const t = morning(odd, ctx(), day(0), 5);
  assert.equal(t.box.length, s.box.length);
  assert.ok(t.box.every((l) => letterOf(l.id)));
  assert.equal(morning(t, ctx(), day(0), 5), t);
});
