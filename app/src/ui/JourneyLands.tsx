// The screens the lands add to a run (docs/journey/AI_MODIFY.md), the same component in every interface: crossroads,
// relics, scenes of the story, shadow games, second chance, God cards, contracts, the bag, what a finished run brought.
// Colours and fonts come from the interface (journey-lands.css), the scenery from the land's own card art.
import { lpNum, plural } from '../utils/num';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { CharacterDef } from '../types';
import type { CampResult, ContractPay, EnemyPlan, EnvInst, JourneyData, JourneyRun, RunCard, RunScreen } from '../journey/types';
import { ALLY_PCT, nemesisCopies, nemesisLpPct, nemesisTaunt } from '../journey/nemesis';
import * as R from '../journey/run';
import { instText } from '../journey/env';
import { enemyDef, withPressure } from '../journey/enemies';
import { chapterDef, chapterFloors, DARKNESS, regionDef, stageAt, type RegionDef, type Text } from '../journey/world';
import { soulDef, soulName } from '../journey/heroes';
import { relicDef, type RelicRarity } from '../journey/relics';
import { contractDef } from '../journey/contracts';
import { pageCode, twistDef, twistPoints } from '../journey/twists';
import { noteDef, notesNow } from '../journey/notes';
import { featDef, type JourneyMeta } from '../journey/meta';
import { knobsOf } from '../journey/tune';
import { GUESTS, quietLine, SIT_BOND, type CampGain } from '../journey/camp';
import { KEEP_PRICE, LIGHT, LIGHT_PAY, parcelDef } from '../journey/parcels';
import { WONDERS } from '../journey/wonders';
import { BOND_GIFTS, BOND_NAMES } from '../journey/bonds';
import { HIGHLOW_STEPS, MEMORY_MISSES, SLOT_BET, SLOT_FACES } from '../journey/games';
import type { GameAction } from '../journey/games';
import { lostLine, sceneDef, SPEAKER, type Scene } from '../journey/story';
import { audio } from '../utils/audio';
import { copyText } from '../utils/copyText';
import { missingPic } from '../utils/missingPic';
import { Ico, Portrait } from './icons';
import { Art } from './JourneyRooms';
import { lookName, ModChips, ModRows, type Look } from './TierMark';
import { Weather } from './Weather';

export type Lang = 'vi' | 'en';
export type Act = (fn: () => JourneyRun | null, sfx?: Parameters<typeof audio.playSfx>[0]) => void;
type Of<T extends RunScreen['type']> = Extract<RunScreen, { type: T }>;

export const tr = (x: Text | undefined | null, lang: Lang) => (x ? x[lang] : '');
export const say = (lang: Lang) => (vi: string, en: string) => (lang === 'vi' ? vi : en);
export const hueVars = (hue: [string, string], extra: Record<string, string | number> = {}) => ({ '--c1': hue[0], '--c2': hue[1], ...extra }) as React.CSSProperties;

/** Button in the look of the interface. */
export const Btn: React.FC<React.ButtonHTMLAttributes<HTMLButtonElement> & { themed: boolean; main?: boolean; big?: boolean; dj?: string }> = ({ themed, main, big, dj, className = '', ...rest }) => (
  <button {...rest} data-journey={dj} className={`${themed ? (main ? 'u-cta' : 'u-btn') : main ? 'btn-gold' : 'btn-stone'} ${big ? 'big' : ''} jl-btn ${className}`} />
);

/** Marks an element that got little room: data-h="short" under `low` px high, data-w="slim" under `slim` px wide.
    (Panels differ in every interface, so the canvas alone does not tell.) */
export function useRoom<E extends HTMLElement>(low = 356, slim = 800) {
  const seen = useRef<ResizeObserver | null>(null);
  return useCallback(
    (el: E | null) => {
      seen.current?.disconnect();
      seen.current = null;
      if (!el) return;
      const look = () => {
        el.dataset.h = el.clientHeight < low ? 'short' : '';
        el.dataset.w = el.clientWidth < slim ? 'slim' : '';
      };
      look();
      if (typeof ResizeObserver === 'undefined') return;
      seen.current = new ResizeObserver(look);
      seen.current.observe(el);
    },
    [low, slim],
  );
}

/** For a box whose text may be longer than its room: raises data-tight on it step by step (1 to `steps`), and the styles
    drop something at every step, until the part that scrolls (`.say`, or the box itself) needs no scrolling. */
export function useFit<E extends HTMLElement>(steps = 2, part = '.say') {
  const seen = useRef<ResizeObserver | null>(null);
  return useCallback(
    (el: E | null) => {
      seen.current?.disconnect();
      seen.current = null;
      if (!el) return;
      const look = () => {
        const inner = el.querySelector<HTMLElement>(part) ?? el;
        for (let i = 0; i <= steps; i++) {
          el.dataset.tight = i ? String(i) : '';
          if (inner.scrollHeight <= inner.clientHeight + 1) break;
        }
      };
      look();
      document.fonts?.ready.then(() => el.isConnected && look());
      if (typeof ResizeObserver === 'undefined') return;
      seen.current = new ResizeObserver(look);
      seen.current.observe(el);
    },
    [steps, part],
  );
}

/** A scene that fills the panel: art in the colours of a land, title on it, the content under it. */
export const Stage: React.FC<{
  kind: string;
  art: number;
  hue: [string, string];
  title?: React.ReactNode;
  text?: React.ReactNode;
  foot?: React.ReactNode;
  children?: React.ReactNode;
}> = ({ kind, art, hue, title, text, foot, children }) => {
  const room = useRoom<HTMLElement>();
  return (
  <section ref={room} className="jl" data-jl={kind} style={hueVars(hue)}>
    <div className="jl-bg" aria-hidden="true">
      <Art id={art} />
    </div>
    {title && (
      <header className="jl-head">
        <h1>{title}</h1>
        {text && <p>{text}</p>}
      </header>
    )}
    <div className="jl-main">{children}</div>
    {foot && <footer className="jl-foot">{foot}</footer>}
  </section>
  );
};

export const Face: React.FC<{ data: JourneyData; id: string; className?: string }> = ({ data, id, className }) => {
  const art = data.enemies.enemies.find((e) => e.id === id)?.art ?? id;
  return <Portrait id={art} className={className} />;
};
export const nameOf = (data: JourneyData, id: string, lang: Lang) => {
  const e = data.enemies.enemies.find((x) => x.id === id);
  return e ? (lang === 'vi' ? e.name_vi : e.name_en) : id;
};
export const cardNameOf = (data: JourneyData, id: number, lang: Lang) => {
  const c = data.cards.get(id) as { name_vi?: string; name_en?: string; name?: string } | undefined;
  return (lang === 'vi' ? c?.name_vi : c?.name_en) ?? c?.name_en ?? c?.name ?? String(id);
};

// ---------------------------------------------------------------- crossroads

/** Lands of a long road (the endless tower) that keep their name; the ones before are a number. */
const TRAIL_NAMES = 4;
/** The lands crossed so far and the ones to come, as dots. */
const Trail: React.FC<{ run: JourneyRun; lang: Lang }> = ({ run, lang }) => {
  const ch = chapterDef(run.rules!.chapter);
  const done = run.stages ?? [];
  const n = ch.endless ? done.length + 2 : ch.stages.length;
  const past = ch.endless ? Math.max(0, done.length - TRAIL_NAMES) : 0;
  return (
    <ol className="jl-trail">
      {past > 0 && (
        <li className="done">
          <i>+{past}</i>
        </li>
      )}
      {Array.from({ length: n - past }, (_, k) => {
        const i = past + k;
        const st = done[i];
        const r = st && regionDef(st.region);
        return (
          <li key={i} className={st ? 'done' : i === done.length ? 'now' : ''}>
            <i>{r ? r.icon : i === n - 1 && !ch.endless ? '👑' : i + 1}</i>
            {r && <span>{tr(r.name, lang)}</span>}
          </li>
        );
      })}
    </ol>
  );
};

export const LandLaw: React.FC<{ data: JourneyData; law: EnvInst; lang: Lang }> = ({ data, law, lang }) => {
  const x = instText(data, law, 'enemy', lang);
  return (
    <div className="jl-law">
      <b>⚖ {x.name}</b>
      <p>{x.text}</p>
    </div>
  );
};

/** One land to choose. The button stays at the foot of the card; what does not fit above it goes away or scrolls. */
const LandCard: React.FC<{ run: JourneyRun; data: JourneyData; lang: Lang; id: string; k: number; from: number; go: boolean; children: React.ReactNode }> = ({ run, data, lang, id, k, from, go, children }) => {
  const L = say(lang);
  const fit = useFit<HTMLElement>(3);
  const r = regionDef(id);
  const bosses = R.landBosses(run, id);
  return (
    <article ref={fit} className={`jl-land ${go ? 'go' : ''}`} style={hueVars(r.hue, { '--i': k })} data-land={id}>
      <div className="pic">
        <Art id={r.art} />
        <span className="ico"><Ico e={r.icon} /></span>
        {!chapterDef(run.rules!.chapter).arena && WONDERS[id] && <span className="won">🗿 {tr(WONDERS[id].name, lang)}</span>}
      </div>
      <div className="boss">
        {bosses.map((b) => (
          <Face key={b} data={data} id={b} />
        ))}
        <span>
          {L('Trùm', 'Boss')}
          <b>{bosses.map((b) => nameOf(data, b, lang)).join(L(' hoặc ', ' or '))}</b>
        </span>
      </div>
      <div className="say">
        <h2>{tr(r.name, lang)}</h2>
        <p className="tale">{tr(r.text, lang)}</p>
        <LandLaw data={data} law={R.lawFor(run, id, from)} lang={lang} />
      </div>
      {children}
    </article>
  );
};

export const Crossroads: React.FC<{ run: JourneyRun; data: JourneyData; lang: Lang; themed: boolean; act: Act }> = ({ run, data, lang, themed, act }) => {
  const s = run.screen as Of<'crossroads'>;
  const L = say(lang);
  const ch = chapterDef(run.rules!.chapter);
  const i = run.stages!.length;
  const stage = stageAt(ch, i)!;
  const from = run.map.length + 1;
  const [gone, setGone] = useState<number | null>(null);
  const go = (k: number) => {
    if (gone !== null) return;
    setGone(k);
    audio.playSfx('card_flip');
    window.setTimeout(() => act(() => R.pickLand(run, data, k), 'pack_open'), 420);
  };
  return (
    <Stage
      kind="roads"
      art={ch.art}
      hue={ch.hue}
      title={ch.arena ? L(`Vòng ${i + 1}`, `Round ${i + 1}`) : stage.final ? L('Vùng đất cuối cùng', 'The last land') : i === 0 ? L('Bắt đầu từ đâu?', 'Where do you begin?') : L('Ngã ba đường', 'Crossroads')}
      text={ch.arena ? (s.offers.length > 1 ? L('Chọn đối thủ kế tiếp. Trước trận có một chỗ dừng chân.', 'Choose who comes next. There is one stop before the duel.') : L('Có người mang tới một bộ bài trông rất quen.', 'Somebody has brought a deck that looks very familiar.')) : L(`Chọn một trang để bước vào. Tầng ${from} đến ${from + stage.floors - 1}.`, `Choose a page to step into. Floors ${from} to ${from + stage.floors - 1}.`)}
    >
      <Trail run={run} lang={lang} />
      <div className="jl-lands" data-n={s.offers.length} data-gone={gone === null ? undefined : 1}>
        {s.offers.map((id, k) => (
          <LandCard key={id} run={run} data={data} lang={lang} id={id} k={k} from={from} go={gone === k}>
            <Btn themed={themed} main dj={`land-${k}`} disabled={gone !== null} onClick={() => go(k)}>
              {L('Bước vào', 'Step in')}
            </Btn>
          </LandCard>
        ))}
      </div>
    </Stage>
  );
};

/** The name of a land over the map when it was just entered. */
export const LandBanner: React.FC<{ run: JourneyRun; data: JourneyData; lang: Lang }> = ({ run, data, lang }) => {
  const st = R.currentStage(run);
  const fresh = !!st && R.currentFloor(run) === st.from - 1;
  const key = st ? `${run.seed}:${st.from}` : '';
  const [shown, setShown] = useState('');
  useEffect(() => {
    if (!fresh || shown === key) return;
    const h = window.setTimeout(() => setShown(key), 2600);
    return () => window.clearTimeout(h);
  }, [fresh, key, shown]);
  if (!st || !fresh || shown === key) return null;
  const r = regionDef(st.region);
  return (
    <div className="jl-banner" style={hueVars(r.hue)} onClick={() => setShown(key)}>
      <Art id={r.art} />
      <div>
        <Ico e={r.icon} />
        <h1>{tr(r.name, lang)}</h1>
        <p>{instText(data, st.law, 'enemy', lang).text}</p>
      </div>
    </div>
  );
};

// ---------------------------------------------------------------- relics

const RARITY: Record<RelicRarity, Text> = { common: { vi: 'Thường', en: 'Common' }, rare: { vi: 'Hiếm', en: 'Rare' }, boss: { vi: 'Cổ vật của trùm', en: 'Boss relic' } };

export const RelicPick: React.FC<{ run: JourneyRun; data: JourneyData; lang: Lang; themed: boolean; act: Act }> = ({ run, data, lang, themed, act }) => {
  const s = run.screen as Of<'relic_pick'>;
  const L = say(lang);
  const st = R.currentStage(run);
  const hue: [string, string] = st ? regionDef(st.region).hue : chapterDef(run.rules!.chapter).hue;
  const title = {
    chest: L('Rương Cổ Vật', 'A Relic Chest'),
    boss: L('Chiến lợi phẩm của trùm', 'Spoils of the boss'),
    start: L('Của gia truyền', 'The heirloom'),
    contract: L('Khế ước đã trọn', 'Contract fulfilled'),
    guest: L('Món quà bên lửa trại', 'A gift by the campfire'),
  }[s.source];
  return (
    <Stage
      kind="relics"
      art={s.source === 'boss' ? 63571750 : 17092736}
      hue={hue}
      title={title}
      text={L('Chọn một cổ vật. Nó ở lại đến hết lượt chơi.', 'Pick one relic. It stays for the whole run.')}
      foot={
        s.skip > 0 && (
          <Btn themed={themed} dj="relic-skip" onClick={() => act(() => R.relicPick(run, data, null), 'click')}>
            {s.source === 'guest' ? L(`Xin ${s.skip} vàng thay vì cổ vật`, `Ask for ${s.skip} gold instead`) : L(`Bán cả rương lấy ${s.skip} vàng`, `Sell the chest for ${s.skip} gold`)}
          </Btn>
        )
      }
    >
      <div className="jl-relics" data-n={s.offers.length}>
        {s.offers.map((id, i) => {
          const r = relicDef(id)!;
          return (
            <button key={id} className="jl-relic" data-rarity={r.rarity} data-journey={`relic-${i}`} style={{ '--i': i } as React.CSSProperties} onClick={() => act(() => R.relicPick(run, data, i), r.rarity === 'common' ? 'rare_pull' : 'ultra_pull')}>
              <Ico e={r.icon} />
              <small>{tr(RARITY[r.rarity], lang)}</small>
              <b>{tr(r.name, lang)}</b>
              <p>{tr(r.text, lang)}</p>
              {r.charges ? <em>{L(`Dùng được ${r.charges} lần`, `${r.charges} use(s)`)}</em> : null}
            </button>
          );
        })}
      </div>
    </Stage>
  );
};

// ---------------------------------------------------------------- the card of a friend

/** The soul of the run lends one of its three cards, or none, before the packs are opened. */
export const FriendPick: React.FC<{ run: JourneyRun; data: JourneyData; lang: Lang; themed: boolean; act: Act }> = ({ run, data, lang, themed, act }) => {
  const s = run.screen as Of<'friend_pick'>;
  const L = say(lang);
  const soul = run.rules!.soul;
  const name = soulName(soulDef(soul), lang);
  return (
    <Stage
      kind="friend"
      art={s.cards[0].base}
      hue={chapterDef(run.rules!.chapter).hue}
      title={L(`Quà của ${name}`, `A gift from ${name}`)}
      text={L('Chọn 1 lá cho bộ bài của bạn, hoặc bỏ qua.', 'Take 1 card for your deck, or skip.')}
      foot={
        <Btn themed={themed} dj="friend-skip" onClick={() => act(() => R.friendPick(run, null), 'click')}>
          {L('Bỏ qua', 'Skip')}
        </Btn>
      }
    >
      <div className="jl-friend" data-mods={Math.max(...s.cards.map((c) => c.mods.length))}>
        {s.cards.map((c, i) => {
          const d = data.cards.get(c.base) as { type: number; atk?: number; def?: number; level?: number; desc_vi?: string; desc_en?: string } | undefined;
          return (
            <button key={c.base} data-journey={`friend-${i}`} style={{ '--i': i } as React.CSSProperties} onClick={() => act(() => R.friendPick(run, i), 'rare_pull')}>
              <span className="top">
                <img src={`goat://pics/${c.base}.jpg`} alt="" draggable={false} onError={missingPic} />
                <span>
                  <b>{cardNameOf(data, c.base, lang)}</b>
                  <small>
                    {L('Cấp', 'Level')} {d?.level}{' '}
                    <br />
                    ATK {d?.atk} / DEF {d?.def}
                  </small>
                </span>
              </span>
              {/* the text of a Normal Monster tells no rule: with modifiers it only takes their room */}
              {!(c.mods.length && (d?.type ?? 0) & 0x10) && <p>{(lang === 'vi' ? d?.desc_vi : d?.desc_en) ?? d?.desc_en}</p>}
              {c.mods.length > 0 && <ModRows data={data} card={c} lang={lang} />}
            </button>
          );
        })}
      </div>
    </Stage>
  );
};

// ---------------------------------------------------------------- story

export const StoryScene: React.FC<{ scene: Scene; data: JourneyData; characters: CharacterDef[]; playerName: string; lang: Lang; themed: boolean; onDone: () => void }> = ({ scene, data, playerName, lang, themed, onDone }) => {
  const L = say(lang);
  const [i, setI] = useState(0);
  const line = scene.lines[i];
  const full = tr(line.text, lang);
  const [n, setN] = useState(0);
  const done = n >= full.length;
  useEffect(() => {
    setN(0);
    const h = window.setInterval(() => setN((x) => x + 2), 28);
    return () => window.clearInterval(h);
  }, [i, scene.id]);
  const next = () => {
    if (!done) return setN(full.length);
    audio.playSfx('click');
    if (i + 1 < scene.lines.length) setI(i + 1);
    else onDone();
  };
  // who has spoken last on each side: the speaker is bright, the other one dim
  const cast = [...new Set(scene.lines.map((l) => l.who).filter((w) => w && w !== 'you'))];
  const seen = cast.filter((w) => scene.lines.slice(0, i + 1).some((l) => l.who === w)).slice(-2);
  const who = line.who === 'you' ? playerName : line.who ? nameOf(data, line.who, lang) : tr(SPEAKER[''], lang);
  return (
    <section className="jl jl-story" data-jl="story" data-scene={scene.id} style={hueVars(scene.hue)} onClick={next}>
      <div className="jl-bg" aria-hidden="true">
        <Art id={scene.art} />
      </div>
      <h1 className="name">{tr(scene.title, lang)}</h1>
      <div className="cast">
        {seen.map((w) => (
          <Face key={w} data={data} id={w} className={w === line.who ? 'on' : ''} />
        ))}
      </div>
      <div className={`box ${line.who ? '' : 'tell'}`} data-line={i}>
        {who && <b>{who}</b>}
        <p>
          {full.slice(0, n)}
          <span className="ghost">{full.slice(n)}</span>
        </p>
        {done && <i className="more">▼</i>}
      </div>
      <Btn
        themed={themed}
        className="skip"
        dj="story-skip"
        onClick={(e) => {
          e.stopPropagation();
          onDone();
        }}
      >
        {L('Bỏ qua', 'Skip')}
      </Btn>
    </section>
  );
};

// ---------------------------------------------------------------- shadow games

const Coins: React.FC<{ n: number; lang: Lang }> = ({ n, lang }) => (
  <span className="jl-pot">
    💰 <b key={n}>{lpNum(n)}</b> {lang === 'vi' ? 'vàng' : 'gold'}
  </span>
);

export const ShadowGame: React.FC<{ run: JourneyRun; data: JourneyData; lang: Lang; themed: boolean; act: Act }> = ({ run, data, lang, themed, act }) => {
  const s = run.screen as Of<'game'>;
  const g = s.game;
  const L = say(lang);
  const play = (a: GameAction, sfx: Parameters<typeof audio.playSfx>[0] = 'card_flip') => act(() => R.gameAct(run, data, a), sfx);
  const leave = (take: number | null = null) => act(() => R.gameLeave(run, take), 'click');
  const atk = (id: number) => data.cards.get(id)?.atk ?? 0;
  const pic = (id: number) => <img src={`goat://pics/${id}.jpg`} alt="" draggable={false} onError={missingPic} />;
  // a card face up / face down
  const card = (key: React.Key, id: number, up: boolean, more: { on?: () => void; cls?: string; dj?: string } = {}) => (
    <button key={key} className={`jl-card ${up ? 'up' : ''} ${more.cls ?? ''}`} data-journey={more.dj} disabled={!more.on} onClick={more.on}>
      <span className="in">
        <span className="back" />
        <span className="front">{up ? pic(id) : null}</span>
      </span>
    </button>
  );
  const [spin, setSpin] = useState(0);
  useEffect(() => {
    if (!spin) return;
    const h = window.setTimeout(() => setSpin(0), 900);
    return () => window.clearTimeout(h);
  }, [spin]);

  let title = '';
  let text = '';
  let body: React.ReactNode = null;
  let foot: React.ReactNode = null;
  const close = (
    <Btn themed={themed} main dj="game-leave" onClick={() => leave()}>
      {g.pot > 0 ? L(`Lấy ${lpNum(g.pot)} vàng và đi tiếp`, `Take ${lpNum(g.pot)} gold and go on`) : L('Đi tiếp', 'Go on')}
    </Btn>
  );

  if (g.kind === 'memory') {
    title = L('Lật Bài Trí Nhớ', 'Memory');
    text = L('Tìm 6 cặp. Mỗi cặp 15 vàng. Đủ cả 6 thì được lấy thêm 2 bản của một lá.', 'Find 6 pairs, 15 gold each. All 6: take 2 copies of one of them.');
    const up = new Set([...g.open, ...(g.last ?? [])]);
    const waiting = (g.last ?? []).length === 1;
    body = g.over && g.prize ? (
      <div className="jl-hand">
        {g.prize.map((id, i) => (
          <button key={id} className="jl-card up take" data-journey={`game-prize-${i}`} title={cardNameOf(data, id, lang)} onClick={() => leave(i)}>
            <span className="in">
              <span className="front">{pic(id)}</span>
            </span>
          </button>
        ))}
      </div>
    ) : (
      <div className="jl-memo" data-bad={g.ok === false && (g.last ?? []).length === 2 ? 1 : undefined}>
        {g.cards.map((id, i) => {
          const open = g.open.includes(i);
          const can = !g.over && !open && !(waiting && g.last!.includes(i));
          return card(i, id, up.has(i) || !!g.over, { cls: open ? 'done' : '', on: can ? () => play({ flip: i }) : undefined, dj: `flip-${i}` });
        })}
      </div>
    );
    foot = (
      <>
        <span className="jl-lives" aria-label={L('Số lần sai còn lại', 'Misses left')}>
          {Array.from({ length: MEMORY_MISSES }, (_, i) => (
            <i key={i} className={i < g.lives ? '' : 'off'}>
              🔥
            </i>
          ))}
        </span>
        <Coins n={g.pot} lang={lang} />
        {g.over && (g.prize ? <span className="jl-tip">{L('Chọn một lá để lấy 2 bản', 'Pick one card: you get 2 copies')}</span> : close)}
      </>
    );
  } else if (g.kind === 'highlow') {
    title = L('Cao Hay Thấp', 'High or Low');
    text = L('Lá tiếp theo có ATK cao hơn hay thấp hơn? Đúng thì gấp đôi, sai thì mất hết.', 'Is the ATK of the next card higher or lower? Right doubles the pot, wrong loses it.');
    const at = Math.min(g.step, g.cards.length - 1);
    const shown = g.cards.slice(0, at + 1);
    body = (
      <div className="jl-row">
        {shown.map((id, i) => (
          <div key={i} className={`jl-atk ${i === at ? 'now' : ''} ${i === at && g.ok === false ? 'bad' : ''}`}>
            {card(i, id, true)}
            <b>{atk(id)}</b>
          </div>
        ))}
        {!g.over && (
          <div className="jl-atk next">
            {card('next', 0, false)}
            <b>?</b>
          </div>
        )}
      </div>
    );
    foot = (
      <>
        <Coins n={g.pot} lang={lang} />
        <span className="jl-steps">
          {Array.from({ length: HIGHLOW_STEPS }, (_, i) => (
            <i key={i} className={i < g.step && g.ok !== false ? 'on' : ''} />
          ))}
        </span>
        {g.over ? (
          close
        ) : (
          <>
            <Btn themed={themed} main dj="guess-high" onClick={() => play({ guess: 'high' })}>
              ▲ {L('Cao hơn', 'Higher')}
            </Btn>
            <Btn themed={themed} main dj="guess-low" onClick={() => play({ guess: 'low' })}>
              ▼ {L('Thấp hơn', 'Lower')}
            </Btn>
            {g.step > 0 && (
              <Btn themed={themed} dj="game-stop" onClick={() => play({ stop: true }, 'confirm')}>
                {L(`Dừng, lấy ${lpNum(g.pot)}`, `Stop with ${lpNum(g.pot)}`)}
              </Btn>
            )}
          </>
        )}
      </>
    );
  } else if (g.kind === 'guess') {
    title = L('Mảnh Tranh Rách', 'A Torn Picture');
    text = L('Nhìn một góc tranh, đoán tên lá bài. Đúng cả 3 có thưởng thêm.', 'Name the card from a corner of its picture. All 3 right pays extra.');
    const show = g.over ? g.cards.length - 1 : g.step;
    const prev = g.step > 0 ? g.cards[g.step - 1] : null;
    // the corner differs per card, always the same one for this card
    const spot = (id: number) => ({ x: 62 + (id % 7) * 26, y: 122 + (id % 5) * 34 });
    const p = spot(g.cards[show]);
    body = (
      <div className="jl-guess">
        <div className="peek" key={show}>
          {g.over ? (
            pic(g.cards[show])
          ) : (
            <svg viewBox={`${p.x} ${p.y} 92 92`} aria-hidden="true">
              <image href={`goat://pics/${g.cards[show]}.jpg`} width="421" height="614" preserveAspectRatio="none" />
            </svg>
          )}
        </div>
        <div className="names">
          {prev !== null && (
            <p className={g.ok ? 'good' : 'bad'}>
              {g.ok ? L('Đúng rồi! ', 'Right! ') : L('Chưa đúng. Đó là ', 'Not quite. It was ')}
              <b>{cardNameOf(data, prev, lang)}</b>
            </p>
          )}
          {!g.over &&
            g.options![g.step].map((id, i) => (
              <Btn key={id} themed={themed} dj={`answer-${i}`} onClick={() => play({ answer: i })}>
                {cardNameOf(data, id, lang)}
              </Btn>
            ))}
        </div>
      </div>
    );
    foot = (
      <>
        <span className="jl-steps">
          {g.cards.map((_, i) => (
            <i key={i} className={g.open.includes(i) ? 'on' : i < g.step ? 'off' : ''} />
          ))}
        </span>
        <Coins n={g.pot} lang={lang} />
        {g.over && close}
      </>
    );
  } else if (g.kind === 'slots') {
    title = L('Máy Kéo Bóng Tối', 'The Shadow Machine');
    text = L(`Mỗi lần kéo ${SLOT_BET} vàng. Ba 💎 ra cổ vật. Ba 💀 thì mất máu.`, `${SLOT_BET} gold a pull. Three 💎 give a relic. Three 💀 cost blood.`);
    const faces = g.last ?? [2, 3, 0];
    body = (
      <div className={`jl-slots ${spin ? 'spin' : ''} ${!spin && g.last ? (g.ok ? 'win' : g.last.every((x) => x === 4) ? 'hurt' : 'miss') : ''}`} data-n={spin}>
        {faces.map((f, i) => (
          <div key={i} className="reel" style={{ '--i': i } as React.CSSProperties}>
            <span>
              <Ico e={SLOT_FACES[f]} />
            </span>
          </div>
        ))}
      </div>
    );
    const can = g.lives > 0 && run.gold >= SLOT_BET && !g.over;
    foot = (
      <>
        <Coins n={g.pot} lang={lang} />
        <span className="jl-tip">{L(`Còn ${g.lives} lần kéo`, `${g.lives} pull(s) left`)}</span>
        {can && (
          <Btn
            themed={themed}
            main
            dj="spin"
            disabled={!!spin}
            onClick={() => {
              setSpin((x) => x + 1);
              play({ spin: true }, 'pack_open');
            }}
          >
            {L('Kéo', 'Pull')} (💰 {SLOT_BET})
          </Btn>
        )}
        {g.over ? (
          close
        ) : (
          <Btn themed={themed} dj="game-stop" onClick={() => play({ stop: true }, 'click')}>
            {L('Thôi, đi tiếp', 'Enough, go on')}
          </Btn>
        )}
      </>
    );
  }
  return (
    <Stage kind="game" art={{ memory: 4206964, highlow: 74137509, guess: 17653779, slots: 37313786, endgame: 32274490 }[g.kind]} hue={['#a06fe0', '#140a24']} title={title} text={text} foot={foot}>
      {body}
    </Stage>
  );
};

// ---------------------------------------------------------------- second chance, God cards

export const SecondChance: React.FC<{ run: JourneyRun; data: JourneyData; lang: Lang; themed: boolean; act: Act }> = ({ run, data, lang, themed, act }) => {
  const s = run.screen as Of<'second_chance'>;
  const L = say(lang);
  return (
    <Stage
      kind="chance"
      art={97077563}
      hue={['#e0605a', '#1a0a10']}
      title={L('Chưa hết đâu', 'Not over yet')}
      text={
        s.by === 'star'
          ? L('Một ngôi sao vỡ, nhận lấy trận thua thay bạn. Đứng dậy với ít nhất nửa LP tối đa và đấu lại.', 'A star breaks and takes the loss for you. Get up with at least half your maximum LP and duel again.')
          : L('Lông phượng hoàng cháy thành tro ấm. Đứng dậy với ít nhất nửa LP tối đa và đấu lại.', 'The phoenix feather burns to warm ash. Get up with at least half your maximum LP and duel again.')
      }
      foot={
        <Btn themed={themed} main big dj="chance-go" onClick={() => act(() => R.secondChance(run))}>
          {L('Đấu lại', 'Duel again')}
        </Btn>
      }
    >
      <div className="jl-stars">
        <Face data={data} id={s.duel.enemy.enemyId} />
        <div>
          {Array.from({ length: s.left }, (_, i) => (
            <i key={i}>⭐</i>
          ))}
          <i className="broken">⭐</i>
        </div>
        <p>
          LP <b>{lpNum(run.lp)}</b>/{lpNum(run.maxLp)} · {L(`còn ${s.left} lần`, `${s.left} left`)}
        </p>
      </div>
    </Stage>
  );
};

// ---------------------------------------------------------------- guests at the campfire

const SIGIL_TIER = (data: JourneyData, tier: number, lang: Lang) => (lang === 'vi' ? data.env.tiers[tier]?.vi : data.env.tiers[tier]?.en) ?? '';
/** What an offer costs and brings, one short piece each; `bad` ones are the price. */
export function gainTexts(data: JourneyData, g: CampGain, lang: Lang): { text: string; bad?: boolean; tier?: Look }[] {
  const L = say(lang);
  const out: { text: string; bad?: boolean; tier?: Look }[] = [];
  if (g.gold) out.push(g.gold > 0 ? { text: L(`+${lpNum(g.gold)} vàng`, `+${lpNum(g.gold)} gold`) } : { text: L(`−${-g.gold} vàng`, `−${-g.gold} gold`), bad: true });
  if (g.lp) out.push(g.lp > 0 ? { text: L(`Hồi ${g.lp}% LP`, `Recover ${g.lp}% LP`) } : { text: L(`Mất ${-g.lp}% LP`, `Lose ${-g.lp}% LP`), bad: true });
  if (g.maxLp) out.push(g.maxLp > 0 ? { text: L(`LP tối đa +${lpNum(g.maxLp)}`, `Max LP +${lpNum(g.maxLp)}`) } : { text: L(`LP tối đa −${lpNum(-g.maxLp)}`, `Max LP −${lpNum(-g.maxLp)}`), bad: true });
  if (g.curse) out.push({ text: L('Nhận 1 lời nguyền', 'Gain a curse'), bad: true });
  if (g.mods) out.push({ text: L(`${g.mods[0]} lá ngẫu nhiên nhận modify ${lookName(g.mods[1], lang)}`, `${g.mods[0]} random ${g.mods[0] === 1 ? 'card gets' : 'cards get'} a modifier: ${lookName(g.mods[1], lang)}`), tier: g.mods[1] });
  if (g.card) out.push({ text: L(`Nhận ${cardNameOf(data, g.card[0], lang)} có modify ${lookName(g.card[1], lang)}`, `Get ${cardNameOf(data, g.card[0], lang)}, modifier: ${lookName(g.card[1], lang)}`), tier: g.card[1] });
  if (g.relic) out.push({ text: L('Chọn 1 cổ vật', 'Choose a relic') });
  if (g.sigil !== undefined) out.push({ text: L(`1 ấn ký ${SIGIL_TIER(data, g.sigil, lang)}`, `A sigil: ${SIGIL_TIER(data, g.sigil, lang)}`), tier: (['C', 'B', 'A', 'S'] as const)[g.sigil] });
  if (g.reward) out.push({ text: L('Chọn 1 lá như vừa thắng Tinh Anh', 'Pick a card as after an Elite') });
  if (g.shards) out.push({ text: L(`+${g.shards} mảnh ký ức`, `+${g.shards} memory shards`) });
  return out;
}

const GainChips: React.FC<{ data: JourneyData; g: CampGain; lang: Lang }> = ({ data, g, lang }) => (
  <>
    {gainTexts(data, g, lang).map((x, i) => (
      <em key={i} className={x.bad ? 'bad' : ''} data-tier={x.tier}>
        {x.text}
      </em>
    ))}
  </>
);
/** What a deal of a guest or a parcel really brought. */
const Got: React.FC<{ r: Omit<CampResult, 'bond' | 'choice'>; data: JourneyData; lang: Lang; sigils?: React.ReactNode; children?: React.ReactNode }> = ({ r, data, lang, sigils, children }) => {
  const L = say(lang);
  return (
    <>
      <div className="got">
        {r.lucky !== undefined && <em className={r.lucky ? '' : 'bad'}>{r.lucky ? L('May quá!', 'Lucky!') : L('Hụt rồi', 'No luck')}</em>}
        {r.gold !== 0 && <em className={r.gold < 0 ? 'bad' : ''}>{r.gold > 0 ? '+' : '−'}{lpNum(Math.abs(r.gold))} {L('vàng', 'gold')}</em>}
        {r.maxLp !== 0 && <em className={r.maxLp < 0 ? 'bad' : ''}>{L('LP tối đa', 'Max LP')} {r.maxLp > 0 ? '+' : '−'}{lpNum(Math.abs(r.maxLp))}</em>}
        {r.lp !== 0 && <em className={r.lp < 0 ? 'bad' : ''}>LP {r.lp > 0 ? '+' : '−'}{lpNum(Math.abs(r.lp))}</em>}
        {r.shards > 0 && <em>+{r.shards} 💠</em>}
        {children}
      </div>
      {(r.cards.length > 0 || r.modded.length > 0) && (
        <ul className="cards">
          {[...r.cards, ...r.modded].map((c, i) => (
            <li key={i} style={{ '--i': i } as React.CSSProperties}>
              <img src={`goat://pics/${c.base}.jpg`} alt="" draggable={false} onError={missingPic} />
              <span>
                <b>{cardNameOf(data, c.base, lang)}</b>
                <ModChips data={data} card={{ ...c, mods: c.mods.slice(-1) }} lang={lang} fresh />
              </span>
            </li>
          ))}
        </ul>
      )}
      {r.env.length > 0 && sigils}
    </>
  );
};

/** A parcel: asked for on the road, handed over (or not) at the gate of the land. */
export const Parcel: React.FC<{ run: JourneyRun; data: JourneyData; lang: Lang; themed: boolean; act: Act; sigils?: React.ReactNode }> = ({ run, data, lang, themed, act, sigils }) => {
  const s = run.screen as Of<'parcel'>;
  const L = say(lang);
  const def = parcelDef(s.id)!;
  const from = nameOf(data, def.from, lang);
  const to = nameOf(data, def.to, lang);
  const r = s.result;
  const road = s.at === 'road';
  const [left, all] = road ? [def.cards.length, def.cards.length] : R.parcelLeft(run, s.id);
  const speaker = road || r?.how === 'kept' ? def.from : def.to;
  const words = road ? def.ask : r ? (r.how === 'given' ? def.thanks : r.how === 'light' ? LIGHT : def.keep) : null;
  const names = [...new Set(def.cards)].map((id) => cardNameOf(data, id, lang));
  const place = regionDef(R.currentStage(run)!.region);
  return (
    <Stage kind="parcel" art={place.art} hue={place.hue}>
      <div className="jl-camp jl-parcel" data-done={r ? r.how : undefined}>
        <figure key={speaker}>
          <Face data={data} id={speaker} />
          <figcaption>{nameOf(data, speaker, lang)}</figcaption>
        </figure>
        <div className="talk">
          <blockquote key={r ? 1 : 0}>
            {words ? tr(words, lang) : L(`${to} đứng chờ ở cổng, mắt nhìn vào túi của bạn. ${from} chắc đã báo trước.`, `${to} waits at the gate and looks at your bag. ${from} must have sent word.`)}
          </blockquote>
          <div className="box">
            <div className="fan">
              {def.cards.map((id, i) => (
                <img key={i} src={`goat://pics/${id}.jpg`} alt="" draggable={false} onError={missingPic} style={{ '--i': i - (all - 1) / 2 } as React.CSSProperties} className={i >= left && !r ? 'gone' : ''} />
              ))}
            </div>
            <p>
              <b>{names.length === 1 ? `${all}× ${names[0]}` : names.join(', ')}</b>
              {road
                ? L(`Gửi cho ${to}, đang chờ ở cổng cuối vùng này.`, `For ${to}, who waits at the far gate of this land.`)
                : r
                  ? r.how === 'kept'
                    ? L('Giờ là bài của bạn.', 'They are your cards now.')
                    : L('Đã rời bộ bài của bạn.', 'They have left your deck.')
                  : left < all
                    ? L(`Bạn chỉ còn ${left} trên ${all} lá.`, `You have only ${left} of the ${all} cards left.`)
                    : L('Còn đủ cả.', 'All of them are still here.')}
            </p>
          </div>
          {r ? (
            <>
              <Got {...{ r, data, lang, sigils }} />
              <Btn themed={themed} main big dj="parcel-leave" onClick={() => act(() => R.parcelLeave(run), 'click')}>
                {L('Đi tiếp', 'Move on')}
              </Btn>
            </>
          ) : (
            <>
              <button className="deal" data-journey="parcel-yes" style={{ '--i': 0 } as React.CSSProperties} onClick={() => act(() => (road ? R.parcelTake(run, data, true) : R.parcelGive(run, data, true)), 'confirm')}>
                <b>{road ? L('Mang hộ', 'Carry it') : L(`Đưa cho ${to}`, `Hand it to ${to}`)}</b>
                <span>
                  {road && <em className="bad">{L(`+${all} lá vào bộ bài tới hết vùng`, `+${all} cards in your deck until the end of the land`)}</em>}
                  {road && <i>{L('khi giao', 'when delivered')}</i>}
                  <GainChips data={data} g={left < all ? LIGHT_PAY : def.pay} lang={lang} />
                </span>
              </button>
              <button className="deal" data-journey="parcel-no" style={{ '--i': 1 } as React.CSSProperties} onClick={() => act(() => (road ? R.parcelTake(run, data, false) : R.parcelGive(run, data, false)), 'click')}>
                <b>{road ? L('Xin lỗi, tôi đang vội', 'Sorry, I am in a hurry') : L('Gói nào cơ?', 'What parcel?')}</b>
                {!road && (
                  <span>
                    <em>{L(`Giữ luôn ${left} lá`, `Keep the ${left} card${left === 1 ? '' : 's'}`)}</em>
                    <GainChips data={data} g={KEEP_PRICE} lang={lang} />
                  </span>
                )}
              </button>
            </>
          )}
        </div>
      </div>
    </Stage>
  );
};

export const Campfire: React.FC<{ run: JourneyRun; data: JourneyData; lang: Lang; themed: boolean; act: Act; sigils?: React.ReactNode }> = ({ run, data, lang, themed, act, sigils }) => {
  const s = run.screen as Of<'camp'>;
  const L = say(lang);
  const guest = GUESTS[s.soul];
  const who = nameOf(data, s.soul, lang);
  const r = s.result;
  const chips = (g: CampGain) => <GainChips data={data} g={g} lang={lang} />;
  return (
    <Stage kind="camp" art={76103675} hue={['#ff9a4a', '#1a0c06']}>
      <div className="jl-camp" data-done={r ? 1 : undefined}>
        <figure>
          <Face data={data} id={s.soul} />
          <figcaption>{who}</figcaption>
        </figure>
        <div className="talk">
          <blockquote key={r ? 1 : 0}>{tr(r ? (r.choice === null ? quietLine(run.seed + run.path.length) : guest.deals[r.choice].after) : guest.hello, lang)}</blockquote>
          {r ? (
            <>
              <Got {...{ r, data, lang, sigils }}>
                <em className="love">
                  +{r.bond} ♥ {who}
                </em>
              </Got>
              <Btn themed={themed} main big dj="camp-leave" onClick={() => act(() => R.campLeave(run), 'click')}>
                {L('Thêm củi, đi nghỉ', 'Add some wood and rest')}
              </Btn>
            </>
          ) : (
            <>
              {guest.deals.map((deal, i) => {
                const no = R.campBlocked(run, i);
                return (
                  <button key={i} className="deal" data-journey={`camp-${i}`} disabled={!!no} style={{ '--i': i } as React.CSSProperties} onClick={() => act(() => R.campChoose(run, data, i), 'confirm')}>
                    <b>{tr(deal.label, lang)}</b>
                    <span>
                      {chips(deal)}
                      {deal.odds && (
                        <>
                          <em className="odds">{Math.min(100, deal.odds.pct + knobsOf(data).luck)}%</em>
                          {chips(deal.odds.good)}
                          {gainTexts(data, deal.odds.bad, lang).length > 0 && (
                            <>
                              <i>{L('nếu không', 'or else')}</i>
                              {chips(deal.odds.bad)}
                            </>
                          )}
                        </>
                      )}
                      {no && <i>{no === 'gold' ? L('Không đủ vàng', 'Not enough gold') : L('Không đủ LP', 'Not enough LP')}</i>}
                    </span>
                  </button>
                );
              })}
              <button className="deal sit" data-journey="camp-sit" style={{ '--i': 2 } as React.CSSProperties} onClick={() => act(() => R.campChoose(run, data, null), 'click')}>
                <b>{L('Chỉ ngồi cùng thôi', 'Just sit together')}</b>
                <span>
                  <em className="love">+{SIT_BOND} ♥</em>
                </span>
              </button>
            </>
          )}
        </div>
      </div>
    </Stage>
  );
};

// ---------------------------------------------------------------- the nemesis

/** What it says before the duel, with the name of the card it took first. */
export const tauntOf = (run: JourneyRun, data: JourneyData, enemy: EnemyPlan, lang: Lang) => tr(nemesisTaunt(enemy.nemesis!.wins, run.seed), lang).replace('{card}', cardNameOf(data, enemy.nemesis!.cards[0].base, lang));

/** Duel screen: the cards the nemesis took, or the friend who weakened this boss. */
export const Grudge: React.FC<{ enemy: EnemyPlan; data: JourneyData; lang: Lang; tile: (c: RunCard) => React.ReactNode }> = ({ enemy, data, lang, tile }) => {
  const L = say(lang);
  if (enemy.ally)
    return (
      <div className="jl-grudge friend">
        <Face data={data} id={enemy.ally} />
        <p>
          <b>{L(`${nameOf(data, enemy.ally, lang)} giữ lời`, `${nameOf(data, enemy.ally, lang)} keeps the promise`)}</b>
          {L(`Đã đấu với trùm trước bạn: trùm mất ${ALLY_PCT}% LP.`, `Dueled the boss before you: it lost ${ALLY_PCT}% LP.`)}
        </p>
      </div>
    );
  const n = enemy.nemesis;
  if (!n) return null;
  const lp = nemesisLpPct(n.wins);
  return (
    <div className="jl-grudge">
      {n.cards.map((c) => (
        <React.Fragment key={c.base}>{tile(c)}</React.Fragment>
      ))}
      <p>
        <b>{L('Bài của bạn, trong tay kẻ khác', 'Your cards, in other hands')}</b>
        {L(`Đã hạ bạn ${n.wins} lần. Chơi ${nemesisCopies(n.wins)} bản mỗi lá${lp ? `, thêm ${lp}% LP` : ''}.`, `Beat you ${n.wins} time${n.wins > 1 ? 's' : ''}. Plays ${plural(nemesisCopies(n.wins), 'copy')} of each${lp ? `, +${lp}% LP` : ''}.`)}
      </p>
    </div>
  );
};

/** The nemesis is beaten: the cards back, or its hand. */
export const Revenge: React.FC<{ run: JourneyRun; data: JourneyData; lang: Lang; themed: boolean; act: Act }> = ({ run, data, lang, themed, act }) => {
  const s = run.screen as Of<'revenge'>;
  const L = say(lang);
  const who = nameOf(data, s.enemyId, lang);
  return (
    <Stage
      kind="revenge"
      art={44095762}
      hue={['#e2334a', '#17080d']}
      title={L('Món nợ cũ', 'An old debt')}
      text={L(`${who} đặt bài xuống. Bạn quyết định chuyện này kết thúc thế nào.`, `${who} lays down the cards. How this ends is up to you.`)}
    >
      <div className="jl-revenge">
        <article>
          <div className="cards" data-n={s.cards.length}>
            {s.cards.map((c) => (
              <figure key={c.base}>
                <img src={`goat://pics/${c.base}.jpg`} alt={cardNameOf(data, c.base, lang)} draggable={false} onError={missingPic} />
              </figure>
            ))}
          </div>
          <div className="txt">
            <h2>{s.cards.length > 1 ? L('Lấy lại bài', 'Take them back') : L('Lấy lại lá bài', 'Take it back')}</h2>
            <ul>
              {s.cards.map((c) => (
                <li key={c.base}>
                  <b>{cardNameOf(data, c.base, lang)}</b>
                  <ModChips data={data} card={c} lang={lang} />
                </li>
              ))}
            </ul>
            <Btn themed={themed} main dj="revenge-cards" onClick={() => act(() => R.revenge(run, 'cards'), 'ultra_pull')}>
              {L('Của tôi, trả đây', 'Mine. Hand it over')}
            </Btn>
          </div>
        </article>
        <article>
          <Face data={data} id={s.enemyId} />
          <div className="txt">
            <h2>{L('Bắt tay', 'Shake hands')}</h2>
            <p>{L(`${who} giữ bài, nhưng sẽ đấu với trùm kế tiếp trước bạn: trùm mất ${ALLY_PCT}% LP.`, `${who} keeps the cards, but duels the next boss before you: it loses ${ALLY_PCT}% LP.`)}</p>
            <p>
              <b>+{R.PEACE_SHARDS * (run.nemesis?.wins ?? 1)} 💠</b> {L('mảnh ký ức', 'memory shards')}
            </p>
            <Btn themed={themed} main dj="revenge-peace" onClick={() => act(() => R.revenge(run, 'peace'), 'confirm')}>
              {L('Làm hòa', 'Make peace')}
            </Btn>
          </div>
        </article>
      </div>
    </Stage>
  );
};

export const Blessing: React.FC<{ run: JourneyRun; data: JourneyData; lang: Lang; themed: boolean; act: Act; sigil: React.ReactNode }> = ({ run, data, lang, themed, act, sigil }) => {
  const s = run.screen as Of<'blessing'>;
  const L = say(lang);
  return (
    <Stage
      kind="blessing"
      art={76754619}
      hue={['#f0c860', '#241406']}
      title={L('Các vị thần thức giấc', 'The gods awaken')}
      text={L('Mượn một vị thần cho bộ bài, hoặc nhận ấn ký huyền thoại.', 'Borrow a god for your deck, or take the legendary sigil.')}
    >
      <div className="jl-gods">
        {s.cards.map((id, i) => (
          <button key={id} className="jl-god" style={{ '--i': i } as React.CSSProperties} data-journey={`god-${i}`} onClick={() => act(() => R.blessingPick(run, i), 'ultra_pull')}>
            <img src={`goat://pics/${id}.jpg`} alt={cardNameOf(data, id, lang)} draggable={false} onError={missingPic} />
            <b>{cardNameOf(data, id, lang)}</b>
          </button>
        ))}
        <div className="jl-godsigil">
          {sigil}
          <Btn themed={themed} main dj="god-sigil" onClick={() => act(() => R.blessingPick(run, null), 'ultra_pull')}>
            {L('Lấy ấn ký', 'Take the sigil')}
          </Btn>
        </div>
      </div>
    </Stage>
  );
};

// ---------------------------------------------------------------- contracts

export const payText = (p: ContractPay, lang: Lang): string => {
  const L = say(lang);
  if ('gold' in p) return L(`${lpNum(p.gold)} vàng`, `${lpNum(p.gold)} gold`);
  if ('lp' in p) return L(`+${lpNum(p.lp)} LP tối đa`, `+${lpNum(p.lp)} max LP`);
  if ('mod' in p) return L(`1 modify ${lookName(p.mod, lang)}`, `1 modifier: ${lookName(p.mod, lang)}`);
  if ('shards' in p) return L(`${p.shards} mảnh ký ức`, `${p.shards} memory shards`);
  return L('1 cổ vật', '1 relic');
};
export const contractText = (id: string, n: number, lang: Lang) => tr(contractDef(id)?.text, lang).replace('{n}', String(n));

/** Contracts of a duel: sign one or none before it starts. */
export const Contracts: React.FC<{ run: JourneyRun; lang: Lang; act: Act }> = ({ run, lang, act }) => {
  const s = run.screen as Of<'duel'>;
  const L = say(lang);
  if (!s.contracts?.length) return null;
  return (
    <div className="jl-pacts">
      <h3>📜 {L('Khế ước', 'Contracts')} <small>{L('ký một, hoặc bỏ qua', 'sign one, or none')}</small></h3>
      {s.contracts.map((c, i) => {
        const def = contractDef(c.id);
        if (!def) return null;
        const on = s.contract === i;
        return (
          <button key={c.id} className={on ? 'on' : ''} data-journey={`pact-${i}`} aria-pressed={on} onClick={() => act(() => R.signContract(run, on ? null : i), 'click')}>
            <Ico e={def.icon} />
            <span>
              <b>{tr(def.name, lang)}</b>
              {contractText(c.id, c.n, lang)}
            </span>
            <em data-tier={'mod' in c.pay ? c.pay.mod : undefined}>{payText(c.pay, lang)}</em>
          </button>
        );
      })}
    </div>
  );
};

/** One line on the screen after a duel: was the contract kept? */
export const contractNote = (run: JourneyRun, lang: Lang): { ok: boolean; text: string } | null => {
  const c = run.lastContract;
  if (!c) return null;
  const L = say(lang);
  const name = tr(contractDef(c.id)?.name, lang);
  return { ok: c.ok, text: c.ok ? L(`Khế ước "${name}" trọn vẹn: ${payText(c.pay, lang)}`, `Contract "${name}" fulfilled: ${payText(c.pay, lang)}`) : L(`Khế ước "${name}" không thành`, `Contract "${name}" failed`) };
};

// ---------------------------------------------------------------- the bag

/** Everything that holds for this run: soul, relics, law of the land, darkness, mutations. */
/** Name and text of a rule of a written page. */
export function twistText(data: JourneyData, id: string, lang: Lang): { name: string; text: string } {
  const t = twistDef(id)!;
  return t.mutation ? instText(data, { id: t.mutation, tier: 0 }, 'enemy', lang) : { name: tr(t.name!, lang), text: tr(t.text!, lang) };
}

/** The code of this page, for a friend. */
export const PageCode: React.FC<{ run: JourneyRun; lang: Lang }> = ({ run, lang }) => {
  const L = say(lang);
  const code = pageCode(run.rules, run.seed);
  const [done, setDone] = useState(false);
  if (!code) return null;
  const copy = async () => {
    audio.playSfx('click');
    if (!(await copyText(code))) return;
    setDone(true);
    window.setTimeout(() => setDone(false), 1800);
  };
  return (
    <div className="jl-code">
      <span>{L('Mã trang này', 'Code of this page')}</span>
      <input readOnly value={code} data-journey="page-code" onFocus={(e) => e.currentTarget.select()} />
      <button data-journey="copy-code" onClick={copy}>
        {done ? L('Đã chép', 'Copied') : L('Chép', 'Copy')}
      </button>
    </div>
  );
};

export const Bag: React.FC<{ run: JourneyRun; meta: JourneyMeta; data: JourneyData; lang: Lang }> = ({ run, meta, data, lang }) => {
  const L = say(lang);
  const rules = run.rules!;
  const soul = soulDef(rules.soul);
  const power = instText(data, { id: soul.power, tier: 0 }, 'player', lang);
  const ch = chapterDef(rules.chapter);
  const st = R.currentStage(run);
  const muts = R.mutationsOf(run);
  const [pressure] = withPressure(data, [], R.strengthNow(run));
  return (
    <div className="jl-bag">
      <div className="me">
        <Face data={data} id={soul.id} />
        <div>
          <b>{soulName(soul, lang)}</b>
          <small>{tr(soul.title, lang)}</small>
          <p>
            <strong>{power.name}.</strong> {power.text}
          </p>
          <p>{tr(soul.gift, lang)}</p>
          {soul.cost && <p className="cost">{tr(soul.cost, lang)}</p>}
        </div>
      </div>
      <h3>
        {L('Cổ vật', 'Relics')} ({run.relics?.length ?? 0})
      </h3>
      <div className="relics">
        {(run.relics ?? []).map((x) => {
          const r = relicDef(x.id);
          if (!r) return null;
          return (
            <div key={x.id} data-rarity={r.rarity} className={x.left === 0 ? 'used' : ''}>
              <Ico e={r.icon} />
              <span>
                <b>{tr(r.name, lang)}</b>
                {tr(r.text, lang)}
                {r.charges ? <em> {x.left ? L(`Còn ${x.left} lần.`, `${x.left} left.`) : L('Đã dùng hết.', 'Used up.')}</em> : null}
              </span>
            </div>
          );
        })}
        {run.post?.now && (
          <div data-rarity="parcel">
            <i>📦</i>
            <span>
              <b>{L(`Gói bài của ${nameOf(data, parcelDef(run.post.now)!.from, lang)}`, `A parcel from ${nameOf(data, parcelDef(run.post.now)!.from, lang)}`)}</b>
              {L(`Còn ${R.parcelLeft(run, run.post.now).join('/')} lá. ${nameOf(data, parcelDef(run.post.now)!.to, lang)} chờ ở cổng, sau trùm.`, `${R.parcelLeft(run, run.post.now).join('/')} cards left. ${nameOf(data, parcelDef(run.post.now)!.to, lang)} waits at the gate, behind the boss.`)}
            </span>
          </div>
        )}
        {!run.relics?.length && <p>{L('Chưa có. Tìm rương trên bản đồ, hoặc hạ trùm.', 'None yet. Look for chests on the map, or beat a boss.')}</p>}
      </div>
      {!rules.guest && twistPoints(rules.twists) >= 0 && (
        <>
          <h3>📌 {L('Lời nhắn bên lề', 'Notes in the margin')}</h3>
          <ul>
            {notesNow(meta, run).map((n) => (
              <li key={n.id} className={n.n >= n.goal ? 'met' : ''}>
                {tr(n.text, lang)} <b>{n.n >= n.goal ? '✓' : `${n.n}/${n.goal}`}</b> (💠 {n.shards})
              </li>
            ))}
          </ul>
        </>
      )}
      {st && (
        <>
          <h3>
            {regionDef(st.region).icon} {tr(regionDef(st.region).name, lang)}
          </h3>
          {st.quiet ? <p className="jl-asleep">💤 {L('Luật của vùng này đang ngủ.', 'The law of this land is asleep.')}</p> : <LandLaw data={data} law={st.law} lang={lang} />}
          {(!!st.bossLp || st.unpowered || st.wind) && (
            <ul>
              {!!st.bossLp && <li>{L(`Trùm ${nameOf(data, st.boss, lang)}: LP ${st.bossLp > 0 ? '+' : '−'}${Math.abs(st.bossLp)}%.`, `${nameOf(data, st.boss, lang)}, the boss: LP ${st.bossLp > 0 ? '+' : '−'}${Math.abs(st.bossLp)}%.`)}</li>}
              {st.unpowered && <li>{L(`Trùm ${nameOf(data, st.boss, lang)} đã mất quyền năng.`, `${nameOf(data, st.boss, lang)}, the boss, has lost their power.`)}</li>}
              {st.wind && <li>{L('Gió đỡ chân bạn: đi tới ô nào của tầng kế tiếp cũng được.', 'The wind carries you: every node of the next floor is open.')}</li>}
            </ul>
          )}
        </>
      )}
      {!!run.eggs?.length && (
        <>
          <h3>🥚 {L('Trứng', 'Eggs')}</h3>
          <ul>
            {run.eggs.map((n, i) => (
              <li key={i}>{L(`Nở sau ${n} trận thắng nữa.`, `Hatches after ${n} more won duel(s).`)}</li>
            ))}
          </ul>
        </>
      )}
      {!!rules.twists?.length && (
        <>
          <h3>✎ {L('Luật viết thêm', 'Written rules')}</h3>
          <ul>
            {rules.twists.filter((id) => twistDef(id) && !twistDef(id)!.mutation).map((id) => {
              const x = twistText(data, id, lang);
              return (
                <li key={id}>
                  <b>
                    {twistDef(id)!.icon} {x.name}.
                  </b>{' '}
                  {x.text}
                </li>
              );
            })}
          </ul>
        </>
      )}
      {(rules.level > 0 || muts.length > 0 || pressure) && (
        <>
          <h3>
            {tr(ch.name, lang)}
            {rules.level > 0 ? ` · ${L('Bóng Tối', 'Darkness')} ${rules.level}` : ''}
          </h3>
          <ul>
            {DARKNESS.slice(0, rules.level).map((d, i) => (
              <li key={i}>{tr(d, lang)}</li>
            ))}
            {muts.map((id) => {
              const x = instText(data, { id, tier: 0 }, 'enemy', lang);
              return (
                <li key={id}>
                  <b>{L('Biến dị', 'Mutation')}: {x.name}.</b> {x.text}
                </li>
              );
            })}
            {pressure && (
              <li data-journey="pressure">
                <b>{instText(data, pressure, 'enemy', lang).name}.</b> {instText(data, pressure, 'enemy', lang).text}
              </li>
            )}
          </ul>
        </>
      )}
      <PageCode run={run} lang={lang} />
    </div>
  );
};

/** Tint of the map: the art of the land behind it, and its weather. */
export const LandBackdrop: React.FC<{ run: JourneyRun }> = ({ run }) => {
  const st = R.currentStage(run);
  if (!st) return null;
  const r: RegionDef = regionDef(st.region);
  return (
    <>
      <div className="jl-back" style={hueVars(r.hue)} aria-hidden="true">
        <Art id={r.art} />
      </div>
      <Weather region={r.id} />
    </>
  );
};

// ---------------------------------------------------------------- the end of a run

const PART: Record<string, Text> = {
  floors: { vi: 'Số tầng', en: 'Floors' },
  fights: { vi: 'Trận thắng', en: 'Duels won' },
  elites: { vi: 'Tinh Anh', en: 'Elites' },
  bosses: { vi: 'Trùm', en: 'Bosses' },
  win: { vi: 'Hoàn thành', en: 'Finished' },
  found: { vi: 'Nhặt được', en: 'Found' },
  bonus: { vi: 'Thưởng thêm', en: 'Bonus' },
  easier: { vi: 'Luật dễ', en: 'Easier rules' },
};

/** Counts up to n when it appears. */
export const CountUp: React.FC<{ n: number; ms?: number }> = ({ n, ms = 900 }) => {
  const [v, setV] = useState(0);
  const t0 = useRef(0);
  useEffect(() => {
    let h = 0;
    t0.current = performance.now();
    const tick = () => {
      const p = Math.min(1, (performance.now() - t0.current) / ms);
      setV(Math.round(n * (1 - Math.pow(1 - p, 3))));
      if (p < 1) h = requestAnimationFrame(tick);
    };
    h = requestAnimationFrame(tick);
    // a page in the background gets no frames: be sure to end on the right number
    const end = window.setTimeout(() => setV(n), ms + 150);
    return () => {
      cancelAnimationFrame(h);
      window.clearTimeout(end);
    };
  }, [n, ms]);
  return <>{v}</>;
};

export const RunGainsView: React.FC<{ run: JourneyRun; meta: JourneyMeta; data: JourneyData; lang: Lang }> = ({ run, meta, data, lang }) => {
  const L = say(lang);
  const g = meta.gains && meta.gains.seed === run.seed ? meta.gains : null;
  const won = run.screen.type === 'over' && run.screen.won;
  const news = useMemo(() => {
    if (!g) return [];
    return [
      ...g.chapters.map((id) => ({ icon: chapterDef(id).icon, title: L('Chương mới mở', 'New chapter'), text: tr(chapterDef(id).name, lang), face: '' })),
      ...(g.notes ?? []).map((id) => ({ icon: '📌', title: L(`Lời nhắn đã xong (+${noteDef(id)?.shards ?? 0} 💠)`, `A note answered (+${noteDef(id)?.shards ?? 0} 💠)`), text: tr(noteDef(id)?.text, lang), face: '' })),
      ...g.souls.map((id) => ({ icon: '👥', title: L('Linh hồn thức giấc', 'A soul awakens'), text: soulName(soulDef(id), lang), face: id })),
      ...(g.bond
        ? [
            {
              icon: '♥',
              title: g.bond.to > g.bond.from ? L(`${tr(BOND_NAMES[g.bond.to], lang)}!`, `${tr(BOND_NAMES[g.bond.to], lang)}!`) : L('Gắn bó hơn', 'A little closer'),
              text:
                g.bond.to > g.bond.from
                  ? `${nameOf(data, g.bond.soul, lang)}: ${tr(BOND_GIFTS[g.bond.to], lang)}`
                  : `${nameOf(data, g.bond.soul, lang)} +${g.bond.n} ♥`,
              face: g.bond.soul,
            },
          ]
        : []),
      ...(g.met ? [{ icon: '🔥', title: L('Bên lửa trại', 'By the campfire'), text: Object.entries(g.met).map(([id, n]) => `${soulName(soulDef(id), lang)} +${n} ♥`).join(', '), face: '' }] : []),
      ...(g.level ? [{ icon: '🌑', title: L('Bóng Tối mới', 'New darkness'), text: `${tr(chapterDef(g.level.chapter).name, lang)}: ${g.level.level}`, face: '' }] : []),
      ...(g.nemesis
        ? [
            {
              icon: '💢',
              title: g.nemesis.wins > 1 ? L(`Lần thứ ${g.nemesis.wins}`, `${g.nemesis.wins} times now`) : L('Kẻ thù truyền kiếp', 'A nemesis is born'),
              text: g.nemesis.card
                ? L(`${nameOf(data, g.nemesis.id, lang)} giữ lá ${cardNameOf(data, g.nemesis.card.base, lang)} của bạn và sẽ chờ ở lượt sau.`, `${nameOf(data, g.nemesis.id, lang)} keeps your ${cardNameOf(data, g.nemesis.card.base, lang)} and waits in the next run.`)
                : L(`${nameOf(data, g.nemesis.id, lang)} vẫn chờ ở lượt sau.`, `${nameOf(data, g.nemesis.id, lang)} still waits in the next run.`),
              face: g.nemesis.id,
            },
          ]
        : []),
      ...g.feats.map((id) => ({ icon: featDef(id)!.icon, title: tr(featDef(id)!.name, lang), text: `${tr(featDef(id)!.text, lang)} (+${featDef(id)!.shards} 💠)`, face: '' })),
    ];
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [g, lang]);
  if (!g) return null;
  return (
    <div className="jl-gains">
      <div className="sum">
        <strong>
          💠 <CountUp n={g.shards} />
        </strong>
        <span>{L('mảnh ký ức', 'memory shards')}</span>
        <dl>
          {g.parts.map((p) => (
            <div key={p.label}>
              <dt>{tr(PART[p.label], lang)}</dt>
              <dd>{p.n > 0 ? `+${p.n}` : `−${-p.n}`}</dd>
            </div>
          ))}
        </dl>
        {g.arena !== undefined && (
          <p className={g.best ? 'best' : ''}>
            {L('Trùm đã hạ', 'Bosses beaten')} <b>{g.arena}</b> {g.best && L('· kỷ lục mới!', '· new record!')}
          </p>
        )}
        {(run.rules?.daily || run.rules?.chapter === 'tower') && (
          <p className={g.best ? 'best' : ''}>
            {L('Điểm', 'Score')} <b>{g.score}</b> {g.best && L('· kỷ lục mới!', '· new record!')}
          </p>
        )}
      </div>
      {news.length > 0 && (
        <ul className="news">
          {news.map((x, i) => (
            <li key={i} style={{ '--i': i } as React.CSSProperties}>
              {x.face ? <Face data={data} id={x.face} /> : <Ico e={x.icon} />}
              <span>
                <b>{x.title}</b>
                {x.text}
              </span>
            </li>
          ))}
        </ul>
      )}
      <PageCode run={run} lang={lang} />
      {!won && (
        <blockquote>
          “{tr(lostLine(run.seed), lang)}”<cite>{nameOf(data, 'phantom_duelist', lang)}</cite>
        </blockquote>
      )}
    </div>
  );
};

/** Floors to show as "x / y" for a run. */
export const floorsOf = (run: JourneyRun): string => (run.rules ? String(chapterFloors(chapterDef(run.rules.chapter)) ?? '∞') : String(run.map.length));
export const sceneOf = (id: string) => sceneDef(id);
export const foeOf = enemyDef;
