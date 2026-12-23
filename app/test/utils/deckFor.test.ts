import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { buildCube, tasteOf } from '../../src/draft/cup.ts';
import { buildFor, type OwnedCard } from '../../src/utils/deckFor.ts';
import { makeRng } from '../../src/journey/rng.ts';

const read = (f: string) => JSON.parse(readFileSync(new URL(`../../../data/${f}`, import.meta.url), 'utf8'));
type Raw = { id: number; name_en: string; type: number; level: number; atk: number; def: number; race: number; attribute: number; limit_strict: number };
const cat: Raw[] = read('catalog.json').cards;
const by = new Map(cat.map((c) => [c.id, c]));
const cube = buildCube(read('draft/cube.json'), cat);
const own = (c: Raw, copies: number): OwnedCard => ({ art: c.id, id: c.id, copies: Math.min(copies, c.limit_strict), type: c.type, level: c.level, atk: c.atk, def: c.def, race: c.race, attribute: c.attribute });
const all = cat.map((c) => own(c, 3));
const people = Object.keys(read('draft/cube.json').tastes);

function check(deck: number[], owned: OwnedCard[], size = 40) {
  assert.equal(deck.length, size);
  for (const id of new Set(deck)) {
    const o = owned.find((c) => c.art === id)!;
    assert.ok(o && deck.filter((x) => x === id).length <= o.copies, `${by.get(id)?.name_en} ${deck.filter((x) => x === id).length}/${o?.copies}`);
    assert.ok(!(o.type & 0xc0), 'no Fusion and no Ritual in the Main Deck');
  }
}

test('with every card in the box each duelist builds a legal deck that looks like them', () => {
  const race = { ryuzaki: 65536, haga: 2048, kaiba: 8192, bonz: 16, keith: 32, honda: 1, arkana: 2, panik: 8 } as Record<string, number>;
  const seen = new Set<string>();
  for (const who of people) {
    const { main, star } = buildFor(cube, tasteOf(cube, who), all);
    check(main, all);
    const monsters = main.map((id) => by.get(id)!).filter((c) => c.type & 1);
    assert.ok(monsters.length >= 19 && monsters.length <= 26, `${who} ${monsters.length} monsters`);
    assert.ok(monsters.filter((c) => c.level > 4).length <= 9, `${who} ${monsters.filter((c) => c.level > 4).length} high`);
    if (race[who]) assert.ok(monsters.filter((c) => c.race === race[who]).length >= 12, `${who}: ${monsters.filter((c) => c.race === race[who]).length} of the type`);
    assert.ok(star && main.includes(star));
    seen.add(main.join());
  }
  assert.ok(seen.size >= 30, `${seen.size} different decks`);
});

test('small collections: only what is there, and what there is', () => {
  const rng = makeRng(5);
  for (let i = 0; i < 24; i++) {
    const n = 45 + rng.int(0, 300);
    const box = rng.shuffle(cat.filter((c) => c.limit_strict > 0)).slice(0, n).map((c) => own(c, rng.int(1, 3)));
    const { main, extra } = buildFor(cube, tasteOf(cube, people[i % people.length]), box);
    const most = box.filter((c) => !(c.type & 0xc0) && !(c.type & 0x2000000 && !cube.cards.has(c.id))).reduce((a, c) => a + c.copies, 0);
    check(main, box, Math.min(40, most));
    assert.ok(extra.every((id) => by.get(id)!.type & 0x40) && extra.length <= 15);
  }
  const few = all.filter((c) => c.type & 1 && !(c.type & 0xc0)).slice(0, 5);
  assert.ok(buildFor(cube, tasteOf(cube, 'kaiba'), few).main.length <= 15);
  assert.deepEqual(buildFor(cube, tasteOf(cube, 'kaiba'), []).main, []);
});

test('no chaos without light and darkness', () => {
  const { main } = buildFor(cube, tasteOf(cube, 'kajiki'), all);
  assert.ok(!main.includes(72989439) || (main.filter((id) => by.get(id)!.attribute === 16).length >= 5 && main.filter((id) => by.get(id)!.attribute === 32).length >= 5));
});
