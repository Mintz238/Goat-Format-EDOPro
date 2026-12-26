// "Cờ thế" (journey/puzzles.ts): the board as it will stand in the duel, a hint, and the solution for those who gave up.
import React, { useMemo, useState } from 'react';
import { lpNum } from '../utils/num';
import type { JourneyData, JourneyRun } from '../journey/types';
import { ENDGAME_POT, ENDGAME_TRIES } from '../journey/games';
import { gameAct, gameLeave } from '../journey/run';
import { featDef, type JourneyMeta } from '../journey/meta';
import { canRead, isSheep, puzzleDef, PUZZLES, PUZZLE_GATE, puzzleLock, puzzlesWon, puzzleWorth, readSolution, solutionSteps, TRIES_FOR_SOLUTION, type Place, type PuzzleDef, type PuzzleGain, type Spot } from '../journey/puzzles';
import { audio } from '../utils/audio';
import { useTune } from '../music/player';
import { missingPic } from '../utils/missingPic';
import { Icon } from './icons';
import { Btn, cardNameOf, Face, nameOf, say, Stage, tr, useRoom, type Act, type Lang } from './JourneyLands';

export type PuzzleOutcome = { won: boolean; gain: PuzzleGain } | null;

const STARS = [1, 2, 3] as const;

export const PuzzleTab: React.FC<{
  data: JourneyData;
  meta: JourneyMeta;
  lang: Lang;
  themed: boolean;
  busy: boolean;
  onMeta: (m: JourneyMeta) => void;
  onPlay: (id: string) => Promise<PuzzleOutcome>;
}> = ({ data, meta, lang, themed, busy, onMeta, onPlay }) => {
  useTune('odd');
  const L = say(lang);
  const room = useRoom<HTMLDivElement>(318, 880);
  const [id, setId] = useState(() => PUZZLES.find((p) => !meta.puzzles?.[p.id]?.won && !puzzleLock(meta, p))?.id ?? PUZZLES[0].id);
  const [card, setCard] = useState<number | null>(null);
  const [how, setHow] = useState(false);
  const [last, setLast] = useState<PuzzleOutcome>(null);
  const p = PUZZLES.find((x) => x.id === id)!;
  const state = meta.puzzles?.[id];
  const worth = puzzleWorth(meta, p);
  const read = canRead(meta, p);
  const won = puzzlesWon(meta);
  const next = PUZZLES.find((x) => x.id !== id && !meta.puzzles?.[x.id]?.won && !puzzleLock(meta, x));
  const go = (to: string) => {
    audio.playSfx('card_flip');
    setId(to);
    setCard(null);
    setHow(false);
    setLast(null);
  };
  const play = async () => {
    setLast(null);
    const r = await onPlay(id);
    setCard(null);
    setLast(r);
    setHow(!!r?.won);
  };
  const look = (code: number) => {
    audio.playSfx('click');
    setCard(card === code ? null : code);
  };
  return (
    <div ref={room} className="jl-puz">
      <nav>
        <p>
          <b>
            {won}/{PUZZLES.length}
          </b>{' '}
          {L('thế cờ đã giải', 'endgames solved')}
        </p>
        {STARS.map((n) => {
          const left = Math.max(0, PUZZLE_GATE[n] - won);
          return (
            <div key={n} className={left ? 'shut' : ''}>
              <small>
                {'★'.repeat(n)} {left > 0 && L(`giải thêm ${left} thế để mở`, `solve ${left} more to open`)}
              </small>
              <div>
                {PUZZLES.filter((x) => x.stars === n).map((x) => (
                  <button key={x.id} disabled={!!left} className={`${meta.puzzles?.[x.id]?.won ? 'won' : ''} ${x.id === id ? 'on' : ''}`} data-journey={`puzzle-${x.id}`} aria-label={tr(x, lang)} onClick={() => go(x.id)}>
                    {left ? '🔒' : meta.puzzles?.[x.id]?.won ? '✓' : Number(x.id.slice(1))}
                  </button>
                ))}
              </div>
            </div>
          );
        })}
      </nav>
      <Board data={data} p={p} lang={lang} at={card} onLook={look} key={id} />
      <aside>
        <header>
          <Face data={data} id={p.by} />
          <span>
            <h1>{tr(p, lang)}</h1>
            <small>
              {'★'.repeat(p.stars)} {worth ? `· 💠 ${worth}` : `· ${L('đã giải', 'solved')} ✓`} {state && !state.won ? `· ${L(`${state.n} lần thử`, `${state.n} tries`)}` : ''}
            </small>
          </span>
        </header>
        <div className="say">
          {card !== null ? (
            <CardText data={data} code={card} lang={lang} />
          ) : how ? (
            <Solution data={data} p={p} lang={lang} last={last} />
          ) : (
            <>
              {last && !last.won && <strong className="miss">{L('Chưa được. Thế cờ vẫn còn nguyên đó.', 'Not yet. The board is still there.')}</strong>}
              <q>{lang === 'vi' ? p.hint_vi : p.hint_en}</q>
              <p>{L('Thắng ngay trong lượt này. Đối thủ không có gì để đáp trả, và hết lượt là thua. Chạm một lá để đọc.', 'Win in this very turn. The foe has nothing to answer with, and when the turn ends you lose. Tap a card to read it.')}</p>
            </>
          )}
        </div>
        <div className="acts">
          <button
            className="how"
            disabled={!read}
            data-journey="puzzle-how"
            onClick={() => {
              audio.playSfx('card_flip');
              setCard(null);
              if (!how) onMeta(readSolution(meta, id));
              setHow(!how);
            }}
          >
            {!read ? L(`Lời giải mở sau ${TRIES_FOR_SOLUTION} lần thử`, `The solution opens after ${TRIES_FOR_SOLUTION} tries`) : how ? L('Giấu lời giải', 'Hide the solution') : state?.won ? L('Xem lời giải', 'Read the solution') : L('Xem lời giải (còn nửa thưởng)', 'Read the solution (half reward)')}
          </button>
          {last?.won && next ? (
            <Btn themed={themed} main big dj="puzzle-next" onClick={() => go(next.id)}>
              {L('Thế tiếp theo', 'Next endgame')} ➜
            </Btn>
          ) : (
            <Btn themed={themed} main big dj="puzzle-play" disabled={busy} onClick={() => void play()}>
              <Icon name="pawn" size={20} /> {state ? L('Thử lại', 'Try again') : L('Vào thế cờ', 'Sit down')}
            </Btn>
          )}
        </div>
      </aside>
    </div>
  );
};

/** The endgame of a shadow game: two tries, no solution to read, and the run stands still until it is over. */
export const EndgameTable: React.FC<{
  run: JourneyRun;
  data: JourneyData;
  lang: Lang;
  themed: boolean;
  act: Act;
  busy: boolean;
  onPlay: (id: string) => Promise<PuzzleOutcome>;
}> = ({ run, data, lang, themed, act, busy, onPlay }) => {
  const L = say(lang);
  const g = (run.screen as Extract<JourneyRun['screen'], { type: 'game' }>).game;
  const p = puzzleDef(g.puzzle ?? '') ?? PUZZLES[0];
  const [card, setCard] = useState<number | null>(null);
  const [last, setLast] = useState<PuzzleOutcome>(null);
  const look = (code: number) => {
    audio.playSfx('click');
    setCard(card === code ? null : code);
  };
  const play = async () => {
    setLast(null);
    const r = await onPlay(p.id);
    setCard(null);
    setLast(r);
  };
  // the last try went down with the app: nothing more to win here
  const spent = !g.over && g.lives <= 0;
  return (
    <Stage
      kind="endgame"
      art={p.hand[0] ?? 32274490}
      hue={['#5fae8c', '#0b1f1a']}
      title={`${L('Cờ thế:', 'Endgame:')} ${tr(p, lang)}`}
      text={L('Thắng ngay trong lượt này. Hết lượt là thua thế cờ, không phải thua hành trình.', 'Win in this very turn. When the turn ends the endgame is lost, not your journey.')}
      foot={
        <>
          <span className="jl-steps" aria-label={L('Số lần thử còn lại', 'Tries left')}>
            {Array.from({ length: ENDGAME_TRIES }, (_, i) => (
              <i key={i} className={i < g.lives ? 'on' : ''} />
            ))}
          </span>
          <span className="jl-tip">
            {g.over || spent ? '' : L(`Còn ${g.lives} lần thử`, `${g.lives} ${g.lives === 1 ? 'try' : 'tries'} left`)}
          </span>
          {g.over ? (
            <Btn themed={themed} main big dj="game-leave" onClick={() => act(() => gameLeave(run), 'click')}>
              {g.pot > 0 ? L(`Lấy ${lpNum(g.pot)} vàng và đi tiếp`, `Take ${lpNum(g.pot)} gold and go on`) : L('Đi tiếp', 'Go on')}
            </Btn>
          ) : (
            <>
              {!spent && (
                <Btn themed={themed} main big dj="puzzle-play" disabled={busy} onClick={() => void play()}>
                  <Icon name="pawn" size={20} /> {g.step ? L('Thử lại', 'Try again') : L('Vào thế cờ', 'Sit down')}
                </Btn>
              )}
              <Btn themed={themed} main={spent} dj="game-stop" disabled={busy} onClick={() => act(() => gameLeave(gameAct(run, data, { stop: true })), 'click')}>
                {spent ? L('Đi tiếp', 'Go on') : L('Bỏ qua', 'Walk past')}
              </Btn>
            </>
          )}
        </>
      }
    >
      <div className="jl-puz at-table">
        <Board data={data} p={p} lang={lang} at={card} onLook={look} />
        <aside>
          <header>
            <Face data={data} id={p.by} />
            <span>
              <h1>{nameOf(data, p.by, lang)}</h1>
              <small>
                {'★'.repeat(p.stars)} · 💰 {ENDGAME_POT[p.stars]} {p.stars === 3 && L('và 1 cổ vật', 'and a relic')}
              </small>
            </span>
          </header>
          <div className="say">
            {card !== null ? (
              <CardText data={data} code={card} lang={lang} />
            ) : g.over && g.ok ? (
              <Solution data={data} p={p} lang={lang} last={last ?? { won: true, gain: { shards: 0, feats: [] } }} />
            ) : (
              <>
                {g.ok === false && <strong className="miss">{g.over ? L('Bàn cờ được dọn đi.', 'The board is cleared away.') : L('Chưa được. Còn một lần nữa.', 'Not yet. One more try.')}</strong>}
                <q>{lang === 'vi' ? p.hint_vi : p.hint_en}</q>
                <p>
                  {g.over
                    ? L('Thế cờ này cũng nằm trong mục Cờ thế ở sảnh Hành Trình.', 'This board also stands under Endgames in the hall of the Journey.')
                    : L('Đối thủ không có gì để đáp trả. Chạm một lá để đọc.', 'The foe has nothing to answer with. Tap a card to read it.')}
                </p>
              </>
            )}
          </div>
        </aside>
      </div>
    </Stage>
  );
};

/** Both sides of the board; a card is read by touching it. */
const Board: React.FC<{ data: JourneyData; p: PuzzleDef; lang: Lang; at: number | null; onLook: (code: number) => void }> = ({ data, p, lang, at, onLook }) => {
  const L = say(lang);
  const pic = { data, lang, at, onLook };
  const mates: [string, number[]][] = [
    [L('Mộ bài', 'Graveyard'), p.grave ?? []],
    [L('Bộ bài, từ trên xuống', 'Deck, from the top'), p.deck ?? []],
    [L('Extra Deck', 'Extra Deck'), p.extra ?? []],
  ];
  return (
    <div className="table">
      <div className="side foe">
        <Lp name={nameOf(data, p.by, lang)} lp={p.lp[1]} />
        <Row {...pic} spots={p.foe} />
        <Row {...pic} spots={p.foeBack} spell />
        {!p.foe?.length && !p.foeBack?.length && <em>{L('Sân trống', 'Nothing here')}</em>}
      </div>
      <div className="side mine">
        <Lp name={L('Bạn', 'You')} lp={p.lp[0]} />
        <Row {...pic} spots={p.mine} />
        <Row {...pic} spots={p.back?.map((c) => [c, 'set'] as [number, Place])} spell />
        {!p.mine?.length && !p.back?.length && <em>{L('Sân trống', 'Nothing here')}</em>}
      </div>
      <div className="side hand">
        <small>{L('Trên tay', 'In hand')}</small>
        <Row {...pic} spots={p.hand} />
        {!p.hand.length && <em>{L('Tay trống', 'Empty')}</em>}
        {mates.map(
          ([name, codes]) =>
            codes.length > 0 && (
              <span key={name} className="pile" style={{ '--n': codes.length } as React.CSSProperties}>
                <small>{name}</small>
                <Row {...pic} spots={codes} />
              </span>
            ),
        )}
      </div>
    </div>
  );
};

const Lp: React.FC<{ name: string; lp: number }> = ({ name, lp }) => (
  <span className="lp">
    <small>{name}</small>
    <b>{lp}</b>
    <small>LP</small>
  </span>
);

const Row: React.FC<{ data: JourneyData; lang: Lang; at: number | null; spots?: Spot[]; spell?: boolean; onLook: (code: number) => void }> = ({ data, lang, at, spots, spell, onLook }) =>
  spots?.length ? (
    <span className={`cards ${spell ? 'spell' : ''}`} style={{ '--n': spots.length } as React.CSSProperties}>
      {spots.map((s, i) => {
        const [code, place] = typeof s === 'number' ? [s, 'atk' as Place] : s;
        return (
          <button key={i} className={`${place} ${at === code ? 'on' : ''}`} style={{ '--i': i } as React.CSSProperties} aria-label={cardNameOf(data, code, lang)} onClick={() => onLook(code)}>
            <img src={`goat://pics/${code}.jpg`} alt="" onError={missingPic} />
            {place === 'set' && <i>{lang === 'vi' ? 'ÚP' : 'SET'}</i>}
          </button>
        );
      })}
    </span>
  ) : null;

const CardText: React.FC<{ data: JourneyData; code: number; lang: Lang }> = ({ data, code, lang }) => {
  const c = data.cards.get(code) as { atk?: number; def?: number; level?: number; type: number; desc_vi?: string; desc_en?: string } | undefined;
  return (
    <>
      <b>{cardNameOf(data, code, lang)}</b>
      {c && (c.type & 1) !== 0 && (
        <small>
          {lang === 'vi' ? 'Cấp' : 'Level'} {c.level} · ATK {c.atk} · DEF {c.def}
        </small>
      )}
      <p>{(lang === 'vi' ? c?.desc_vi : c?.desc_en) ?? c?.desc_en}</p>
    </>
  );
};

const Solution: React.FC<{ data: JourneyData; p: PuzzleDef; lang: Lang; last: PuzzleOutcome }> = ({ data, p, lang, last }) => {
  const L = say(lang);
  const steps = useMemo(() => solutionSteps(p), [p]);
  const name = (code: number) => (isSheep(code) ? L('Cừu', 'Sheep Token') : cardNameOf(data, code, lang));
  const verb = { summon: L('Triệu hồi', 'Summon'), turn: L('Đổi thế', 'Turn'), use: L('Dùng', 'Use'), set: L('Úp', 'Set'), attack: L('Tấn công:', 'Attack:'), phase: '' };
  return (
    <>
      {last?.won && (
        <strong className="hit">
          {L('Giải được rồi!', 'Solved!')} {last.gain.shards > 0 && `💠 +${last.gain.shards}`}
          {last.gain.feats.map((f) => {
            const d = featDef(f);
            return d ? ` · ${d.icon} ${tr(d.name, lang)}` : '';
          })}
          {last.gain.notes?.length ? ` · 📌 ${L('xong một lời nhắn', 'a note answered')}` : ''}
        </strong>
      )}
      <p>{lang === 'vi' ? p.why_vi : p.why_en}</p>
      <ol>
        {steps.map((s, i) =>
          s.do === 'phase' ? (
            <li key={i} className="phase">
              {s.phase === 'battle' ? L('Pha Chiến Đấu', 'Battle Phase') : L('Pha Chính 2', 'Main Phase 2')}
            </li>
          ) : (
            <li key={i}>
              {verb[s.do]} <b>{name(s.card!)}</b>
              {s.at.length > 0 && ` → ${s.at.map(name).join(', ')}`}
            </li>
          ),
        )}
      </ol>
    </>
  );
};
