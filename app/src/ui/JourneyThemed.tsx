// Journey screens of the themed interfaces: status bar, map with the roads ahead spelled out, pre-duel, card reward.
// They only lay out what JourneyView hands them; the rules stay in src/journey.
import React, { useEffect, useLayoutEffect, useRef } from 'react';
import type { JourneyRun, MapNode, NodeKind } from '../journey/types';
import { currentFloor } from '../journey/run';
import { audio } from '../utils/audio';
import { missingPic } from '../utils/missingPic';
import { lpNum, numLang } from '../utils/num';
import { Icon, IconName, Portrait } from './icons';
import { mapModel } from './mapModel';
import { WonderFace } from './JourneyWonders';
import { TierBand, type Look } from './TierMark';

type Lang = 'vi' | 'en';

export const KIND_ICON: Record<NodeKind, IconName> = {
  fight: 'sword',
  elite: 'skull',
  boss: 'crown',
  rest: 'fire',
  shop: 'coin',
  event: 'ask',
  fusion_shop: 'swirl',
  treasure: 'chest',
  game: 'dice',
  wonder: 'star',
};
type NodeLook = { kind: NodeKind; special?: boolean; nemesis?: unknown };
const iconOf = (n: NodeLook): IconName => (n.special ? 'eye' : n.nemesis ? 'skull' : KIND_ICON[n.kind]);
/** style classes: the nemesis looks like an elite, with more of its own */
const lookOf = (n: NodeLook) => (n.special ? 'k-special' : n.nemesis ? 'k-elite k-nemesis' : `k-${n.kind}`);

export const JourneyHud: React.FC<{
  lang: Lang;
  run: JourneyRun;
  floor: number;
  /** floors of the whole run */
  floors: string;
  /** the lands: relics, soul, law */
  onBag?: () => void;
  onEnv: () => void;
  onDeck: () => void;
  /** the handbook, and whether it has something to say about this screen that was never read */
  onHand: () => void;
  handNew: boolean;
  onGiveUp?: () => void;
}> = ({ lang, run, floor, floors, onBag, onEnv, onDeck, onHand, handNew, onGiveUp }) => {
  const L = (vi: string, en: string) => (lang === 'vi' ? vi : en);
  const bar = useRef<HTMLDivElement>(null);
  // Long numbers (LP and gold of an endless run) must not push the buttons off the screen: drop the
  // LP bar, then the maximum LP, then the words of the buttons, until everything fits.
  useLayoutEffect(() => {
    const fit = () => {
      const el = bar.current;
      for (let n = 0; el && n <= 3; n++) {
        el.dataset.tight = String(n);
        if (el.scrollWidth <= el.clientWidth) break;
      }
    };
    fit();
    let on = true;
    document.fonts?.ready.then(() => on && fit());
    return () => {
      on = false;
    };
  });
  return (
    <div ref={bar} className={`uj-hud ${onBag ? 'lands' : ''}`}>
      <span className="lp" data-journey-lp={run.lp}>
        <Icon name="heart" size={17} />
        <i>
          <u style={{ width: `${Math.max(0, Math.min(100, (run.lp / run.maxLp) * 100))}%` }} />
        </i>
        <span>
          <b>{lpNum(run.lp)}</b>
          <span className="max">/{lpNum(run.maxLp)}</span>
        </span>
      </span>
      <span className="gold" data-journey-gold={run.gold}>
        <Icon name="coin" size={18} />
        <span>
          <b>{run.gold.toLocaleString(numLang.id)}</b> {!onBag && L('vàng', 'gold')}
        </span>
      </span>
      <span className="floor">
        <span>
          {L('Tầng', 'Floor')} <b>{floor}</b>/{floors}
        </span>
      </span>
      {!!run.lives && run.lives > 0 && (
        <span className="jl-hudstars" title={L('Số lần được đấu lại', 'Lost duels you may fight again')}>
          ⭐<b>×{run.lives}</b>
        </span>
      )}
      <div className="u-gap" />
      <button className={handNew ? 'fresh' : ''} data-journey="hand" onClick={onHand} aria-label={L('Sổ tay', 'Handbook')} title={L('Sổ tay', 'Handbook')}>
        <Icon name="book" size={16} />
        <span>
          <em>{L('Sổ tay', 'Handbook')}</em>
        </span>
      </button>
      {onBag && (
        <button data-journey="bag" onClick={onBag}>
          <Icon name="bag" size={16} />
          <span>
            <em>{L('Túi đồ', 'Bag')}</em> <b>{run.relics?.length ?? 0}</b>
          </span>
        </button>
      )}
      <button data-journey="env" onClick={onEnv}>
        <Icon name="sigil" size={16} />
        <span>
          <em>{L('Ấn ký', 'Sigils')}</em> <b>{run.env.length}</b>
        </span>
      </button>
      <button data-journey="deck" onClick={onDeck}>
        <Icon name="cards" size={16} />
        <span>
          <em>{L('Bộ bài', 'Deck')}</em> <b>{run.deck.length}</b>
        </span>
      </button>
      {onGiveUp && (
        <button data-journey="giveup" onClick={onGiveUp} aria-label={L('Bỏ cuộc', 'Give up')} title={L('Bỏ cuộc', 'Give up')}>
          <Icon name="flag" size={16} />
          {!onBag && <span>{L('Bỏ cuộc', 'Give up')}</span>}
        </button>
      )}
    </div>
  );
};

export interface RoadInfo {
  kind: string;
  title: string;
  text: string;
  /** picture of the enemy waiting there */
  art?: string;
}

export const JourneyMap: React.FC<{
  lang: Lang;
  run: JourneyRun;
  actNames: string[];
  label: (n: MapNode) => string;
  road: (n: MapNode) => RoadInfo;
  onEnter: (id: string) => void;
  onPreview: (n: MapNode) => void;
  /** the land the player is in and its scenery */
  land?: { name: string; back: React.ReactNode };
  /** nodes the Blink Boots can reach */
  jumps?: MapNode[];
}> = ({ lang, run, actNames, label, road, onEnter, onPreview, land, jumps = [] }) => {
  const L = (vi: string, en: string) => (lang === 'vi' ? vi : en);
  const m = mapModel(run);
  const hop = new Set(jumps.map((n) => n.id));
  const scroll = useRef<HTMLDivElement>(null);
  const width = Math.max(560, m.floors * 76);
  const now = currentFloor(run);
  useEffect(() => {
    const el = scroll.current;
    if (el) el.scrollLeft = Math.max(0, ((now + 0.5) / m.floors) * width - el.clientWidth * 0.36);
  }, [run.at, m.floors, width]);
  const act = Math.min(2, Math.max(0, Math.ceil((Math.max(1, now + 1) / m.floors) * 3) - 1));
  const kinds = [...new Set(m.all.filter((n) => m.reach.has(n.id)).map((n) => (n.special ? 'special' : n.nemesis ? 'nemesis' : n.kind)))];

  return (
    <div className="uj-map" data-n={Math.min(5, m.nextNodes.length + jumps.length)}>
      <div className="uj-board">
        {land?.back}
        <div className="uj-act">{land ? land.name : actNames[act]}</div>
        <div className="uj-scroll" ref={scroll}>
          <div className="uj-land" style={{ width }}>
            <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
              {m.links.map(({ a, b, on, open }) => {
                const next = run.at === a.id && m.avail.has(b.id);
                return <path key={a.id + b.id} className={on ? 'on' : next ? 'next' : open ? 'open' : 'off'} d={m.curve(a, b)} vectorEffect="non-scaling-stroke" />;
              })}
            </svg>
            {m.all.map((n) => {
              const p = m.pos(n);
              const can = m.avail.has(n.id);
              const state = run.at === n.id ? 'here' : m.visited.has(n.id) ? 'done' : can ? 'can' : m.reach.has(n.id) ? 'open' : 'off';
              return (
                <button
                  key={n.id}
                  data-node={n.id}
                  className={`uj-node ${state} ${hop.has(n.id) ? 'hop' : ''} ${lookOf(n)}`}
                  style={{ left: `${p.x}%`, top: `calc(30px + (100% - 52px) * ${p.y / 100})` }}
                  disabled={!can && !n.foe && !hop.has(n.id)}
                  aria-label={`${label(n)}, ${L('tầng', 'floor')} ${n.floor}`}
                  onClick={() => {
                    audio.playSfx('click');
                    if (n.foe) onPreview(n);
                    else onEnter(n.id);
                  }}
                >
                  <span>{n.nemesis && n.foe && !m.visited.has(n.id) ? <Portrait id={road(n).art ?? n.foe.enemyId} /> : n.kind === 'wonder' ? <WonderFace run={run} /> : <Icon name={iconOf(n)} size={n.kind === 'boss' ? 28 : 19} />}</span>
                </button>
              );
            })}
            {run.map.map((_, i) => (
              <span key={i} className={`uj-floor ${i + 1 === now ? 'now' : ''}`} style={{ left: `${((i + 0.5) / m.floors) * 100}%` }}>
                {i + 1}
              </span>
            ))}
          </div>
        </div>
        <div className="uj-key">
          {kinds.map((k) => (
            <span key={k}>
              <Icon name={k === 'special' ? 'eye' : k === 'nemesis' ? 'skull' : KIND_ICON[k as NodeKind]} size={13} />
              {label(k === 'special' || k === 'nemesis' ? ({ kind: 'fight', [k]: true } as unknown as MapNode) : ({ kind: k } as MapNode))}
            </span>
          ))}
        </div>
      </div>
      <div className="uj-roads">
        <h2>{m.nextNodes.length > 1 ? L('Chọn đường đi', 'Choose a road') : L('Đường phía trước', 'The road ahead')}</h2>
        <div className="uj-list">
          {[...m.nextNodes, ...jumps].map((n) => {
            const r = road(n);
            return (
              <div key={n.id} className={`uj-road ${lookOf(n)}`} data-road={n.id}>
                <div className="top">
                  {r.art ? (
                    <Portrait id={r.art} />
                  ) : n.kind === 'wonder' ? (
                    <WonderFace run={run} className="u-face" />
                  ) : (
                    <div className="u-face glyph">
                      <Icon name={iconOf(n)} size={34} />
                    </div>
                  )}
                  <div className="txt">
                    {r.kind !== r.title && (
                      <span className="kind">
                        <Icon name={iconOf(n)} size={14} /> {r.kind}
                      </span>
                    )}
                    <b>{r.title}</b>
                    <p>{r.text}</p>
                  </div>
                </div>
                <div className="act">
                  {n.foe && (
                    <button className="u-btn" data-journey="road-info" aria-label={L('Xem đối thủ', 'See the enemy')} onClick={() => onPreview(n)}>
                      <Icon name="look" size={18} />
                    </button>
                  )}
                  <button className="u-cta" data-journey="road-go" aria-label={`${L('Đi tới', 'Go to')} ${r.title}`} onClick={() => onEnter(n.id)}>
                    <span>{hop.has(n.id) ? L('👢 Nhảy tới', '👢 Blink') : L('Đi tới', 'Go')}</span> <Icon name="next" size={16} />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};

export const JourneyDuel: React.FC<{
  lang: Lang;
  art: string;
  icon: NodeLook;
  kind: string;
  name: string;
  title?: string;
  /** what the enemy says */
  hello?: string;
  pacts?: React.ReactNode;
  law?: React.ReactNode;
  /** an old grudge, or a friend's help against this boss */
  grudge?: React.ReactNode;
  foeLp: number;
  myLp: number;
  myName: string;
  win: string;
  warn: string;
  foeEnv: React.ReactNode;
  myEnv: React.ReactNode;
  extra: React.ReactNode;
  go: string;
  busy: boolean;
  onStart: () => void;
}> = (p) => {
  const L = (vi: string, en: string) => (p.lang === 'vi' ? vi : en);
  return (
    <div className="uj-duel">
      <div className="who">
        <Portrait id={p.art} />
        <div className="cap">
          <span className="kind">
            <Icon name={iconOf(p.icon)} size={15} /> {p.kind}
          </span>
          <h1>{p.name}</h1>
          {p.hello ? <span className="jl-say">{p.hello}</span> : p.title && <small>{p.title}</small>}
        </div>
      </div>
      <div className="env foe">
        {p.grudge}
        {p.law}
        {p.foeEnv}
        {p.extra}
      </div>
      <div className="env me">
        {p.pacts}
        {p.myEnv}
      </div>
      <div className="foot">
        <div className="lps">
          <span>
            {p.myName} <b>{lpNum(p.myLp)}</b>
          </span>
          <em>LP</em>
          <span className="foe">
            <b>{lpNum(p.foeLp)}</b> {p.name}
          </span>
        </div>
        <button className="u-cta big" data-journey="duel" disabled={p.busy} onClick={p.onStart}>
          <Icon name="sword" size={24} /> {p.go}
        </button>
        <p>
          <b>{L('Thắng', 'Win')}:</b> {p.win} <span>{p.warn}</span>
        </p>
      </div>
    </div>
  );
};

export interface RewardCard {
  id: number;
  frame: 'monster' | 'spell' | 'trap';
  tier: string;
  tierName: string;
  name: string;
  line: string;
  /** what the card does for the deck (a WhyTag) */
  why?: React.ReactNode;
  text: string;
  mods: React.ReactNode;
  /** under the picture: the gems of its modifiers */
  gems?: React.ReactNode;
  take: string;
  onTake: () => void;
  onInspect: () => void;
}

export const JourneyReward: React.FC<{ title: string; note?: React.ReactNode; tools?: React.ReactNode; cards: RewardCard[] }> = ({ title, note, tools, cards }) => (
  <div className="uj-reward">
    <div className="uj-top">
      <h1>{title}</h1>
      {tools && <div className="uj-tools">{tools}</div>}
    </div>
    {note}
    <div className="uj-cards" data-n={cards.length} data-many={cards.length > 4 ? 1 : undefined}>
      {cards.map((c, i) => (
        <article key={i} className={`f-${c.frame}`} data-tier={c.tier} data-journey={`reward-${i}`}>
          <TierBand look={c.tier as Look}>{c.tierName}</TierBand>
          <button className="pic" onClick={c.onInspect} aria-label={c.name}>
            <img src={`goat://pics/${c.id}.jpg`} alt="" draggable={false} onError={missingPic} />
            {c.gems}
            <i className="zoom">
              <Icon name="search" size={13} />
            </i>
          </button>
          <div className="head">
            <b>{c.name}</b>
            <small>{c.line}</small>
            {c.why}
          </div>
          <div className="body">
            <div className="mods">{c.mods}</div>
            <p className="text">{c.text}</p>
          </div>
          <button className="u-cta" data-journey="reward-take" onClick={c.onTake}>
            {c.take}
          </button>
        </article>
      ))}
    </div>
  </div>
);
