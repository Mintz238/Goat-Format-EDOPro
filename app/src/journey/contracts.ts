// Contracts: an optional condition taken before a duel, paid when it is won that way. Conditions only use what the
// duel reports (turns, damage, biggest hit, LP left), handicaps are sigils added to one side for that duel.

import type { ContractOffer, EnvInst, JourneyData } from './types.ts';
import type { Rng } from './rng.ts';
import type { Text } from './world.ts';

export interface ContractDef {
  id: string;
  icon: string;
  name: Text;
  /** {n}: the number rolled for the offer */
  text: Text;
  /** the number at a depth (rounded to a fair looking one) */
  n?: (depth: number) => number;
  /** met by the result of a won duel */
  met?: (r: { turns: number; taken: number; hit: number; lpPct: number }, n: number) => boolean;
  /** sigils for that duel only */
  mine?: EnvInst[];
  theirs?: EnvInst[];
  /** percent of the enemy's LP on top */
  lp?: number;
  /** how hard it is: scales the reward */
  weight: number;
}

const T = (vi: string, en: string): Text => ({ vi, en });
const round = (x: number, step: number) => Math.round(x / step) * step;

export const CONTRACTS: ContractDef[] = [
  { id: 'swift', icon: '⏳', weight: 1.2, name: T('Tốc Chiến', 'Swift'), text: T('Thắng trong {n} lượt.', 'Win within {n} turns.'), n: (d) => 11 + Math.min(4, Math.floor(d / 6)), met: (r, n) => r.turns > 0 && r.turns <= n },
  { id: 'untouched', icon: '🛡', weight: 1.3, name: T('Không Trầy Xước', 'Unscathed'), text: T('Mất không quá {n} LP trong trận.', 'Take no more than {n} damage.'), n: (d) => round(1500 + d * 100, 100), met: (r, n) => r.taken <= n },
  { id: 'bighit', icon: '💥', weight: 1.1, name: T('Một Đòn Chí Mạng', 'One Big Hit'), text: T('Gây ít nhất {n} sát thương trong một đòn.', 'Deal at least {n} damage in one hit.'), n: (d) => round(2200 + d * 120, 100), met: (r, n) => r.hit >= n },
  { id: 'healthy', icon: '💗', weight: 1, name: T('Còn Nguyên Vẹn', 'Still Standing'), text: T('Kết thúc trận với ít nhất {n}% LP tối đa.', 'Finish with at least {n}% of max LP.'), n: () => 60, met: (r, n) => r.lpPct >= n },
  { id: 'patient', icon: '🐢', weight: 0.9, name: T('Chậm Mà Chắc', 'No Hurry'), text: T('Thắng sau ít nhất {n} lượt.', 'Win after at least {n} turns.'), n: () => 14, met: (r, n) => r.turns >= n },
  { id: 'giant', icon: '🗿', weight: 1.2, lp: 40, name: T('Kẻ Khổng Lồ', 'The Giant'), text: T('Địch có thêm 40% LP.', 'The enemy has 40% more LP.') },
  { id: 'weights', icon: '⛓', weight: 1.3, mine: [{ id: 'H02', tier: 2 }], name: T('Đeo Chì', 'Weights'), text: T('Quái của bạn yếu đi trong trận này (Gỉ sét).', 'Your monsters are weaker in this duel.') },
  { id: 'horde', icon: '👹', weight: 1.5, theirs: [{ id: 'E15', tier: 1 }, { id: 'B05', tier: 2 }], name: T('Nổi Điên', 'Frenzy'), text: T('Quái địch mạnh lên theo từng lượt.', 'Enemy monsters grow stronger every turn.') },
  { id: 'blood', icon: '🩸', weight: 1.4, mine: [{ id: 'H01', tier: 2 }], name: T('Chảy Máu', 'Bleeding Out'), text: T('Bạn mất LP ở đầu mỗi lượt của mình.', 'You lose LP at the start of each of your turns.') },
  { id: 'headstart', icon: '🎴', weight: 1.4, theirs: [{ id: 'B12', tier: 1 }], name: T('Chấp Bài', 'Head Start'), text: T('Địch bắt đầu với thêm 2 lá trên tay.', 'The enemy starts with 2 more cards.') },
];

const byId = new Map(CONTRACTS.map((c) => [c.id, c]));
export const contractDef = (id: string): ContractDef | undefined => byId.get(id);

/** Two contracts for a duel at `depth`; the harder ones pay more. `has`: the sigils both sides bring to it, a contract never
 * adds one of them a second time. */
export function rollContracts(data: JourneyData, depth: number, kind: 'fight' | 'elite' | 'boss', rng: Rng, relicOk: boolean, last = false, has: { mine: readonly EnvInst[]; theirs: readonly EnvInst[] } = { mine: [], theirs: [] }): ContractOffer[] {
  const fresh = (add: EnvInst[] | undefined, own: readonly EnvInst[]) => (add ?? []).every((e) => data.envDefs.has(e.id) && !own.some((o) => o.id === e.id));
  const usable = CONTRACTS.filter((c) => fresh(c.mine, has.mine) && fresh(c.theirs, has.theirs));
  const k = kind === 'fight' ? 1 : kind === 'elite' ? 1.4 : 1.8;
  const pay = (data.knobs?.contractPct ?? 100) / 100;
  return rng
    .shuffle(usable)
    .slice(0, 2)
    .map((c) => {
      const worth = c.weight * k * pay;
      const roll = rng.next();
      const n = c.n?.(depth) ?? 0;
      // nothing else is worth having once the journey is over
      if (last) return { id: c.id, n, pay: { shards: Math.max(3, Math.round((5 + depth / 3) * worth)) } };
      if (relicOk && c.weight * k >= 1.6 && roll < 0.35) return { id: c.id, n, pay: { relic: true } };
      if (roll < 0.55) return { id: c.id, n, pay: { gold: round((70 + depth * 4) * worth, 10) } };
      if (roll < 0.75) return { id: c.id, n, pay: { lp: round(400 * worth, 100) } };
      if (roll < 0.9) return { id: c.id, n, pay: { mod: c.weight * k >= 1.5 ? 'A' : 'B' } };
      return { id: c.id, n, pay: { shards: Math.max(2, Math.round((3 + depth / 3) * worth)) } };
    });
}
