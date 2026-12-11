import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { buildJourneyData } from '../../src/journey/load.ts';
import type { JourneyRawData } from '../../src/journey/load.ts';
import type { JourneyData } from '../../src/journey/types.ts';

const DATA = fileURLToPath(new URL('../../../data/', import.meta.url));
const read = (name: string) => JSON.parse(readFileSync(DATA + name, 'utf8'));

let cached: JourneyData | null = null;

export function loadData(): JourneyData {
  if (cached) return cached;
  const raw: JourneyRawData = {
    starter: read('journey/starter.json'),
    economy: read('journey/economy.json'),
    modifiers: read('journey/modifiers.json'),
    events: read('journey/events.json'),
    enemies: read('journey/enemies.json'),
    templates: read('journey/templates.json'),
    bundles: read('journey/fusion_bundles.json'),
    tags: read('journey/card_tags.json'),
    env: read('journey/environments.json'),
  };
  cached = buildJourneyData(raw, read('catalog.json').cards);
  return cached;
}

export const SEEDS = Array.from({ length: 200 }, (_, i) => (i * 2654435761) >>> 0);

export const ID = {
  potOfGreed: 55144522,
  battleOx: 5053103, // Normal, Level 4
  summonedSkull: 70781052, // Normal, Level 6
  darkMagician: 46986414, // Normal, Level 7
  asuraPriest: 2134346, // Spirit
  amplifier: 303660, // Equip Spell
};
