// How far a player has come in the journey: chapters, darkness, records. The profile and the hub show this and never a
// win rate: a journey is meant to be lost many times, and its chapters are 12, 18, 24, 32 or endlessly many floors long.

import { hallOf } from './hall.ts';
import { chapterOpen } from './meta.ts';
import type { JourneyMeta } from './meta.ts';
import type { JourneyRecords } from './types.ts';
import { chapterFloors, CHAPTERS } from './world.ts';
import type { ChapterDef } from './world.ts';

export interface ChapterProgress {
  ch: ChapterDef;
  open: boolean;
  wins: number;
  /** highest darkness won, -1: none */
  dark: number;
  /** furthest floor of the runs that are kept (endless tower: the record) */
  floor: number;
  /** null: no last floor */
  floors: number | null;
}

/** Before the book was torn there was no road but the old one: every count is about it. */
const onlyClassic = (meta: JourneyMeta, rec: JourneyRecords) => !Object.keys(meta.wins).length && !(rec.history ?? []).some((h) => h.chapter);

/** Wins of the old road. Its runs have no rules, so `meta.wins` does not know them and `records.wins` counts every chapter. */
export function classicWins(meta: JourneyMeta, rec: JourneyRecords): number {
  const history = rec.history ?? [];
  if (onlyClassic(meta, rec)) return rec.wins;
  return Math.max(history.filter((h) => h.won && !h.chapter).length, hallOf(meta).filter((e) => e.chapter === 'classic').length);
}

export function chapterProgress(meta: JourneyMeta, rec: JourneyRecords): ChapterProgress[] {
  return CHAPTERS.map((ch) => {
    const runs = (rec.history ?? []).filter((h) => (h.chapter ?? 'classic') === ch.id && !h.daily);
    return {
      ch,
      open: chapterOpen(meta, ch.id),
      wins: ch.classic ? classicWins(meta, rec) : meta.wins[ch.id] ?? 0,
      dark: meta.best[ch.id] ?? -1,
      floor: Math.max(0, ch.id === 'tower' ? meta.tower ?? 0 : ch.classic && onlyClassic(meta, rec) ? rec.bestFloor : 0, ...runs.map((h) => h.floor)),
      floors: ch.classic ? 24 : chapterFloors(ch),
    };
  });
}

/** The chapters of the torn book that have an end: this is what "3 of 5 chapters" counts. */
export const isStory = (ch: ChapterDef): boolean => !ch.endless && !ch.classic;

export function journeyProgress(meta: JourneyMeta, rec: JourneyRecords) {
  const chapters = chapterProgress(meta, rec);
  const story = chapters.filter((c) => isStory(c.ch));
  return {
    chapters,
    done: story.filter((c) => c.wins > 0).length,
    total: story.length,
    /** the next one that can be finished */
    next: story.find((c) => c.open && !c.wins)?.ch,
    /** highest darkness won in any chapter, -1: none */
    dark: Math.max(-1, ...story.map((c) => c.dark)),
    bosses: rec.totals?.bosses ?? Object.values(meta.bosses).reduce((a, n) => a + n, 0),
  };
}
