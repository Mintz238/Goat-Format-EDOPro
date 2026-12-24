import type { Language } from '../types';

/** How numbers are written at the moment: 9.400 in Vietnamese, 9,400 in English. App keeps it up to date. */
export const numLang = { id: 'vi-VN' };
export const setNumLang = (lang: Language) => {
  numLang.id = lang === 'vi' ? 'vi-VN' : 'en-US';
};
/** LP as the cards write it (8000), and with separators once nobody can count the digits any more (12.500). */
export const lpNum = (n: number): string => (Math.abs(n) >= 10000 ? n.toLocaleString(numLang.id) : String(n));
