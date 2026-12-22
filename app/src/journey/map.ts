// Random branching map: floors from economy.map.floors, links only go to the next floor (no going back).

import type { EconomyFile, FloorSpec, MapNode, NodeKind } from './types.ts';
import type { Rng } from './rng.ts';

export const nodeId = (floor: number, index: number) => `${floor}-${index}`;

export function generateMap(eco: EconomyFile, rng: Rng): MapNode[][] {
  return makeFloors({ ...eco.map }, rng);
}

/** Draws the floors of `spec` (their numbers are absolute) and links them; `before`: floors already on the map,
 * whose last nodes get links to every node of the first new floor. */
export function makeFloors(spec: { floors: FloorSpec[]; max_edges_per_node: number }, rng: Rng, before: MapNode[][] = []): MapNode[][] {
  const maxEdges = Math.max(1, spec.max_edges_per_node);
  const floors: MapNode[][] = [];
  let prevCount = 0;
  for (const f of spec.floors) {
    let count = rng.int(f.nodes[0], f.nodes[1]);
    // every node of this floor needs a link from the previous floor
    if (prevCount > 0) count = Math.min(count, prevCount * maxEdges);
    count = Math.max(1, count);
    const nodes: MapNode[] = [];
    for (let i = 0; i < count; i++) {
      const kind = (rng.weighted(f.types) ?? 'fight') as NodeKind;
      nodes.push({ id: nodeId(f.floor, i), floor: f.floor, index: i, kind, next: [] });
    }
    // a floor with several nodes and several allowed kinds offers a real choice: not all the same kind
    const kinds = Object.keys(f.types).filter((k) => (f.types[k as NodeKind] ?? 0) > 0) as NodeKind[];
    if (count >= 2 && kinds.length >= 2 && nodes.every((n) => n.kind === nodes[0].kind)) {
      const others: Partial<Record<NodeKind, number>> = {};
      for (const k of kinds) if (k !== nodes[0].kind) others[k] = f.types[k];
      rng.pick(nodes).kind = (rng.weighted(others) ?? kinds.find((k) => k !== nodes[0].kind)!) as NodeKind;
    }
    floors.push(nodes);
    prevCount = count;
  }
  for (let f = 0; f + 1 < floors.length; f++) link(floors[f], floors[f + 1], maxEdges, rng);
  for (const nodes of floors) for (const n of nodes) n.next.sort();
  if (before.length && floors.length) for (const n of before[before.length - 1]) n.next = floors[0].map((x) => x.id);
  return floors;
}

function link(from: MapNode[], to: MapNode[], maxEdges: number, rng: Rng) {
  const a = from.length;
  const b = to.length;
  const near = (i: number) => (a === 1 ? Math.floor((b - 1) / 2) : Math.round((i * (b - 1)) / (a - 1)));
  const add = (n: MapNode, j: number) => {
    const id = to[j].id;
    if (!n.next.includes(id)) n.next.push(id);
  };
  // 1. each node links to the node at the same relative position
  from.forEach((n, i) => add(n, near(i)));
  // 2. each node of the next floor gets at least one incoming link (closest node with room)
  for (let j = 0; j < b; j++) {
    if (from.some((n) => n.next.includes(to[j].id))) continue;
    const byDistance = from
      .map((n, i) => ({ n, d: Math.abs(near(i) - j) }))
      .filter((x) => x.n.next.length < maxEdges)
      .sort((x, y) => x.d - y.d);
    add((byDistance[0] ?? { n: from[0] }).n, j);
  }
  // 3. a few extra branches to a neighbouring node
  for (const [i, n] of from.entries()) {
    if (n.next.length >= maxEdges || rng.next() >= 0.4) continue;
    const j = Math.min(b - 1, Math.max(0, near(i) + (rng.next() < 0.5 ? -1 : 1)));
    add(n, j);
  }
}

export function findNode(map: MapNode[][], id: string): MapNode | undefined {
  const floor = Number(id.split('-')[0]);
  return map[floor - 1]?.find((n) => n.id === id);
}

/** Nodes the player may enter next: any node of floor 1 at the start, otherwise the links of the current node. */
export function nextChoices(map: MapNode[][], at: string | null): MapNode[] {
  if (at === null) return map[0] ?? [];
  const cur = findNode(map, at);
  if (!cur) return [];
  return cur.next.map((id) => findNode(map, id)).filter((n): n is MapNode => !!n);
}

export const lastFloor = (map: MapNode[][]) => map.length;
