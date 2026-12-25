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
  const { show, more, bad } = foldAt(looks);
  return { show: show.map((i) => looks[i]), more, bad };
}
/** The same for a place with room for `room` signs, one of them the count: which of `looks` to show. */
export function foldAt(looks: Look[], room = 3): { show: number[]; more: number; bad: boolean } {
  const all = looks.map((_, i) => i).sort((a, b) => ORDER.indexOf(looks[a]) - ORDER.indexOf(looks[b]));
  if (all.length <= Math.max(1, room)) return { show: all, more: 0, bad: false };
  const second = room < 3 ? 0 : Math.max(1, all.findIndex((x, i) => i > 0 && harmful(looks[x])));
  const rest = all.filter((_, i) => i !== 0 && i !== second);
  return { show: second ? [all[0], all[second]] : [all[0]], more: rest.length, bad: rest.some((i) => harmful(looks[i])) };
}
