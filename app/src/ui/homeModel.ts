// What the start page shows, the same for every themed interface.
import type { CampaignData, CharacterDef, ProfileData } from '../types';
import type { JourneyData, NodeKind } from '../journey/types';
import { availableNodes, currentFloor, currentStage, loadRun } from '../journey/run';
import { chapterDef, chapterFloors, regionDef, type Text } from '../journey/world';
import { checkCampaignCharacterUnlock, getMaxClearedTier } from '../utils/rankSystem';

/** The opponent to fight next: the first open one never beaten, else the open one beaten at the lowest level. */
export function nextFoe(profile: ProfileData, campaign: CampaignData, rank = profile.rank): CharacterDef | undefined {
  const list = campaign.characters.filter((c) => c.rank === rank).sort((a, b) => (a.order_index ?? 0) - (b.order_index ?? 0));
  const open = list.filter((c) => checkCampaignCharacterUnlock(profile, c, campaign.characters).unlocked);
  const cleared = (c: CharacterDef) => getMaxClearedTier(profile, c.id);
  return open.find((c) => cleared(c) === 0) ?? [...open].sort((a, b) => cleared(a) - cleared(b))[0] ?? list[0];
}

export interface HomeRun {
  floor: number;
  /** floors of the whole chapter; the endless tower has no last one */
  floors: number | string;
  act: number;
  /** the lands: the chapter and the land the player is in */
  chapter?: Text;
  land?: Text;
  lp: number;
  maxLp: number;
  gold: number;
  deck: number;
  over: boolean;
  next: NodeKind[];
  /** picture of the enemy that waits next */
  art?: string;
}

export function homeRun(profile: ProfileData, data: JourneyData | null): HomeRun | null {
  const run = data ? loadRun(profile.journey?.run) : null;
  if (!run || !data) return null;
  const floor = currentFloor(run);
  const floors = run.map.length;
  const stage = currentStage(run);
  const nodes = run.screen.type === 'map' ? availableNodes(run) : [];
  const foe = run.screen.type === 'duel' ? run.screen.enemy.enemyId : nodes.find((n) => n.foe)?.foe?.enemyId;
  const def = foe ? data.enemies.enemies.find((e) => e.id === foe) : undefined;
  return {
    floor,
    floors: run.rules ? chapterFloors(chapterDef(run.rules.chapter)) ?? '∞' : floors,
    chapter: run.rules ? chapterDef(run.rules.chapter).name : undefined,
    land: run.rules ? (stage ? regionDef(stage.region).name : chapterDef(run.rules.chapter).name) : undefined,
    act: Math.min(2, Math.max(0, Math.ceil((Math.max(1, floor) / floors) * 3) - 1)),
    lp: run.lp,
    maxLp: run.maxLp,
    gold: run.gold,
    deck: run.deck.length,
    over: run.screen.type === 'over',
    next: [...new Set(nodes.map((n) => n.kind))],
    art: def ? (def as { art?: string }).art ?? def.id : undefined,
  };
}
