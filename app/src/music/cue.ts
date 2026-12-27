// Which tune belongs to what the player is looking at.

import type { AppScreen } from '../types.ts';
import type { JourneyRun } from '../journey/types.ts';
import { findNode } from '../journey/map.ts';
import type { Mood } from './synth.ts';

export interface Cue {
  id: string;
  mood: Mood;
}
const cue = (id: string, mood: Mood = 'calm'): Cue => ({ id, mood });

export function cueFor(screen: AppScreen, run?: JourneyRun | null): Cue {
  if (screen === 'draft') return cue('draft');
  if (screen === 'odd') return cue('odd');
  if (screen !== 'journey') return cue('home');
  if (!run) return cue('journey');
  const s = run.screen;
  if (s.type === 'over' || s.type === 'crossroads' || s.type === 'friend_pick' || s.type === 'start_pack' || s.type === 'start_gift' || s.type === 'start_env') return cue('journey');
  // a table with a shadow game or an endgame on it
  if (s.type === 'game') return cue('odd');
  const land = run.rules ? (run.stages?.at(-1)?.region ?? 'journey') : 'road';
  if (s.type === 'rest' || s.type === 'camp' || s.type === 'parcel' || s.type === 'hatch') return cue(land, 'camp');
  if (s.type === 'trial') return cue(land, 'fight');
  if (s.type === 'duel' || s.type === 'second_chance' || s.type === 'ransom') {
    const node = findNode(run.map, s.nodeId);
    return cue(land, node && (node.kind === 'boss' || node.nemesis || node.special) ? 'boss' : 'fight');
  }
  return cue(land);
}
