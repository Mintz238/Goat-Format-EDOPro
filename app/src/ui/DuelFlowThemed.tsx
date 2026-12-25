// Before and after a duel in the themed interfaces: the face-off while the engine starts, then the result.
// Arranged by src/styles/themes-duel.css.
import React, { useEffect, useRef, useState } from 'react';
import type { Language } from '../types';
import { audio } from '../utils/audio';
import { Art } from './JourneyRooms';
import { Icon, Portrait } from './icons';

const step = (i: number) => ({ '--i': i }) as React.CSSProperties;

/** The law (and power) of a Free Duel, on the screen before it. */
export interface LaunchLand {
  hue?: [string, string];
  lines: { name: string; text: string }[];
}
export const LandCard: React.FC<{ land: LaunchLand }> = ({ land }) => (
  <div className="uv-land" style={land.hue ? ({ '--c1': land.hue[0] } as React.CSSProperties) : undefined}>
    {land.lines.map((l, i) => (
      <React.Fragment key={i}>
        <b>{l.name}</b>
        <p>{l.text}</p>
      </React.Fragment>
    ))}
  </div>
);

export const VersusThemed: React.FC<{
  lang: Language;
  me: { name: string; deck: string; art: number };
  foe: { id: string; name: string; title: string; rank: number };
  match: boolean;
  /** Free Duel under a law: what binds both sides, known from here on */
  land?: LaunchLand | null;
}> = ({ lang, me, foe, match, land }) => {
  // the duel's own window has covered the page once: whoever sees it again has finished, so no "VS" any more
  const [over, setOver] = useState(false);
  useEffect(() => {
    const look = () => document.visibilityState === 'hidden' && setOver(true);
    document.addEventListener('visibilitychange', look);
    return () => document.removeEventListener('visibilitychange', look);
  }, []);
  if (over)
    return (
      <div className="uv uv-over">
        <footer>
          <span>{lang === 'vi' ? 'Đang tổng kết trận đấu' : 'Adding up the duel'}</span>
          <i>
            <u />
          </i>
        </footer>
      </div>
    );
  return (
    <div className="uv">
      <section className="uv-me">
        <Art id={me.art} />
        <div>
          <h2>{me.name}</h2>
          <p>{me.deck}</p>
        </div>
      </section>
      <section className="uv-foe">
        <Portrait id={foe.id} />
        <div>
          <h2>{foe.name}</h2>
          <p>
            {lang === 'vi' ? 'Hạng' : 'Rank'} {foe.rank}, {foe.title}
          </p>
        </div>
      </section>
      <b className="uv-vs">VS</b>
      {land && <LandCard land={land} />}
      <footer>
        <span>{match ? (lang === 'vi' ? 'Thắng 2 trong 3 trận' : 'Best of 3') : lang === 'vi' ? 'Đang vào trận' : 'Entering the duel'}</span>
        <i>
          <u />
        </i>
      </footer>
    </div>
  );
};

/** Counts up to `to` with a slowing end. */
export const CountUp: React.FC<{ to: number; ms?: number; delay?: number; lang: Language }> = ({ to, ms = 900, delay = 350, lang }) => {
  const still = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
  const [n, setN] = useState(still ? to : 0);
  const from = useRef(0);
  useEffect(() => {
    if (still) {
      setN(to);
      return;
    }
    const start = performance.now() + delay;
    const a = from.current;
    let raf = 0;
    const tick = (now: number) => {
      const k = Math.max(0, Math.min(1, (now - start) / ms));
      const v = Math.round(a + (to - a) * (1 - (1 - k) ** 3));
      from.current = v;
      setN(v);
      if (k < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [to]);
  return <>{n.toLocaleString(lang === 'vi' ? 'vi-VN' : 'en-US')}</>;
};

export interface Prize {
  key: string;
  tile: React.ReactNode;
  name: string;
  note: string;
  high: boolean;
  /** the first copy of this card */
  fresh: boolean;
}

export const ResultThemed: React.FC<{
  lang: Language;
  result: 'win' | 'loss' | 'draw' | 'closed';
  title: string;
  grade: string;
  foe: { id: string; name: string };
  art: number;
  dp: number;
  dpLines: { label: string; amount: number }[];
  /** campaign points, null in a free duel */
  rp: { delta: number; text: string; pct: number; name: string } | null;
  news: { key: string; tone: 'good' | 'bad' | 'gift'; text: string }[];
  prizes: Prize[];
  onReroll: (() => void) | null;
  stats: { label: string; val: string }[];
  rematch: (() => void) | null;
  replay: (() => void) | null;
  onClose: () => void;
  texts: { rematch: string; replay: string; next: string };
}> = (p) => {
  const L = (vi: string, en: string) => (p.lang === 'vi' ? vi : en);
  const [open, setOpen] = useState(false);
  return (
    <div className="ux-end" data-r={p.result}>
      <div className="ux-face">{p.result === 'win' ? <Art id={p.art} /> : <Portrait id={p.foe.id} />}</div>
      <header>
        <h1>{p.title}</h1>
        <p>
          {L('gặp', 'against')} <b>{p.foe.name}</b>
          <em>{p.grade}</em>
        </p>
      </header>
      <div className="ux-main">
        {p.news.map((x) => (
          <div key={x.key} className={`ux-news ${x.tone}`}>
            <Icon name={x.tone === 'bad' ? 'flag' : x.tone === 'gift' ? 'gift' : 'star'} size={18} /> <span>{x.text}</span>
          </div>
        ))}
        <div className="ux-gain">
          <button className="ux-dp" aria-expanded={open} disabled={!p.dpLines.length} onClick={() => (audio.playSfx('click'), setOpen(!open))}>
            <b>
              +<CountUp to={p.dp} lang={p.lang} />
            </b>
            <span>DP</span>
            <small>{open ? L('Ẩn chi tiết', 'Hide details') : L('Xem chi tiết', 'See details')}</small>
          </button>
          {p.rp && (
            <div className="ux-rp">
              <span>{p.rp.name}</span>
              <b className={p.rp.delta < 0 ? 'bad' : ''}>
                {p.rp.delta === 0 ? L('Không mất RP', 'No RP lost') : `${p.rp.delta > 0 ? '+' : ''}${p.rp.delta} RP`}
              </b>
              <i>
                <u style={{ width: `${p.rp.pct}%` }} />
              </i>
              <small>{p.rp.text}</small>
            </div>
          )}
        </div>
        {open && (
          <ul className="ux-lines">
            {p.dpLines.map((x, i) => (
              <li key={i}>
                <span>{x.label}</span> <b>+{x.amount}</b>
              </li>
            ))}
          </ul>
        )}
        {p.prizes.length > 0 && (
          <div className="ux-prizes" key={p.prizes.map((x) => x.key).join()} style={{ gridTemplateColumns: `repeat(${Math.min(p.prizes.length + (p.onReroll ? 1 : 0), 6)}, minmax(0, 116px))` }}>
            {p.prizes.map((x, i) => (
              <figure key={x.key} style={step(i)} className={x.high ? 'high' : ''}>
                {x.tile}
                {x.fresh && <em className="fresh">{L('Mới', 'New')}</em>}
                <figcaption>
                  <b>{x.name}</b>
                  <small>{x.note}</small>
                </figcaption>
              </figure>
            ))}
            {p.onReroll && (
              <button className="tm-roll ux-roll" onClick={p.onReroll}>
                <Icon name="update" size={18} /> <span>{L('Đổi bài thưởng', 'Reroll prizes')}</span> <em>1</em>
              </button>
            )}
          </div>
        )}
        <dl className="ux-stats">
          {p.stats.map((s) => (
            <div key={s.label}>
              <dd>{s.val}</dd>
              <dt>{s.label}</dt>
            </div>
          ))}
        </dl>
      </div>
      <footer>
        {p.rematch && (
          <button className="u-btn" onClick={p.rematch}>
            <Icon name="sword" size={18} /> {p.texts.rematch}
          </button>
        )}
        <button className="u-btn" disabled={!p.replay} onClick={() => p.replay?.()}>
          <Icon name="play" size={17} /> {p.texts.replay}
        </button>
        <button className="u-cta" onClick={p.onClose}>
          {p.texts.next}
        </button>
      </footer>
    </div>
  );
};
