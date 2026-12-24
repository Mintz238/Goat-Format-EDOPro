// Free duel, pack shop and rare-card market of the themed interfaces.
// The rules stay in the views (src/components); src/styles/themes-screens.css arranges each screen differently per interface.
import React, { useState } from 'react';
import type { CharacterDef, ColorTier, Language, MysteryDeckDef, PackDef, SettingsData } from '../types';
import { audio } from '../utils/audio';
import { numLang } from '../utils/num';
import { clampColorTier, COLOR_TIERS } from '../utils/rankSystem';
import { Art } from './JourneyRooms';
import { useGo } from './context';
import { Icon, Portrait } from './icons';
import { botLabel, type BotModeSetting } from '../utils/botMode';

const click = () => audio.playSfx('click');
const step = (i: number) => ({ '--i': Math.min(i, 14) }) as React.CSSProperties;

/* ---------------------------------------------------------------- free duel */

export interface Foe {
  ch: CharacterDef;
  /** hardest colour beaten in the campaign, 0 = not met yet */
  cleared: number;
  wins: number;
}

export const FreeDuelThemed: React.FC<{
  lang: Language;
  botMode?: BotModeSetting;
  foes: Foe[];
  decks: { id: string; name: string }[];
  deckId: string;
  deckValid: boolean;
  badDeck: string;
  arenas: { id: string; name: string }[];
  arena: string;
  match: boolean;
  /** 0 = a random one */
  phantom: number;
  onPhantom: (n: number) => void;
  onDeck: (id: string) => void;
  onArena: (id: string) => void;
  /** the law and power the duel has, and its picker (told which opponent is on the screen) */
  land: string;
  onLand: (ch: CharacterDef, tier: ColorTier) => void;
  onMatch: (m: boolean) => void;
  onInspect: (ch: CharacterDef, tier: ColorTier, deck: MysteryDeckDef | null) => void;
  onDuel: (ch: CharacterDef, tier: ColorTier, deck: MysteryDeckDef | null) => void;
}> = (p) => {
  const L = (vi: string, en: string) => (p.lang === 'vi' ? vi : en);
  const name = (c: CharacterDef) => (p.lang === 'vi' ? c.name_vi : c.name_en);
  const goTo = useGo();
  const [id, setId] = useState(() => (p.foes.find((f) => f.cleared) ?? p.foes[0])?.ch.id);
  const [tiers, setTiers] = useState<Record<string, ColorTier>>({});
  const cur = p.foes.find((f) => f.ch.id === id) ?? p.foes[0];
  if (!cur) return null;
  const { ch, cleared } = cur;
  const boss = Boolean(ch.is_mystery_boss);
  const tier: ColorTier = boss ? 5 : (tiers[ch.id] ?? clampColorTier(Math.max(1, cleared)));
  const ts = COLOR_TIERS[tier];
  const list = ch.mystery_decks ?? [];
  const deck = boss && p.phantom > 0 ? (list[p.phantom - 1] ?? null) : null;
  const open = boss ? cleared > 0 : tier <= cleared;

  return (
    <div className="uf" style={{ '--tier': `var(--lv${tier})` } as React.CSSProperties}>
      <section className="uf-hero" key={ch.id}>
        <div className="uf-ace">
          <Art id={ch.ace_card_id} />
        </div>
        <Portrait id={ch.id} className={cleared ? '' : 'locked'} />
        <div className="uf-info">
          <span className="uf-kick">
            {L('Hạng', 'Rank')} {ch.rank}
            <i>
              {L('Đã thắng', 'Wins')} {cur.wins}
            </i>
          </span>
          <h1>{name(ch)}</h1>
          <p>{p.lang === 'vi' ? ch.archetype_vi : ch.archetype_en}</p>
          {boss ? (
            <select
              className="input-stone uf-phantom"
              aria-label={L('Bộ bài của Kẻ Vô Danh', "The Phantom's deck")}
              value={p.phantom}
              onChange={(e) => {
                click();
                p.onPhantom(Number(e.target.value));
              }}
            >
              <option value={0}>{L(`Ngẫu nhiên (${list.length} bộ)`, `Random (${list.length} decks)`)}</option>
              {list.map((d, i) => (
                <option key={d.id} value={i + 1}>
                  {i + 1}. {p.lang === 'vi' ? d.name_vi : d.name_en}
                </option>
              ))}
            </select>
          ) : (
            <div className="uf-tiers" role="radiogroup" aria-label={L('Độ khó', 'Level')}>
              {([1, 2, 3, 4, 5] as ColorTier[]).map((n) => (
                <button
                  key={n}
                  role="radio"
                  aria-checked={n === tier}
                  aria-label={p.lang === 'vi' ? COLOR_TIERS[n].name_vi : COLOR_TIERS[n].name_en}
                  className={`${n === tier ? 'on' : ''} ${n > cleared ? 'off' : ''}`}
                  style={{ '--c': `var(--lv${n})` } as React.CSSProperties}
                  onClick={() => {
                    click();
                    setTiers((x) => ({ ...x, [ch.id]: n }));
                  }}
                >
                  {n > cleared ? <Icon name="lock" size={15} /> : n}
                </button>
              ))}
              <em>
                {p.lang === 'vi' ? ts.short_vi : ts.short_en} · {botLabel(p.botMode, ts.difficulty, p.lang)}
              </em>
            </div>
          )}
          {(!open || !p.deckValid) && (
            <span className="uc-lock">
              <Icon name="lock" size={16} />
              {open ? p.badDeck : !cleared ? L('Thắng ở Chiến dịch một lần để đấu lại ở đây', 'Beat them once in the Campaign to duel here') : L(`Hạ màu ${ts.short_vi} ở Chiến dịch để mở`, `Beat ${ts.short_en} in the Campaign first`)}
            </span>
          )}
          <div className="uf-go">
            {!open ? (
              <button className="u-cta big uf-way" data-free="campaign" onClick={() => (click(), goTo('campaign'))}>
                {L('Tới Chiến dịch', 'To the Campaign')} <Icon name="next" size={18} />
              </button>
            ) : p.deckValid ? (
              <button className="u-cta big" onClick={() => (audio.playSfx('confirm'), p.onDuel(ch, tier, deck))}>
                <Icon name="sword" size={21} /> {L('Vào trận', 'Duel')}
              </button>
            ) : (
              <button className="u-cta big uf-way" data-free="deck" onClick={() => (click(), goTo('deck_builder'))}>
                <Icon name="cards" size={21} /> {L('Sửa bộ bài', 'Repair the deck')}
              </button>
            )}
            <button className="u-btn big uf-eye" aria-label={L('Soi bộ bài đối thủ', 'Inspect opponent deck')} onClick={() => (click(), p.onInspect(ch, tier, deck))}>
              <Icon name="look" size={21} />
            </button>
          </div>
        </div>
      </section>

      <div className="uf-set">
        <select className="input-stone" aria-label={L('Bộ bài của bạn', 'Your deck')} value={p.deckId} onChange={(e) => p.onDeck(e.target.value)}>
          {p.decks.map((d) => (
            <option key={d.id} value={d.id}>
              {d.name}
            </option>
          ))}
        </select>
        <select className="input-stone uf-arena" aria-label={L('Sàn đấu', 'Arena')} value={p.arena} onChange={(e) => (click(), p.onArena(e.target.value))}>
          {p.arenas.map((a) => (
            <option key={a.id} value={a.id}>
              {a.name}
            </option>
          ))}
        </select>
        <button className="u-btn uf-land" onClick={() => (click(), p.onLand(ch, tier))}>
          {p.land}
        </button>
        <div className="uc-mode">
          {[false, true].map((m) => (
            <button key={String(m)} className={m === p.match ? 'on' : ''} aria-pressed={m === p.match} onClick={() => (click(), p.onMatch(m))}>
              {m ? L('3 ván', 'Best of 3') : L('1 ván', 'Single')}
            </button>
          ))}
        </div>
      </div>
      <div className="uf-roster">
        {p.foes.map((f, i) => (
          <button key={f.ch.id} style={step(i)} className={`${f === cur ? 'on' : ''} ${f.cleared ? '' : 'locked'}`} aria-pressed={f === cur} onClick={() => (click(), setId(f.ch.id))}>
            <Portrait id={f.ch.id}>
              <em>{f.ch.rank}</em>
              {!f.cleared && <Icon name="lock" size={17} />}
            </Portrait>
            <b>{name(f.ch)}</b>
            <span className="uf-pips" aria-label={`${f.cleared}/5`}>
              {([1, 2, 3, 4, 5] as ColorTier[]).map((n) => (
                <i key={n} style={n <= f.cleared ? { background: `var(--lv${n})` } : undefined} />
              ))}
            </span>
          </button>
        ))}
      </div>
    </div>
  );
};

/* ---------------------------------------------------------------- pack shop */

export interface PackInfo {
  pack: PackDef;
  owned: number;
  open: boolean;
}

export const ShopThemed: React.FC<{
  lang: Language;
  dp: number;
  packs: PackInfo[];
  /** the best cards of a pack, drawn by the view (rarity foils) */
  chase: (pack: PackDef) => React.ReactNode[];
  lockText: string;
  onOpen: (pack: PackDef) => void;
  onBuy: (pack: PackDef, n: number) => void;
}> = (p) => {
  const L = (vi: string, en: string) => (p.lang === 'vi' ? vi : en);
  const name = (x: PackDef) => (p.lang === 'vi' ? x.name_vi : x.name_en);
  const [code, setCode] = useState(() => (p.packs.filter((x) => x.open).pop() ?? p.packs[0])?.pack.code);
  const cur = p.packs.find((x) => x.pack.code === code) ?? p.packs[0];
  if (!cur) return null;
  const k = cur.pack;
  const share = (x: PackInfo) => (x.pack.card_count ? Math.round((x.owned / x.pack.card_count) * 100) : 0);
  const num = (n: number) => n.toLocaleString(p.lang === 'vi' ? 'vi-VN' : 'en-US');

  return (
    <div className="us">
      <section className="us-stage" key={k.code} data-locked={cur.open ? undefined : 1}>
        <i className="us-rays" />
        <div className="us-fan">{p.chase(k).map((c, i) => <div key={i} style={step(i)}>{c}</div>)}</div>
        <button className="us-pack" aria-label={L('Xem bài trong pack', 'See the cards inside')} onClick={() => p.onOpen(k)}>
          <img src={`goat://packs/${k.code}.webp`} alt="" draggable={false} />
        </button>
        <div className="us-info">
          <span className="us-code">
            {k.code}
            <i>
              {k.cards_per_pack} {L('lá mỗi pack', 'cards per pack')}
            </i>
          </span>
          <h1>{name(k)}</h1>
          <div className="us-have">
            <i>
              <u style={{ width: `${share(cur)}%` }} />
            </i>
            <span>
              {L('Đã có', 'Owned')} <b>{cur.owned}</b>/{k.card_count}
            </span>
          </div>
          {cur.open ? (
            <div className="us-buy">
              {[1, 5, 20].map((n) => (
                <button key={n} data-buy={n} className={n === 1 ? 'u-cta' : 'u-btn'} disabled={p.dp < k.price * n} onClick={() => p.onBuy(k, n)}>
                  <b>
                    {L('Mở', 'Open')} {n}
                  </b>
                  <small>{num(k.price * n)} DP</small>
                </button>
              ))}
            </div>
          ) : (
            <span className="uc-lock">
              <Icon name="lock" /> {p.lockText} {k.unlock_rank}
            </span>
          )}
          <button className="us-see" onClick={() => p.onOpen(k)}>
            <Icon name="look" size={18} /> {L('Xem bài và tỉ lệ', 'Cards and rates')}
          </button>
        </div>
      </section>
      <div className="us-shelf">
        {p.packs.map((x, i) => (
          <button key={x.pack.code} data-pack={x.pack.code} style={step(i)} className={`${x === cur ? 'on' : ''} ${x.open ? '' : 'locked'}`} aria-pressed={x === cur} onClick={() => (click(), setCode(x.pack.code))}>
            <span className="pic">
              <img src={`goat://packs/${x.pack.code}.webp`} alt="" draggable={false} />
              {!x.open && <Icon name="lock" size={20} />}
            </span>
            <span className="txt">
              <b>{name(x.pack)}</b>
              <small>{x.open ? `${x.owned}/${x.pack.card_count}` : `${p.lockText} ${x.pack.unlock_rank}`}</small>
              <i>
                <u style={{ width: `${share(x)}%` }} />
              </i>
            </span>
          </button>
        ))}
      </div>
    </div>
  );
};

/* ---------------------------------------------------------------- rare-card market */

export interface Offer {
  id: number;
  tile: React.ReactNode;
  tier: string;
  color: string;
  price: number;
  sold: boolean;
}

export const TraderThemed: React.FC<{
  lang: Language;
  title: string;
  /** seconds left and the length of an offer */
  left: number;
  span: number;
  clock: string;
  rollLabel: string;
  canRoll: boolean;
  onRoll: () => void;
  offers: Offer[];
  empty: string | null;
  sel: number | null;
  onSel: (id: number) => void;
  detail: React.ReactNode;
  soldLabel: string;
  buy: { name: string; owned: number; price: number; can: boolean; sold: boolean; label: string; onBuy: () => void } | null;
}> = (p) => {
  const L = (vi: string, en: string) => (p.lang === 'vi' ? vi : en);
  return (
    <div className="ut">
      <div className="ut-card" key={p.sel ?? 0}>
        {p.detail}
      </div>
      <header className="ut-head">
        <Art id={32362575} />
        <h1>{p.title}</h1>
        <span className="ut-clock" title={L('Tự làm mới mỗi 30 phút', 'Refreshes every 30 minutes')}>
          <Icon name="clock" size={17} />
          <b>{p.clock}</b>
          <i>
            <u style={{ width: `${Math.max(0, Math.min(100, (p.left / p.span) * 100))}%` }} />
          </i>
        </span>
        <button className="tm-roll" disabled={!p.canRoll} onClick={p.onRoll}>
          <Icon name="update" size={17} /> {p.rollLabel}
        </button>
      </header>
      {p.empty ? (
        <div className="ut-empty">{p.empty}</div>
      ) : (
        <div className="ut-stalls" key={p.offers.map((o) => o.id).join()}>
          {p.offers.map((o, i) => (
            <div key={o.id} role="button" tabIndex={0} style={{ ...step(i), '--c': o.color } as React.CSSProperties} className={`ut-stall ${o.id === p.sel ? 'on' : ''} ${o.sold ? 'sold' : ''}`} onClick={() => (click(), p.onSel(o.id))}>
              {o.tile}
              <em>{o.sold ? p.soldLabel : o.price.toLocaleString(numLang.id)}</em>
            </div>
          ))}
        </div>
      )}
      {p.buy && (
        <footer className="ut-buy">
          <div>
            <b>{p.buy.name}</b>
            <span>
              {L('Đang có', 'You own')} {p.buy.owned}/3
            </span>
          </div>
          <button className="u-cta" disabled={!p.buy.can} onClick={p.buy.onBuy}>
            {p.buy.sold ? <Icon name="check" size={19} /> : <Icon name="coin" size={19} />} {p.buy.label}
          </button>
        </footer>
      )}
    </div>
  );
};
