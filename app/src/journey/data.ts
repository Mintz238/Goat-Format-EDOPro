// Journey static data bundled into the lobby (data/journey/ is not shipped as files; see DESIGN.md §6).

import starter from '../../../data/journey/starter.json';
import economy from '../../../data/journey/economy.json';
import modifiers from '../../../data/journey/modifiers.json';
import events from '../../../data/journey/events.json';
import enemies from '../../../data/journey/enemies.json';
import templates from '../../../data/journey/templates.json';
import packs from '../../../data/journey/packs.json';
import traits from '../../../data/journey/traits.json';
import bundles from '../../../data/journey/fusion_bundles.json';
import tags from '../../../data/journey/card_tags.json';
import links from '../../../data/journey/links.json';
import synergy from '../../../data/journey/synergy.json';
import env from '../../../data/journey/environments.json';
import type { JCard, JourneyData } from './types.ts';
import { buildJourneyData } from './load.ts';
import type { JourneyRawData } from './load.ts';

let cached: { cards: readonly JCard[]; data: JourneyData } | null = null;

export function getJourneyData(catalogCards: readonly JCard[]): JourneyData {
  if (cached && cached.cards === catalogCards) return cached.data;
  const raw = { starter, economy, modifiers, events, enemies, templates, packs, traits, bundles, tags, links, synergy, env } as unknown as JourneyRawData;
  const data = buildJourneyData(raw, catalogCards);
  cached = { cards: catalogCards, data };
  return data;
}
