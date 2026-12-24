import React, { useEffect, useRef } from 'react';
import type { Language } from '../types';
import { audio } from '../utils/audio';
import { Icon } from './icons';

/** The box to look for a card: how many it found, and one touch to empty it. */
export const FindBox: React.FC<{ lang: Language; value: string; onChange: (v: string) => void; hint: string; found?: number }> = ({ lang, value, onChange, hint, found }) => (
  <label className="find">
    <Icon name="search" size={17} />
    <input
      className="input-stone"
      type="text"
      enterKeyHint="search"
      autoComplete="off"
      spellCheck={false}
      placeholder={hint}
      aria-label={hint}
      value={value}
      onChange={(e) => onChange(e.target.value)}
      onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
    />
    {found !== undefined && <small aria-live="polite">{found}</small>}
    {value && (
      <button
        type="button"
        aria-label={lang === 'vi' ? 'Xóa chữ đang tìm' : 'Clear the search'}
        onClick={(e) => {
          e.preventDefault();
          audio.playSfx('click');
          onChange('');
        }}
      >
        <Icon name="cross" size={15} />
      </button>
    )}
  </label>
);

/** Put after a long list: asks for the next part a little before the player gets there. */
export const MoreBelow: React.FC<{ onMore: () => void }> = ({ onMore }) => {
  const at = useRef<HTMLDivElement>(null);
  const more = useRef(onMore);
  more.current = onMore;
  useEffect(() => {
    const el = at.current!;
    let root = el.parentElement;
    while (root && !/auto|scroll/.test(getComputedStyle(root).overflowY)) root = root.parentElement;
    const seen = new IntersectionObserver((x) => x.some((e) => e.isIntersecting) && more.current(), { root, rootMargin: '900px 0px' });
    seen.observe(el);
    return () => seen.disconnect();
  }, []);
  return <div ref={at} className="find-more" />;
};

/** An empty list says why it is empty and offers the way out. */
export const NothingFound: React.FC<{ text: string; go?: string; onGo?: () => void }> = ({ text, go, onGo }) => (
  <div className="find-none">
    <Icon name="search" size={34} />
    <p>{text}</p>
    {go && (
      <button className="u-btn" onClick={() => (audio.playSfx('click'), onGo?.())}>
        {go}
      </button>
    )}
  </div>
);
