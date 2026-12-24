import type { ProfileData, ProfileSlot } from '../types';

/** The slots of the login page: the three of the game, and those above that hold a profile of a merged update branch. */
export function shownSlots(profiles: readonly (ProfileData | null)[]): ProfileSlot[] {
  return ([1, 2, 3, 4, 5, 6] as ProfileSlot[]).filter((s) => s <= 3 || profiles[s - 1]);
}
