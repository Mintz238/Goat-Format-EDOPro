import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { cardMatcher, fold } from '../../src/utils/cardSearch.ts';
import type { CardEntry } from '../../src/types.ts';

const cards = JSON.parse(fs.readFileSync(new URL('../../../data/catalog.json', import.meta.url), 'utf8')).cards as CardEntry[];
const find = (q: string) => {
  const m = cardMatcher(q)!;
  return cards
    .map((c) => ({ c, s: m(c) }))
    .filter((x) => x.s > 0)
    .sort((a, b) => b.s - a.s)
    .map((x) => x.c);
};

test('accents, capitals and hyphens do not matter', () => {
  assert.equal(fold('Tộc Rồng, Đá — “Blue-Eyes”'), 'toc rong da blue eyes');
  assert.equal(find('blue eyes white')[0].name_en, 'Blue-Eyes White Dragon');
  assert.equal(find('blueeyes white')[0].name_en, 'Blue-Eyes White Dragon');
  assert.ok(find("gravekeepers spy").some((c) => c.name_en === "Gravekeeper's Spy"));
});

test('the name comes before the text', () => {
  assert.equal(find('sangan')[0].name_en, 'Sangan');
  assert.match(find('dark magician')[0].name_en, /^Dark Magician/);
});

test('a type, an attribute or a level finds the cards that have it first', () => {
  const dragons = find('rồng');
  const own = cards.filter((c) => c.race & 0x2000 && c.type & 1).length;
  assert.ok(own > 20);
  assert.ok(dragons.slice(0, own).every((c) => c.race & 0x2000));
  assert.ok(find('rong').length >= dragons.length);
  const rocks = find('đá');
  assert.ok(rocks[0].race & 0x100 && !rocks.some((c) => c.name_en === 'Dark Magician'));
  const eight = find('rồng cấp 8');
  assert.ok(eight.slice(0, 3).every((c) => c.race & 0x2000 && c.level === 8));
  assert.ok(find('bẫy phản công').slice(0, 5).every((c) => c.type & 4 && c.type & 0x100000));
});

test('nothing typed, nothing filtered', () => {
  assert.equal(cardMatcher('   '), null);
  assert.equal(find('zzqqxx').length, 0);
});
