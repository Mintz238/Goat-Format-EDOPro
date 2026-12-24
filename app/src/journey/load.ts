// Builds JourneyData from the raw JSON files and the catalog. Kept free of imports of the JSON files
// themselves so tests can load them from disk (see data.ts for the app bundle).

import type {
  BundlesFile,
  EconomyFile,
  EnemiesFile,
  EnvFile,
  EventDef,
  JCard,
  JourneyData,
  ModifiersFile,
  PackDef,
  PackTrait,
  SynergyFile,
  TemplateDeck,
} from './types.ts';

export interface JourneyRawData {
  starter: { main: number[]; extra: number[] };
  economy: EconomyFile;
  modifiers: ModifiersFile;
  events: EventDef[];
  enemies: EnemiesFile;
  templates: TemplateDeck[];
  packs: PackDef[];
  traits: PackTrait[];
  bundles: BundlesFile;
  tags: Record<string, string[]>;
  /** card id -> ids of the cards its text names */
  links: Record<string, number[]>;
  synergy: SynergyFile;
  env: EnvFile;
}

export function buildJourneyData(raw: JourneyRawData, catalogCards: readonly JCard[]): JourneyData {
  const cards = new Map<number, JCard>();
  for (const c of catalogCards) cards.set(c.id, c);
  return {
    ...raw,
    cards,
    mods: new Map(raw.modifiers.modifiers.map((m) => [m.id, m])),
    envDefs: new Map(raw.env.defs.map((d) => [d.id, d])),
  };
}

/** Card ids used by the Journey data that are missing from the catalog (should be empty). */
export function missingCards(data: JourneyData): number[] {
  const ids = new Set<number>([...data.starter.main, ...data.starter.extra]);
  for (const e of data.enemies.enemies) {
    for (const list of Object.values(e.decks)) list.forEach((id) => ids.add(id));
    e.extra.forEach((id) => ids.add(id));
  }
  for (const t of data.templates) [...t.main, ...t.extra].forEach((id) => ids.add(id));
  for (const p of [...data.packs, ...data.traits, ...data.synergy.formulas]) p.cards.forEach((id) => ids.add(id));
  for (const b of [...data.bundles.fusion, ...data.bundles.ritual]) [b.id, ...b.materials, ...b.spells].forEach((id) => ids.add(id));
  return [...ids].filter((id) => !data.cards.has(id));
}
