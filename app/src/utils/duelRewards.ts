import { plural } from './num.ts';
import type { CharacterDef, ColorTier, DuelResult } from '../types';
import type { DpBreakdownLine } from '../components/PostDuelModal';
import { COLOR_TIERS } from './rankSystem.ts';
import { LAND_BONUS, POWER_BONUS } from '../journey/landDuel.ts';

/**
 * A best of three that is left with one game won is given up: nobody has won it yet. The duel reports whoever is
 * ahead as the winner, so closing its window after the first won game paid as much as the whole match.
 */
export const settledResult = (r: DuelResult, matchMode: boolean): DuelResult =>
  matchMode && r.winner === 'player' && r.reason === 'window_closed' && !(r.player_wins >= 2) ? { ...r, winner: 'surrender' } : r;

export interface DuelDpInput {
  result: DuelResult;
  character: CharacterDef;
  matchMode: boolean;
  previousCharWins: number;
  currentWinStreak: number;
  deckMainCount: number;
  colorTier?: ColorTier;
  /** Free Duel under the law of a land and / or against the opponent's power */
  land?: { vi: string; en: string } | null;
  power?: boolean;
}

export function computeDuelDpBreakdown({
  result,
  character,
  matchMode,
  previousCharWins,
  currentWinStreak,
  deckMainCount,
  colorTier = 1,
  land,
  power,
}: DuelDpInput): { dpEarned: number; dpBreakdown: DpBreakdownLine[] } {
  const dpBreakdown: DpBreakdownLine[] = [];
  const addLine = (label_vi: string, label_en: string, amount: number) => {
    if (amount <= 0) return;
    dpBreakdown.push({ label_vi, label_en, amount });
  };

  const turns = result.turns || 0;
  const dmgDealt = result.damage_dealt || 0;
  const dmgTaken = result.damage_taken || 0;
  const maxHit = result.max_single_hit || 0;
  const durationSec = result.duration_sec || 0;
  const summons = result.monsters_summoned || 0;
  const spells = result.spells_activated || 0;
  const traps = result.traps_activated || 0;
  const destroyed = result.monsters_destroyed || 0;
  const drawn = result.cards_drawn || 0;

  if (result.winner === 'player') {
    const tierInfo = COLOR_TIERS[colorTier];
    const baseWin = Math.round((matchMode ? character.reward_dp_match : character.reward_dp_single) * (character.is_mystery_boss ? 1 : tierInfo.dpMult));
    addLine(
      matchMode ? `Thắng trận 3 ván, cấp ${tierInfo.short_vi}` : `Thắng trận, cấp ${tierInfo.short_vi}`,
      matchMode ? `Best of 3 won, ${tierInfo.short_en} tier` : `Duel won, ${tierInfo.short_en} tier`,
      baseWin
    );
    if (land) addLine(`Đấu trên đất lạ: ${land.vi}`, `On strange ground: ${land.en}`, Math.round(baseWin * LAND_BONUS));
    if (power) addLine('Thắng quyền năng của đối thủ', "Beat the opponent's power", Math.round(baseWin * POWER_BONUS));

    if (previousCharWins === 0) {
      addLine('Lần đầu hạ đối thủ này', 'First win against this opponent', 150);
    }
    if (character.is_mystery_boss) {
      addLine('Hạ Kẻ Vô Danh', 'Phantom Duelist beaten', 300);
    } else if (character.is_bonus_master) {
      addLine('Hạ Đấu Sư Huyền Thoại', 'Legendary Master beaten', 120);
    }

    // LP & Comeback flair
    if (dmgTaken === 0 && result.player_lp >= 8000) {
      addLine('Không mất LP nào', 'No damage taken', 110);
    } else if (result.player_lp > 0 && result.player_lp <= 1000) {
      addLine('Thắng khi còn dưới 1.000 LP', 'Won with 1,000 LP or less', 140);
    } else if (result.player_lp > 0 && result.player_lp <= 2000) {
      addLine('Thắng khi còn dưới 2.000 LP', 'Won with 2,000 LP or less', 85);
    }

    if (dmgTaken >= 6000) {
      addLine('Thắng dù đã mất 6.000 LP', 'Won after losing 6,000 LP', 130);
    } else if (dmgTaken >= 4000) {
      addLine('Thắng dù đã mất 4.000 LP', 'Won after losing 4,000 LP', 80);
    }

    // Pace & Duration
    if (turns > 0 && turns <= 5) {
      addLine('Thắng trong 5 lượt', 'Won within 5 turns', 70);
    } else if (turns >= 16) {
      addLine(`Trận đấu dài ${turns} lượt`, `A long duel, ${plural(turns, 'turn')}`, 120);
    } else if (turns >= 10) {
      addLine(`Giằng co ${turns} lượt`, `A close duel, ${plural(turns, 'turn')}`, 65);
    }
    if (durationSec >= 300) {
      addLine('Đấu trên 5 phút', 'Over 5 minutes', 45);
    }

    // Damage & Combat
    if (maxHit >= 5000) {
      addLine('Một đòn từ 5.000 sát thương', 'One hit of 5,000 or more', 95);
    } else if (maxHit >= 3000) {
      addLine('Một đòn từ 3.000 sát thương', 'One hit of 3,000 or more', 45);
    }

    if (dmgDealt >= 15000) {
      addLine('Gây trên 15.000 sát thương', 'Over 15,000 damage dealt', 90);
    } else if (dmgDealt >= 10000) {
      addLine('Gây trên 10.000 sát thương', 'Over 10,000 damage dealt', 55);
    }

    // Tactical Activity
    if (summons >= 10) {
      addLine(`Triệu hồi ${summons} quái thú`, `${summons} monsters summoned`, 55);
    } else if (summons >= 5) {
      addLine(`Triệu hồi ${summons} quái thú`, `${summons} monsters summoned`, 25);
    }

    if (spells >= 8) {
      addLine(`Dùng ${spells} Bài Phép`, `${spells} Spells used`, 55);
    } else if (spells >= 4) {
      addLine(`Dùng ${spells} Bài Phép`, `${spells} Spells used`, 25);
    }

    if (traps >= 6) {
      addLine(`Dùng ${traps} Bài Bẫy`, `${traps} Traps used`, 60);
    } else if (traps >= 3) {
      addLine(`Dùng ${traps} Bài Bẫy`, `${traps} Traps used`, 30);
    }

    if (destroyed >= 10) {
      addLine(`Hạ ${destroyed} quái địch`, `${destroyed} monsters destroyed`, 70);
    } else if (destroyed >= 5) {
      addLine(`Hạ ${destroyed} quái địch`, `${destroyed} monsters destroyed`, 35);
    }

    if (drawn >= 14) {
      addLine(`Rút ${drawn} lá`, `${plural(drawn, 'card')} drawn`, 55);
    } else if (drawn >= 8) {
      addLine(`Rút ${drawn} lá`, `${plural(drawn, 'card')} drawn`, 25);
    }

    // BO3 Match Flair
    if (matchMode) {
      if (result.player_wins >= 2 && result.bot_wins >= 1) {
        addLine('Thắng 2-1', 'Won 2-1', 110);
      } else if (result.player_wins >= 2 && result.bot_wins === 0) {
        addLine('Thắng gọn 2-0', 'Won 2-0', 85);
      }
    }

    // Win Streak & Deck Mastery
    const nextStreak = currentWinStreak + 1;
    if (nextStreak >= 2) {
      const streakBonus = Math.min(120, nextStreak * 20);
      addLine(`Thắng ${nextStreak} trận liên tiếp`, `${plural(nextStreak, 'win')} in a row`, streakBonus);
    }
    if (deckMainCount === 40) {
      addLine('Bộ bài đúng 40 lá', 'A deck of exactly 40', 20);
    }
  } else if (result.winner === 'draw') {
    addLine('Trận hoà', 'A draw', 90);
    if (turns >= 14) {
      addLine(`Đấu ${turns} lượt`, `${plural(turns, 'turn')}`, 65);
    } else if (turns >= 8) {
      addLine(`Đấu ${turns} lượt`, `${plural(turns, 'turn')}`, 35);
    }
    if (dmgDealt >= 7000) {
      addLine('Gây trên 7.000 sát thương', 'Over 7,000 damage dealt', 60);
    } else if (dmgDealt >= 4000) {
      addLine('Gây trên 4.000 sát thương', 'Over 4,000 damage dealt', 35);
    }
    if (destroyed >= 4) {
      addLine(`Hạ ${destroyed} quái địch`, `${destroyed} monsters destroyed`, 25);
    }
    if (spells + traps >= 5) {
      addLine('Dùng từ 5 Phép và Bẫy', '5 or more Spells and Traps', 20);
    }
  } else if (result.winner === 'bot') {
    addLine('Đã đấu hết trận', 'Duel played to the end', 50);
    if (turns >= 14) {
      addLine(`Trụ được ${turns} lượt`, `Held out for ${plural(turns, 'turn')}`, 65);
    } else if (turns >= 8) {
      addLine(`Trụ được ${turns} lượt`, `Held out for ${plural(turns, 'turn')}`, 35);
    }
    if (dmgDealt >= 7000) {
      addLine('Gây trên 7.000 sát thương', 'Over 7,000 damage dealt', 60);
    } else if (dmgDealt >= 4000) {
      addLine('Gây trên 4.000 sát thương', 'Over 4,000 damage dealt', 35);
    }
    if (destroyed >= 4) {
      addLine(`Hạ ${destroyed} quái địch`, `${destroyed} monsters destroyed`, 25);
    }
    if (spells + traps >= 5) {
      addLine('Dùng từ 5 Phép và Bẫy', '5 or more Spells and Traps', 20);
    }
  } else {
    dpBreakdown.push({ label_vi: 'Đầu hàng', label_en: 'Surrendered', amount: 0 });
  }

  const dpEarned = dpBreakdown.reduce((sum, item) => sum + item.amount, 0);
  return { dpEarned, dpBreakdown };
}
