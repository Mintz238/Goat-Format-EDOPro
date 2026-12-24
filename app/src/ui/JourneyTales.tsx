// "Chuyện của bạn": the runs as the book tells them (journey/chronicle.ts), in the Book tab and at the end of a run.
import { plural } from '../utils/num';
import React, { useMemo, useState } from 'react';
import type { JourneyData } from '../journey/types';
import type { JourneyMeta } from '../journey/meta';
import { tellTale, type Tale } from '../journey/chronicle';
import { chapterDef } from '../journey/world';
import { audio } from '../utils/audio';
import { copyText } from '../utils/copyText';
import { Art } from './JourneyRooms';
import { Face, say, tr, type Lang } from './JourneyLands';

const dayOf = (at: string) => {
  const d = new Date(at);
  const n = (x: number) => String(x).padStart(2, '0');
  return Number.isNaN(d.getTime()) ? '' : `${n(d.getDate())}/${n(d.getMonth() + 1)}/${d.getFullYear()}`;
};
const chapterOf = (t: Tale, lang: Lang) => (t.chapter ? tr(chapterDef(t.chapter).name, lang) : say(lang)('Đường Xưa', 'The Old Road'));

/** One tale. `fresh`: the ink is still appearing. */
export const TaleView: React.FC<{ tale: Tale; data: JourneyData; lang: Lang; fresh?: boolean }> = ({ tale, data, lang, fresh }) => {
  const L = say(lang);
  const page = useMemo(() => tellTale(tale, data, lang), [tale, data, lang]);
  const [done, setDone] = useState(false);
  const copy = async () => {
    audio.playSfx('click');
    const text = [page.title.toUpperCase(), page.lead, ...page.parts.map((p) => `${p.head}\n${p.text}`), page.end].join('\n\n');
    if (!(await copyText(text))) return;
    setDone(true);
    window.setTimeout(() => setDone(false), 1800);
  };
  return (
    <article className={`jl-tale ${fresh ? 'fresh' : ''}`}>
      <small>
        {chapterOf(tale, lang)}
        {(tale.level ?? 0) > 0 && ` · ${L('Bóng Tối', 'Darkness')} ${tale.level}`} · {dayOf(tale.at)}
      </small>
      <h1>{page.title}</h1>
      <p className="lead">{page.lead}</p>
      {page.parts.map((p, i) => (
        <section key={i} style={{ '--i': i + 1 } as React.CSSProperties}>
          <figure>
            <Art id={p.art} />
            {p.face && <Face data={data} id={p.face} />}
          </figure>
          <h2>{p.head}</h2>
          <p>{p.text}</p>
        </section>
      ))}
      <p className="end" style={{ '--i': page.parts.length + 1 } as React.CSSProperties}>
        {page.end}
      </p>
      <footer style={{ '--i': page.parts.length + 2 } as React.CSSProperties}>
        <span>
          {L(`${tale.duels} trận · ${tale.turns} lượt · tầng ${tale.floor}`, `${plural(tale.duels, 'duel')} · ${plural(tale.turns, 'turn')} · floor ${tale.floor}`)}
        </span>
        <button data-journey="tale-copy" onClick={() => void copy()}>
          {done ? L('Đã chép', 'Copied') : L('Chép lại để kể', 'Copy to share')}
        </button>
      </footer>
    </article>
  );
};

/** The shelf of the Book tab: the last runs on the left, one of them open. */
export const TaleShelf: React.FC<{ meta: JourneyMeta; data: JourneyData; lang: Lang }> = ({ meta, data, lang }) => {
  const L = say(lang);
  const tales = meta.tales ?? [];
  const [at, setAt] = useState(0);
  const titles = useMemo(() => tales.map((t) => tellTale(t, data, lang).title), [tales, data, lang]);
  if (!tales.length)
    return (
      <div className="diary">
        <div className="paper">
          <p className="none">{L('Sách chưa có chuyện nào về bạn. Đi một chuyến, thắng hay thua nó cũng chép lại.', 'The book has no tale about you yet. Set out once: won or lost, it writes it down.')}</p>
        </div>
      </div>
    );
  const tale = tales[Math.min(at, tales.length - 1)];
  return (
    <div className="diary tales">
      <div className="list">
        {tales.map((t, i) => (
          <button
            key={`${t.seed}-${t.at}`}
            className={`${t === tale ? 'on' : ''} ${t.won ? 'won' : ''}`}
            data-journey={`tale-${i}`}
            onClick={() => {
              audio.playSfx('card_flip');
              setAt(i);
            }}
          >
            <b>{titles[i]}</b>
            <small>
              {t.won ? '🏆' : '🖋'} {chapterOf(t, lang)}
            </small>
          </button>
        ))}
      </div>
      <TaleView key={`${tale.seed}-${tale.at}`} tale={tale} data={data} lang={lang} />
    </div>
  );
};
