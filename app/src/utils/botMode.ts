import type { Language } from '../types.ts';

/**
 * Every bot plays in one of three modes. WindBot gets a number from 1 to 10 and reads the mode from it with the same
 * borders (engine/windbot/Game/AI/Decks/BotKit.cs): Easy overlooks cards and attacks by simple rules, Normal plays its
 * deck's plan with a mistake now and then, Hard makes none.
 */
export type BotMode = 'easy' | 'normal' | 'hard';
/** 'auto': from easy to hard, as the player gets further (the default) */
export type BotModeSetting = 'auto' | BotMode;

const NUMBER: Record<BotMode, number> = { easy: 2, normal: 5, hard: 9 };

export const botModeOf = (difficulty: number): BotMode => (difficulty <= 3 ? 'easy' : difficulty <= 7 ? 'normal' : 'hard');

/** The number for WindBot: the player's fixed choice, or what this duel asks for. */
export const botDifficulty = (setting: BotModeSetting | undefined, own: number): number => (setting && setting !== 'auto' ? NUMBER[setting] : own);

export const BOT_MODE_NAMES: Record<BotModeSetting, Record<Language, string>> = {
  auto: { vi: 'Tăng dần', en: 'Rising' },
  easy: { vi: 'Dễ', en: 'Easy' },
  normal: { vi: 'Thường', en: 'Normal' },
  hard: { vi: 'Khó', en: 'Hard' },
};

/** "Bot Dễ": what the player meets, next to the colour of a tier */
export const botLabel = (setting: BotModeSetting | undefined, own: number, lang: Language): string => {
  const name = BOT_MODE_NAMES[botModeOf(botDifficulty(setting, own))][lang];
  return lang === 'vi' ? `Bot ${name}` : `${name} bot`;
};

/** The Journey: the first land lets you find your feet, the second plays properly, the third makes no mistakes. */
export function journeyDifficulty(kind: string, depth: number): number {
  const land = depth <= 8 ? 0 : depth <= 16 ? 1 : 2;
  if (kind === 'boss') return [6, 9, 10][land];
  if (kind === 'elite') return [5, 7, 10][land];
  return [2, 5, 9][land];
}
