import type { JourneyRun, MapNode } from '../journey/types';
import { availableNodes } from '../journey/run';

/** What the Journey map draws: where nodes sit (in %), which can be entered, reached or were walked. */
export function mapModel(run: JourneyRun) {
  const floors = run.map.length;
  const all = run.map.flat();
  const pos = (n: MapNode) => {
    const count = run.map[n.floor - 1].length;
    return { x: ((n.floor - 0.5) / floors) * 100, y: ((n.index + 0.5) / count) * 100 };
  };
  const nextNodes = availableNodes(run);
  const avail = new Set(nextNodes.map((n) => n.id));
  const visited = new Set(run.path);
  const here = run.at ? all.find((n) => n.id === run.at) ?? null : null;
  // nodes still reachable from where the player stands; the others are dimmed
  const reach = new Set<string>();
  const queue = nextNodes.length ? [...avail] : here ? [...here.next] : run.map[0].map((n) => n.id);
  while (queue.length) {
    const id = queue.pop()!;
    if (reach.has(id)) continue;
    reach.add(id);
    const n = all.find((x) => x.id === id);
    if (n) queue.push(...n.next);
  }
  const links: { a: MapNode; b: MapNode; on: boolean; open: boolean }[] = [];
  for (const n of all)
    for (const id of n.next) {
      const b = run.map[n.floor]?.find((x) => x.id === id);
      if (b) links.push({ a: n, b, on: visited.has(n.id) && visited.has(b.id), open: (n.id === run.at || reach.has(n.id)) && reach.has(b.id) });
    }
  const curve = (a: MapNode, b: MapNode) => {
    const p = pos(a);
    const q = pos(b);
    const mx = (p.x + q.x) / 2;
    return `M ${p.x} ${p.y} C ${mx} ${p.y}, ${mx} ${q.y}, ${q.x} ${q.y}`;
  };
  return { floors, all, pos, nextNodes, avail, visited, here, reach, links, curve };
}
