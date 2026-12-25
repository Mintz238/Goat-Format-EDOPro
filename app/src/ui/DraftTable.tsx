// "Bàn draft" (draft/cup.ts): choose a table, take two cards of every pack, build a deck, fight the knockout cup.
import { plural } from '../utils/num';
import React, { createContext, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { CardEntry, CharacterDef, Rarity } from '../types';
import type { CatalogIndex } from '../utils/deckRules';
import { audio } from '../utils/audio';
import { missingPic } from '../utils/missingPic';
import { getAttrIconPath, getQuickCardSubtype, getRaceIcon, RARITY_ORDER } from '../utils/rarity';
import {
  autoDeck, champion, DECK_MIN, deckOf, direction, hint, isMonster, LEVELS, myMatch, nextSeat, PICKS, prizeOf, ROUNDS, seenIn, setDeck, sortPack, startCup, TAKE, take, winsOf,
  type Cube, type CupLevel, type DraftCup, type DraftStats,
} from '../draft/cup';
import { reportOf, sayRevenge, sayTalk } from '../draft/talk';
import { Icon, Portrait } from './icons';
import { Btn, say, useRoom, type Lang } from './JourneyLands';
import { Art } from './JourneyRooms';

const LEVEL_NAMES = [
  { vi: 'Bàn trà', en: 'Tea table', text_vi: 'Người quen ngồi chơi, hay rút nhầm. Hợp để tập.', text_en: 'Friends at play who often pick badly. Good for practice.' },
  { vi: 'Bàn câu lạc bộ', en: 'Club table', text_vi: 'Ai cũng biết mình muốn gì, và biết cả bạn muốn gì.', text_en: 'Everybody knows what they want, and what you want.' },
  { vi: 'Bàn vô địch', en: 'Champion table', text_vi: 'Không ai rút sai. Không ai chuyền nhầm.', text_en: 'Nobody picks wrong. Nobody passes by mistake.' },
];
const PLACE = { vi: ['Dừng ở tứ kết', 'Dừng ở bán kết', 'Á quân', 'Vô địch!'], en: ['Out in the quarter-final', 'Out in the semi-final', 'Runner-up', 'Champion!'] };
const ROUND = { vi: ['Tứ kết', 'Bán kết', 'Chung kết'], en: ['Quarter-final', 'Semi-final', 'Final'] };

interface Props {
  cube: Cube;
  idx: CatalogIndex;
  characters: CharacterDef[];
  cup: DraftCup | null;
  stats: DraftStats;
  lang: Lang;
  themed: boolean;
  busy: boolean;
  me: string;
  /** the card on the player's profile */
  art: number;
  dp: number;
  /** copies of a card in the collection */
  owned: (id: number) => number;
  onSit: (level: CupLevel) => void;
  onCup: (cup: DraftCup | null) => void;
  onDuel: () => void;
  onPrize: (keep: number[]) => void;
}

export const DraftTable: React.FC<Props> = (p) => {
  const room = useRoom<HTMLDivElement>(372, 880);
  const [look, setLook] = useState<number | null>(null);
  const { cup } = p;
  const kit = { ...p, look, setLook };
  return (
    <MyArt.Provider value={p.art}>
      <div ref={room} className="jl dr" data-draft={cup?.phase ?? 'lobby'}>
        {!cup ? <Lobby {...p} /> : cup.phase === 'draft' ? <Drafting {...kit} cup={cup} /> : cup.phase === 'deck' ? <Building {...kit} cup={cup} /> : <Bracket {...kit} cup={cup} />}
      </div>
    </MyArt.Provider>
  );
};
type Kit = Props & { cup: DraftCup; look: number | null; setLook: (id: number | null) => void };

const num = (n: number, lang: Lang) => n.toLocaleString(lang === 'vi' ? 'vi-VN' : 'en-US');
const cardOf = (idx: CatalogIndex, id: number): CardEntry | undefined => idx.byId.get(id);
const nameOf = (idx: CatalogIndex, id: number) => cardOf(idx, id)?.name_en ?? String(id);
const who = (p: Props, id: string) => {
  const c = p.characters.find((x) => x.id === id);
  // "Yami Yugi (Goat Control)": the part in brackets is for the campaign
  return !id ? p.me : (c ? (p.lang === 'vi' ? c.name_vi : c.name_en) : id).replace(/ \(.*\)$/, '');
};
/** The one word everybody calls them by. Mostly the id of the campaign; these go by another name in this game. */
const CALLED: Record<string, string> = { espa_roba: 'Roba', bonz: 'Kotsuzuka', arkana: 'Pandora', odion: 'Rishid', duke: 'Otogi', solomon: 'Sugoroku', panik: 'PaniK' };
const short = (id: string) => CALLED[id] ?? id.split('_')[0].replace(/^./, (c) => c.toUpperCase());
const Pic: React.FC<{ id: number }> = ({ id }) => <img src={`goat://pics/${id}.jpg`} alt="" draggable={false} onError={missingPic} />;
/** the player's own picture: the art of their signature card, as on the profile */
const MyArt = createContext(0);
const SeatFace: React.FC<{ id: string }> = ({ id }) => {
  const mine = useContext(MyArt);
  return id ? <Portrait id={id} /> : <span className="u-face you"><Art id={mine} /></span>;
};

/** The card under the finger, large, with its text. */
const Look: React.FC<{ card?: CardEntry; lang: Lang; empty: string }> = ({ card, lang, empty }) => {
  if (!card) return <aside className="look none"><Icon name="cards" size={34} /><p>{empty}</p></aside>;
  const race = getRaceIcon(card, lang);
  const mon = (card.type & 1) !== 0;
  return (
    <aside className="look" key={card.id}>
      <Pic id={card.id} />
      <b>{card.name_en}</b>
      <small>
        <img src={getAttrIconPath(card)} alt="" />
        {mon ? `${race?.title ?? ''} ★${card.level}` : getQuickCardSubtype(card, lang).label}
        {mon && <strong>{card.atk < 0 ? '?' : card.atk}/{card.def < 0 ? '?' : card.def}</strong>}
      </small>
      <p>{lang === 'vi' ? card.desc_vi : card.desc_en}</p>
    </aside>
  );
};

// ---------------------------------------------------------------- choosing a table

const Lobby: React.FC<Props> = (p) => {
  const { lang, themed } = p;
  const L = say(lang);
  const faces = useMemo(() => LEVELS.map((l) => p.characters.filter((c) => c.rank >= l.ranks[0] && c.rank <= l.ranks[1] && !c.is_mystery_boss).sort((a, b) => b.rank - a.rank)
    .filter((_, i) => i % 2 === l.id % 2).slice(0, 5)), [p.characters]);
  // the table to try next: the first one not won yet that the purse allows
  const next = Math.max(0, LEVELS.findIndex((l, i) => !p.stats.won[i] && p.dp >= l.fee));
  return (
    <>
      <header className="dr-top">
        <h1>{L('Bàn draft', 'The draft table')}</h1>
        <p>{L('Tám người, mỗi người mở một gói 16 lá, lấy 2, chuyền phần còn lại. Ba gói như thế, rồi đấu loại trực tiếp bằng chính bộ bài vừa rút.', 'Eight people open a pack of 16 each, take 2 and pass the rest on. After three packs you fight a knockout cup with the deck you drafted.')}</p>
      </header>
      <div className="dr-tables">
        {LEVELS.map((l, i) => (
          <section key={l.id} style={{ '--i': i } as React.CSSProperties}>
            <h2>{lang === 'vi' ? LEVEL_NAMES[i].vi : LEVEL_NAMES[i].en}</h2>
            <div className="crowd">{faces[i].map((c) => <Portrait key={c.id} id={c.id} />)}</div>
            <p>{lang === 'vi' ? LEVEL_NAMES[i].text_vi : LEVEL_NAMES[i].text_en}</p>
            <ul>
              <li><Icon name="crown" size={15} /> {L(`Vô địch: ${num(l.dp[3], lang)} DP, giữ ${l.keep[3]} lá`, `Cup: ${num(l.dp[3], lang)} DP, and keep ${plural(l.keep[3], 'card')}`)}</li>
              <li><Icon name="cards" size={15} /> {l.rarity === 'SSS' ? L('Giữ được mọi lá', 'Any card may be kept') : L(`Giữ được lá tới bậc ${l.rarity}`, `Cards up to rarity ${l.rarity} may be kept`)}</li>
              {p.stats.won[i] > 0 && <li className="won"><Icon name="medal" size={15} /> {L(`Bạn đã vô địch ${p.stats.won[i]} lần`, `You won it ${p.stats.won[i] === 1 ? 'once' : `${p.stats.won[i]} times`}`)}</li>}
            </ul>
            <Btn themed={themed} main={i === next} dj={`sit-${i}`} disabled={p.dp < l.fee || p.busy} onClick={() => (audio.playSfx('confirm'), p.onSit(l.id))}>
              {p.dp < l.fee ? L(`Thiếu ${num(l.fee - p.dp, lang)} DP`, `${num(l.fee - p.dp, lang)} DP short`) : <>{L('Ngồi vào', 'Sit down')} · {l.fee ? `${num(l.fee, lang)} DP` : L('miễn phí', 'free')}</>}
            </Btn>
          </section>
        ))}
      </div>
    </>
  );
};

// ---------------------------------------------------------------- taking cards

const Table: React.FC<Kit & { hush: boolean }> = (p) => {
  const { cup, idx, lang } = p;
  const d = direction(cup.round);
  const to = nextSeat(cup.round);
  const order = d > 0 ? cup.seats.map((_, i) => i) : cup.seats.map((_, i) => (cup.seats.length - i) % cup.seats.length);
  const talk = cup.talk;
  return (
    <div className="dr-table">
      {order.map((s) => (
        <React.Fragment key={s}>
          <div className={`seat ${s === 0 ? 'me' : ''} ${s === to ? 'to' : ''} ${talk?.who === s ? 'says' : ''}`}>
            <SeatFace id={cup.seats[s].id} />
            <small>{s === 0 ? say(lang)('Bạn', 'You') : short(cup.seats[s].id)}</small>
          </div>
          <Icon name="next" size={13} />
        </React.Fragment>
      ))}
      {talk && !p.hush && (
        <p key={`${cup.round}-${cup.pick}`} className="bubble" data-side={order.indexOf(talk.who) > 3 ? 'right' : undefined} style={{ '--at': order.indexOf(talk.who) } as React.CSSProperties}>
          <b>{who(p, cup.seats[talk.who].id)}</b> {sayTalk(talk, cup.seats[talk.who].id, (id) => nameOf(idx, id), lang, cup.seed + cup.round * 8 + cup.pick)}
        </p>
      )}
    </div>
  );
};

const count = (cube: Cube, ids: number[]) => {
  const g = { m: 0, h: 0, s: 0, t: 0 };
  for (const id of ids) g[cube.cards.get(id)?.g ?? 'm']++;
  return g;
};
const Mix: React.FC<{ cube: Cube; ids: number[]; lang: Lang }> = ({ cube, ids, lang }) => {
  const L = say(lang);
  const g = count(cube, ids);
  return (
    <span className="mix">
      <i className="m">{g.m + g.h}</i> {L('quái', g.m + g.h === 1 ? 'monster' : 'monsters')}{g.h > 0 && <small> ({L(`${g.h} cấp cao`, `${g.h} high`)})</small>}
      <i className="s">{g.s}</i> {L('phép', g.s === 1 ? 'spell' : 'spells')}
      <i className="t">{g.t}</i> {L('bẫy', g.t === 1 ? 'trap' : 'traps')}
    </span>
  );
};

const Drafting: React.FC<Kit> = (p) => {
  const { cup, cube, idx, lang, themed, look, setLook } = p;
  const L = say(lang);
  const pack = cup.packs[0];
  const [mine, setMine] = useState<number[]>([]);
  const [gone, setGone] = useState(false);
  const [mineOpen, setMineOpen] = useState(false);
  const pool = cup.seats[0].pool;
  const key = `${cup.round}-${cup.pick}`;
  useEffect(() => {
    setMine([]);
    setGone(false);
  }, [key]);
  const timer = useRef(0);
  useEffect(() => () => window.clearTimeout(timer.current), []);
  const toggle = (i: number) => {
    if (gone) return;
    audio.playSfx('click');
    setLook(pack[i]);
    setMine((m) => (m.includes(i) ? m.filter((x) => x !== i) : [...m, i].slice(-TAKE)));
  };
  const go = () => {
    if (gone || mine.length !== TAKE) return;
    audio.playSfx('card_flip');
    setGone(true);
    // the state is ready before the cards have left: closing the game now loses nothing
    const next = take(cup, cube, mine);
    timer.current = window.setTimeout(() => {
      if (next.round !== cup.round || next.phase !== 'draft') audio.playSfx('ultra_pull');
      p.onCup(next);
    }, 330);
  };
  // as many rows as make the cards biggest in the room there is; a last row that is not full stands in the middle
  const grid = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const el = grid.current;
    if (!el) return;
    const lay = () => {
      const n = el.children.length, width = (rows: number) => { const cols = Math.ceil(n / rows); return Math.min((el.clientWidth - 8 * (cols - 1)) / cols, ((el.clientHeight - 8 * (rows - 1)) / rows) * (421 / 614)); };
      const rows = [1, 2, 3].reduce((a, b) => (width(b) > width(a) + 1 ? b : a)), cols = Math.ceil(n / rows), first = (rows - 1) * cols;
      el.style.setProperty('--rows', String(rows));
      el.style.setProperty('--cols', String(cols));
      el.style.setProperty('--high', `${Math.min(210, width(rows)) * (614 / 421)}px`);
      [...el.children].forEach((x, i) => ((x as HTMLElement).style.gridColumnStart = i === first ? String(1 + cols - (n - first)) : ''));
    };
    lay();
    const seen = new ResizeObserver(lay);
    seen.observe(el);
    return () => seen.disconnect();
  }, [key, mineOpen]);
  const shown = look !== null && (pack.includes(look) || (mineOpen && pool.includes(look))) ? look : mine.length ? pack[mine[mine.length - 1]] : null;
  return (
    <>
      <Table {...p} hush={mine.length > 0 || mineOpen} />
      <div className="dr-main">
        <Look card={shown === null ? undefined : cardOf(idx, shown)} lang={lang} empty={L('Chạm một lá để đọc.', 'Tap a card to read it.')} />
        <div className="dr-desk">
          {mineOpen ? (
            <PoolGrid {...p} ids={sortPack(cube, pool)} />
          ) : (
            <div key={key} ref={grid} className="dr-pack" data-gone={gone || undefined} style={{ '--d': direction(cup.round) } as React.CSSProperties}>
              {pack.map((id, i) => (
                <button key={i} className={mine.includes(i) ? 'on' : ''} style={{ '--i': i } as React.CSSProperties} data-journey={`draft-${i}`} aria-pressed={mine.includes(i)} aria-label={nameOf(idx, id)} onClick={() => toggle(i)}>
                  <Pic id={id} />
                </button>
              ))}
            </div>
          )}
          <footer>
            <span className="step">{L(`Gói ${cup.round + 1}/${ROUNDS} · lượt ${cup.pick + 1}/${PICKS}`, `Pack ${cup.round + 1}/${ROUNDS} · pick ${cup.pick + 1}/${PICKS}`)}</span>
            <button className={`mine ${mineOpen ? 'on' : ''}`} data-journey="draft-mine" disabled={!pool.length} onClick={() => (audio.playSfx('click'), setMineOpen(!mineOpen))}>
              {mineOpen ? L('Quay lại gói bài', 'Back to the pack') : <><b>{pool.length}</b> {L('lá đã lấy', 'taken')}</>}
            </button>
            <Mix cube={cube} ids={pool} lang={lang} />
            <span className="gap" />
            {!mineOpen && (
              <Btn themed={themed} dj="draft-hint" disabled={gone} onClick={() => { const h = hint(cup, cube); audio.playSfx('click'); setMine(h); setLook(pack[h[0]]); }}>
                {L('Gợi ý', 'Hint')}
              </Btn>
            )}
            <Btn themed={themed} main dj="draft-take" disabled={gone || mineOpen || mine.length !== TAKE} onClick={go}>
              {pack.length === TAKE ? L('Lấy nốt', 'Take the rest') : L(`Lấy ${mine.length}/${TAKE} lá`, `Take ${mine.length}/${TAKE}`)}
            </Btn>
          </footer>
        </div>
      </div>
    </>
  );
};

/** Many cards, small. `on`: these are chosen, the others are pale. */
const PoolGrid: React.FC<Kit & { ids: number[]; on?: (i: number) => boolean; off?: (i: number) => boolean; onPick?: (i: number) => void }> = ({ ids, on, off, onPick, idx, setLook }) => (
  <div className="dr-pool" data-pick={onPick ? 1 : undefined}>
    {ids.map((id, i) => (
      <button key={i} className={`${on?.(i) ? 'on' : ''} ${off?.(i) ? 'off' : ''}`} data-journey={`pool-${i}`} aria-pressed={on ? on(i) : undefined} aria-label={nameOf(idx, id)}
        onMouseEnter={() => setLook(id)} onFocus={() => setLook(id)}
        onClick={() => { audio.playSfx('click'); setLook(id); onPick?.(i); }}>
        <Pic id={id} />
      </button>
    ))}
  </div>
);

// ---------------------------------------------------------------- building the deck

const Building: React.FC<Kit> = (p) => {
  const { cup, cube, idx, lang, themed, look } = p;
  const L = say(lang);
  const pool = cup.seats[0].pool;
  // the pool in reading order, each place pointing back to the pool
  const order = useMemo(() => {
    const left = pool.map((_, i) => i);
    return sortPack(cube, pool).map((id) => left.splice(left.findIndex((i) => pool[i] === id), 1)[0]);
  }, [pool, cube]);
  const deck = cup.deck;
  const ids = deck.map((i) => pool[i]);
  const flip = (i: number) => p.onCup(setDeck(cup, deck.includes(i) ? deck.filter((x) => x !== i) : [...deck, i]));
  return (
    <>
      <header className="dr-bar">
        <h1>{L('Xếp bộ bài của bạn', 'Build your deck')}</h1>
        <p>{L('Lá sáng nằm trong bộ bài, lá mờ ở lại ngoài. Cần ít nhất 40 lá.', 'Bright cards are in the deck, pale ones stay out. At least 40 are needed.')}</p>
      </header>
      <div className="dr-main">
        <Look card={look === null ? undefined : cardOf(idx, look)} lang={lang} empty={L('Chạm một lá để đọc và để đổi.', 'Tap a card to read it and to swap it.')} />
        <div className="dr-desk">
          <PoolGrid {...p} ids={order.map((i) => pool[i])} on={(k) => deck.includes(order[k])} off={(k) => !deck.includes(order[k])} onPick={(k) => flip(order[k])} />
          <footer>
            <span className={`step ${deck.length < DECK_MIN ? 'bad' : ''}`}>{L(`${deck.length} lá`, `${plural(deck.length, 'card')}`)}</span>
            <Mix cube={cube} ids={ids} lang={lang} />
            <span className="gap" />
            <Btn themed={themed} dj="deck-auto" onClick={() => (audio.playSfx('click'), p.onCup(setDeck(cup, autoDeck(cube, pool))))}>{L('Xếp giúp tôi', 'Build it for me')}</Btn>
            <Btn themed={themed} main dj="deck-go" disabled={deck.length < DECK_MIN} onClick={() => (audio.playSfx('confirm'), p.setLook(null), p.onCup(startCup(cup)))}>{cup.bracket.length ? L('Xong, đấu tiếp', 'Done, back to the cup') : L('Vào giải', 'Enter the cup')}</Btn>
          </footer>
        </div>
      </div>
    </>
  );
};

// ---------------------------------------------------------------- the cup

const Bracket: React.FC<Kit> = (p) => {
  const { cup, cube, idx, lang, themed, look, setLook } = p;
  const L = say(lang);
  const at = myMatch(cup);
  const [keeping, setKeeping] = useState(false);
  const best = champion(cup);
  if (keeping) return <Keeping {...p} onBack={() => setKeeping(false)} />;
  const rounds = Array.from({ length: 3 }, (_, r) => cup.bracket[r] ?? Array.from({ length: 4 >> r }, () => null));
  const last = cup.bracket[cup.phase === 'over' ? cup.bracket.length - 1 : cup.bracket.length - 2] ?? [];
  const chip = (seat: number | undefined, win: boolean | undefined, key: string) =>
    seat === undefined ? <span key={key} className="chip empty">?</span> : (
      <span key={key} className={`chip ${seat === 0 ? 'me' : ''} ${win === true ? 'win' : win === false ? 'out' : ''}`}>
        <SeatFace id={cup.seats[seat].id} />
        <b>{seat ? short(cup.seats[seat].id) : p.me}</b>
      </span>
    );
  return (
    <div className="dr-cup">
      <section className="tree">
        {rounds.map((r, i) => (
          <div key={i} className="round">
            <h3>{ROUND[lang][i]}</h3>
            <div>
              {r.map((m, k) => (
                <div key={k} className={`duel ${m && (m.a === 0 || m.b === 0) && m.win === undefined ? 'now' : ''}`}>
                  {chip(m?.a, m?.win === undefined ? undefined : m.win === m.a, 'a')}
                  {chip(m?.b, m?.win === undefined ? undefined : m.win === m.b, 'b')}
                </div>
              ))}
            </div>
          </div>
        ))}
        <ul className="news">
          {last.map((m, i) => {
            if (m.win === undefined || m.a === 0 || m.b === 0) return null;
            const lose = m.win === m.a ? m.b : m.a;
            const ace = deckOf(cup, cube, m.win).filter((id) => isMonster(cube.cards.get(id)!)).sort((a, b) => cube.cards.get(b)!.p - cube.cards.get(a)!.p)[0];
            const names = [short(cup.seats[m.win].id), short(cup.seats[lose].id)];
            return <li key={i}><b>{names[0]}</b> {L('thắng', 'beat')} {names[1]}. {reportOf(names[0], names[1], nameOf(idx, ace), m.turns ?? 9, lang, cup.seed + i * 3 + cup.bracket.length)}</li>;
          })}
        </ul>
      </section>
      {at ? (
        <NextFoe {...p} seat={at.foe} round={at.round} />
      ) : (
        <aside className="foe end" data-won={best === 0 || undefined}>
          <SeatFace id={cup.seats[best ?? 0].id} />
          <h2>{PLACE[lang][winsOf(cup)]}</h2>
          {best !== 0 && <p>{L(`Cúp về tay ${who(p, cup.seats[best!].id)}.`, `The cup goes to ${who(p, cup.seats[best!].id)}.`)}</p>}
          <strong>+{num(prizeOf(cup).dp, lang)} DP</strong>
          <p>{prizeOf(cup).keep ? L(`Bạn được giữ lại ${prizeOf(cup).keep} lá trong số bài đã rút.`, `You may keep ${prizeOf(cup).keep} of the cards you drafted.`) : L('Lần này ra về tay không, nhưng ai cũng nhớ mặt bạn.', 'No cards this time, but they will remember you.')}</p>
          <Btn themed={themed} main big dj="cup-prize" onClick={() => { audio.playSfx('confirm'); if (prizeOf(cup).keep) { setLook(null); setKeeping(true); } else p.onPrize([]); }}>
            {prizeOf(cup).keep ? L('Chọn lá giữ lại', 'Choose your cards') : L('Nhận thưởng', 'Take the prize')}
          </Btn>
        </aside>
      )}
      {look !== null && at && (
        <div className="dr-zoom" onClick={() => setLook(null)}>
          <Look card={cardOf(idx, look)} lang={lang} empty="" />
        </div>
      )}
    </div>
  );
};

const NextFoe: React.FC<Kit & { seat: number; round: number }> = (p) => {
  const { cup, cube, idx, lang, themed, setLook, seat, round } = p;
  const L = say(lang);
  const { id } = cup.seats[seat];
  const ch = p.characters.find((c) => c.id === id);
  const seen = seenIn(cup, cube, seat);
  const sore = cup.sore?.[seat];
  const [leave, setLeave] = useState(false);
  return (
    <aside className="foe">
      <div className="who">
        <Portrait id={id} />
        <div>
          <small>{ROUND[lang][round]}</small>
          <h2>{who(p, id)}</h2>
        </div>
      </div>
      <p className="quote">“{sore?.length ? sayRevenge(nameOf(idx, sore[sore.length - 1]), lang, cup.seed + seat) : ch ? (lang === 'vi' ? ch.quote_vi : ch.quote_en) : '...'}”</p>
      <h3>{seen.length ? L(`Bạn đã chuyền ${seen.length} lá trong bộ bài này:`, `You passed on ${plural(seen.length, 'card')} of this deck:`) : L('Bạn chưa từng thấy lá nào của họ.', 'You have not seen a single card of theirs.')}</h3>
      <div className="seen">
        {seen.slice(0, 10).map((c, i) => (
          <button key={i} data-journey={`seen-${i}`} aria-label={nameOf(idx, c)} onClick={() => (audio.playSfx('click'), setLook(c))}><Pic id={c} /></button>
        ))}
      </div>
      <Btn themed={themed} main big dj="cup-duel" disabled={p.busy} onClick={() => (audio.playSfx('confirm'), p.onDuel())}>
        <Icon name="sword" size={20} /> {L('Vào trận', 'Duel')}
      </Btn>
      <div className="small">
        <button data-journey="cup-deck" onClick={() => (audio.playSfx('click'), setLook(null), p.onCup({ ...cup, phase: 'deck' }))}>{L('Đổi bài trong bộ', 'Change my deck')}</button>
        <button data-journey="cup-leave" className={leave ? 'bad' : ''} onClick={() => { audio.playSfx('click'); if (leave) p.onCup(null); else setLeave(true); }}>
          {leave ? L('Chắc chưa? Không có thưởng', 'Sure? There is no prize') : L('Bỏ giải', 'Leave the cup')}
        </button>
      </div>
    </aside>
  );
};

const Keeping: React.FC<Kit & { onBack: () => void }> = (p) => {
  const { cup, cube, idx, lang, themed, look } = p;
  const L = say(lang);
  const { keep, dp } = prizeOf(cup);
  const { rarity } = LEVELS[cup.level];
  const ids = useMemo(() => sortPack(cube, cup.seats[0].pool), [cup, cube]);
  const allowed = (r: Rarity | undefined) => RARITY_ORDER.indexOf(r ?? 'C') <= RARITY_ORDER.indexOf(rarity);
  const [on, setOn] = useState<number[]>([]);
  const barred = (k: number) => !allowed(cardOf(idx, ids[k])?.rarity) || p.owned(ids[k]) + on.filter((x) => x !== k && ids[x] === ids[k]).length >= 3;
  const free = ids.filter((_, k) => !barred(k)).length;
  const need = Math.min(keep, free);
  return (
    <>
      <header className="dr-bar">
        <h1>{L(`Giữ lại ${keep} lá`, `Keep ${keep} ${keep === 1 ? 'card' : 'cards'}`)}</h1>
        <p>{L(`Lá mờ thì không giữ được: ${rarity === 'SSS' ? '' : `quá bậc ${rarity}, hoặc `}bạn đã có đủ 3 bản.`, `Pale cards cannot be kept: ${rarity === 'SSS' ? '' : `above rarity ${rarity}, or `}you own 3 copies.`)}</p>
      </header>
      <div className="dr-main">
        <Look card={look === null ? undefined : cardOf(idx, look)} lang={lang} empty={L('Chạm một lá để chọn.', 'Tap a card to choose it.')} />
        <div className="dr-desk">
          <PoolGrid {...p} ids={ids} on={(k) => on.includes(k)} off={(k) => !on.includes(k) && barred(k)}
            onPick={(k) => setOn((s) => (s.includes(k) ? s.filter((x) => x !== k) : barred(k) ? s : [...s, k].slice(-keep)))} />
          <footer>
            <span className="step">{on.length}/{need}</span>
            <span className="picked">{on.map((k) => nameOf(idx, ids[k])).join(', ')}</span>
            <span className="gap" />
            <Btn themed={themed} dj="keep-back" onClick={() => (audio.playSfx('click'), p.onBack())}>{L('Xem lại giải', 'Back to the cup')}</Btn>
            <Btn themed={themed} main dj="keep-go" disabled={on.length < need} onClick={() => (audio.playSfx('ultra_pull'), p.onPrize(on.map((k) => ids[k])))}>{L(`Nhận, cùng ${num(dp, lang)} DP`, `Take ${keep === 1 ? 'it' : 'them'} and ${num(dp, lang)} DP`)}</Btn>
          </footer>
        </div>
      </div>
    </>
  );
};
