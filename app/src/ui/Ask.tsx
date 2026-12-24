// The lobby's own questions and short notices, instead of the grey boxes of the browser (alert, confirm, prompt).
//   if (await ask({ title, text, yes, danger: true })) …      const name = await askName({ title, value, yes });      say('Đã lưu');
// <AskHost/> sits once in App.
import React, { useEffect, useRef, useState } from 'react';
import type { Language } from '../types';
import { audio } from '../utils/audio';
import { Icon, IconName } from './icons';

interface Question {
  title: string;
  text?: React.ReactNode;
  /** words of the button that agrees */
  yes: string;
  danger?: boolean;
  /** a line to fill in, with what stands there first */
  value?: string;
  /** nothing to decide: one button */
  only?: boolean;
}
interface Open extends Question {
  done: (answer: string | null) => void;
}
interface Notice {
  id: number;
  text: string;
  tone: 'ok' | 'bad' | 'info';
  icon?: IconName;
}

let openQuestion: ((q: Open) => void) | null = null;
let addNotice: ((n: Notice) => void) | null = null;
let count = 0;

const put = (q: Question) => new Promise<string | null>((done) => (openQuestion ? openQuestion({ ...q, done }) : done(null)));
/** Yes or no. */
export const ask = async (q: Omit<Question, 'value'>): Promise<boolean> => (await put(q)) !== null;
/** A name; null when the player backs out or leaves it empty. */
export const askName = async (q: Question & { value: string }): Promise<string | null> => (await put(q))?.trim() || null;
/** One line at the bottom that goes away by itself. */
export const say = (text: string, tone: Notice['tone'] = 'ok', icon?: IconName) => addNotice?.({ id: ++count, text, tone, icon });

export const AskHost: React.FC<{ lang: Language }> = ({ lang }) => {
  const [q, setQ] = useState<Open | null>(null);
  const [notices, setNotices] = useState<Notice[]>([]);
  const field = useRef<HTMLInputElement>(null);
  useEffect(() => {
    openQuestion = (next) =>
      setQ((old) => {
        old?.done(null);
        return next;
      });
    addNotice = (n) => {
      setNotices((l) => [...l.filter((x) => x.text !== n.text).slice(-1), n]);
      window.setTimeout(() => setNotices((l) => l.filter((x) => x.id !== n.id)), 2600);
    };
    return () => {
      openQuestion = null;
      addNotice = null;
    };
  }, []);
  useEffect(() => {
    if (q?.value === undefined) return;
    field.current?.focus();
    field.current?.select();
  }, [q]);

  const close = (yes: boolean) => {
    audio.playSfx(yes ? 'confirm' : 'click');
    q?.done(yes ? (field.current?.value ?? '') : null);
    setQ(null);
  };
  return (
    <>
      {q && (
        <div className="modal-backdrop ak-back" onClick={(e) => e.target === e.currentTarget && close(false)}>
          <form
            className="stone-panel gold-frame u-modal ak"
            role="dialog"
            aria-label={q.title}
            data-danger={q.danger || undefined}
            onSubmit={(e) => {
              e.preventDefault();
              close(true);
            }}
            onKeyDown={(e) => e.key === 'Escape' && close(false)}
          >
            <h2>{q.title}</h2>
            {q.text && <div className="txt">{q.text}</div>}
            {q.value !== undefined && <input ref={field} className="input-stone" defaultValue={q.value} maxLength={28} />}
            <footer>
              {!q.only && (
                <button type="button" className="btn-stone" data-ask="no" onClick={() => close(false)}>
                  {lang === 'vi' ? 'Thôi' : 'Cancel'}
                </button>
              )}
              <button type="submit" className={q.danger ? 'btn-danger' : 'btn-gold'} data-ask="yes" autoFocus={q.value === undefined}>
                {q.yes}
              </button>
            </footer>
          </form>
        </div>
      )}
      <div className="ak-says" aria-live="polite">
        {notices.map((n) => (
          <div key={n.id} data-tone={n.tone}>
            <Icon name={n.icon ?? (n.tone === 'bad' ? 'cross' : 'check')} size={17} />
            {n.text}
          </div>
        ))}
      </div>
    </>
  );
};
