import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { buildJourneyData } from '../../src/journey/load.ts';
import type { JourneyRawData } from '../../src/journey/load.ts';
import type { JourneyData, JourneyRun } from '../../src/journey/types.ts';
import * as R from '../../src/journey/run.ts';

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
    packs: read('journey/packs.json'),
    traits: read('journey/traits.json'),
    bundles: read('journey/fusion_bundles.json'),
    tags: read('journey/card_tags.json'),
    links: read('journey/links.json'),
    synergy: read('journey/synergy.json'),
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

/** A new run with its starting packs opened (always the first offer): it stands on the starting-buff screen. */
export function draftedRun(seed: number, now?: string): JourneyRun {
  const d = loadData();
  let run = R.newRun(d, seed, now);
  while (run.screen.type === 'start_pack') run = R.packNext(R.packOpen(run, d, 0), d);
  while (run.screen.type === 'start_gift') run = R.giftPick(run, d, 0);
  return run;
}

/** draftedRun with the old fixed 25-card deck (no mods) and no sigils: for tests that count mods or look for given cards. */
export function plainRun(seed: number, now?: string): JourneyRun {
  const d = loadData();
  // without the sigils pack combos gave
  return { ...draftedRun(seed, now), env: [], deck: [...d.starter.main, ...d.starter.extra].map((base) => ({ base, mods: [] })) };
}
