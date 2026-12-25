// "Trò Lạ" (odd/odd.ts): the strange game of the day, and an album with a stamp for every kind that was won.
import { useGo } from './context';
import React, { useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { CharacterDef } from '../types';
import { audio } from '../utils/audio';
import { dayKey } from '../journey/daily';
import { instText } from '../journey/env';
import { landLaw, powerOf } from '../journey/landDuel';
import { REGIONS } from '../journey/world';
import { ODDS, ODD_PAY, oddDay, oddDef, oddOf, oddOpen, type OddCtx, type OddGain, type OddState } from '../odd/odd';
import { Ico, Icon, Portrait } from './icons';
import { Art } from './JourneyRooms';
import { Btn, hueVars, say, useRoom, type Lang } from './JourneyLands';

const num = (n: number, lang: Lang) => n.toLocaleString(lang === 'vi' ? 'vi-VN' : 'en-US');
const plain = (name: string) => name.replace(/ \(.*\)$/, '');

export const OddDuelView: React.FC<{
  ctx: OddCtx;
  characters: CharacterDef[];
  state: OddState;
  lang: Lang;
  themed: boolean;
  busy: boolean;
  deckName: string;
  deckValid: boolean;
  onPlay: (id: string, pick?: string) => Promise<OddGain | null>;
}> = ({ ctx, characters, state, lang, themed, busy, deckName, deckValid, onPlay }) => {
  const L = say(lang);
  const room = useRoom<HTMLDivElement>(372, 880);
  const today = dayKey();
  const todays = oddOf(today);
  const [at, setAt] = useState(todays.id);
  const [pick, setPick] = useState(0);
  const [last, setLast] = useState<{ id: string; gain: OddGain } | null>(null);
  const id = oddOpen(state, at, today) ? at : todays.id;
  const def = oddDef(id);
  const d = useMemo(() => oddDay(ctx, today, id), [ctx, today, id]);
  const nameOf = (c: string) => { const x = characters.find((y) => y.id === c); return plain(x ? (lang === 'vi' ? x.name_vi : x.name_en) : c); };
  const hours = Math.max(1, 24 - new Date().getHours());
  const power = (c: string, side: 'player' | 'enemy') => { const p = powerOf(ctx.data, c, 3); return p ? instText(ctx.data, p, side, lang) : null; };
  const goTo = useGo();
  const blocked = def.own && !deckValid;
  const go = async () => {
    setLast(null);
    const gain = await onPlay(id, d.offers[pick]);
    if (gain) setLast({ id, gain });
  };
  const look = (x: string) => {
    audio.playSfx('card_flip');
    setAt(x);
    setPick(0);
    setLast(null);
  };
  const clan = (x: string) => ctx.data.packs.find((p) => p.id === x)!;
  // a long law or power gets smaller letters, so that no rule is hidden below the edge of its box
  const mid = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const el = mid.current;
    for (const n of el ? [1, 0.95, 0.9, 0.86] : []) {
      el!.style.setProperty('--fit', String(n));
      if ([...el!.querySelectorAll('.law, .role small')].every((x) => x.scrollHeight <= x.clientHeight + 1)) break;
    }
  });
  return (
    <div ref={room} className="jl od">
      <section className={`poster ${def.choice || id === 'lands' ? 'full' : ''}`} style={hueVars(def.hue)} key={id}>
        <Art id={def.art} />
        <header>
          <small>{id === todays.id ? L(`Trò lạ hôm nay · còn ${hours} giờ`, `Today's odd duel · ${hours} ${hours === 1 ? 'hour' : 'hours'} left`) : L('Chơi lại từ album', 'Again, from the album')}</small>
          <h1><Ico e={def.icon} />{def.name[lang]}</h1>
          <p>{def.text[lang]}</p>
        </header>
        {last ? (
          <div className="done" data-won={last.gain.won || undefined}>
            <h2>{last.gain.won ? L('Thắng rồi!', 'You won!') : L('Thua, nhưng vui.', 'Lost, but it was fun.')}</h2>
            <strong>+{num(last.gain.dp, lang)} DP</strong>
            {last.gain.stamp && <p>{L('Một con tem mới vừa dán vào album.', 'A new stamp goes into the album.')}</p>}
            {last.gain.album && <p><b>{L(`Đủ 12 tem! Thưởng thêm ${num(ODD_PAY.album, lang)} DP.`, `All 12 stamps! ${num(ODD_PAY.album, lang)} DP on top.`)}</b></p>}
          </div>
        ) : (
          <div className="mid" ref={mid}>
            {def.choice === 'duelist' && d.offers.map((c, i) => {
              const p = power(c, 'player');
              return (
                <button key={c} className={`role ${i === pick ? 'on' : ''}`} data-journey={`odd-pick-${i}`} aria-pressed={i === pick} onClick={() => (audio.playSfx('click'), setPick(i))}>
                  <Portrait id={c} />
                  <b>{nameOf(c)}</b>
                  {p && <small><u>{p.name}.</u> {i === pick && p.text}</small>}
                </button>
              );
            })}
            {def.choice === 'tribe' && d.offers.map((c, i) => {
              const p = clan(c);
              return (
                <button key={c} className={`role clan ${i === pick ? 'on' : ''}`} data-journey={`odd-pick-${i}`} aria-pressed={i === pick} onClick={() => (audio.playSfx('click'), setPick(i))}>
                  <Art id={(p.boss ?? p.cards)[0]} />
                  <b>{p.icon} {lang === 'vi' ? p.name_vi : p.name_en}</b>
                </button>
              );
            })}
            {id === 'lands' && d.lands.map((r) => {
              const land = REGIONS.find((x) => x.id === r)!;
              const t = instText(ctx.data, landLaw(land, 3), 'enemy', lang);
              return <p key={r} className="law" style={{ flexGrow: t.text.length }}><b>{land.icon} {t.name}</b>{t.text}</p>;
            })}
          </div>
        )}
        <footer>
          <Portrait id={d.foe} />
          <div className="vs">
            <small>{L('Đối thủ', 'Opponent')}</small>
            <b>{nameOf(d.foe)}</b>
            {id === 'roles' && power(d.foe, 'enemy') && <small>{L('Quyền năng', 'Power')}: {power(d.foe, 'enemy')!.name}</small>}
            {id === 'tribe' && <small>{L('Phe', 'Clan')}: {clan(d.foeClan).icon} {lang === 'vi' ? clan(d.foeClan).name_vi : clan(d.foeClan).name_en}</small>}
          </div>
          {def.own && (!last || blocked) && <div className={`own ${blocked ? 'bad' : ''}`}><small>{L('Bộ bài của bạn', 'Your deck')}</small><b>{blocked ? L('Chưa hợp lệ', 'Not legal') : deckName}</b></div>}
          <Btn themed={themed} main big dj="odd-go" disabled={busy} onClick={() => (blocked ? (audio.playSfx('click'), goTo('deck_builder')) : (audio.playSfx('confirm'), void go()))}>
            <Icon name={blocked ? 'cards' : 'sword'} size={20} /> {blocked ? L('Sửa bộ bài', 'Repair deck') : last ? L('Đấu nữa', 'Once more') : L('Vào trận', 'Duel')}
          </Btn>
        </footer>
      </section>
      <aside>
        <h2>{L('Album tem', 'Stamp album')} <small>{state.stamps.length}/{ODDS.length}</small></h2>
        <div className="stamps">
          {ODDS.map((o) => {
            const has = state.stamps.includes(o.id);
            const now = o.id === todays.id;
            return (
              <button key={o.id} className={`${has ? 'has' : ''} ${now ? 'now' : ''} ${o.id === id ? 'on' : ''} ${last?.gain.stamp && last.id === o.id ? 'new' : ''}`} style={hueVars(o.hue)} data-journey={`stamp-${o.id}`} disabled={!oddOpen(state, o.id, today)} onClick={() => look(o.id)}>
                <span><Ico e={has || now ? o.icon : '?'} /></span>
                <small>{o.name[lang]}</small>
              </button>
            );
          })}
        </div>
        <p>
          {state.stamps.length === ODDS.length
            ? L('Đủ bộ. Trò nào cũng chơi lại được, lúc nào cũng được.', 'Complete. Every game can be played again, any time.')
            : L(`Thắng trò của ngày để lấy tem. Trò đã có tem thì chơi lại lúc nào cũng được. Đủ 12 tem: ${num(ODD_PAY.album, lang)} DP.`, `Win the game of the day for its stamp. Games with a stamp can be played again any time. All 12: ${num(ODD_PAY.album, lang)} DP.`)}
        </p>
        <p>{state.day === today ? L('Thưởng hôm nay đã nhận. Mai có trò khác.', 'Today\'s reward is yours. Another game tomorrow.') : L(`Thắng trò hôm nay (${todays.name.vi}): ${ODD_PAY.first} DP. Trò chơi lại: ${ODD_PAY.again} DP.`, `Winning today's game (${todays.name.en}): ${ODD_PAY.first} DP. Games played again: ${ODD_PAY.again} DP.`)}</p>
      </aside>
    </div>
  );
};
