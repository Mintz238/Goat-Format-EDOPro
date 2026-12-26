// The wonder of a land (journey/wonders.ts) and the egg of the Mother Tree: the same screens in every interface.
import { lpNum, plural } from '../utils/num';
import React, { useEffect, useState } from 'react';
import type { EnvInst, JourneyData, JourneyRun, RunCard, RunScreen, WonderResult } from '../journey/types';
import * as R from '../journey/run';
import { instText } from '../journey/env';
import { regionDef } from '../journey/world';
import { knobsOf } from '../journey/tune';
import { EGG_FIGHTS, WONDERS, wonderDef, type WonderDeal, type WonderGain } from '../journey/wonders';
import { audio } from '../utils/audio';
import { missingPic } from '../utils/missingPic';
import { Art } from './JourneyRooms';
import { lookName, ModChips, type Look } from './TierMark';
import { Btn, cardNameOf, gainTexts, LandLaw, nameOf, say, Stage, tr, type Act, type Lang } from './JourneyLands';

type Of<T extends RunScreen['type']> = Extract<RunScreen, { type: T }>;
interface Chip {
  text: string;
  bad?: boolean;
  tier?: Look;
}
export interface CardRequest {
  count: number;
  title: string;
  only?: (c: RunCard) => boolean;
  onConfirm: (indices: number[]) => void;
}

/** The picture of a wonder on the map. */
export const WonderFace: React.FC<{ run: JourneyRun; className?: string }> = ({ run, className = '' }) => {
  const st = R.currentStage(run);
  const w = st && wonderDef(st.region);
  return (
    <span className={`jl-wonderface ${className}`}>{w && <Art id={w.art} />}</span>
  );
};
export const wonderName = (run: JourneyRun, lang: Lang) => {
  const st = R.currentStage(run);
  return st && WONDERS[st.region] ? tr(WONDERS[st.region].name, lang) : '';
};

function gains(data: JourneyData, run: JourneyRun, g: WonderGain, lang: Lang): Chip[] {
  const L = say(lang);
  const out: Chip[] = gainTexts(data, g, lang);
  const boss = nameOf(data, R.currentStage(run)!.boss, lang);
  if (g.boss) out.push({ text: L(`${boss}: LP ${g.boss > 0 ? '+' : '−'}${Math.abs(g.boss)}%`, `${boss}: LP ${g.boss > 0 ? '+' : '−'}${Math.abs(g.boss)}%`), bad: g.boss > 0 });
  if (g.unpower) out.push({ text: L(`${boss} mất quyền năng`, `${boss} loses their power`) });
  if (g.law === 'sleep') out.push({ text: L('Luật của vùng này ngủ yên', 'The law of this land falls asleep') });
  if (g.law === 'swap') out.push({ text: L('Đổi luật của vùng này sang luật khác', 'The law of this land becomes another one') });
  if (g.wind) out.push({ text: L('Đi tới ô nào cũng được, đến hết vùng', 'Walk to any node until the end of the land') });
  if (g.leap) out.push({ text: L('Tới thẳng chỗ dừng cuối trước trùm', 'Straight to the last stop before the boss') });
  if (g.egg) out.push({ text: L(`Trứng nở sau ${EGG_FIGHTS} trận thắng`, `The egg hatches after ${EGG_FIGHTS} won duels`) });
  if (g.cleanse) out.push({ text: L('Gỡ 1 lời nguyền', 'Lift a curse') });
  if (g.oneOf) out.push({ text: L('Không biết trước', 'Nobody knows') });
  return out;
}

/** What a deal asks and gives, in short pieces. */
function dealTexts(data: JourneyData, run: JourneyRun, deal: WonderDeal, lp: number, lang: Lang): Chip[] {
  const L = say(lang);
  const out: Chip[] = [];
  const n = deal.pick?.n ?? 0;
  const texts = {
    copy: L('Chọn 1 lá: thêm 1 bản y hệt', 'Choose a card: get an exact copy'),
    redraw: L('Chọn 1 lá: thành lá khác, giữ modify cũ, thêm modify mới', 'Choose a card: it becomes another one, keeps its modifiers and gets a new one'),
    mod: deal.pick?.tier ? L(`Chọn 1 lá: nhận modify ${lookName(deal.pick.tier, lang)}`, `Choose a card: it gets a modifier: ${lookName(deal.pick.tier, lang)}`) : '',
    split: L('Chọn 1 lá: thành 2 bản, chia đôi modify, mỗi bản thêm 1 modify Hiếm', 'Choose a card: 2 copies that share its modifiers, each with a new Rare one'),
    burn: L(`Bỏ ${n} lá`, `Lose ${plural(n, 'card')} of your choice`),
    bury: L('Chọn 1 lá để bỏ: modify của nó và 1 modify Cực hiếm sang lá khác', 'Choose a card to lose: its modifiers and an Epic one go to another card'),
    bet: L('Chọn 1 lá: thắng thêm 2 bản, thua mất lá đó', 'Choose a card: win 2 more copies, or lose it'),
    offer: L('Bỏ 1 lá có modify, đổi lấy 1 cổ vật để chọn', 'Give a card with a modifier for a relic of your choice'),
  };
  if (deal.pick) out.push({ text: texts[deal.pick.what], bad: deal.pick.what === 'burn' ? false : undefined, tier: deal.pick.what === 'mod' ? deal.pick.tier : undefined });
  if (deal.dig) out.push({ text: L('Lấy lại 1 trong các lá đã bỏ, thêm 1 modify Cực hiếm', 'Take back a card you threw away, with a new Epic modifier') });
  if (deal.opens === 'duel') out.push({ text: L('Đấu một Tinh Anh, thắng được chọn phần thưởng lớn', 'Duel an Elite, choose a big prize if you win') });
  if (deal.opens === 'quiz') out.push({ text: L('Đoán tên lá bài, đúng càng nhiều càng nhiều vàng', 'Name the card: more right answers, more gold') });
  if (deal.opens === 'fusions') out.push({ text: L('Mở Tiệm Dung Hợp', 'Opens a Fusion shop') });
  out.push(...gains(data, run, { ...deal, lp }, lang));
  if (deal.pick?.what === 'bet') out.push({ text: `${50 + knobsOf(data).luck}%` });
  return out;
}

const Chips: React.FC<{ list: Chip[] }> = ({ list }) => (
  <>
    {list.map((x, i) => (
      <em key={i} className={x.bad ? 'bad' : /^\d+%$/.test(x.text) ? 'odds' : ''} data-tier={x.tier}>
        {x.text}
      </em>
    ))}
  </>
);

export const Wonder: React.FC<{ run: JourneyRun; data: JourneyData; lang: Lang; themed: boolean; act: Act; pick: (req: CardRequest) => void; sigils?: React.ReactNode }> = ({ run, data, lang, themed, act, pick, sigils }) => {
  const s = run.screen as Of<'wonder'>;
  const L = say(lang);
  const w = wonderDef(s.region)!;
  const r = s.result;
  const region = regionDef(s.region);
  const why = { gold: L('Không đủ vàng', 'Not enough gold'), lp: L('Không đủ LP', 'Not enough LP'), late: L('Đã ở gần đỉnh rồi', 'You are near the top already'), none: L('Bạn chưa bỏ lá nào', 'You have not thrown any card away'), offer: L('Không có lá nào hợp', 'No card fits') };
  const titles: Record<string, string> = {
    copy: L('Chép lá nào?', 'Copy which card?'),
    redraw: L('Đổi lá nào?', 'Change which card?'),
    mod: L('Đưa lá nào vào?', 'Which card goes in?'),
    split: L('Cưa lá nào?', 'Saw which card?'),
    burn: L('Thả đi 2 lá nào?', 'Which 2 cards go?'),
    bury: L('Chôn lá nào?', 'Bury which card?'),
    bet: L('Cược lá nào?', 'Bet which card?'),
    offer: L('Dâng lá nào? (phải có modify)', 'Offer which card? (with a modifier)'),
  };
  const go = (i: number) => {
    const deal = w.deals[i];
    if (!deal.pick) return act(() => R.wonderChoose(run, data, i), 'confirm');
    pick({ count: deal.pick.n, title: titles[deal.pick.what], only: (c) => R.wonderCardFits(data, deal.pick!.what, c), onConfirm: (ids) => act(() => R.wonderChoose(run, data, i, ids), 'confirm') });
  };
  const again = r && r.choice !== null && r.lucky && w.deals[r.choice].again ? r.choice : null;
  return (
    <Stage kind="wonder" art={region.art} hue={region.hue}>
      <div className="jl-camp jl-wonder" data-done={r ? 1 : undefined}>
        <figure>
          <Art id={w.art} />
          <figcaption>
            <small>{L('Kỳ quan', 'Wonder')}</small>
            {tr(w.name, lang)}
          </figcaption>
        </figure>
        <div className="talk">
          <blockquote key={r ? s.times : 0}>{tr(r ? w.deals[r.choice!].after : w.hello, lang)}</blockquote>
          {r ? (
            <>
              <Got r={r} data={data} run={run} lang={lang} />
              {r.env.length > 0 && sigils}
              {r.law && <LandLaw data={data} law={r.law} lang={lang} />}
              <div className="ways">
                {again !== null && (
                  <Btn themed={themed} dj="wonder-again" disabled={!!R.wonderBlocked(run, data, again)} onClick={() => go(again)}>
                    {tr(w.deals[again].label, lang)} {L('tiếp', 'again')} ({R.wonderPrice(run, data, again).pct}%{R.wonderPrice(run, data, again).lp ? `, ${R.wonderPrice(run, data, again).lp}% LP` : ''})
                  </Btn>
                )}
                <Btn themed={themed} main big dj="wonder-leave" onClick={() => act(() => R.wonderLeave(run), 'click')}>
                  {L('Đi tiếp', 'Move on')}
                </Btn>
              </div>
            </>
          ) : (
            <>
              {w.deals.map((deal, i) => {
                const no = R.wonderBlocked(run, data, i);
                const { lp, pct } = R.wonderPrice(run, data, i);
                const bad = deal.odds ? gains(data, run, deal.odds.bad, lang) : [];
                return (
                  <button key={i} className="deal" data-journey={`wonder-${i}`} disabled={!!no} style={{ '--i': i } as React.CSSProperties} onClick={() => go(i)}>
                    <b>{tr(deal.label, lang)}</b>
                    <span>
                      <Chips list={dealTexts(data, run, deal, lp, lang)} />
                      {deal.odds && (
                        <>
                          <em className="odds">{pct}%</em>
                          {deal.odds.good.oneOf ? <em>{L('Một món bất ngờ', 'A surprise find')}</em> : <Chips list={gains(data, run, deal.odds.good, lang)} />}
                          {bad.length > 0 && (
                            <>
                              <i>{L('nếu không', 'or else')}</i>
                              <Chips list={bad} />
                            </>
                          )}
                        </>
                      )}
                      {deal.again && <em className="odds">{L('Làm lại được nhiều lần', 'Can be done again and again')}</em>}
                      {no && <i>{why[no]}</i>}
                    </span>
                  </button>
                );
              })}
              <button className="deal sit" data-journey="wonder-pass" style={{ '--i': 3 } as React.CSSProperties} onClick={() => act(() => R.wonderLeave(run), 'click')}>
                <b>{L('Chỉ nhìn rồi đi', 'Only look, and move on')}</b>
              </button>
            </>
          )}
        </div>
      </div>
    </Stage>
  );
};

const Got: React.FC<{ r: WonderResult; data: JourneyData; run: JourneyRun; lang: Lang }> = ({ r, data, run, lang }) => {
  const L = say(lang);
  const boss = nameOf(data, R.currentStage(run)!.boss, lang);
  const envName = (e: EnvInst) => instText(data, e, 'player', lang).name;
  const num = (n: number) => `${n > 0 ? '+' : '−'}${lpNum(Math.abs(n))}`;
  const chips: Chip[] = [
    ...(r.lucky !== undefined ? [r.lucky ? { text: L('Trúng rồi!', 'Lucky!') } : { text: L('Không may rồi', 'No luck'), bad: true }] : []),
    ...(r.gold ? [{ text: `${num(r.gold)} ${L('vàng', 'gold')}`, bad: r.gold < 0 }] : []),
    ...(r.maxLp ? [{ text: `${L('LP tối đa', 'Max LP')} ${num(r.maxLp)}`, bad: r.maxLp < 0 }] : []),
    ...(r.lp ? [{ text: `LP ${num(r.lp)}`, bad: r.lp < 0 }] : []),
    ...(r.shards ? [{ text: `+${r.shards} 💠` }] : []),
    ...(r.boss ? [{ text: `${boss}: LP ${num(r.boss)}%`, bad: r.boss > 0 }] : []),
    ...(r.power ? [{ text: L(`${boss} mất: ${instText(data, r.power, 'enemy', lang).name}`, `${boss} lost: ${instText(data, r.power, 'enemy', lang).name}`) }] : []),
    ...(r.law === null ? [{ text: L('Luật của vùng này đang ngủ', 'The law of this land is asleep') }] : []),
    ...(r.wind ? [{ text: L('Đi tới ô nào cũng được', 'You may walk to any node') }] : []),
    ...(r.leap ? [{ text: L('Đã tới sát trùm', 'You are close to the boss') }] : []),
    ...(r.egg ? [{ text: L(`Trứng nở sau ${EGG_FIGHTS} trận thắng`, `The egg hatches after ${EGG_FIGHTS} won duels`) }] : []),
    ...r.cleansed.map((e) => ({ text: L(`Đã gỡ: ${envName(e)}`, `Lifted: ${envName(e)}`) })),
  ];
  const cards: { c: RunCard; gone?: boolean }[] = [...r.gone.map((c) => ({ c, gone: true })), ...[...r.cards, ...r.modded].map((c) => ({ c }))];
  return (
    <>
      <div className="got">
        <Chips list={chips} />
      </div>
      {cards.length > 0 && (
        <ul className="cards">
          {cards.map(({ c, gone }, i) => (
            <li key={i} className={gone ? 'gone' : undefined} style={{ '--i': i } as React.CSSProperties}>
              <img src={`goat://pics/${c.base}.jpg`} alt="" draggable={false} onError={missingPic} />
              <span>
                <b>{cardNameOf(data, c.base, lang)}</b>
                {gone ? L('Đã rời bộ bài', 'Left the deck') : <ModChips data={data} card={c} lang={lang} />}
              </span>
            </li>
          ))}
        </ul>
      )}
    </>
  );
};

/** The egg: tap it (or wait) until it opens. */
export const Hatch: React.FC<{ run: JourneyRun; data: JourneyData; lang: Lang; themed: boolean; act: Act; detail?: React.ReactNode }> = ({ run, data, lang, themed, act, detail }) => {
  const s = run.screen as Of<'hatch'>;
  const L = say(lang);
  const [step, setStep] = useState(0);
  const open = step >= 3;
  useEffect(() => {
    if (open) return;
    const h = window.setTimeout(() => setStep((n) => n + 1), 1100);
    return () => window.clearTimeout(h);
  }, [step, open]);
  useEffect(() => {
    if (step > 0) audio.playSfx(open ? 'rare_pull' : 'card_flip');
  }, [step, open]);
  return (
    <Stage
      kind="hatch"
      art={WONDERS.forest.art}
      hue={['#8fd06a', '#10230f']}
      title={open ? L('Nó nở rồi!', 'It hatched!') : L('Quả trứng đang động đậy...', 'The egg is moving...')}
      text={open ? undefined : L('Chạm vào nó đi.', 'Go on, touch it.')}
      foot={
        open && (
          <Btn themed={themed} main big dj="hatch-take" onClick={() => act(() => R.hatchTake(run), 'click')}>
            {L('Cho nó đi cùng', 'Let it come along')}
          </Btn>
        )
      }
    >
      {open ? (
        <div className="jl-hatched">
          <img src={`goat://pics/${s.card.base}.jpg`} alt="" draggable={false} onError={missingPic} />
          <div>
            <h2>{cardNameOf(data, s.card.base, lang)}</h2>
            {detail}
          </div>
        </div>
      ) : (
        <button className="jl-egg" data-step={step} data-journey="egg" aria-label={L('Quả trứng', 'The egg')} onClick={() => setStep((n) => n + 1)}>
          <svg viewBox="0 0 100 130" aria-hidden="true">
            <path className="shell" d="M50 4C78 4 96 50 96 78c0 30-20 48-46 48S4 108 4 78C4 50 22 4 50 4z" />
            <g className="spots">
              <circle cx="34" cy="40" r="7" />
              <circle cx="66" cy="58" r="9" />
              <circle cx="30" cy="80" r="10" />
              <circle cx="62" cy="96" r="6" />
            </g>
            <path className="crack a" d="M50 22l-9 15 12 9-10 16" />
            <path className="crack b" d="M43 62l14 8-8 14 12 10M53 46l16-6 8 12" />
          </svg>
        </button>
      )}
    </Stage>
  );
};
