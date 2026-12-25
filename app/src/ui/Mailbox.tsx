// "Hộp thư": the letters of the duelists, their replies and the album of pen friends (mail/mail.ts).
import React, { useEffect, useState } from 'react';
import type { AppScreen, CharacterDef } from '../types';
import { audio } from '../utils/audio';
import { missingPic } from '../utils/missingPic';
import { regionDef } from '../journey/world';
import { answeredCount, canToss, goalOf, heartsOf, isReady, letterOf, newCount, payOf, readyCount, SPARE, type Ask, type MailState, type Reply } from '../mail/mail';
import { WRITERS } from '../mail/letters';
import { plural, lpNum } from '../utils/num';
import { Icon, Portrait } from './icons';
import { Art } from './JourneyRooms';
import { say, tr, type Lang } from './JourneyLands';
import type { HubTab } from './hubLink';

const RACE: Record<number, [string, string]> = { 0x1: ['Chiến Binh', 'Warriors'], 0x800: ['Côn Trùng', 'Insects'] };

/** The name everybody knows them by, where the id is not it. */
const SHORT: Record<string, [string, string]> = { arkana: ['Pandora', 'Pandora'], odion: ['Rishid', 'Rishid'], duke: ['Otogi', 'Otogi'], solomon: ['Sugoroku', 'Sugoroku'], espa_roba: ['Espa Roba', 'Espa Roba'], phantom_duelist: ['Kẻ Vô Danh', 'Phantom'], bonz: ['Kotsuzuka', 'Kotsuzuka'], panik: ['PaniK', 'PaniK'], lumis: ['Lumis', 'Lumis'] };
export const shortName = (id: string, lang: Lang) => SHORT[id]?.[lang === 'vi' ? 0 : 1] ?? id[0].toUpperCase() + id.slice(1);

/** What a letter wants, in plain words. */
export function askText(ask: Ask, lang: Lang, nameOf: (id: string) => string): string {
  const L = say(lang);
  const n = 'n' in ask ? lpNum(ask.n) : '';
  switch (ask.k) {
    case 'land':
      return L(`Thắng 1 trận ở ${regionDef(ask.land).name.vi}`, `Win a duel in: ${regionDef(ask.land).name.en}`);
    case 'beat':
      return L(`Hạ ${nameOf(ask.foe)}`, `Beat ${nameOf(ask.foe)}`);
    case 'tribe':
      return L(`Thắng với bộ bài có từ ${n} ${RACE[ask.race][0]}`, `Win with ${n} or more ${RACE[ask.race][1]} in your deck`);
    case 'odd':
      return L('Thắng Trò Lạ', 'Win the Odd Duel');
    case 'puzzle':
      return L('Giải 1 ván Cờ thế', 'Solve an Endgame');
    case 'cup':
      return L('Thắng 1 trận ở Bàn draft', 'Win a match at the Draft Table');
    case 'boss':
      return L('Hạ 1 trùm trong Hành Trình', 'Beat a boss in the Journey');
    case 'free':
      return L(`Thắng ${n} trận Chiến Dịch hoặc Đấu Tự Do`, `Win ${n} Campaign or Free Duels`);
    case 'floors':
      return L(`Thắng ${n} trận trong Hành Trình`, `Win ${plural(ask.n ?? 0, 'duel', n)} in the Journey`);
    case 'raid':
      return L(`Rút ${n} LP của Kẻ Nuốt Trang`, `Take ${n} LP off the Page Eater`);
    case 'packs':
      return L(`Mở ${n} gói bài`, ask.n === 1 ? 'Open a pack' : `Open ${n} packs`);
    case 'quick':
      return L(`Thắng trong ${n} lượt`, `Win within ${plural(ask.n ?? 0, 'turn', n)}`);
    case 'late':
      return L(`Thắng một trận từ ${n} lượt trở lên`, `Win a duel of ${plural(ask.n ?? 0, 'turn', n)} or more`);
    case 'safe':
      return L(`Thắng khi còn từ ${n} LP trở lên`, `Win with ${n} LP or more left`);
    case 'brink':
      return L(`Thắng khi còn ${n} LP trở xuống`, `Win with ${n} LP or less left`);
    case 'hit':
      return L(`Một đòn từ ${n} sát thương trở lên`, `One hit of ${n} damage or more`);
    case 'traps':
      return L(`Kích hoạt ${n} lá Bẫy`, `Activate ${n} Traps`);
    case 'spells':
      return L(`Kích hoạt ${n} lá Phép`, `Activate ${n} Spells`);
    case 'slay':
      return L(`Phá hủy ${n} quái`, `Destroy ${n} monsters`);
    case 'summon':
      return L(`Triệu hồi ${n} quái`, `Summon ${n} monsters`);
    case 'damage':
      return L(`Gây tổng cộng ${n} sát thương`, `Deal ${n} damage in total`);
  }
}

/** Where to do it. */
export function wayTo(ask: Ask, free: boolean): { to: AppScreen; tab?: HubTab; land?: string } {
  switch (ask.k) {
    case 'odd':
      return { to: 'odd' };
    case 'cup':
      return { to: 'draft' };
    case 'puzzle':
      return { to: 'journey', tab: 'puzzles' };
    case 'raid':
      return { to: 'journey', tab: 'raid' };
    case 'boss':
    case 'floors':
      return { to: 'journey', tab: 'go' };
    case 'packs':
      return { to: 'shop' };
    case 'tribe':
      return { to: 'deck_builder' };
    case 'land':
      return { to: 'free_duel', land: ask.land };
    default:
      return { to: free ? 'free_duel' : 'campaign' };
  }
}

const Stamp: React.FC<{ card: number; day?: string; dull?: boolean }> = ({ card, day, dull }) => (
  <span className="ml-stamp" data-dull={dull ? 1 : undefined}>
    <Art id={card} />
    {day && <i>{`${day.slice(8, 10)}.${day.slice(5, 7)}`}</i>}
  </span>
);

export const Mailbox: React.FC<{
  lang: Lang;
  mail: MailState;
  today: string;
  characters: CharacterDef[];
  free: boolean;
  /** opens the reply of a finished letter and pays it out; `spare`: the card was sold because the player has three */
  onAnswer: (id: string) => (Reply & { spare?: boolean }) | null;
  onToss: (id: string) => void;
  onRead: () => void;
  onGo: (way: ReturnType<typeof wayTo>) => void;
  onClose: () => void;
}> = ({ lang, mail, today, characters, free, onAnswer, onToss, onRead, onGo, onClose }) => {
  const L = say(lang);
  const [tab, setTab] = useState<'box' | 'friends'>('box');
  const [reply, setReply] = useState<(Reply & { spare?: boolean }) | null>(null);
  const [who, setWho] = useState<string | null>(null);
  const [fresh] = useState(() => mail.box.filter((l) => !(mail.read ?? []).includes(l.id)).map((l) => l.id));
  useEffect(() => {
    if (newCount(mail)) onRead();
  }, [mail.box]);
  const char = (id: string) => characters.find((c) => c.id === id);
  const nameOf = (id: string) => {
    const c = char(id);
    return c ? (lang === 'vi' ? c.name_vi : c.name_en).replace('??? — ', '') : id;
  };
  const titleOf = (id: string) => (lang === 'vi' ? char(id)?.title_vi : char(id)?.title_en) ?? '';
  const open = (id: string) => {
    const r = onAnswer(id);
    if (!r) return;
    audio.playSfx(r.card ? 'ultra_pull' : 'pack_open');
    setReply(r);
  };
  const friend = who ? WRITERS.find((w) => w.id === who) : undefined;
  const said = friend?.letters.filter((_, i) => mail.sent[`${friend.id}:${i}`]).map((l) => tr(l.thanks, lang)) ?? [];
  const replyFrom = reply && letterOf(reply.id)!;

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="stone-panel gold-frame u-modal land-win ml" role="dialog" aria-label={L('Hộp thư', 'Letters')} onClick={(e) => e.stopPropagation()}>
        <div className="u-modal-head lp-head">
          <span className="gold-title">{L('Hộp thư', 'Letters')}</span>
          <small>
            {tab === 'box'
              ? L('Thư chờ bạn bao lâu cũng được. Mỗi sáng bưu tá mang tới cho đủ ba lá.', 'Letters wait as long as you like. Every morning the postman fills the box up to three.')
              : L('Trả lời đủ hai lá thư của ai, người đó gửi tặng bạn lá bài trên tem.', 'Answer both letters of a duelist and they send you the card on their stamp.')}
          </small>
          <div className="ml-tabs">
            {(['box', 'friends'] as const).map((k) => (
              <button key={k} className={tab === k ? 'btn-gold' : 'btn-stone'} aria-pressed={tab === k} data-mail={k} onClick={() => (audio.playSfx('click'), setTab(k))}>
                {k === 'box' ? L('Thư', 'Letters') : `${L('Bạn thư', 'Pen friends')} ${mail.gifts.length}/${WRITERS.length}`}
              </button>
            ))}
          </div>
          <button className="btn-stone lp-x" aria-label={L('Đóng', 'Close')} data-mail="close" onClick={onClose}>
            ✕
          </button>
        </div>

        {tab === 'box' && (
          <div className="ml-box">
            {mail.box.map((l, i) => {
              const from = letterOf(l.id);
              if (!from) return null;
              const { writer, def } = from;
              const goal = goalOf(def.ask);
              const ready = isReady(l);
              return (
                <article key={l.id} className="ml-paper" data-ready={ready ? 1 : undefined} data-new={fresh.includes(l.id) ? 1 : undefined} style={{ '--i': i } as React.CSSProperties}>
                  <header>
                    <Portrait id={writer.id} />
                    <div>
                      <b>{nameOf(writer.id)}</b>
                      <small>{titleOf(writer.id)}</small>
                    </div>
                    <Stamp card={writer.card} day={l.day} />
                  </header>
                  <p>{tr(def.text, lang)}</p>
                  <div className="ml-task">
                    <b>{askText(def.ask, lang, nameOf)}</b>
                    {goal > 1 && (
                      <span className="ml-bar">
                        <i style={{ width: `${(l.done / goal) * 100}%` }} />
                        <em>{`${lpNum(l.done)}/${lpNum(goal)}`}</em>
                      </span>
                    )}
                  </div>
                  <footer>
                    {ready ? (
                      <button className="ml-open" data-mail={`open-${i}`} onClick={() => open(l.id)}>
                        <Icon name="mail" /> {L('Mở thư trả lời', 'Open the reply')}
                      </button>
                    ) : (
                      <>
                        <button className="ml-go" data-mail={`go-${i}`} onClick={() => (audio.playSfx('confirm'), onGo(wayTo(def.ask, free)))}>
                          {L('Đi làm', 'Go')} <Icon name="next" size={15} />
                        </button>
                        <span>{payOf(def.ask)} DP</span>
                        <button className="ml-toss" data-mail={`toss-${i}`} disabled={!canToss(mail, today)} title={L('Mỗi ngày trả lại được một lá thư, lá khác tới thay.', 'One letter a day may go back, and another comes for it.')} onClick={() => (audio.playSfx('card_flip'), onToss(l.id))}>
                          {canToss(mail, today) ? L('Đổi thư', 'Swap') : L('Mai đổi tiếp', 'Swap tomorrow')}
                        </button>
                      </>
                    )}
                  </footer>
                </article>
              );
            })}
            {Array.from({ length: Math.max(0, 3 - mail.box.length) }, (_, i) => (
              <div key={`none${i}`} className="ml-none">
                <Icon name="mail" size={54} />
                <p>{L('Bưu tá quay lại vào sáng mai.', 'The postman comes back tomorrow morning.')}</p>
              </div>
            ))}
          </div>
        )}

        {tab === 'friends' && (
          <>
            <div className="ml-friends">
              {WRITERS.map((w) => {
                const hearts = heartsOf(mail, w.id);
                const got = mail.gifts.includes(w.id);
                return (
                  <button key={w.id} className={who === w.id ? 'on' : ''} data-mail={`friend-${w.id}`} data-got={got ? 1 : undefined} aria-label={`${nameOf(w.id)} ${hearts}/2`} onClick={() => (audio.playSfx('click'), setWho(w.id))}>
                    <Stamp card={w.card} dull={!got} />
                    <b>{shortName(w.id, lang)}</b>
                    <em>
                      {[0, 1].map((i) => (
                        <i key={i} data-on={i < hearts ? 1 : undefined}>
                          ♥
                        </i>
                      ))}
                    </em>
                  </button>
                );
              })}
            </div>
            <div className="ml-said">
              {friend ? (
                <>
                  <Portrait id={friend.id} />
                  <p>
                    <b>{nameOf(friend.id)}</b> {said.length ? said.map((s, i) => <span key={i}>“{s}” </span>) : L('Chưa trả lời lá thư nào của người này.', 'You have not answered any of their letters yet.')}
                  </p>
                </>
              ) : (
                <p>{L(`Bạn đã trả lời ${answeredCount(mail)} lá thư. Chạm vào một con tem để đọc lại lời họ viết.`, `You have answered ${plural(answeredCount(mail), 'letter')}. Touch a stamp to read again what they wrote.`)}</p>
              )}
            </div>
          </>
        )}

        {reply && replyFrom && (
          <div className="ml-reply" onClick={() => setReply(null)}>
            <div className="ml-sheet" data-card={reply.card ? 1 : undefined} onClick={(e) => e.stopPropagation()}>
              <header>
                <Portrait id={replyFrom.writer.id} />
                <div>
                  <b>{nameOf(replyFrom.writer.id)}</b>
                  <small>{L('viết trả lời bạn', 'wrote back')}</small>
                </div>
              </header>
              <p>{tr(replyFrom.def.thanks, lang)}</p>
              {reply.card && <p className="ml-ps">{L('Tái bút: tôi gửi kèm lá bài của tôi. Giữ gìn nó nhé.', 'P.S. My own card comes with this letter. Take good care of it.')}</p>}
              <div className="ml-pay">
                <b>+{(reply.dp + (reply.spare ? SPARE : 0)).toLocaleString(lang === 'vi' ? 'vi-VN' : 'en-US')} DP</b>
                {reply.spare && <small>{L(`Bạn đã có đủ 3 lá này, nên lá thứ tư đổi thành ${SPARE} DP.`, `You own three of this card, so the fourth became ${SPARE} DP.`)}</small>}
              </div>
              <button className="ml-open" data-mail="keep" onClick={() => (audio.playSfx('click'), setReply(null))}>
                {L('Cất thư', 'Keep the letter')}
              </button>
              {reply.card && <img className="ml-card" src={`goat://pics/${reply.card}.jpg`} alt="" draggable={false} onError={missingPic} />}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

/** The button in the header: how many replies wait, a plain dot for new letters. */
export const MailDot: React.FC<{ mail?: MailState }> = ({ mail }) => {
  if (!mail) return null;
  const n = readyCount(mail);
  return n ? <em className="u-dot">{n}</em> : newCount(mail) ? <em className="u-dot" /> : null;
};

/** Slides in after a duel that finished a letter: a note beside the mail button, over texts only. Touches go through it. */
export const MailFlash: React.FC<{ lang: Lang; ids: string[]; names: (id: string) => string; onGone: () => void }> = ({ lang, ids, names, onGone }) => {
  const L = say(lang);
  useEffect(() => {
    audio.playSfx('rare_pull');
    const t = setTimeout(onGone, 5000);
    return () => clearTimeout(t);
  }, [ids.join()]);
  const from = ids.map((id) => id.split(':')[0]);
  return (
    <div className="ml-flash" data-mail="flash" role="status">
      {from.slice(0, 2).map((id) => (
        <Portrait key={id} id={id} />
      ))}
      <span>
        <b>{L('Có thư trả lời!', 'A reply has come!')}</b> {from.map(names).join(', ')}
      </span>
    </div>
  );
};
