// The game's own music as notes (docs/journey/AI_MODIFY.md, "Music"). Every land has an eight-bar tune that synth.ts plays; there is no
// sound file. A bar is a line of steps (eighth notes). Melody: degree of the scale 1-9, with `'` or `,` an octave up or down, `#`/`b`
// a half step, `-` holds the note, `.` is silence. Chords: one degree per bar, thirds stacked in the scale.

export type Lead = 'flute' | 'harp' | 'bell' | 'box' | 'reed' | 'horn' | 'choir' | 'oud' | 'guitar' | 'marimba' | 'vibes' | 'epiano' | 'piano' | 'pizz';
export type Pad = 'warm' | 'strings' | 'organ' | 'glass' | 'choirpad';
export type Bed = 'wind' | 'waves' | 'fire' | 'rumble' | 'night' | 'rain' | 'steam';
export type Stray = 'drip' | 'owl' | 'thunder' | 'coin' | 'gear' | 'page' | 'gull' | 'toll' | 'star';
export type Drum = 'low' | 'tom' | 'tick' | 'shaker' | 'rim' | 'clank' | 'ride';

export interface ThemeDef {
  /** a page of the lobby, or the land it belongs to */
  id: string;
  name: { vi: string; en: string };
  /** quarter notes a minute; a step is half of one */
  bpm: number;
  steps: 6 | 8 | 10;
  /** midi note of degree 1 in the middle octave */
  root: number;
  scale: ScaleId;
  chords: string;
  /** four notes in every chord */
  seventh?: boolean;
  tune: string[];
  lead: Lead;
  /** second voice for the second round, an octave higher unless `low` */
  second: Lead;
  low?: boolean;
  pad: Pad;
  /** chord notes by number, one bar */
  arp?: { inst: Lead; pat: string; oct?: number };
  /** root of the chord: 1, 5, 8 (octave), 3; one bar */
  bass: string;
  drums?: Partial<Record<Drum, string>>;
  bed?: [Bed, number][];
  strays?: [Stray, number][];
  swing?: number;
  /** loudness trim in dB, measured with _aimod/music (all themes near the same level) */
  trim?: number;
}

export const SCALES = {
  major: [0, 2, 4, 5, 7, 9, 11],
  minor: [0, 2, 3, 5, 7, 8, 10],
  dorian: [0, 2, 3, 5, 7, 9, 10],
  phrygian: [0, 1, 3, 5, 7, 8, 10],
  lydian: [0, 2, 4, 6, 7, 9, 11],
  mixolydian: [0, 2, 4, 5, 7, 9, 10],
  harmonic: [0, 2, 3, 5, 7, 8, 11],
  hijaz: [0, 1, 4, 5, 7, 8, 10],
} as const;
export type ScaleId = keyof typeof SCALES;

export const THEMES: ThemeDef[] = [
  // ------------------------------------------------ outside the lands
  {
    id: 'home', name: { vi: 'Chiều ở sảnh', en: 'Evening in the Hall' }, bpm: 74, trim: -1.8, steps: 8, root: 60, scale: 'major', chords: '4 3 2 1 4 3 6 5', seventh: true, lead: 'epiano', second: 'vibes', pad: 'warm',
    tune: ['. . 3 - 1 - . .', '. . 2 - 7, - . .', '. . 1 - 6, - 1 -', '5, - - - . . . .', '. . 3 - 5 - . .', '. . 7 - 5 - 2 -', '3 - - - 1 - . .', '2 - - - . . . .'],
    arp: { inst: 'epiano', pat: '0 . 1 2 . 3 . 1' }, bass: '1 - - - . . 5 -', drums: { rim: '. . . . x . . .', shaker: 'x . x . x . x .' }, strays: [['star', 26]],
  },
  {
    id: 'journey', name: { vi: 'Cuốn sách rách', en: 'The Torn Book' }, bpm: 80, trim: -4.0, steps: 8, root: 60, scale: 'major', chords: '6 4 1 5 6 4 2 5', lead: 'harp', second: 'flute', pad: 'strings',
    tune: ['3 - - 2 1 - 6, -', '1 - - - 4 - 3 -', '3 - - 5 3 - 1 -', '2 - - - - - . .', '3 - - 2 3 - 6 -', '6 - 5 - 4 - 1 -', '2 - - 3 4 - 6 -', '5 - - - - - . .'],
    arp: { inst: 'harp', pat: '0 1 2 3 4 3 2 1', oct: -1 }, bass: '1 - - - 5 - - -', strays: [['page', 21], ['star', 33]],
  },
  {
    id: 'road', name: { vi: 'Đường cũ', en: 'The Old Road' }, bpm: 92, trim: -3.9, steps: 8, root: 62, scale: 'mixolydian', chords: '1 7 4 1 1 7 4 5', lead: 'guitar', second: 'flute', pad: 'warm',
    tune: ['5 - 3 - 1 - 2 3', '4 - - - 2 - . .', '6 - 5 - 4 - 3 4', '3 - - - 1 - . .', '5 - 3 - 5 - 8 -', '7 - 6 - 4 - 2 -', '4 - 6 - 5 - 4 -', '2 - - - . . . .'],
    arp: { inst: 'guitar', pat: '0 . 2 1 . 2 1 2', oct: -1 }, bass: '1 - - 1 5 - . .', drums: { low: 'x . . . x . . .', shaker: '. . x . . . x x' }, bed: [['wind', 0.35]],
  },
  {
    id: 'draft', name: { vi: 'Chuyền tay', en: 'Pass It Left' }, bpm: 124, trim: -2.9, steps: 8, root: 57, scale: 'major', chords: '1 1 2 5 1 6 2 5', seventh: true, lead: 'guitar', second: 'vibes', pad: 'warm',
    tune: ['5 . . 3 . . 5 .', '7 . 6 . 5 . . .', '4 . . 2 . . 4 .', '6 . 5 . 4 . 2 .', '3 . . 5 . . 8 .', '8 . 7 . 5 . 3 .', '4 . 6 . 8 . 6 .', '5 . . . . . . .'],
    arp: { inst: 'guitar', pat: '. 1+2 . 1+2 . . 1+3 .' }, bass: '1 - . 5 5 - . 1', drums: { shaker: 'x x x x x x x x', rim: 'x . . x . . x .' },
  },
  {
    id: 'odd', name: { vi: 'Đi nhón chân', en: 'On Tiptoe' }, bpm: 112, trim: -0.2, steps: 8, root: 57, scale: 'harmonic', chords: '1 5 1 5 4 1 5 1', lead: 'pizz', second: 'box', pad: 'glass',
    tune: ['1 . 3 . 2 . 3 .', '7, . 2 . 5, . . .', '1 . 3 . 5 . 4 3', '2 . . . 5 . . .', '6 . 4 . 8 . 6 .', '5 . 3 . 1 . 3 .', '2 . 4 . 3 . 2 7,', '1 . . . 1, . . .'],
    bass: '1 . . . 5 . . .', drums: { tick: '. . x . . . x .', rim: '. . . . . . . x' }, swing: 0.12, strays: [['coin', 34]],
  },
  // ------------------------------------------------ the sixteen lands
  {
    id: 'forest', name: { vi: 'Ru một quả trứng', en: 'Lullaby for an Egg' }, bpm: 84, trim: -4.9, steps: 6, root: 67, scale: 'major', chords: '1 4 1 5 6 4 2 5', lead: 'flute', second: 'harp', low: true, pad: 'warm',
    tune: ['3 - 5 - 6 5', '4 - - - 3 4', '5 - 3 - 1 3', '2 - - - . .', '3 - 6 - 5 3', '4 - 6 - 8 6', '5 - 4 - 2 4', '5 - - - . .'],
    arp: { inst: 'harp', pat: '0 1 2 3 2 1', oct: -1 }, bass: '1 - - 5 - -', bed: [['wind', 0.3], ['night', 0.35]], strays: [['owl', 24], ['drip', 15]],
  },
  {
    id: 'sea', name: { vi: 'Hò kéo lưới', en: 'Hauling the Nets' }, bpm: 120, trim: -2.9, steps: 6, root: 64, scale: 'dorian', chords: '1 7 1 4 1 4 7 1', lead: 'reed', second: 'harp', low: true, pad: 'warm',
    tune: ['5 - 4 3 - 1', '2 - 3 4 - 2', '3 - - 5 - -', '6 - 5 4 - .', '5 - 8 7 - 5', '6 - 4 6 - 8', '7 - 5 4 - 2', '1 - - . . .'],
    arp: { inst: 'guitar', pat: '0 . 1 2 . 1', oct: -1 }, bass: '1 - - 5 - .', drums: { low: 'x . . . . .', shaker: '. . x . . x' }, bed: [['waves', 1]], strays: [['gull', 28]],
  },
  {
    id: 'canyon', name: { vi: 'Bước chân to', en: 'Heavy Feet' }, bpm: 78, trim: -1.4, steps: 8, root: 60, scale: 'minor', chords: '1 1 6 7 1 1 4 5', lead: 'horn', second: 'marimba', pad: 'strings',
    tune: ['1 - - - 5 - - -', '4 - 3 - 1 - . .', '3 - - - 6 - - -', '5 - 4 - 2 - . .', '1 - - - 5 - 8 -', '7 - 5 - 3 - . .', '4 - 6 - 5 - 4 -', '5 - - - . . . .'],
    bass: '1 - . 1 . 1 5 -', drums: { low: 'x . . x . . x .', tom: '. . . . . x . x', shaker: '. . x . . . x .' }, bed: [['wind', 0.5], ['rumble', 0.4]], strays: [['thunder', 40]],
  },
  {
    id: 'sky', name: { vi: 'Hai người một cơn gió', en: 'Two on One Wind' }, bpm: 96, trim: -4.8, steps: 8, root: 62, scale: 'lydian', chords: '1 2 6 2 1 2 3 5', lead: 'flute', second: 'bell', low: true, pad: 'glass',
    tune: ['5 - - 4 5 - 8 -', '6 - - - 4 - 2 -', '3 - - 4 3 - 1 -', '2 - - - - - . .', '5 - - 4 5 - 9 -', '9 - 8 - 6 - 4 -', '5 - - 7 5 - 3 -', '2 - - - - - . .'],
    arp: { inst: 'harp', pat: '0 1 2 3 4 5 4 2' }, bass: '1 - - - - - 5 -', bed: [['wind', 0.8]], strays: [['gull', 38], ['star', 24]],
  },
  {
    id: 'graveyard', name: { vi: 'Điệu van không ngủ', en: 'The Sleepless Waltz' }, bpm: 76, trim: 0.0, steps: 6, root: 69, scale: 'harmonic', chords: '1 1 4 5 6 4 5 1', lead: 'box', second: 'bell', low: true, pad: 'organ',
    tune: ['5 - 3 - 1 -', '3 - 2 - 1 -', '4 - 6 - 8 -', '7 - - - 5 -', '8 - 6 - 3 -', '4 - 3 - 4 6', '5 - 4 - 2 -', '1 - - - . .'],
    arp: { inst: 'pizz', pat: '. . 1+2 . 1+2 .', oct: -1 }, bass: '1 - . . . .', bed: [['wind', 0.6], ['rain', 0.35]], strays: [['toll', 30], ['owl', 37]],
  },
  {
    id: 'factory', name: { vi: 'Ca đêm', en: 'Night Shift' }, bpm: 104, trim: -0.4, steps: 8, root: 62, scale: 'dorian', chords: '1 1 7 7 4 4 5 5', lead: 'marimba', second: 'pizz', pad: 'strings',
    tune: ['1 . 5 . 1 3 . 5', '1 . 5 . 3 . 2 .', '7, . 4 . 7, 2 . 4', '2 . 4 . 3 . 2 .', '4 . 8 . 4 6 . 8', '6 . 5 . 4 . 3 .', '5 . 9 . 5 7 . 9', '7 . 5 . 4 . 2 .'],
    bass: '1 . 1 . 1 . 5 .', drums: { low: 'x . . . x . . .', tick: 'x . x x . x x .', clank: '. . . . x . . .' }, bed: [['steam', 0.5], ['rumble', 0.4]], strays: [['gear', 14]],
  },
  {
    id: 'toon', name: { vi: 'Rượt nhau trong khung tranh', en: 'Chased off the Panel' }, bpm: 122, trim: -1.0, steps: 8, root: 60, scale: 'major', chords: '1 4 1 5 1 4 5 1', lead: 'box', second: 'marimba', low: true, pad: 'glass',
    tune: ['5 3 5 . 6 5 3 .', '4 6 8 . 6 - 4 .', '3 5 3 . 1 2 3 .', '2 - 5, - 2 . . .', '5 3 5 . 8 7 8 .', '9 8 6 . 4 5 6 .', '7 6 5 . 4 3 2 .', '1 . 3 . 1 . . .'],
    arp: { inst: 'pizz', pat: '. . 1+2 . . . 1+2 .' }, bass: '1 . . . 5 . . .', drums: { rim: '. . x . . . x .', shaker: 'x . x . x . x .' }, swing: 0.14, strays: [['star', 19]],
  },
  {
    id: 'tomb', name: { vi: 'Cát và đèn dầu', en: 'Sand and Lamplight' }, bpm: 72, trim: -2.6, steps: 8, root: 64, scale: 'hijaz', chords: '1 1 2 1 1 2 7 1', lead: 'oud', second: 'flute', pad: 'warm',
    tune: ['1 - 2 3 4 3 2 -', '3 - - - 2 - 1 -', '4 - 5 6 5 - 4 -', '3 - - - - - . .', '5 - 6 5 4 - 3 -', '4 - 6 - 8 - 6 -', '7, - 2 - 4 3 2 -', '1 - - - - - . .'],
    bass: '1 - - - 1 - . .', drums: { low: 'x . . . x . . .', rim: '. . x x . . x .' }, bed: [['wind', 0.55]], strays: [['drip', 12]],
  },
  {
    id: 'maze', name: { vi: 'Rẽ trái, rẽ trái, rẽ trái', en: 'Left, Left, Left' }, bpm: 90, trim: -3.1, steps: 10, root: 61, scale: 'minor', chords: '1 6 4 5 1 3 4 5', lead: 'pizz', second: 'epiano', pad: 'glass',
    tune: ['1 . 3 . 5 . 3 . 2 .', '1 . 3 . 6 . 5 . 3 .', '1 . 4 . 6 . 4 . 3 .', '2 . 5 . 7 . 5 . . .', '8 . 5 . 3 . 5 . 2 .', '3 . 5 . 7 . 5 . 3 .', '4 . 6 . 8 . 6 . 4 .', '5 . . 4 . . 2 . . .'],
    bass: '1 - - - - - 5 - - -', drums: { tick: '. . . x . . . x . .', low: 'x . . . . . x . . .' }, bed: [['rumble', 0.35]], strays: [['drip', 9], ['toll', 45]],
  },
  {
    id: 'casino', name: { vi: 'Nhà cái mời nước', en: 'Drinks on the House' }, bpm: 118, trim: -2.5, steps: 8, root: 65, scale: 'major', chords: '2 5 1 6 2 5 1 1', seventh: true, lead: 'vibes', second: 'epiano', pad: 'warm',
    tune: ['. 4 . 6 8 . 6 .', '7 . 6 5 - . 4 .', '3 . 5 . 7 - - .', '5 . 3 . 1 . . .', '. 2 4 . 6 . 8 .', '9 . 8 7 . 5 . 4', '3 - - . 5 . 2 .', '1 . . . . . . .'],
    arp: { inst: 'epiano', pat: '. . . 1+2+3 . . 1+2+3 .' }, bass: '1 . 3 . 5 . 3 .', drums: { ride: 'x . x x x . x x', rim: '. . x . . . x .' }, swing: 0.3, strays: [['coin', 11]],
  },
  {
    id: 'shadow', name: { vi: 'Đừng nhìn lại', en: 'Do Not Look Back' }, bpm: 60, trim: -2.2, steps: 8, root: 59, scale: 'phrygian', chords: '1 2 1 7 1 2 6 1', lead: 'choir', second: 'bell', pad: 'choirpad',
    tune: ['5 - - - - - - -', '6 - - - 5 - - -', '3 - - - - - . .', '2 - - - - - . .', '1 - - - 5 - - -', '4 - - - 2 - - -', '3 - - - - - 2 -', '1 - - - - - . .'],
    bass: '1 - - - - - - -', drums: { low: 'x x . . . . . .' }, bed: [['rumble', 0.9], ['wind', 0.35]], strays: [['thunder', 26], ['toll', 41]],
  },
  {
    id: 'tower', name: { vi: 'Sáu trăm bậc thang', en: 'Six Hundred Steps' }, bpm: 94, trim: -1.9, steps: 8, root: 64, scale: 'minor', chords: '1 6 3 7 1 6 4 5', lead: 'horn', second: 'bell', pad: 'strings',
    tune: ['1 - - 2 3 - 5 -', '6 - - 5 3 - - -', '5 - - 4 3 - 2 -', '2 - - - - - . .', '3 - - 4 5 - 8 -', '8 - - 7 6 - 3 -', '4 - - 5 6 - 8 -', '7 - - - 5 - . .'],
    arp: { inst: 'pizz', pat: '0 0 2 0 0 2 0 2', oct: -1 }, bass: '1 - 1 1 - 1 1 -', drums: { low: 'x . . . x . . .', tom: '. . . . . . x x', tick: 'x x x x x x x x' }, bed: [['wind', 0.4]], strays: [['thunder', 33]],
  },
  {
    id: 'academy', name: { vi: 'Trống trường', en: 'First Bell' }, bpm: 106, trim: -1.9, steps: 8, root: 58, scale: 'major', chords: '1 5 6 3 4 1 4 5', lead: 'bell', second: 'horn', low: true, pad: 'organ',
    tune: ['3 - 2 3 5 - 3 -', '2 - 1 2 5, - . .', '1 - 7, 1 3 - 1 -', '7, - - - . . . .', '6, - 1 - 4 - 3 -', '3 - 5 - 1 - . .', '4 - 3 - 2 - 1 -', '2 - - - . . . .'],
    arp: { inst: 'pizz', pat: '0 . 1 . 2 . 1 .' }, bass: '1 - . . 5 - . .', drums: { low: 'x . . . x . . .', rim: '. . x . . . x x' }, strays: [['star', 27]],
  },
  {
    id: 'theatre', name: { vi: 'Tango sau màn nhung', en: 'Tango behind the Curtain' }, bpm: 100, trim: -1.2, steps: 8, root: 62, scale: 'harmonic', chords: '1 4 5 1 4 1 5 1', lead: 'reed', second: 'vibes', pad: 'strings',
    tune: ['5 - - 6 5 - 3 -', '4 - 6 - 8 - 6 -', '7 - - 8 7 - 5 -', '8 - - - . . . .', '8 - 7 8 6 - 4 -', '5 - 4 5 3 - 1 -', '2 - 4 - 7 - 5 -', '1 - . . 1 . . .'],
    arp: { inst: 'pizz', pat: '. . 1+2 . 1+2 . 1+2 .' }, bass: '1 - . 1 5 . 8 .', drums: { rim: 'x . . x x . x .', low: 'x . . . . . . .' }, strays: [['page', 36]],
  },
  {
    id: 'pharaoh', name: { vi: 'Tên của vua', en: 'The Name of the King' }, bpm: 66, trim: -3.9, steps: 8, root: 62, scale: 'hijaz', chords: '1 1 2 1 4 1 2 1', lead: 'choir', second: 'oud', low: true, pad: 'choirpad',
    tune: ['1 - - - 3 - 5 -', '5 - - - - - . .', '6 - - 5 4 - 2 -', '3 - - - - - . .', '8 - - - 6 - 4 -', '5 - - - 3 - 1 -', '2 - - 3 4 - 6 -', '5 - - - - - . .'],
    arp: { inst: 'harp', pat: '0 1 2 1 3 2 1 2', oct: -1 }, bass: '1 - - - 5 - - -', drums: { low: 'x . . . . . x .', tom: '. . . . x . . .' }, bed: [['wind', 0.35]], strays: [['toll', 32], ['star', 25]],
  },
  {
    id: 'void', name: { vi: 'Trang không chữ', en: 'A Page without Words' }, bpm: 60, trim: -4.0, steps: 8, root: 60, scale: 'lydian', chords: '1 2 1 2 1 2 6 2', seventh: true, lead: 'piano', second: 'bell', low: true, pad: 'glass',
    tune: ['5 . . 3 . . 7 .', '. . 6 . . 4 . .', '3 . . . 2 . . .', '. . . . . . 4 .', '5 . . 3 . . 9 .', '. . 8 . . 6 . .', '3 . . . 1 . . .', '2 . . . . . . .'],
    bass: '1 - - - - - - -', bed: [['wind', 0.2]], strays: [['page', 8], ['star', 31]],
  },
];

export const themeDef = (id: string): ThemeDef => THEMES.find((t) => t.id === id) ?? THEMES[1];

// ---------------------------------------------------------------- reading the notation

/** Half steps above degree 1 for a degree that may leave the octave (1 = the root, 8 = an octave above). */
export function degree(scale: ScaleId, d: number): number {
  const s = SCALES[scale];
  const i = d - 1;
  return s[((i % 7) + 7) % 7] + 12 * Math.floor(i / 7);
}

export interface Note {
  step: number;
  /** in steps */
  len: number;
  midi: number;
}

/** One bar of a tune. */
export function readBar(def: Pick<ThemeDef, 'scale' | 'root' | 'steps'>, line: string): Note[] {
  const out: Note[] = [];
  const tokens = line.split(' ');
  if (tokens.length !== def.steps) throw new Error(`Music: ${tokens.length} steps instead of ${def.steps} in "${line}"`);
  tokens.forEach((t, step) => {
    if (t === '.') return;
    if (t === '-') {
      const last = out.at(-1);
      if (!last || last.step + last.len !== step) throw new Error(`Music: nothing to hold in "${line}"`);
      last.len++;
      return;
    }
    const m = /^([1-9])([#b]?)([',]?)$/.exec(t);
    if (!m) throw new Error(`Music: "${t}" in "${line}"`);
    out.push({ step, len: 1, midi: def.root + degree(def.scale, Number(m[1])) + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0) + (m[3] === "'" ? 12 : m[3] ? -12 : 0) });
  });
  return out;
}

/** The notes of a bar's chord, from low to high; close to the middle octave so that the pad does not jump. */
export function chordOf(def: Pick<ThemeDef, 'scale' | 'root' | 'chords' | 'seventh'>, bar: number): number[] {
  const list = def.chords.split(' ').map(Number);
  const d = list[bar % list.length];
  return (def.seventh ? [0, 2, 4, 6] : [0, 2, 4]).map((x) => def.root + degree(def.scale, d + x));
}
