import { CharacterDef, ColorTier, DuelResult } from '../types';
import type { DpBreakdownLine } from '../components/PostDuelModal';
import { COLOR_TIERS } from './rankSystem';
import { LAND_BONUS, POWER_BONUS } from '../journey/landDuel';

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
      matchMode ? `Thắng Match (BO3 • ${tierInfo.short_vi})` : `Chiến thắng cơ bản (${tierInfo.short_vi})`,
      matchMode ? `Match Win (Bo3 • ${tierInfo.short_en})` : `Base Victory (${tierInfo.short_en})`,
      baseWin
    );
    if (land) addLine(`Đấu trên đất lạ: ${land.vi}`, `On strange ground: ${land.en}`, Math.round(baseWin * LAND_BONUS));
    if (power) addLine('Thắng quyền năng của đối thủ', "Beat the opponent's power", Math.round(baseWin * POWER_BONUS));

    if (previousCharWins === 0) {
      addLine('Lần đầu đánh bại đối thủ', 'First Clear Bonus', 150);
    }
    if (character.is_mystery_boss) {
      addLine('Hạ gục Kẻ Vô Danh (Rank 10)', 'Phantom Duelist Vanquished', 300);
    } else if (character.is_bonus_master) {
      addLine('Hạ gục Đấu Sư Huyền Thoại', 'Legendary Master Defeated', 120);
    }

    // LP & Comeback flair
    if (dmgTaken === 0 && result.player_lp >= 8000) {
      addLine('Áp đảo tuyệt đối (Full LP)', 'No Damage Taken', 110);
    } else if (result.player_lp > 0 && result.player_lp <= 1000) {
      addLine('Sống sót nghẹt thở (≤ 1000 LP)', 'LP on the Brink (≤ 1000)', 140);
    } else if (result.player_lp > 0 && result.player_lp <= 2000) {
      addLine('Lật kèo ngoạn mục (≤ 2000 LP)', 'Clutch Comeback (≤ 2000 LP)', 85);
    }

    if (dmgTaken >= 6000) {
      addLine('Lội ngược dòng kinh điển (Mất ≥ 6000 LP)', 'Epic Comeback (≥ 6000 Taken)', 130);
    } else if (dmgTaken >= 4000) {
      addLine('Vượt khó lật kèo (Mất ≥ 4000 LP)', 'Comeback Grit (≥ 4000 Taken)', 80);
    }

    // Pace & Duration
    if (turns > 0 && turns <= 5) {
      addLine('Thắng chớp nhoáng (≤ 5 lượt)', 'Blitz Victory (≤ 5 Turns)', 70);
    } else if (turns >= 16) {
      addLine(`Trận chiến Marathon (${turns} lượt)`, `Marathon Duel (${turns} Turns)`, 120);
    } else if (turns >= 10) {
      addLine(`Giằng co kịch tính (${turns} lượt)`, `Gripping Duel (${turns} Turns)`, 65);
    }
    if (durationSec >= 300) {
      addLine('Đấu trí bền bỉ (≥ 5 phút)', 'Endurance Battle (≥ 5m)', 45);
    }

    // Damage & Combat
    if (maxHit >= 5000) {
      addLine('Nhát chém hủy diệt (≥ 5000 DMG)', 'Colossal Hit (≥ 5000 DMG)', 95);
    } else if (maxHit >= 3000) {
      addLine('Đòn đánh uy lực (≥ 3000 DMG)', 'Heavy Hit (≥ 3000 DMG)', 45);
    }

    if (dmgDealt >= 15000) {
      addLine('Cuồng phong sát thương (≥ 15000)', 'Damage Rampage (≥ 15000)', 90);
    } else if (dmgDealt >= 10000) {
      addLine('Áp lực toàn diện (≥ 10000 DMG)', 'Relentless Assault (≥ 10000)', 55);
    }

    // Tactical Activity
    if (summons >= 10) {
      addLine(`Đại quân triệu hồi (${summons} quái)`, `Summon Spree (${summons})`, 55);
    } else if (summons >= 5) {
      addLine(`Triệu hồi linh hoạt (${summons} quái)`, `Active Summoner (${summons})`, 25);
    }

    if (spells >= 8) {
      addLine(`Đại pháp sư (${spells} Phép)`, `Spell Master (${spells} Spells)`, 55);
    } else if (spells >= 4) {
      addLine(`Vận dụng Bài Phép (${spells} Phép)`, `Spell Weaver (${spells} Spells)`, 25);
    }

    if (traps >= 6) {
      addLine(`Bậc thầy phục kích (${traps} Bẫy)`, `Trap Tactician (${traps} Traps)`, 60);
    } else if (traps >= 3) {
      addLine(`Phòng tuyến Bài Bẫy (${traps} Bẫy)`, `Trap Setup (${traps} Traps)`, 30);
    }

    if (destroyed >= 10) {
      addLine(`Thợ săn quái thú (${destroyed} quái địch)`, `Monster Slayer (${destroyed})`, 70);
    } else if (destroyed >= 5) {
      addLine(`Áp đảo chiến trường (${destroyed} quái địch)`, `Board Control (${destroyed})`, 35);
    }

    if (drawn >= 14) {
      addLine(`Cỗ máy rút bài (${drawn} lá)`, `Draw Engine (${drawn} Drawn)`, 55);
    } else if (drawn >= 8) {
      addLine(`Luân chuyển tay bài (${drawn} lá)`, `Card Advantage (${drawn} Drawn)`, 25);
    }

    // BO3 Match Flair
    if (matchMode) {
      if (result.player_wins >= 2 && result.bot_wins >= 1) {
        addLine('Ngược dòng BO3 (2-1)', 'BO3 Reverse Comeback (2-1)', 110);
      } else if (result.player_wins >= 2 && result.bot_wins === 0) {
        addLine('Toàn thắng BO3 (2-0)', 'BO3 Clean Sweep (2-0)', 85);
      }
    }

    // Win Streak & Deck Mastery
    const nextStreak = currentWinStreak + 1;
    if (nextStreak >= 2) {
      const streakBonus = Math.min(120, nextStreak * 20);
      addLine(`Chuỗi ${nextStreak} trận thắng liên tiếp`, `${nextStreak}-Win Streak Bonus`, streakBonus);
    }
    if (deckMainCount === 40) {
      addLine('Bộ bài tinh gọn (40 lá)', 'Pure 40-Card Deck', 20);
    }
  } else if (result.winner === 'draw') {
    addLine('Thưởng trận Hoà', 'Draw Reward', 90);
    if (turns >= 14) {
      addLine(`Trận hoà kịch tính (${turns} lượt)`, `Marathon Draw (${turns} Turns)`, 65);
    } else if (turns >= 8) {
      addLine(`Giằng co cân tài (${turns} lượt)`, `Hard-Fought Draw (${turns} Turns)`, 35);
    }
    if (dmgDealt >= 7000) {
      addLine('Sát thương dồn dập (≥ 7000)', 'Heavy Pressure (≥ 7000 DMG)', 60);
    } else if (dmgDealt >= 4000) {
      addLine('Tấn công chủ động (≥ 4000 DMG)', 'Damage Effort (≥ 4000)', 35);
    }
    if (destroyed >= 4) {
      addLine(`Tiêu diệt ${destroyed} quái địch`, `Monsters Destroyed (${destroyed})`, 25);
    }
    if (spells + traps >= 5) {
      addLine('Phối hợp Phép / Bẫy tích cực', 'Active Spell/Trap Plays', 20);
    }
  } else if (result.winner === 'bot') {
    addLine('Khích lệ chiến đấu', 'Participation Bonus', 50);
    if (turns >= 14) {
      addLine(`Kiên cường tới cùng (${turns} lượt)`, `Tenacious Fight (${turns} Turns)`, 65);
    } else if (turns >= 8) {
      addLine(`Nỗ lực bám đuổi (${turns} lượt)`, `Valiant Effort (${turns} Turns)`, 35);
    }
    if (dmgDealt >= 7000) {
      addLine('Suýt lật kèo (≥ 7000 DMG)', 'Near Upset (≥ 7000 DMG)', 60);
    } else if (dmgDealt >= 4000) {
      addLine('Phản công mạnh mẽ (≥ 4000 DMG)', 'Fierce Counterattack (≥ 4000)', 35);
    }
    if (destroyed >= 4) {
      addLine(`Hạ ${destroyed} quái thú địch`, `Monsters Destroyed (${destroyed})`, 25);
    }
    if (spells + traps >= 5) {
      addLine('Chiến thuật tích cực', 'Tactical Play Effort', 20);
    }
  } else {
    dpBreakdown.push({ label_vi: 'Đầu hàng giữa trận', label_en: 'Surrendered Duel', amount: 0 });
  }

  const dpEarned = dpBreakdown.reduce((sum, item) => sum + item.amount, 0);
  return { dpEarned, dpBreakdown };
}
