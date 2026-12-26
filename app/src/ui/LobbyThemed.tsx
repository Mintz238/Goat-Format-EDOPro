// Profile choice, settings, replays, album frame and profile card of the themed interfaces.
// Arranged differently per interface by src/styles/themes-pages.css.
import React, { useState } from 'react';
import type { Language, ProfileData, ProfileSlot, Rarity } from '../types';
import { audio } from '../utils/audio';
import { cardBack } from '../utils/missingPic';
import { shownSlots } from '../utils/profileSlots';
import { MAX_RANK } from '../utils/rankSystem';
import { Art } from './JourneyRooms';
import { useGo } from './context';
import { Icon, IconName, Portrait } from './icons';
import { FindBox } from './Find';

const click = () => audio.playSfx('click');
const step = (i: number) => ({ '--i': Math.min(i, 14) }) as React.CSSProperties;

/* ---------------------------------------------------------------- choosing a profile */

export const STARTER_ART = (id: string) => (id.includes('kaiba') ? 89631139 : id.includes('jonouchi') ? 74677422 : 46986414);

export const LoginThemed: React.FC<{
  lang: Language;
  title: string;
  subtitle: string;
  ask: string;
  profiles: (ProfileData | null)[];
  /** the picture of a profile: the card it plays most */
  face: (p: ProfileData) => number;
  texts: { load: string; create: string; empty: string; rank: string; wins: string };
  onLang: (l: Language) => void;
  onLoad: (p: ProfileData) => void;
  onDelete: (slot: ProfileSlot) => void;
  onCreate: (slot: ProfileSlot) => void;
}> = (p) => {
  /** whoever played last is one touch away: the only yellow button */
  const last = p.profiles.filter((x): x is ProfileData => Boolean(x)).sort((a, b) => (b.updatedAt ?? '').localeCompare(a.updatedAt ?? ''))[0];
  return (
  <div className="ul">
    <div className="ul-lang">
      {(['vi', 'en'] as Language[]).map((l) => (
        <button key={l} className={l === p.lang ? 'on' : ''} aria-pressed={l === p.lang} onClick={() => (click(), p.onLang(l))}>
          {l === 'vi' ? 'Tiếng Việt' : 'English'}
        </button>
      ))}
    </div>
    <header className="ul-head">
      <h1>{p.title}</h1>
      <p>{p.subtitle}</p>
    </header>
    <h2 className="ul-ask">{p.ask}</h2>
    <div className={shownSlots(p.profiles).length > 3 ? `ul-slots many n${shownSlots(p.profiles).length}` : 'ul-slots'}>
      {shownSlots(p.profiles).map((slot) => {
        const x = p.profiles[slot - 1];
        return (
          <article key={slot} style={step(slot - 1)} className={x ? 'ul-slot' : 'ul-slot empty'}>
            <div className="ul-art">{x ? <Art id={p.face(x)} /> : <img src={cardBack()} alt="" draggable={false} />}</div>
            <i className="ul-no">{slot}</i>
            {x ? (
              <>
                <h3>{x.name}</h3>
                <dl>
                  <div>
                    <dt>{p.texts.rank}</dt>
                    <dd>
                      {x.rank}/{MAX_RANK}
                    </dd>
                  </div>
                  <div>
                    <dt>DP</dt>
                    <dd>{x.dp.toLocaleString(p.lang === 'vi' ? 'vi-VN' : 'en-US')}</dd>
                  </div>
                  <div>
                    <dt>{p.texts.wins}</dt>
                    <dd>
                      {x.totalWins}/{x.totalWins + x.totalLosses}
                    </dd>
                  </div>
                </dl>
                <div className="ul-go">
                  <button className={x === last ? 'u-cta' : 'u-btn'} onClick={() => (audio.playSfx('confirm'), p.onLoad(x))}>
                    {p.texts.load}
                  </button>
                  <button className="u-btn" aria-label={p.lang === 'vi' ? 'Xoá hồ sơ' : 'Delete profile'} onClick={() => p.onDelete(slot)}>
                    <Icon name="trash" size={18} />
                  </button>
                </div>
              </>
            ) : (
              <>
                <h3>{p.texts.empty}</h3>
                <div className="ul-go">
                  <button className="u-btn" onClick={() => (click(), p.onCreate(slot))}>
                    {p.texts.create}
                  </button>
                </div>
              </>
            )}
          </article>
        );
      })}
    </div>
  </div>
);
};

/* ---------------------------------------------------------------- settings */

export interface SettingRow {
  name: string;
  note?: string;
  /** buttons: value, label */
  options?: { on: boolean; label: string; set: () => void }[];
  /** on or off */
  toggle?: { on: boolean; set: (on: boolean) => void };
  slider?: { value: number; set: (v: number) => void };
  /** anything else, on its own line when `wide` */
  body?: React.ReactNode;
  wide?: boolean;
}
export interface SettingPage {
  id: string;
  icon: IconName;
  name: string;
  rows: SettingRow[];
}

export const SettingsThemed: React.FC<{ pages: SettingPage[] }> = ({ pages }) => {
  const [id, setId] = useState(pages[0].id);
  const cur = pages.find((x) => x.id === id) ?? pages[0];
  return (
    <div className="uo">
      <nav className="uo-nav">
        {pages.map((x, i) => (
          <button key={x.id} data-set={x.id} style={step(i)} className={x === cur ? 'on' : ''} aria-pressed={x === cur} onClick={() => (click(), setId(x.id))}>
            <Icon name={x.icon} size={21} />
            <span>{x.name}</span>
          </button>
        ))}
      </nav>
      <section className="uo-page" key={cur.id} data-page={cur.id}>
        {cur.rows.map((r, i) => (
          <div key={r.name} style={step(i)} className={`uo-row ${r.wide ? 'wide' : ''}`}>
            <div className="uo-txt">
              <b>{r.name}</b>
              {r.note && <small>{r.note}</small>}
            </div>
            {r.toggle && (
              <button className="uo-switch" role="switch" aria-checked={r.toggle.on} aria-label={r.name} onClick={() => (audio.playSfx('confirm'), r.toggle!.set(!r.toggle!.on))}>
                <i />
              </button>
            )}
            {r.options && (
              <div className="uo-opts" data-n={r.options.length}>
                {r.options.map((o) => (
                  <button key={o.label} className={o.on ? 'on' : ''} aria-pressed={o.on} onClick={() => (audio.playSfx('confirm'), o.set())}>
                    {o.label}
                  </button>
                ))}
              </div>
            )}
            {r.slider && (
              <label className="uo-slide">
                <input type="range" min={0} max={1} step={0.05} aria-label={r.name} value={r.slider.value} onChange={(e) => r.slider?.set(Number(e.target.value))} />
                <b>{Math.round(r.slider.value * 100)}%</b>
              </label>
            )}
            {r.body}
          </div>
        ))}
      </section>
    </div>
  );
};

/* ---------------------------------------------------------------- replays */

export interface ReplayRow {
  file: string;
  /** character id when the opponent is one of the campaign */
  foe: string | null;
  name: string;
  result: 'win' | 'loss' | 'draw' | null;
  word: string;
  lp: string | null;
  turns: string | null;
  when: string;
}
export const ReplaysThemed: React.FC<{
  lang: Language;
  rows: ReplayRow[];
  empty: string;
  auto: boolean;
  texts: { auto: string; clear: string; folder: string; watch: string; remove: string };
  onAuto: () => void;
  onClear: () => void;
  onFolder?: () => void;
  onReload: () => void;
  onWatch: (file: string) => void;
  onRemove: (file: string) => void;
}> = (p) => {
  const [sure, setSure] = useState(false);
  const goTo = useGo();
  return (
    <div className="ur2">
      <header className="ur2-bar">
        <button className={`ur2-auto ${p.auto ? 'on' : ''}`} role="switch" aria-checked={p.auto} onClick={p.onAuto}>
          <i />
          {p.texts.auto}
        </button>
        <span className="u-gap" />
        {p.onFolder && (
          <button className="u-btn" onClick={p.onFolder}>
            <Icon name="folder" size={18} /> {p.texts.folder}
          </button>
        )}
        <button className="u-btn" aria-label={p.lang === 'vi' ? 'Tải lại danh sách' : 'Reload the list'} onClick={() => (click(), p.onReload())}>
          <Icon name="update" size={18} />
        </button>
        {p.rows.length > 0 && (
          <button className={`u-btn ${sure ? 'sure' : ''}`} onClick={() => (click(), sure ? (setSure(false), p.onClear()) : setSure(true))} onBlur={() => setSure(false)}>
            <Icon name="trash" size={18} /> {sure ? (p.lang === 'vi' ? 'Chạm lần nữa để xoá hết' : 'Tap again to delete all') : p.texts.clear}
          </button>
        )}
      </header>
      {p.rows.length === 0 ? (
        <div className="ur2-none">
          <div className="faces" aria-hidden="true">
            {['yugi', 'kaiba', 'marik'].map((c) => (
              <Portrait key={c} id={c} />
            ))}
            <span className="play">
              <Icon name="play" size={34} />
            </span>
          </div>
          <h2>{p.empty}</h2>
          <p>
            {p.auto
              ? p.lang === 'vi' ? 'Đấu xong một trận là trận đó nằm ở đây để xem lại.' : 'Finish a duel and it waits here to be watched again.'
              : p.lang === 'vi' ? 'Tự ghi đang tắt. Bật lên để giữ lại những trận sau này.' : 'Recording is off. Turn it on to keep the next duels.'}
          </p>
          {p.auto ? (
            <button className="u-cta big" data-replay="duel" onClick={() => (click(), goTo('campaign'))}>
              <Icon name="sword" size={21} /> {p.lang === 'vi' ? 'Đấu một trận' : 'Play a duel'}
            </button>
          ) : (
            <button className="u-cta big" data-replay="record" onClick={p.onAuto}>
              <Icon name="check" size={21} /> {p.lang === 'vi' ? 'Bật tự ghi' : 'Turn it on'}
            </button>
          )}
        </div>
      ) : (
        <div className="ur2-reel">
          {p.rows.map((r, i) => (
            <article key={r.file} style={step(i)} data-r={r.result ?? 'none'}>
              <button className="ur2-shot" aria-label={`${p.texts.watch}: ${r.name}`} onClick={() => p.onWatch(r.file)}>
                {r.foe ? <Portrait id={r.foe} /> : <div className="u-face"><Art id={47355498} /></div>}
                <span className="play">
                  <Icon name="play" size={22} />
                </span>
                {r.result && <em>{r.word}</em>}
              </button>
              <div className="ur2-txt">
                <b>{r.name}</b>
                <span>{[r.lp, r.turns].filter(Boolean).join(', ')}</span>
                <small>{r.when}</small>
              </div>
              <button className="ur2-del" aria-label={`${p.texts.remove}: ${r.name}`} onClick={() => p.onRemove(r.file)}>
                <Icon name="trash" size={17} />
              </button>
            </article>
          ))}
        </div>
      )}
    </div>
  );
};

/* ---------------------------------------------------------------- album */

export const AlbumThemed: React.FC<{
  lang: Language;
  detail: React.ReactNode;
  title: string;
  owned: number;
  total: number;
  pct: number;
  alt: string;
  tiers: { id: Rarity; owned: number; total: number }[];
  tier: 'ALL' | Rarity;
  onTier: (t: 'ALL' | Rarity) => void;
  onAlt: boolean;
  setAlt: (v: boolean) => void;
  missing: boolean;
  setMissing: (v: boolean) => void;
  missingLabel: string;
  search: string;
  setSearch: (v: string) => void;
  hint: string;
  /** how many cards the page holds */
  found: number;
  effects: number;
  effectLabel: string;
  onEffects: () => void;
  /** changes when the page must turn */
  pageKey: string;
  children: React.ReactNode;
}> = (p) => (
  <div className="ua">
    <div className="ua-card">{p.detail}</div>
    <header className="ua-head">
      <div className="ua-sum">
        <h1>{p.title}</h1>
        <b>
          {p.owned}
          <small>/{p.total}</small>
        </b>
        <i>
          <u style={{ width: `${p.pct}%` }} />
        </i>
        <div className="uc-mode">
          <button className={p.onAlt ? '' : 'on'} aria-pressed={!p.onAlt} onClick={() => (click(), p.setAlt(false))}>
            {p.lang === 'vi' ? 'Tất cả' : 'All'}
          </button>
          <button className={p.onAlt ? 'on' : ''} aria-pressed={p.onAlt} onClick={() => (click(), p.setAlt(true))}>
            {p.lang === 'vi' ? 'Tranh khác' : 'Alt art'} {p.alt}
          </button>
        </div>
      </div>
      <div className="ua-tiers">
        {p.tiers.map((x) => (
          <button key={x.id} data-tier={x.id} className={p.tier === x.id ? 'on' : ''} aria-pressed={p.tier === x.id} onClick={() => (click(), p.onTier(p.tier === x.id ? 'ALL' : x.id))}>
            <b>{x.id}</b>
            <small>
              {x.owned}/{x.total}
            </small>
            <i style={{ width: `${x.total ? (x.owned / x.total) * 100 : 0}%` }} />
          </button>
        ))}
      </div>
      <div className="ua-find">
        <FindBox lang={p.lang} value={p.search} onChange={p.setSearch} hint={p.hint} found={p.found} />
        <button className={`u-btn ${p.effects ? 'on' : ''}`} onClick={() => (click(), p.onEffects())}>
          <Icon name="filter" size={17} /> {p.effectLabel}
          {p.effects > 0 && ` ${p.effects}`}
        </button>
        <button className={`u-btn ${p.missing ? 'on' : ''}`} aria-pressed={p.missing} onClick={() => (click(), p.setMissing(!p.missing))}>
          <Icon name={p.missing ? 'check' : 'look'} size={17} /> {p.missingLabel}
        </button>
      </div>
    </header>
    <div className="ua-page" key={p.pageKey}>
      {p.children}
    </div>
  </div>
);

/* ---------------------------------------------------------------- profile: who you are, always beside the pages */

export interface PersonTab {
  id: string;
  icon: IconName;
  name: string;
  badge?: number;
}
export const ProfileSide: React.FC<{
  lang: Language;
  name: string;
  title: string;
  art: number;
  rank: number;
  rankName: string;
  rp: string;
  rpPct: number;
  since: string;
  tabs: PersonTab[];
  tab: string;
  onTab: (id: string) => void;
  onRename: (name: string) => void;
}> = (p) => {
  const [draft, setDraft] = useState<string | null>(null);
  const save = () => {
    const v = (draft ?? '').trim();
    if (!v) return;
    audio.playSfx('confirm');
    if (v !== p.name) p.onRename(v);
    setDraft(null);
  };
  return (
    <aside className="up-side">
      <div className="up-id">
        <div className="up-art">
          <Art id={p.art} top />
        </div>
        <span className="up-rank" aria-label={`${p.lang === 'vi' ? 'Hạng' : 'Rank'} ${p.rank}`}>
          {p.rank}
        </span>
        {draft === null ? (
          <button className="up-name" data-long={p.name.length > 10 || undefined} title={p.lang === 'vi' ? 'Đổi tên' : 'Rename'} onClick={() => (click(), setDraft(p.name))}>
            <b>{p.name}</b>
            <Icon name="brush" size={14} />
          </button>
        ) : (
          <form
            className="up-name"
            onSubmit={(e) => {
              e.preventDefault();
              save();
            }}
          >
            <input className="input-stone" autoFocus maxLength={24} value={draft} onChange={(e) => setDraft(e.target.value)} onKeyDown={(e) => e.key === 'Escape' && setDraft(null)} />
            <button className="u-cta" type="submit" aria-label={p.lang === 'vi' ? 'Lưu tên' : 'Save name'} disabled={!draft.trim()}>
              <Icon name="check" size={17} />
            </button>
          </form>
        )}
        <span className="up-title">{p.title}</span>
        <div className="up-rp">
          <span>{p.rankName}</span>
          <i>
            <u style={{ width: `${Math.max(0, Math.min(100, p.rpPct))}%` }} />
          </i>
          <small>{p.rp}</small>
        </div>
        <small className="up-since">{p.since}</small>
      </div>
      <nav className="up-tabs">
        {p.tabs.map((x) => (
          <button key={x.id} data-tab={x.id} className={x.id === p.tab ? 'on' : ''} aria-current={x.id === p.tab ? 'page' : undefined} onClick={() => p.onTab(x.id)}>
            <Icon name={x.icon} size={18} />
            <span>{x.name}</span>
            {x.badge ? <em className="u-dot">{x.badge}</em> : null}
          </button>
        ))}
      </nav>
    </aside>
  );
};
