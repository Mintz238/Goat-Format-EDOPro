import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadData, SEEDS } from './helper.ts';
import { makeRng } from '../../src/journey/rng.ts';
import { generateMap, nextChoices, findNode } from '../../src/journey/map.ts';

const d = loadData();
const spec = d.economy.map;

test('map has one row per floor with allowed node counts and kinds', () => {
  for (const seed of SEEDS) {
    const map = generateMap(d.economy, makeRng(seed));
    assert.equal(map.length, spec.floors.length);
    map.forEach((nodes, f) => {
      const fs = spec.floors[f];
      assert.ok(nodes.length >= 1 && nodes.length <= fs.nodes[1], `seed ${seed} floor ${f + 1}`);
      for (const n of nodes) {
        assert.equal(n.floor, fs.floor);
        assert.ok((fs.types as Record<string, number>)[n.kind] > 0, `${n.kind} not allowed on floor ${fs.floor}`);
      }
    });
    const last = map[map.length - 1];
    assert.equal(last.length, 1);
    assert.equal(last[0].kind, 'boss');
  }
});

test('links only go one floor forward, every node is reachable and can move on', () => {
  for (const seed of SEEDS) {
    const map = generateMap(d.economy, makeRng(seed));
    for (let f = 0; f < map.length; f++) {
      for (const n of map[f]) {
        if (f + 1 < map.length) {
          assert.ok(n.next.length >= 1 && n.next.length <= spec.max_edges_per_node, `seed ${seed} ${n.id}`);
          for (const id of n.next) assert.equal(findNode(map, id)!.floor, n.floor + 1);
        } else {
          assert.equal(n.next.length, 0);
        }
        if (f > 0) assert.ok(map[f - 1].some((p) => p.next.includes(n.id)), `seed ${seed} ${n.id} unreachable`);
      }
    }
  }
});

test('a floor with several nodes and several allowed kinds is never all one kind', () => {
  for (const seed of SEEDS) {
    const map = generateMap(d.economy, makeRng(seed));
    map.forEach((nodes, f) => {
      const allowed = Object.values(spec.floors[f].types).filter((w) => (w ?? 0) > 0).length;
      if (nodes.length >= 2 && allowed >= 2) assert.ok(new Set(nodes.map((n) => n.kind)).size >= 2, `seed ${seed} floor ${f + 1}`);
    });
  }
});

test('the run starts from a single node and then branches out', () => {
  for (const seed of SEEDS) {
    const map = generateMap(d.economy, makeRng(seed));
    assert.equal(map[0].length, 1, `seed ${seed}`);
    assert.equal(map[0][0].kind, 'fight');
    assert.equal(map[0][0].next.length, map[1].length, 'the start links to every floor-2 node');
  }
  const map = generateMap(d.economy, makeRng(5));
  assert.deepEqual(nextChoices(map, null), map[0]);
  const n = map[0][0];
  assert.deepEqual(nextChoices(map, n.id).map((x) => x.id), n.next);
});

test('a full journey map has 20-30 steps with regular fights, elites, and a final boss', () => {
  for (const seed of SEEDS) {
    const map = generateMap(d.economy, makeRng(seed));
    assert.ok(map.length >= 20 && map.length <= 30, `map length ${map.length}`);
    const fightFloors = map.filter((nodes) => nodes.some((n) => ['fight', 'elite', 'boss'].includes(n.kind))).length;
    assert.ok(fightFloors >= 12 && fightFloors <= map.length);
  }
});
