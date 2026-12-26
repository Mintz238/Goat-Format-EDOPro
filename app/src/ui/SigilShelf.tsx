// "Your sigils" of a run: every sigil with its text, and a button that breaks one you do not need for gold.
// The button asks once more in its own place, so a slip of the finger costs nothing.
import React, { useEffect, useRef, useState } from 'react';
import { breakBlocked, breakGold } from '../journey/run';
import type { EnvInst, JourneyData, JourneyRun } from '../journey/types';
import { audio } from '../utils/audio';
import { Icon } from './icons';
import { Gold } from './JourneyRooms';
import { say, type Lang } from './JourneyLands';

/** Pieces of the broken card: corners in % of its box, all meeting near the middle. */
const HUB = [52, 46];
const RIM = [[0, 0], [38, 0], [74, 0], [100, 0], [100, 42], [100, 100], [66, 100], [24, 100], [0, 100], [0, 55]];

/** The card bursts: its pieces fly apart over the list and fade. */
function burst(card: HTMLElement) {
  const list = card.closest<HTMLElement>('.ss');
  const slot = card.parentElement;
  if (!list || !slot || !card.animate || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
  const host = document.createElement('div');
  host.className = 'ss-burst';
  host.inert = true;
  Object.assign(host.style, { left: `${slot.offsetLeft}px`, top: `${slot.offsetTop}px`, width: `${slot.offsetWidth}px`, height: `${slot.offsetHeight}px` });
  RIM.forEach((a, i) => {
    const b = RIM[(i + 1) % RIM.length];
    const piece = card.cloneNode(true) as HTMLElement;
    piece.querySelectorAll('[data-journey]').forEach((x) => x.removeAttribute('data-journey'));
    piece.removeAttribute('data-env');
    Object.assign(piece.style, { position: 'absolute', inset: '0', margin: '0' });
    piece.style.clipPath = `polygon(${HUB[0]}% ${HUB[1]}%, ${a[0]}% ${a[1]}%, ${b[0]}% ${b[1]}%)`;
    host.appendChild(piece);
    const dx = (a[0] + b[0]) / 2 - HUB[0];
    const dy = (a[1] + b[1]) / 2 - HUB[1];
    piece.animate(
      [
        { transform: 'none', opacity: 1, filter: 'brightness(2.2)' },
        { transform: `translate(${dx * 0.06}px, ${dy * 0.06}px)`, opacity: 1, filter: 'brightness(1.3)', offset: 0.25 },
        { transform: `translate(${dx * 1.5}px, ${dy * 0.9 + 70}px) rotate(${dx * 0.5}deg)`, opacity: 0, filter: 'brightness(1)' },
      ],
      { duration: 640, easing: 'cubic-bezier(0.3, 0.1, 0.6, 1)', fill: 'both' },
    );
  });
  list.appendChild(host);
  window.setTimeout(() => host.remove(), 660);
}

export const SigilShelf: React.FC<{
  run: JourneyRun;
  data: JourneyData;
  lang: Lang;
  empty: string;
  card: (e: EnvInst, foot: React.ReactNode) => React.ReactNode;
  onBreak: (index: number, id: string) => void;
}> = ({ run, data, lang, empty, card, onBreak }) => {
  const L = say(lang);
  const [ask, setAsk] = useState<number | null>(null);
  const [won, setWon] = useState<{ n: number; key: number } | null>(null);
  const grid = useRef<HTMLDivElement>(null);
  // the list has moved on: a question about the old third sigil must not hit the new one
  useEffect(() => setAsk(null), [run.env]);
  // curses last: nothing can be done about them here
  const order = run.env.map((e, i) => ({ e, i, why: breakBlocked(run, data, i) })).sort((a, b) => Number(a.why === 'curse') - Number(b.why === 'curse'));
  const some = order.some((o) => !o.why);
  const inDuel = order.some((o) => o.why === 'duel');
  const smash = (o: { e: EnvInst; i: number }) => {
    const el = grid.current?.querySelector<HTMLElement>(`[data-sigil="${o.i}"] > *`);
    if (el) burst(el);
    setWon({ n: breakGold(data, o.e), key: Date.now() });
    onBreak(o.i, o.e.id);
  };
  return (
    <div className="ss">
      {run.env.length > 0 && (
        <div className="ss-top">
          <p>
            {inDuel
              ? L('Đang ở trước trận: đánh xong mới phá được ấn ký.', 'A duel is about to start: sigils can be broken after it.')
              : some
                ? L('Phá ấn ký bạn không cần để lấy vàng. Phá rồi thì không lấy lại được.', 'Break a sigil you do not need for gold. A broken sigil is gone for good.')
                : L('Lời nguyền không phá được ở đây.', 'Curses cannot be broken here.')}
          </p>
          <span className="ss-gold" data-journey="env-gold">
            {won && (
              <em key={won.key} aria-hidden="true">
                +{won.n}
              </em>
            )}
            <Gold n={run.gold.toLocaleString(lang === 'vi' ? 'vi-VN' : 'en-US')} />
          </span>
        </div>
      )}
      {run.env.length === 0 && <p className="ss-none">{empty}</p>}
      <div className="ss-grid" ref={grid}>
        {order.map((o) => {
          const gold = breakGold(data, o.e);
          return (
            <div key={`${o.i}-${o.e.id}`} data-sigil={o.i} className={ask === o.i ? 'asking' : ''}>
              {card(
                o.e,
                o.why ? (
                  o.why === 'curse' && some && <span className="ss-stuck">{L('Lời nguyền: không phá được', 'A curse: cannot be broken')}</span>
                ) : ask === o.i ? (
                  <span className="ss-ask">
                    <button data-journey="env-keep" onClick={() => { audio.playSfx('click'); setAsk(null); }}>
                      {L('Giữ lại', 'Keep it')}
                    </button>
                    <button className="yes" autoFocus data-journey="env-break-yes" onClick={() => smash(o)}>
                      {L('Phá, lấy', 'Break for')} <Gold n={gold} />
                    </button>
                  </span>
                ) : (
                  <button className="ss-break" data-journey="env-break" onClick={() => { audio.playSfx('click'); setAsk(o.i); }}>
                    <Icon name="break" size={15} /> {L('Phá', 'Break')} <Gold n={`+${gold}`} />
                  </button>
                ),
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
};
