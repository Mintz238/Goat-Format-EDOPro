import type { Language } from '../types';

/** How numbers are written at the moment: 9.400 in Vietnamese, 9,400 in English. App keeps it up to date. */
export const numLang = { id: 'vi-VN' };
export const setNumLang = (lang: Language) => {
  numLang.id = lang === 'vi' ? 'vi-VN' : 'en-US';
};
