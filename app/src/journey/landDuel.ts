// The laws of the lands and the powers of the bosses in a Free Duel (docs/journey/AI_MODIFY.md): the same rule cards
// as in the journey, with nothing else of a run. Pure; the choice itself is saved in the settings of the profile.

import type { EnvInst, JourneyData } from './types.ts';
import { instText, ruleCards, RULE_BASE, signatureOf, type RuleCard } from './env.ts';
import { POWER_OF, REGIONS, regionDef, type RegionDef } from './world.ts';

export const RANDOM_LAND = 'random';
/** Share of the base win DP a law and a power add. */
export const LAND_BONUS = 0.15;
export const POWER_BONUS = 0.3;

export interface LandChoice {
  /** '' = no law, 'random', or a land */
  land: string;
  /** the opponent brings the power of their legend */
  power: boolean;
}

/** What a saved choice means today: unknown lands (of another version) count as none. */
export function landChoice(s: { duelLand?: string; duelPower?: boolean }): LandChoice {
  const land = s.duelLand ?? '';
  return { land: land === RANDOM_LAND || REGIONS.some((r) => r.id === land) ? land : '', power: s.duelPower === true };
}

/** The land of the next duel. */
export function landOf(choice: LandChoice, random = Math.random): RegionDef | null {
  if (!choice.land) return null;
  if (choice.land !== RANDOM_LAND) return regionDef(choice.land);
  return REGIONS[Math.min(REGIONS.length - 1, Math.floor(random() * REGIONS.length))];
}

/** Colour of the opponent's deck (1-5) to the strength of a law (0-3). */
export const lawTier = (colorTier: number) => Math.min(3, Math.max(0, Math.round(colorTier) - 1));

export const landLaw = (land: RegionDef, colorTier: number): EnvInst => ({ id: land.law, tier: lawTier(colorTier) });

/** The power of a duelist: the one of their land, else the sigil they are known for. */
export function powerOf(data: JourneyData, foe: string, colorTier: number): EnvInst | null {
  const id = POWER_OF[foe] ?? (data.env.defs.some((d) => d.enemy === foe && d.kind === 'signature') ? signatureOf(data, foe).id : '');
  return id ? { id, tier: lawTier(colorTier) } : null;
}

export interface LandRules {
  playerRules: RuleCard[];
  botRules: RuleCard[];
  systemRules: RuleCard[];
}

/** The rule cards of a Free Duel, null when it is an ordinary one. */
export function landDuelRules(
  data: JourneyData,
  o: { land: RegionDef | null; power: boolean; foe: string; colorTier: number; lang: 'vi' | 'en'; lp?: number },
): LandRules | null {
  const power = o.power ? powerOf(data, o.foe, o.colorTier) : null;
  const list = [...(o.land ? [landLaw(o.land, o.colorTier)] : []), ...(power ? [power] : [])];
  if (!list.length) return null;
  const botRules = ruleCards(data, list, 'enemy', o.lang);
  return {
    playerRules: [],
    botRules,
    // tells the scripts who the human player is (heals and losses are shares of the LP)
    systemRules: [{ code: RULE_BASE + botRules.length + 1, env: 'MAXLP', value: o.lp ?? 8000, name: 'LP', text: '' }],
  };
}

export { instText };
