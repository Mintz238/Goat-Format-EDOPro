import type { CardEntry } from '../types';
import { RACE_ICON_TABLE } from './rarity.ts';

/** Small letters and digits only, accents kept: "Tộc Rồng" → "tộc rồng", "Blue-Eyes" → "blue eyes". */
const plainWords = (s: string) =>
  s
    .normalize('NFC')
    .replace(/['’`]/g, '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();

/** The same without accents: "tộc rồng" → "toc rong". */
export const fold = (s: string) =>
  plainWords(s)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd');

const ATTRIBUTES: [number, string][] = [
  [0x01, 'đất earth'],
  [0x02, 'nước water'],
  [0x04, 'lửa fire'],
  [0x08, 'gió wind'],
  [0x10, 'ánh sáng light'],
  [0x20, 'bóng tối dark'],
  [0x40, 'thần thánh divine'],
];
const KINDS: [number, string][] = [
  [0x40, 'dung hợp fusion'],
  [0x80, 'nghi lễ ritual'],
  [0x400000, 'toon'],
  [0x200, 'spirit'],
  [0x400, 'union'],
  [0x200000, 'lật flip'],
];
const SPELLS: [number, string][] = [
  [0x10000, 'tức thì tốc công quick play'],
  [0x20000, 'vĩnh viễn liên tục continuous'],
  [0x40000, 'trang bị equip'],
  [0x80000, 'môi trường sân field'],
  [0x100000, 'phản công counter'],
  [0x80, 'nghi lễ ritual'],
];

/** What is printed on the card besides its name and text: type, attribute, level, ATK and DEF. */
function facts(c: CardEntry): string {
  const words = (table: [number, string][], bits: number) => table.filter(([bit]) => (bits & bit) !== 0).map(([, w]) => w);
  if (c.type & 0x6) return [c.type & 0x2 ? 'phép spell' : 'bẫy trap', ...words(SPELLS, c.type)].join(' ');
  const race = RACE_ICON_TABLE.filter(([bit]) => (c.race & bit) !== 0).map(([, , vi, en]) => `${vi} ${en}`);
  return ['quái thú monster', ...words(KINDS, c.type), ...race, ...words(ATTRIBUTES, c.attribute), `cấp ${c.level} sao level ${c.level}`, `atk ${c.atk} def ${c.def}`].join(' ');
}

/** One text, ready for words typed with accents (`exact`) and without them (`loose`). */
interface Place {
  exact: string;
  loose: string;
}
const place = (s: string): Place => ({ exact: ` ${plainWords(s)} `, loose: ` ${fold(s)} ` });
interface Read {
  name: Place;
  tight: string;
  facts: Place;
  text: Place;
}
const read = new WeakMap<CardEntry, Read>();
function readCard(c: CardEntry): Read {
  let r = read.get(c);
  if (!r) {
    r = { name: place(c.name_en), tight: fold(c.name_en).replace(/ /g, ''), facts: place(facts(c)), text: place(`${c.desc_vi} ${c.desc_en}`) };
    read.set(c, r);
  }
  return r;
}

/**
 * How well a card answers what was typed: 0 is not at all. The name counts first, then what the card is
 * (its type, attribute, level, ATK), then its text. Capitals, hyphens and the order of the words don't matter,
 * accents only when they were typed: "da" finds Đá and Dark, "đá" finds only Đá.
 */
export function cardMatcher(query: string): ((c: CardEntry) => number) | null {
  const q = fold(query);
  if (!q) return null;
  const words = plainWords(query)
    .split(' ')
    .map((w) => {
      const accent = fold(w) !== w;
      // short ones only as a whole word: "cá" is not "cách", level 8 is not 800
      return { accent, w: w.length < 3 && (accent || /^\d+$/.test(w)) ? ` ${w} ` : ` ${w}` };
    });
  const start = ` ${plainWords(query)}`;
  const tight = q.replace(/ /g, '');
  const all = (...places: Place[]) => words.every(({ w, accent }) => places.some((p) => (accent ? p.exact : p.loose).includes(w)));
  return (c) => {
    const r = readCard(c);
    if (r.name.exact.startsWith(start)) return 5;
    if (all(r.name) || (tight.length > 5 && r.tight.includes(tight))) return 4;
    if (all(r.facts)) return 3;
    if (all(r.name, r.facts)) return 2;
    return all(r.name, r.facts, r.text) ? 1 : 0;
  };
}
