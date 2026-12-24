// "Thử tay": draw opening hands from a deck and read the exact chances (utils/openingHand.ts). Used by the deck builder and by a run.
// The GOAT duel mode has DUEL_1ST_TURN_DRAW: whoever goes first draws too, so both players start with 5 cards and play their first turn with 6.
import { dec } from '../utils/num';
import React, { useMemo, useState } from 'react';
import type { CardEntry } from '../types';
import { audio } from '../utils/audio';
import { missingPic } from '../utils/missingPic';
import { chanceToSee, handOdds, judge, shuffled, type HandCard } from '../utils/openingHand';
import { say, type Lang } from './JourneyLands';

type Raw = Pick<CardEntry, 'id' | 'type' | 'level' | 'name_vi' | 'name_en'>;
export const handCard = (c: Raw, lang: Lang, art = c.id): HandCard => ({
  id: art,
  name: (lang === 'vi' ? c.name_vi : c.name_en) || c.name_en,
  kind: c.type & 1 ? 'm' : c.type & 2 ? 's' : 't',
  level: c.level,
  special: Boolean(c.type & 0x2000080),
});

const WORDS = {
  nomonster: { vi: ['Không có lấy một con quái. Úp bẫy rồi cầu nguyện.', 'Toàn phép với bẫy. Mong đối thủ cũng thế.'], en: ['Not one monster. Set a Trap and pray.', 'Spells and Traps only. Hope they have the same.'] },
  stuck: { vi: ['Có quái đấy, nhưng con nào cũng đòi vật tế.', 'Toàn khách sộp, chưa ai chịu ra sân.'], en: ['There are monsters, and all of them want a Tribute.', 'Big names only, and none of them will come out.'] },
  allmonsters: { vi: ['Năm con quái, không ai che lưng.', 'Đông vui, nhưng trống tuyến sau.'], en: ['All monsters, and nobody behind them.', 'A crowd in front, nothing at the back.'] },
  tribute: { vi: ['Hơi nặng tay: nhiều quái cấp cao quá.', 'Một con ra được, mấy con còn lại đứng đợi.'], en: ['A heavy hand: too many high Levels.', 'One can come out, the others stand and wait.'] },
  fine: { vi: ['Tay này chơi được.', 'Ổn. Không đẹp, nhưng ổn.'], en: ['This hand can play.', 'All right. Not pretty, but all right.'] },
  great: { vi: ['Tay đẹp! Quái, phép, bẫy, đủ cả.', 'Rút được thế này thì còn đòi gì nữa.'], en: ['A beauty: monster, Spell and Trap.', 'What more could you ask for?'] },
};

/** cards seen by the first Main Phase */
const OPEN = 6;

export const TestHand: React.FC<{ deck: HandCard[]; lang: Lang; onClose: () => void }> = ({ deck, lang, onClose }) => {
  const L = say(lang);
  const [pile, setPile] = useState(() => shuffled(deck));
  const [more, setMore] = useState(0);
  const [ask, setAsk] = useState<number | null>(null);
  const n = Math.min(deck.length, OPEN + more);
  const hand = pile.slice(0, n);
  const first = pile.slice(0, OPEN);
  const odds = useMemo(() => handOdds(deck, OPEN), [deck]);
  const kinds = useMemo(() => {
    const by = new Map<string, { card: HandCard; copies: number }>();
    for (const c of deck) {
      const g = by.get(c.name);
      if (g) g.copies++;
      else by.set(c.name, { card: c, copies: 1 });
    }
    return [...by.values()].sort((a, b) => b.copies - a.copies || 'mst'.indexOf(a.card.kind) - 'mst'.indexOf(b.card.kind) || a.card.level - b.card.level);
  }, [deck]);
  const verdict = judge(first);
  const words = WORDS[verdict][lang];
  const word = words[first.reduce((s, c) => s + c.id, 0) % words.length];
  const pc = (p: number) => `${Math.round(p * 100)}%`;
  const deal = () => {
    audio.playSfx('card_flip');
    setMore(0);
    setPile(shuffled(deck));
  };
  const asked = ask === null ? null : kinds[ask];
  const stats: [string, string, string][] = [
    ['good', pc(odds.good), L('Tay chơi được: có quái ra sân ngay và có phép hoặc bẫy', 'A playable hand: a monster to Summon and a Spell or Trap')],
    ['bad', pc(odds.stuck), L('Kẹt tay: không quái nào Triệu hồi Thường ngay được', 'Stuck: no monster to Normal Summon right away')],
    ['bad', pc(odds.onlyMonsters), L('Toàn quái, không phép không bẫy', 'Monsters only, no Spell or Trap')],
    ['', dec(odds.monsters), L('Quái trung bình trên tay', 'Monsters in hand on average')],
  ];
  return (
    <div className="modal-backdrop" style={{ zIndex: 70 }} onClick={onClose}>
      <div className="stone-panel gold-frame u-modal land-win th" role="dialog" aria-label={L('Thử tay', 'Test hand')} onClick={(e) => e.stopPropagation()}>
        <div className="u-modal-head lp-head">
          <span className="gold-title">{L('Thử tay', 'Test hand')}</span>
          <small>{L(`Bộ bài chính ${deck.length} lá. 5 lá mở đầu và 1 lá rút đầu lượt.`, `Main deck of ${deck.length}. 5 cards to start and 1 for the turn.`)}</small>
          <button className="btn-stone lp-x" aria-label={L('Đóng', 'Close')} data-hand="close" onClick={onClose}>
            ✕
          </button>
        </div>
        <div className="th-top">
          <div className="th-table">
            <div className="th-hand" key={pile.map((c) => c.id).join()} data-n={n}>
              {hand.map((c, i) => (
                <img key={i} src={`goat://pics/${c.id}.jpg`} alt={c.name} title={c.name} draggable={false} onError={missingPic} style={{ '--i': i } as React.CSSProperties} />
              ))}
            </div>
            <p data-v={verdict}>{word}</p>
            <div className="th-tools">
              <button className="btn-gold" data-hand="new" onClick={deal}>{L('Rút tay khác', 'Another hand')}</button>
              <button className="btn-stone" data-hand="more" disabled={n >= deck.length || n >= 10} onClick={() => (audio.playSfx('card_flip'), setMore(more + 1))}>{L('Rút thêm 1 lá', 'Draw 1 more')}</button>
            </div>
          </div>
          <dl>
            {stats.map(([k, v, text]) => (
              <div key={text} data-k={k}>
                <dt>{v}</dt>
                <dd>{text}</dd>
              </div>
            ))}
          </dl>
        </div>
        <div className="th-ask">
          <p>
            {asked
              ? <><b>{asked.card.name} ×{asked.copies}</b>: {L('lượt đầu', 'on turn 1')} <b>{pc(chanceToSee(deck.length, asked.copies, OPEN))}</b>, {L('tới lượt 3', 'by turn 3')} <b>{pc(chanceToSee(deck.length, asked.copies, OPEN + 2))}</b>, {L('tới lượt 6', 'by turn 6')} <b>{pc(chanceToSee(deck.length, asked.copies, OPEN + 5))}</b></>
              : L('Chạm vào một lá để xem khi nào rút được nó.', 'Touch a card to see when you will draw it.')}
          </p>
          <div className="th-strip">
            {kinds.map((g, i) => (
              <button key={g.card.name} className={ask === i ? 'on' : ''} aria-label={g.card.name} data-hand={`card-${i}`} onClick={() => (audio.playSfx('click'), setAsk(i))}>
                <img src={`goat://pics/${g.card.id}.jpg`} alt="" loading="lazy" draggable={false} onError={missingPic} />
                {g.copies > 1 && <em>×{g.copies}</em>}
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
