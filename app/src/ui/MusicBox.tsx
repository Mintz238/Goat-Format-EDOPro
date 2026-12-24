// The music box in the book: every tune the player has met, in the four moods it can have (src/music).
import { Ico } from './icons';
import React, { useEffect, useRef, useState } from 'react';
import { audio } from '../utils/audio';
import { REGIONS } from '../journey/world';
import type { JourneyMeta } from '../journey/meta';
import type { Mood } from '../music/synth';
import { music, useTune } from '../music/player';
import { THEMES } from '../music/themes';
import { Art } from './JourneyRooms';
import { hueVars, say, type Lang } from './JourneyLands';

const OUTSIDE: Record<string, { icon: string; art: number; hue: [string, string]; vi: string; en: string }> = {
  home: { icon: '🏠', art: 50913601, hue: ['#d8b45a', '#241a0c'], vi: 'Sảnh', en: 'Lobby' },
  journey: { icon: '📖', art: 18161786, hue: ['#b8b4c8', '#17142a'], vi: 'Cuốn sách', en: 'The book' },
  road: { icon: '🗺', art: 50913601, hue: ['#8aa06a', '#1a2014'], vi: 'Hành Trình gốc', en: 'Classic Journey' },
  draft: { icon: '🃏', art: 55144522, hue: ['#6fb7a5', '#0e2620'], vi: 'Bàn draft', en: 'Draft table' },
  odd: { icon: '🎲', art: 54652250, hue: ['#c58bff', '#241038'], vi: 'Trò Lạ', en: 'Odd duel' },
};

/** The tunes of the lobby are always there; a land's tune once the player has been to the land. */
export const tuneOpen = (meta: JourneyMeta, id: string) => id in OUTSIDE || meta.regions.includes(id);

const BARS = 28;
const Bars: React.FC = () => {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    let frame = 0;
    const draw = () => {
      const now = music.bars(BARS);
      ref.current?.childNodes.forEach((n, i) => ((n as HTMLElement).style.transform = `scaleY(${0.04 + now[i] * 0.96})`));
      frame = requestAnimationFrame(draw);
    };
    draw();
    return () => cancelAnimationFrame(frame);
  }, []);
  return <div className="bars" ref={ref} aria-hidden>{Array.from({ length: BARS }, (_, i) => <i key={i} />)}</div>;
};

export const MusicBox: React.FC<{ meta: JourneyMeta; lang: Lang }> = ({ meta, lang }) => {
  const L = say(lang);
  const [id, setId] = useState('journey');
  const [mood, setMood] = useState<Mood>('calm');
  useTune(id, mood);
  const about = (x: string) => {
    const r = REGIONS.find((y) => y.id === x);
    return r ? { icon: r.icon, art: r.art, hue: r.hue, place: r.name[lang] } : { ...OUTSIDE[x], place: OUTSIDE[x][lang] };
  };
  const now = about(id);
  const moods: [Mood, string][] = [['calm', L('Trên đường', 'On the road')], ['fight', L('Vào trận', 'Duel')], ['boss', L('Gặp trùm', 'Boss')], ['camp', L('Bên lửa', 'By the fire')]];
  const silent = audio.hasOwnTracks();
  return (
    <div className="mbox">
      <section style={hueVars(now.hue)} key={id}>
        <Art id={now.art} />
        <small>{now.icon} {now.place}</small>
        <h2>{THEMES.find((t) => t.id === id)!.name[lang]}</h2>
        <Bars />
        <div className="moods">
          {moods.map(([m, name]) => (
            <button key={m} className={mood === m ? 'on' : ''} aria-pressed={mood === m} data-journey={`mood-${m}`} onClick={() => setMood(m)}>{name}</button>
          ))}
        </div>
        {silent && <p>{L('Đang phát nhạc của bạn trong thư mục BGM, nên hộp nhạc im lặng.', 'Your own music from the BGM folder is playing, so the box is silent.')}</p>}
      </section>
      <ol>
        {THEMES.map((t) => {
          const open = tuneOpen(meta, t.id);
          const a = about(t.id);
          return (
            <li key={t.id}>
              <button className={t.id === id ? 'on' : ''} disabled={!open} style={hueVars(a.hue)} data-journey={`tune-${t.id}`} onClick={() => setId(t.id)}>
                <Ico e={open ? a.icon : '?'} />
                <span><b>{open ? t.name[lang] : '???'}</b><small>{open ? a.place : L('Hãy tới vùng đất đó', 'Go to that land first')}</small></span>
              </button>
            </li>
          );
        })}
      </ol>
    </div>
  );
};
