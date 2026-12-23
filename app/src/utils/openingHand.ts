// The numbers behind "Thử tay" (ui/TestHand.tsx): exact chances of an opening hand, no simulation.

export interface HandCard {
  id: number;
  name: string;
  kind: 'm' | 's' | 't';
  level: number;
  /** cannot be Normal Summoned at all (Rituals, Black Luster Soldier ...) */
  special?: boolean;
}

/** a monster that can be Normal Summoned without a Tribute */
export const easy = (c: HandCard) => c.kind === 'm' && c.level <= 4 && !c.special;

/** Chance that `n` cards from a deck of `size` hold none of `copies`. */
export function chanceNone(size: number, copies: number, n: number): number {
  if (n > size) n = size;
  let p = 1;
  for (let i = 0; i < n; i++) p *= Math.max(0, size - copies - i) / (size - i);
  return p;
}
export const chanceToSee = (size: number, copies: number, n: number) => 1 - chanceNone(size, copies, n);

export interface HandOdds {
  /** no monster that can be Normal Summoned right away */
  stuck: number;
  /** nothing but monsters */
  onlyMonsters: number;
  /** at least one Spell or Trap and one easy monster */
  good: number;
  /** average number of monsters */
  monsters: number;
}

export function handOdds(deck: readonly HandCard[], n: number): HandOdds {
  const size = deck.length;
  if (!size) return { stuck: 1, onlyMonsters: 0, good: 0, monsters: 0 };
  const easyOnes = deck.filter(easy).length;
  const backs = deck.filter((c) => c.kind !== 'm').length;
  const stuck = chanceNone(size, easyOnes, n);
  const onlyMonsters = chanceNone(size, backs, n);
  return { stuck, onlyMonsters, good: Math.max(0, 1 - stuck - onlyMonsters + chanceNone(size, easyOnes + backs, n)), monsters: ((size - backs) / size) * Math.min(n, size) };
}

/** What the hand looks like, for a word about it: the worst thing first. */
export function judge(hand: readonly HandCard[]): 'stuck' | 'nomonster' | 'allmonsters' | 'tribute' | 'fine' | 'great' {
  const monsters = hand.filter((c) => c.kind === 'm');
  if (!monsters.length) return 'nomonster';
  if (!hand.some(easy)) return 'stuck';
  if (monsters.length === hand.length) return 'allmonsters';
  if (monsters.filter((c) => !easy(c)).length >= 3) return 'tribute';
  return new Set(hand.map((c) => c.kind)).size === 3 && hand.filter(easy).length >= 2 ? 'great' : 'fine';
}

export function shuffled<T>(list: readonly T[], dice: () => number = Math.random): T[] {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(dice() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}
