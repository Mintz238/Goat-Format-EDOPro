import raw from '../../../data/draft/cube.json';
import type { CardEntry } from '../types';
import { buildCube, type Cube, type RawCube } from './cup.ts';

let cached: { cards: readonly CardEntry[]; cube: Cube } | null = null;
export function getCube(cards: readonly CardEntry[]): Cube {
  if (cached?.cards !== cards) cached = { cards, cube: buildCube(raw as unknown as RawCube, cards) };
  return cached.cube;
}
