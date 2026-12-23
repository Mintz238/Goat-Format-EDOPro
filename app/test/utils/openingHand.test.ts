import { test } from 'node:test';
import assert from 'node:assert/strict';
import { chanceToSee, easy, handOdds, judge, shuffled, type HandCard } from '../../src/utils/openingHand.ts';

const m = (level: number, special = false): HandCard => ({ id: level, name: '', kind: 'm', level, special });
const s: HandCard = { id: 99, name: '', kind: 's', level: 0 };
const t: HandCard = { id: 98, name: '', kind: 't', level: 0 };
const near = (a: number, b: number, e = 0.0005) => assert.ok(Math.abs(a - b) < e, `${a} is not ${b}`);

test('chances match the known ones', () => {
  near(chanceToSee(40, 3, 5), 0.3376);
  near(chanceToSee(40, 1, 6), 0.15);
  near(chanceToSee(40, 3, 6), 0.3943);
  assert.equal(chanceToSee(3, 3, 5), 1);
});

test('odds of a hand agree with many hands drawn at random', () => {
  const deck = [...Array(14).fill(m(4)), ...Array(4).fill(m(7)), m(8, true), ...Array(12).fill(s), ...Array(9).fill(t)];
  const o = handOdds(deck, 5);
  let seed = 5;
  const dice = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
  let stuck = 0;
  let all = 0;
  let good = 0;
  const n = 60000;
  for (let i = 0; i < n; i++) {
    const h = shuffled(deck, dice).slice(0, 5);
    if (!h.some(easy)) stuck++;
    if (h.every((c) => c.kind === 'm')) all++;
    if (h.some(easy) && h.some((c) => c.kind !== 'm')) good++;
  }
  near(o.stuck, stuck / n, 0.008);
  near(o.onlyMonsters, all / n, 0.008);
  near(o.good, good / n, 0.008);
});

test('a word about the hand', () => {
  assert.equal(judge([s, s, t, t, s]), 'nomonster');
  assert.equal(judge([m(7), s, t, m(8, true), s]), 'stuck');
  assert.equal(judge([m(4), m(4), m(3), m(7), m(4)]), 'allmonsters');
  assert.equal(judge([m(4), m(4), s, t, m(7)]), 'great');
  assert.equal(judge([m(4), s, s, s, m(7)]), 'fine');
});
