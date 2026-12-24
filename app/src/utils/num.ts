import type { Language } from '../types';

/** How numbers are written at the moment: 9.400 in Vietnamese, 9,400 in English. App keeps it up to date. */
export const numLang = { id: 'vi-VN' };
export const setNumLang = (lang: Language) => {
  numLang.id = lang === 'vi' ? 'vi-VN' : 'en-US';
};
/** 3,4 in Vietnamese, 3.4 in English. */
export const dec = (n: number, digits = 1): string => n.toLocaleString(numLang.id, { minimumFractionDigits: digits, maximumFractionDigits: digits });
/** LP as the cards write it (8000), and with separators once nobody can count the digits any more (12.500). */
export const lpNum = (n: number): string => (Math.abs(n) >= 10000 ? n.toLocaleString(numLang.id) : String(n));
/** "1 card", "3 cards", "1 copy", "2 copies"; `shown` is the number as it is written (1,234). English only. */
export const plural = (n: number, word: string, shown: string | number = n): string =>
  `${shown} ${n === 1 ? word : /(s|x|ch|sh)$/.test(word) ? `${word}es` : /[^aeiou]y$/.test(word) ? `${word.slice(0, -1)}ies` : `${word}s`}`;
