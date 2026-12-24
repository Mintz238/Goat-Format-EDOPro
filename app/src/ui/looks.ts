// How good a sigil or a modifier is, and which of them a card shows.
import type { Tier } from '../journey/types';

/** A tier, with X in front when it is harmful: a curse on a card, a sigil that works against you. */
export type Look = Tier | `X${Tier}`;
export const harmful = (look: Look): boolean => look.length > 1;
export const lookAs = (tier: Tier, harm: boolean): Look => (harm ? `X${tier}` : tier);

const ORDER: Look[] = ['S', 'A', 'B', 'C', 'XS', 'XA', 'XB', 'XC'];
/**
 * What stands under a card: a gem for each modifier, the best first, curses last. A card has room for three signs;
 * with more modifiers it shows the best one, the worst curse (or the second best) and how many more there are.
 * The same rule as in a duel (DrawGems, duel_scene.cpp).
 */
export function foldLooks(looks: Look[]): { show: Look[]; more: number; bad: boolean } {
  const all = [...looks].sort((a, b) => ORDER.indexOf(a) - ORDER.indexOf(b));
  if (all.length <= 3) return { show: all, more: 0, bad: false };
  const second = Math.max(1, all.findIndex((x, i) => i > 0 && harmful(x)));
  const rest = all.filter((_, i) => i !== 0 && i !== second);
  return { show: [all[0], all[second]], more: rest.length, bad: rest.some(harmful) };
}
