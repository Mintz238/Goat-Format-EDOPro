// Where a run begins: chapters as pages of the book, the soul to follow, the tree of memory, the codex, the page of the
// day. Shown by every interface (journey-lands.css takes its colours and fonts from the interface).
import React, { useEffect, useMemo, useState } from 'react';
import type { CharacterDef } from '../types';
import type { HallEntry, JourneyData, JourneyRecords, RunRules } from '../journey/types';
import { instText } from '../journey/env';
import { CHAPTERS, chapterDef, DARKNESS, REGIONS, type ChapterDef } from '../journey/world';
import { soulDef, soulName, SOULS } from '../journey/heroes';
import { relicDef, RELICS } from '../journey/relics';
import { BRANCHES, buyPerk, chapterOpen, FEATS, levelOpen, PERKS, perkState, resetPerks, soulAwake, wakeSoul, type JourneyMeta, type PerkDef } from '../journey/meta';
import { classicWins } from '../journey/progress';
import { bondLevel, bondPoints, BOND_GIFTS, BOND_NAMES, BOND_STEPS, FRIEND_CARDS, newTalk, SIGNATURE, talkDef, talksOf } from '../journey/bonds';
import { acesOf, hallOf, shadowOf } from '../journey/hall';
import { cleanTwists, readCode, twistPoints, TWISTS } from '../journey/twists';
import { dailyOf, dayKey } from '../journey/daily';
import { canCross, crossNote, noteDef, notesOf } from '../journey/notes';
import type { RaidGain } from '../journey/raid';
import { openingScenes, pageFound, PAGES, SCENES, type Scene } from '../journey/story';
import { WONDERS } from '../journey/wonders';
import { audio } from '../utils/audio';
import { plural, numLang } from '../utils/num';
import { missingPic } from '../utils/missingPic';
import { Ico, Icon, type IconName } from './icons';
import { hubLink, type HubTab } from './hubLink';
import { MusicBox, tuneOpen } from './MusicBox';
import { THEMES } from '../music/themes';
import { PuzzleTab, type PuzzleOutcome } from './JourneyPuzzles';
import { raidCalls, RaidTab } from './JourneyRaid';
import { Art } from './JourneyRooms';
import { TaleShelf } from './JourneyTales';
import { Handbook } from './Handbook';
import { HANDBOOK } from '../journey/handbook';
import { Btn, cardNameOf, Face, hueVars, nameOf, say, StoryScene, tr, twistText, useRoom, type Lang } from './JourneyLands';

type Tab = HubTab;

export interface StartRequest {
  /** null: the classic journey */
  rules: RunRules | null;
  seed?: number;
  scenes: string[];
  /** arena: the deck that fights, and the one the Shadow brings */
  hall?: HallEntry;
  rival?: HallEntry;
}

export const JourneyHub: React.FC<{
  data: JourneyData;
  meta: JourneyMeta;
  records: JourneyRecords;
  characters: CharacterDef[];
  playerName: string;
  lang: Lang;
  themed: boolean;
  onMeta: (m: JourneyMeta) => void;
  onStart: (r: StartRequest) => void;
  busy: boolean;
  onPuzzle: (id: string) => Promise<PuzzleOutcome>;
  onRaid: (face: number, deck: string) => Promise<RaidGain | null>;
}> = ({ data, meta, records, characters, playerName, lang, themed, onMeta, onStart, busy, onPuzzle, onRaid }) => {
  const L = say(lang);
  const room = useRoom<HTMLElement>(356, 880);
  const [tab, setTab] = useState<Tab>(() => hubLink.tab ?? 'go');
  useEffect(() => { hubLink.tab = undefined; }, []);
  const [chapter, setChapter] = useState(() => (meta.pick && chapterOpen(meta, meta.pick.chapter) ? meta.pick.chapter : 'kingdom'));
  const [level, setLevel] = useState(() => Math.min(meta.pick?.chapter === chapter ? meta.pick.level : 0, levelOpen(meta, chapter)));
  const [soul, setSoul] = useState(() => (meta.pick && soulAwake(meta, meta.pick.soul) ? meta.pick.soul : 'yugi'));
  const [scene, setScene] = useState<Scene | null>(null);
  const [look, setLook] = useState(soul);
  const hall = hallOf(meta);
  const [deck, setDeck] = useState(() => hall.find((e) => e.id === meta.pick?.hall)?.id ?? hall[0]?.id ?? '');
  const [picking, setPicking] = useState(false);
  const mine = hall.find((e) => e.id === deck) ?? hall[0];
  const calls = useMemo(() => raidCalls(data, meta), [data, meta]);
  const tabs: { id: Tab; icon: IconName; name: string; dot?: boolean }[] = [
    { id: 'go', icon: 'compass', name: L('Lên đường', 'Set out') },
    { id: 'souls', icon: 'ghost', name: L('Linh hồn', 'Souls'), dot: SOULS.some((s) => soulAwake(meta, s.id) && newTalk(meta, s.id)) },
    { id: 'tree', icon: 'star', name: L('Ký ức', 'Memory'), dot: PERKS.some((p) => perkState(meta, p).can) },
    { id: 'book', icon: 'book', name: L('Cuốn sách', 'Book') },
    { id: 'daily', icon: 'hourglass', name: L('Hôm nay', 'Today'), dot: !meta.daily?.[dayKey()] },
    { id: 'raid', icon: 'skull', name: L('Săn trùm', 'Hunt'), dot: calls },
    { id: 'puzzles', icon: 'pawn', name: L('Cờ thế', 'Endgames') },
    { id: 'write', icon: 'pen', name: L('Tự viết', 'Write') },
  ];
  const pickTab = (id: Tab) => {
    audio.playSfx('click');
    setTab(id);
  };
  const start = () => {
    const ch = chapterDef(chapter);
    const next = { ...meta, pick: { chapter, level, soul, ...(mine ? { hall: mine.id } : {}) } };
    onMeta(next);
    if (ch.arena) {
      if (mine) onStart({ rules: { chapter, level: 0, soul: mine.soul, perks: { ...meta.perks } }, scenes: openingScenes(meta, chapter), hall: mine, rival: shadowOf(hall, mine, Date.now()) });
      return;
    }
    if (ch.classic) onStart({ rules: null, scenes: [] });
    else onStart({ rules: { chapter, level, soul, perks: { ...meta.perks }, ...(bondLevel(meta, soul) ? { bond: bondLevel(meta, soul) } : {}) }, scenes: openingScenes(meta, chapter) });
  };

  const sceneDone = () => {
    if (scene && talkDef(scene.id) && !meta.story.includes(scene.id)) onMeta({ ...meta, story: [...meta.story, scene.id] });
    setScene(null);
  };

  if (scene) return <StoryScene scene={scene} data={data} characters={characters} playerName={playerName} lang={lang} themed={themed} onDone={sceneDone} />;
  if (picking)
    return (
      <HallView
        {...{ data, hall, lang, themed }}
        at={mine?.id ?? ''}
        onBack={() => setPicking(false)}
        onPick={(id) => {
          audio.playSfx('confirm');
          setDeck(id);
          setPicking(false);
        }}
      />
    );
  return (
    <section ref={room} className="jl jl-hub" data-jl="hub" data-tab={tab}>
      <nav className="jl-tabs">
        {tabs.map((x) => (
          <button key={x.id} className={tab === x.id ? 'on' : ''} data-journey={`tab-${x.id}`} onClick={() => pickTab(x.id)}>
            <Icon name={x.icon} size={17} />
            <span>{x.name}</span>
            {x.dot && <u />}
          </button>
        ))}
        <strong className="shards" title={L('Mảnh ký ức', 'Memory shards')}>
          💠 {meta.shards.toLocaleString(numLang.id)}
        </strong>
      </nav>
      {tab === 'go' && (
        <GoTab
          {...{ data, meta, records, lang, themed, chapter, level, soul }}
          onChapter={(id) => {
            audio.playSfx('card_flip');
            setChapter(id);
            setLevel(Math.min(meta.best[id] ?? 0, levelOpen(meta, id)));
          }}
          onLevel={setLevel}
          deck={mine}
          onDeck={() => {
            audio.playSfx('click');
            setPicking(true);
          }}
          onSouls={() => pickTab('souls')}
          onStart={start}
        />
      )}
      {tab === 'souls' && (
        <SoulsTab
          {...{ data, meta, lang, themed, soul }}
          at={look}
          onLook={setLook}
          onTalk={setScene}
          onWake={(id) => {
            audio.playSfx('ultra_pull');
            onMeta(wakeSoul(meta, id));
          }}
          onPick={(id) => {
            audio.playSfx('confirm');
            setSoul(id);
            setTab('go');
          }}
        />
      )}
      {tab === 'tree' && <TreeTab {...{ meta, lang, themed, onMeta }} />}
      {tab === 'book' && <BookTab {...{ data, meta, lang, onScene: setScene }} />}
      {tab === 'write' && <WriteTab {...{ data, meta, lang, themed, chapter, level, soul, onMeta, onStart }} onChange={() => pickTab('go')} />}
      {tab === 'puzzles' && <PuzzleTab {...{ data, meta, lang, themed, busy, onMeta }} onPlay={onPuzzle} />}
      {tab === 'raid' && <RaidTab {...{ data, meta, lang, themed, busy, onMeta }} onFight={onRaid} />}
      {tab === 'daily' && <DailyTab {...{ data, meta, lang, themed, onMeta }} onStart={onStart} />}
    </section>
  );
};

// ---------------------------------------------------------------- set out

const lockText = (ch: ChapterDef, meta: JourneyMeta, lang: Lang) => {
  if (ch.arena) return say(lang)('Thắng một lượt bất kỳ để mở', 'Win any run to open');
  const left = ch.needs.filter((id) => !(meta.wins[id] ?? 0)).map((id) => tr(chapterDef(id).name, lang));
  return say(lang)(`Thắng ${left.join(', ')} để mở`, `Win ${left.join(', ')} to open`);
};

const GoTab: React.FC<{
  data: JourneyData;
  meta: JourneyMeta;
  records: JourneyRecords;
  lang: Lang;
  themed: boolean;
  chapter: string;
  level: number;
  soul: string;
  onChapter: (id: string) => void;
  onLevel: (n: number) => void;
  deck?: HallEntry;
  onDeck: () => void;
  onSouls: () => void;
  onStart: () => void;
}> = ({ data, meta, records, lang, themed, chapter, level, soul, onChapter, onLevel, deck, onDeck, onSouls, onStart }) => {
  const L = say(lang);
  // what the boss of the week left for the next journey (raid.ts)
  const gift = meta.boon ? relicDef(meta.boon) : undefined;
  const cur = chapterDef(chapter);
  const open = chapterOpen(meta, chapter);
  const s = soulDef(soul);
  const power = instText(data, { id: s.power, tier: 0 }, 'player', lang);
  const top = levelOpen(meta, chapter);
  return (
    <div className="jl-go">
      <div className="jl-pages">
        {CHAPTERS.map((c) => {
          const on = c.id === chapter;
          const can = chapterOpen(meta, c.id);
          const wins = c.classic ? classicWins(meta, records) : meta.wins[c.id] ?? 0;
          return (
            <div
              key={c.id}
              role="button"
              tabIndex={0}
              className={`jl-page ${on ? 'on' : ''} ${can ? '' : 'shut'}`}
              style={hueVars(c.hue)}
              data-journey={`chapter-${c.id}`}
              onClick={() => !on && onChapter(c.id)}
              onKeyDown={(e) => e.key === 'Enter' && !on && onChapter(c.id)}
            >
              <Art id={c.art} />
              <div className="spine">
                <Ico e={can ? c.icon : '🔒'} />
                <span>{tr(c.name, lang)}</span>
                {wins > 0 && <em>✓</em>}
              </div>
              {on && (
                <div className="open">
                  <h1>{tr(c.name, lang)}</h1>
                  <p>{tr(c.text, lang)}</p>
                  <ul>
                    {c.notes.map((n, i) => (
                      <li key={i}>{tr(n, lang)}</li>
                    ))}
                    {gift && !c.classic && !c.arena && <li className="boon">{L(`${gift.icon} ${tr(gift.name, lang)} đang đợi ở vạch xuất phát`, `${gift.icon} ${tr(gift.name, lang)} waits at the start`)}</li>}
                  </ul>
                  {!can && <p className="lock">🔒 {lockText(c, meta, lang)}</p>}
                  {can && c.id === 'tower' && meta.tower ? <p className="best">{L(`Tầng cao nhất: ${meta.tower}`, `Highest floor: ${meta.tower}`)}</p> : null}
                  {can && c.arena && meta.arena ? <p className="best">{L(`Nhiều trùm nhất trong một lần: ${meta.arena}`, `Most bosses in one run: ${meta.arena}`)}</p> : null}
                  {can && c.classic && wins > 0 && <p className="best">{L(`Đã về đích ${wins} lần`, `Finished ${wins}×`)}</p>}
                  {can && c.levels > 0 && (
                    <div className="dark">
                      <button aria-label={L('Bớt tối', 'Less dark')} data-journey="dark-less" disabled={level <= 0} onClick={() => onLevel(level - 1)}>
                        −
                      </button>
                      <b>
                        🌑 {L('Bóng Tối', 'Darkness')} {level}
                        {level === top && top > 0 && (meta.best[c.id] ?? -1) < level ? L(' · mới', ' · new') : ''}
                      </b>
                      <button aria-label={L('Tối hơn', 'Darker')} data-journey="dark-more" disabled={level >= top} onClick={() => onLevel(level + 1)}>
                        +
                      </button>
                      <small>{level === 0 ? (top > 0 ? L('Bấm + để chơi khó hơn: mỗi mức thêm 10% mảnh ký ức', 'Press + for a harder run: each level adds 10% memory shards') : L('Thắng để mở mức khó hơn', 'Win to open harder levels')) : level === 1 ? tr(DARKNESS[0], lang) : `${tr(DARKNESS[level - 1], lang)} ${L(`(và ${level - 1} luật trước)`, `(and the ${level - 1} below)`)}`}
                        {level > 0 && <i> +{level * 10}% 💠</i>}
                      </small>
                    </div>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>
      <aside className="jl-guide">
        {cur.classic ? (
          <div className="jl-who plain">
            <p>{L('Bản cũ của Hành Trình: 6 gói bài, một ấn ký, 24 tầng. Không có linh hồn đi cùng, nhưng vẫn kiếm được mảnh ký ức.', 'The Journey as it used to be: 6 packs, one sigil, 24 floors. No soul comes along, but it still earns memory shards.')}</p>
          </div>
        ) : cur.arena ? (
          deck ? (
            <button className="jl-who jl-deck" data-journey="hall-open" onClick={onDeck}>
              <HallCard data={data} e={deck} lang={lang} />
              <span className="swap">
                <Icon name="swap" size={14} /> {L('Đổi bộ bài', 'Change deck')}
              </span>
            </button>
          ) : (
            <div className="jl-who plain">
              <p>{L('Sảnh còn trống. Bộ bài của mọi lượt thắng sẽ được giữ ở đây.', 'The hall is empty. The deck of every won run is kept here.')}</p>
            </div>
          )
        ) : (
          <button className="jl-who" data-journey="soul-change" onClick={onSouls}>
            <Face data={data} id={s.id} />
            <span className="cap">
              <b>
                {soulName(s, lang)} <Hearts n={bondLevel(meta, soul)} />
              </b>
              <small>{tr(s.title, lang)}</small>
            </span>
            <span className="txt">
              <strong>{power.name}</strong>
              {power.text}
              <strong>{L('Ngoài trận', 'Outside duels')}</strong>
              {tr(s.gift, lang)}
              {s.cost && <em>{tr(s.cost, lang)}</em>}
            </span>
            <span className="swap">
              <Icon name="swap" size={14} /> {L('Đổi linh hồn', 'Change soul')}
            </span>
          </button>
        )}
        {meta.nemesis && !cur.classic && !cur.arena && (
          <div className="jl-wanted" data-journey="wanted">
            <Face data={data} id={meta.nemesis.id} />
            <p>
              <b>{L(`${nameOf(data, meta.nemesis.id, lang)} đang chờ`, `${nameOf(data, meta.nemesis.id, lang)} is waiting`)}</b>
              {L('Giữ của bạn: ', 'Holds your ')}
              {meta.nemesis.cards.map((c) => cardNameOf(data, c.base, lang)).join(', ')}
            </p>
          </div>
        )}
        <Btn themed={themed} main big dj="start" disabled={!open} onClick={onStart}>
          <Icon name="compass" size={21} /> {L('Lên đường', 'Set out')}
        </Btn>
      </aside>
    </div>
  );
};

// ---------------------------------------------------------------- the hall of won decks

/** One deck of the hall: its strongest cards, who led it, where it won, how far it came in the arena. */
const HallCard: React.FC<{ data: JourneyData; e: HallEntry; lang: Lang }> = ({ data, e, lang }) => {
  const L = say(lang);
  const ch = CHAPTERS.find((c) => c.id === e.chapter);
  const count = [L(`${e.deck.length} lá`, `${plural(e.deck.length, 'card')}`), L(`${e.env.length} ấn ký`, `${plural(e.env.length, 'sigil')}`), ...(e.relics.length ? [L(`${e.relics.length} cổ vật`, `${plural(e.relics.length, 'relic')}`)] : [])];
  return (
    <span className="jl-won">
      <span className="fan">
        {acesOf(data, e.deck, 3).map((c, i) => (
          <img key={c.base} src={`goat://pics/${c.base}.jpg`} alt="" style={{ '--i': [0, -1, 1][i] } as React.CSSProperties} onError={missingPic} />
        ))}
      </span>
      <span className="who">
        <Face data={data} id={e.soul} />
        <span>
          <b>{ch ? `${ch.icon} ${tr(ch.name, lang)}` : L('Lần thắng gần nhất', 'The last won run')}</b>
          <small>
            {new Date(e.at).toLocaleDateString(lang === 'vi' ? 'vi-VN' : 'en-GB')}
            {e.level > 0 && ` · 🌑 ${e.level}`}
          </small>
        </span>
      </span>
      <small className="count">{count.join(' · ')}</small>
      <em>{e.best ? L(`Võ đài: hạ ${e.best} trùm`, `Arena: ${plural(e.best, 'boss')} beaten`) : L('Chưa lên võ đài', 'New to the arena')}</em>
    </span>
  );
};

const HallView: React.FC<{ data: JourneyData; hall: HallEntry[]; at: string; lang: Lang; themed: boolean; onPick: (id: string) => void; onBack: () => void }> = ({ data, hall, at, lang, themed, onPick, onBack }) => {
  const L = say(lang);
  return (
    <section className="jl jl-hall" data-jl="hall">
      <header className="jl-head">
        <h1>{L('Sảnh danh vọng', 'The hall of fame')}</h1>
        <p>{L('Bộ bài của những lượt đã thắng. Chọn một bộ để lên võ đài.', 'The decks of the runs you won. Pick one for the arena.')}</p>
        <Btn themed={themed} dj="hall-back" onClick={onBack}>
          {L('Quay lại', 'Back')}
        </Btn>
      </header>
      <div className="list">
        {hall.map((e, i) => (
          <button key={e.id} className={e.id === at ? 'on' : ''} data-journey={`hall-${i}`} style={{ '--i': i } as React.CSSProperties} onClick={() => onPick(e.id)}>
            <HallCard data={data} e={e} lang={lang} />
          </button>
        ))}
      </div>
    </section>
  );
};

// ---------------------------------------------------------------- souls

const Hearts: React.FC<{ n: number; all?: boolean }> = ({ n, all }) => (
  <span className="jl-hearts">
    {'♥'.repeat(n)}
    {all && <s>{'♥'.repeat(BOND_STEPS.length - n)}</s>}
  </span>
);

/** How close the player is to a soul: the favourite card, the way to the next level, the talks. */
const Bond: React.FC<{ data: JourneyData; meta: JourneyMeta; lang: Lang; soul: string; onTalk: (s: Scene) => void }> = ({ data, meta, lang, soul, onTalk }) => {
  const L = say(lang);
  const n = bondPoints(meta, soul);
  const level = bondLevel(meta, soul);
  const from = level ? BOND_STEPS[level - 1] : 0;
  const to = BOND_STEPS[level];
  const card = SIGNATURE[soul];
  const gift = (i: number) => tr(BOND_GIFTS[i], lang);
  const three = (FRIEND_CARDS[soul] ?? []).map((id) => cardNameOf(data, id, lang)).join(', ');
  return (
    <div className="jl-bond" data-bond={level}>
      <span className={`sig ${level >= 2 ? 'have' : ''}`} title={`${gift(2)}: ${three}`}>
        <Art id={card} />
      </span>
      <div>
        <b>
          <Hearts n={level} all /> {tr(BOND_NAMES[level], lang)}
        </b>
        <i className="bar">
          <u style={{ width: `${to ? Math.min(100, ((n - from) / (to - from)) * 100) : 100}%` }} />
        </i>
        <small>{to ? `${n}/${to}: ${gift(level + 1)}` : L('Lá tặng đã mạnh nhất', 'The cards are at their best')}</small>
      </div>
      <nav>
        {talksOf(meta, soul).map((x) => (
          <button
            key={x.talk.id}
            data-journey={`talk-${x.talk.n}`}
            className={x.open ? (x.read ? 'read' : 'new') : 'shut'}
            disabled={!x.open}
            title={x.open ? tr(x.talk.title, lang) : L(`Mở ở ${x.at} tim`, `Opens at ${x.at} hearts`)}
            onClick={() => {
              audio.playSfx('card_flip');
              onTalk(x.talk);
            }}
          >
            {x.open ? <Icon name="chat" size={15} /> : <em>{x.at}♥</em>}
          </button>
        ))}
      </nav>
    </div>
  );
};

const SoulsTab: React.FC<{ data: JourneyData; meta: JourneyMeta; lang: Lang; themed: boolean; soul: string; at: string; onLook: (id: string) => void; onTalk: (s: Scene) => void; onWake: (id: string) => void; onPick: (id: string) => void }> = ({ data, meta, lang, themed, soul, at, onLook: setAt, onTalk, onWake, onPick }) => {
  const L = say(lang);
  const room = useRoom<HTMLDivElement>(360);
  const s = soulDef(at);
  const awake = soulAwake(meta, at);
  const power = instText(data, { id: s.power, tier: 0 }, 'player', lang);
  const boss = REGIONS.find((r) => r.bosses.includes(at));
  return (
    <div className="jl-souls" ref={room}>
      <div className="grid">
        {SOULS.map((x) => {
          const on = soulAwake(meta, x.id);
          return (
            <button
              key={x.id}
              data-journey={`soul-${x.id}`}
              className={`${at === x.id ? 'on' : ''} ${on ? '' : 'asleep'} ${soul === x.id ? 'mine' : ''}`}
              onClick={() => {
                audio.playSfx('click');
                setAt(x.id);
              }}
            >
              <Face data={data} id={x.id} />
              <b>{soulName(x, lang)}</b>
              {on ? <Hearts n={bondLevel(meta, x.id)} /> : <em>💠 {x.price}</em>}
              {on && newTalk(meta, x.id) && <u className="dot" />}
            </button>
          );
        })}
      </div>
      <div className="card">
        <header>
          <div className={`pic ${awake ? '' : 'asleep'}`}>
            <Face data={data} id={s.id} />
          </div>
          <div>
            <h1>{soulName(s, lang)}</h1>
            <small>{tr(s.title, lang)}</small>
            <q>{tr(s.quote, lang)}</q>
          </div>
        </header>
        {awake && <Bond {...{ data, meta, lang, onTalk }} soul={at} />}
        <div className="txt">
          <p>
            <strong>⚔ {power.name}.</strong> {power.text}
          </p>
          <p>
            <strong>🧭 {L('Ngoài trận.', 'Outside duels.')}</strong> {tr(s.gift, lang)}
          </p>
          {s.cost && (
            <p className="cost">
              <strong>{L('Cái giá.', 'The price.')}</strong> {tr(s.cost, lang)}
            </p>
          )}
        </div>
        <div className="do">
          {awake ? (
            <Btn themed={themed} main dj="soul-pick" onClick={() => onPick(at)}>
              {L(`Lên đường cùng ${soulName(s, lang)}`, `Set out with ${soulName(s, lang)}`)}
            </Btn>
          ) : (
            <>
              <Btn themed={themed} main dj="soul-wake" disabled={meta.shards < s.price} onClick={() => onWake(at)}>
                {L('Đánh thức', 'Awaken')} (💠 {s.price})
              </Btn>
              {boss && <span>{L(`hoặc hạ trùm này ở ${tr(boss.name, lang)}`, `or beat them as the boss of ${tr(boss.name, lang)}`)}</span>}
            </>
          )}
        </div>
      </div>
    </div>
  );
};

// ---------------------------------------------------------------- the tree of memory

const perkText = (p: PerkDef, rank: number, lang: Lang) => tr(p.text, lang).replace('{n}', String(p.n?.(Math.max(1, rank)) ?? ''));

const TreeTab: React.FC<{ meta: JourneyMeta; lang: Lang; themed: boolean; onMeta: (m: JourneyMeta) => void }> = ({ meta, lang, themed, onMeta }) => {
  const L = say(lang);
  const [at, setAt] = useState(() => PERKS.find((p) => perkState(meta, p).can)?.id ?? 'vigor');
  const [sure, setSure] = useState(false);
  const [lit, setLit] = useState('');
  const p = PERKS.find((x) => x.id === at)!;
  const st = perkState(meta, p);
  const spent = Object.keys(meta.perks).length > 0;
  return (
    <div className="jl-tree">
      <div className="rows">
        {BRANCHES.map((b) => (
          <div key={b.id} className="branch" style={{ '--b': b.hue } as React.CSSProperties}>
            <span className="root">
              <Ico e={b.icon} />
              {tr(b.name, lang)}
            </span>
            {PERKS.filter((x) => x.branch === b.id)
              .sort((x, y) => x.row - y.row)
              .map((x) => {
                const s = perkState(meta, x);
                return (
                  <button
                    key={x.id}
                    data-journey={`perk-${x.id}`}
                    className={`${s.rank ? 'got' : ''} ${s.open ? '' : 'shut'} ${s.can ? 'can' : ''} ${at === x.id ? 'on' : ''} ${lit === `${x.id}${s.rank}` ? 'lit' : ''}`}
                    onClick={() => {
                      audio.playSfx('click');
                      setAt(x.id);
                      setSure(false);
                    }}
                  >
                    <Ico e={x.icon} />
                    <b>{tr(x.name, lang)}</b>
                    <span className="pips">
                      {x.cost.map((_, k) => (
                        <u key={k} className={k < s.rank ? 'on' : ''} />
                      ))}
                    </span>
                  </button>
                );
              })}
          </div>
        ))}
      </div>
      <aside>
        <Ico e={p.icon} className="big" />
        <h2>{tr(p.name, lang)}</h2>
        <small>
          {L('Bậc', 'Rank')} {st.rank}/{p.cost.length}
        </small>
        {st.rank > 0 && (
          <p>
            <strong>{L('Đang có.', 'Now.')}</strong> {perkText(p, st.rank, lang)}
          </p>
        )}
        {!st.max && (
          <p className="next">
            <strong>{st.rank ? L('Bậc sau.', 'Next.') : ''}</strong> {perkText(p, st.rank + 1, lang)}
          </p>
        )}
        {!st.open && <p className="lock">🔒 {L('Cần', 'Needs')} {tr(PERKS.find((x) => x.id === p.needs)!.name, lang)}</p>}
        <div className="do">
          {!st.max && (
            <Btn
              themed={themed}
              main
              dj="perk-buy"
              disabled={!st.can}
              onClick={() => {
                audio.playSfx('rank_up');
                setLit(`${p.id}${st.rank + 1}`);
                onMeta(buyPerk(meta, p.id));
              }}
            >
              {L('Nhớ lại', 'Remember')} (💠 {st.price})
            </Btn>
          )}
          {spent && (
            <button
              className="reset"
              data-journey="perk-reset"
              onClick={() => {
                if (!sure) return setSure(true);
                audio.playSfx('click');
                setSure(false);
                onMeta(resetPerks(meta));
              }}
            >
              {sure ? L('Chắc chứ? Nhận lại toàn bộ mảnh', 'Sure? You get every shard back') : L('Quên hết, làm lại cây', 'Forget all, rebuild the tree')}
            </button>
          )}
        </div>
      </aside>
    </div>
  );
};

// ---------------------------------------------------------------- the book

type Shelf = 'hand' | 'tales' | 'diary' | 'scenes' | 'relics' | 'feats' | 'lands' | 'music';
const BookTab: React.FC<{ data: JourneyData; meta: JourneyMeta; lang: Lang; onScene: (s: Scene) => void }> = ({ data, meta, lang, onScene }) => {
  const L = say(lang);
  const [shelf, setShelf] = useState<Shelf>(() => hubLink.shelf ?? (meta.tales?.length ? 'tales' : 'hand'));
  useEffect(() => { hubLink.shelf = undefined; }, []);
  const pages = useMemo(() => PAGES.map((p) => ({ ...p, found: pageFound(meta, p.region) })), [meta]);
  const [open, setOpen] = useState<number | null>(() => pages.find((p) => p.found)?.no ?? null);
  const page = pages.find((p) => p.no === open && p.found);
  const shelves: { id: Shelf; name: string; n: string }[] = [
    { id: 'tales', name: L('Chuyện của bạn', 'Your tales'), n: String(meta.tales?.length ?? 0) },
    { id: 'diary', name: L('Nhật ký', 'Diary'), n: `${pages.filter((p) => p.found).length}/${PAGES.length}` },
    { id: 'scenes', name: L('Cảnh truyện', 'Scenes'), n: `${SCENES.filter((s) => meta.story.includes(s.id)).length}/${SCENES.length}` },
    { id: 'lands', name: L('Vùng đất', 'Lands'), n: `${meta.regions.length}/${REGIONS.length}` },
    { id: 'music', name: L('Hộp nhạc', 'Music box'), n: `${THEMES.filter((t) => tuneOpen(meta, t.id)).length}/${THEMES.length}` },
    { id: 'relics', name: L('Cổ vật', 'Relics'), n: `${meta.relics.length}/${RELICS.length}` },
    { id: 'feats', name: L('Thành tích', 'Feats'), n: `${meta.feats.length}/${FEATS.length}` },
    { id: 'hand', name: L('Sổ tay', 'Handbook'), n: String(HANDBOOK.length) },
  ];
  return (
    <div className="jl-book" data-shelf={shelf}>
      <div className="shelves">
        {shelves.map((s) => (
          <button
            key={s.id}
            className={shelf === s.id ? 'on' : ''}
            data-journey={`shelf-${s.id}`}
            onClick={() => {
              audio.playSfx('click');
              setShelf(s.id);
            }}
          >
            {s.name} <small>{s.n}</small>
          </button>
        ))}
      </div>
      <div className="leaf">
        {shelf === 'tales' && <TaleShelf {...{ meta, data, lang }} />}
        {shelf === 'diary' && (
          <div className="diary">
            <div className="nos">
              {pages.map((p) => {
                const r = REGIONS.find((x) => x.id === p.region)!;
                return (
                  <button
                    key={p.no}
                    disabled={!p.found}
                    className={`${p.found ? 'found' : ''} ${open === p.no ? 'on' : ''}`}
                    data-journey={`page-${p.no}`}
                    onClick={() => {
                      audio.playSfx('card_flip');
                      setOpen(p.no);
                    }}
                  >
                    <b>{p.no}</b>
                    <Ico e={p.found || meta.regions.includes(p.region) ? r.icon : '?'} />
                  </button>
                );
              })}
            </div>
            <div className="paper" key={open ?? 0}>
              {page ? (
                <>
                  <small>
                    {L('Trang', 'Page')} {page.no} · {L('tìm thấy ở', 'found in')} {tr(REGIONS.find((r) => r.id === page.region)!.name, lang)}
                  </small>
                  <p>{tr(page.text, lang)}</p>
                </>
              ) : (
                <p className="none">{L('Mỗi vùng đất giấu một trang nhật ký. Hạ trùm của vùng để nhặt nó lên.', 'Every land hides one page of a diary. Beat its boss to pick it up.')}</p>
              )}
            </div>
          </div>
        )}
        {shelf === 'scenes' && (
          <div className="tiles">
            {SCENES.map((s) => {
              const seen = meta.story.includes(s.id);
              return (
                <button key={s.id} disabled={!seen} className={seen ? '' : 'shut'} style={hueVars(s.hue)} data-journey={`scene-${s.id}`} onClick={() => onScene(s)}>
                  {seen && <Art id={s.art} />}
                  <b>{seen ? tr(s.title, lang) : '???'}</b>
                </button>
              );
            })}
          </div>
        )}
        {shelf === 'lands' && (
          <div className="tiles">
            {REGIONS.map((r) => {
              const seen = meta.regions.includes(r.id);
              const wins = r.bosses.reduce((n, b) => n + (meta.bosses[b] ?? 0), 0);
              return (
                <div key={r.id} className={seen ? '' : 'shut'} style={hueVars(r.hue)} title={seen ? instText(data, { id: r.law, tier: 0 }, 'enemy', lang).text : ''}>
                  {seen && <Art id={r.art} />}
                  <b>
                    {r.icon} {seen ? tr(r.name, lang) : '???'}
                  </b>
                  {seen && meta.wonders?.includes(r.id) && <small>🗿 {tr(WONDERS[r.id].name, lang)}</small>}
                  {seen && <small>{wins ? `${r.bosses.map((b) => nameOf(data, b, lang)).join(', ')}: ×${wins}` : L('Trùm chưa bị hạ', 'Boss not beaten yet')}</small>}
                </div>
              );
            })}
          </div>
        )}
        {shelf === 'hand' && <Handbook lang={lang} />}
        {shelf === 'music' && <MusicBox meta={meta} lang={lang} />}
        {shelf === 'relics' && (
          <div className="items">
            {RELICS.map((r) => {
              const seen = meta.relics.includes(r.id);
              return (
                <div key={r.id} data-rarity={r.rarity} className={seen ? '' : 'shut'}>
                  <Ico e={seen ? r.icon : '?'} />
                  <span>
                    <b>{seen ? tr(r.name, lang) : L('Chưa thấy', 'Not seen yet')}</b>
                    {seen ? tr(r.text, lang) : ''}
                  </span>
                </div>
              );
            })}
          </div>
        )}
        {shelf === 'feats' && (
          <div className="items">
            {FEATS.map((f) => {
              const got = meta.feats.includes(f.id);
              return (
                <div key={f.id} className={got ? 'got' : 'todo'}>
                  <Ico e={f.icon} />
                  <span>
                    <b>
                      {tr(f.name, lang)} {got ? '✓' : ''}
                    </b>
                    {tr(f.text, lang)}
                  </span>
                  <em>💠 {f.shards}</em>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};

// ---------------------------------------------------------------- the page of the day

/** A page with the rules the player likes, or the page of a friend's code. */
const WriteTab: React.FC<{
  data: JourneyData;
  meta: JourneyMeta;
  lang: Lang;
  themed: boolean;
  chapter: string;
  level: number;
  soul: string;
  onMeta: (m: JourneyMeta) => void;
  onStart: (r: StartRequest) => void;
  onChange: () => void;
}> = ({ data, meta, lang, themed, chapter, level, soul, onMeta, onStart, onChange }) => {
  const L = say(lang);
  const [mine, setMine] = useState(() => cleanTwists(meta.twists));
  const [text, setText] = useState('');
  const page = useMemo(() => readCode(text), [text]);
  const wrong = !page && text.replace(/[^0-9a-z]/gi, '').length >= 16;
  // the arena and the old road have no rules to write
  const fits = !chapterDef(chapter).classic && !chapterDef(chapter).arena && chapterOpen(meta, chapter);
  const now = page ? page.rules : { chapter: fits ? chapter : 'kingdom', level: fits ? level : 0, soul, twists: mine };
  const ch = chapterDef(now.chapter);
  const s = soulDef(now.soul);
  const pts = twistPoints(now.twists);
  const flip = (id: string) => {
    if (page) return;
    audio.playSfx('click');
    setMine(cleanTwists(mine.includes(id) ? mine.filter((x) => x !== id) : [...mine, id]));
  };
  const start = () => {
    if (page) return onStart({ rules: { ...page.rules, perks: {}, guest: true }, seed: page.seed, scenes: [] });
    onMeta({ ...meta, twists: mine });
    const bond = bondLevel(meta, soul);
    onStart({ rules: { ...now, perks: { ...meta.perks }, ...(bond ? { bond } : {}) }, scenes: openingScenes(meta, now.chapter) });
  };
  return (
    <div className="jl-write">
      <div className="list" data-guest={page ? 1 : undefined}>
        {TWISTS.map((t) => {
          const x = twistText(data, t.id, lang);
          return (
            <button key={t.id} className={now.twists.includes(t.id) ? 'on' : ''} aria-pressed={now.twists.includes(t.id)} data-journey={`twist-${t.id.replace(':', '-')}`} disabled={!!page && !now.twists.includes(t.id)} onClick={() => flip(t.id)}>
              <Ico e={t.icon} />
              <span>
                <b>{x.name}</b>
                {t.mutation ? L('Mọi kẻ địch: ', 'Every enemy: ') : ''}
                {x.text}
              </span>
              <em className={t.pts > 0 ? 'up' : t.pts < 0 ? 'down' : ''}>{t.pts ? `💠 ${t.pts > 0 ? '+' : '−'}${Math.abs(t.pts)}%` : '💠 ='}</em>
            </button>
          );
        })}
      </div>
      <aside>
        <button className="what" data-journey="write-change" disabled={!!page} onClick={onChange}>
          <Face data={data} id={s.id} />
          <span>
            <small>{page ? L('Trang của bạn bè', "A friend's page") : L('Trang của bạn', 'Your page')}</small>
            <b>
              {ch.icon} {tr(ch.name, lang)}
            </b>
            {soulName(s, lang)}
            {now.level > 0 && ` · 🌑 ${now.level}`}
          </span>
          {!page && <Icon name="swap" size={15} />}
        </button>
        <p>
          <b>{L(`${now.twists.length} luật viết thêm`, `${now.twists.length} written rules`)}</b>
          {L('Mảnh ký ức: ', 'Memory shards: ')}
          <strong className={pts > 0 ? 'up' : pts < 0 ? 'down' : ''}>{100 + pts}%</strong>
        </p>
        <p className="note">
          {page
            ? L('Cùng gói bài, bản đồ và đối thủ như bạn của bạn. Cây ký ức không có tác dụng, thắng không mở chương mới.', "The same packs, map and enemies your friend had. The memory tree does not count, and winning opens nothing.")
            : pts < 0
              ? L('Dễ hơn bình thường: thắng không mở chương, Bóng Tối hay thành tích.', 'Easier than usual: winning opens no chapter, darkness or feat.')
              : L('Thắng trang này vẫn tính như thắng chương.', 'Winning this page counts as winning the chapter.')}
        </p>
        <label className={wrong ? 'bad' : page ? 'good' : ''}>
          <span>{wrong ? L('Mã này không đúng', 'This code is not right') : L('Có mã của bạn bè?', "Got a friend's code?")}</span>
          <input value={text} placeholder="XXXX-XXXX-XXXX-XXXX" maxLength={30} spellCheck={false} autoCapitalize="characters" autoComplete="off" data-journey="code-input" onChange={(e) => setText(e.target.value)} />
          {text && (
            <button aria-label={L('Bỏ mã', 'Clear the code')} data-journey="code-clear" onClick={() => setText('')}>
              ×
            </button>
          )}
        </label>
        <Btn themed={themed} main big dj="write-start" onClick={start}>
          <Icon name="pen" size={20} /> {L('Bước vào trang', 'Enter the page')}
        </Btn>
      </aside>
    </div>
  );
};

const DailyTab: React.FC<{ data: JourneyData; meta: JourneyMeta; lang: Lang; themed: boolean; onMeta: (m: JourneyMeta) => void; onStart: (r: StartRequest) => void }> = ({ data, meta, lang, themed, onMeta, onStart }) => {
  const L = say(lang);
  const [day, setDay] = useState(dayKey);
  // a lobby left open over midnight
  useEffect(() => {
    const h = window.setInterval(() => setDay(dayKey()), 30000);
    return () => window.clearInterval(h);
  }, []);
  const d = useMemo(() => dailyOf(day), [day]);
  const ch = chapterDef(d.rules.chapter);
  const s = soulDef(d.rules.soul);
  const power = instText(data, { id: s.power, tier: 0 }, 'player', lang);
  const best = meta.daily?.[day];
  const past = Object.entries(meta.daily ?? {})
    .filter(([k]) => k !== day)
    .sort((a, b) => (a[0] < b[0] ? 1 : -1))
    .slice(0, 3);
  const show = (k: string) => k.split('-').reverse().slice(0, 2).join('/');
  return (
    <div className="jl-daily" style={hueVars(ch.hue)}>
      <div className="page">
        <Art id={ch.art} />
        <div className="in">
          <small>
            {L('Trang ngày', 'Page of')} {show(day)}
            {d.rules.level > 0 && ` · 🌑 ${L('Bóng Tối', 'Darkness')} ${d.rules.level}`}
          </small>
          <h1>
            {ch.icon} {tr(ch.name, lang)}
          </h1>
          <p>{L('Hôm nay ai mở sách cũng gặp đúng trang này. Cây ký ức không có tác dụng.', 'Whoever opens the book today finds this very page. The memory tree does not count.')}</p>
          <ul>
            {d.rules.mutations!.map((id) => {
              const x = instText(data, { id, tier: 0 }, 'enemy', lang);
              return (
                <li key={id}>
                  <b>{x.name}.</b> {x.text}
                </li>
              );
            })}
          </ul>
          <div className="soul">
            <Face data={data} id={s.id} />
            <span>
              <b>{soulName(s, lang)}.</b> {power.text} {tr(s.gift, lang)} {s.cost ? tr(s.cost, lang) : ''}
            </span>
          </div>
          <div className="go">
            <Btn themed={themed} main big dj="daily-start" onClick={() => onStart({ rules: d.rules, seed: d.seed, scenes: openingScenes(meta, d.rules.chapter, true) })}>
              <Icon name="hourglass" size={20} /> {best ? L('Đi lại lần nữa', 'Try again') : L('Đi trang hôm nay', "Play today's page")}
            </Btn>
            {best ? (
              <span className="best">
                <small>{L('Điểm cao nhất', 'Best score')}</small>
                <strong>{best}</strong>
              </span>
            ) : (
              past.length > 0 && <small>{past.map(([k, v]) => `${show(k)}: ${v}`).join(' · ')}</small>
            )}
          </div>
        </div>
      </div>
      <aside>
        <h2>
          📌 {L('Lời nhắn bên lề', 'Notes in the margin')} <small>{L(`đã xong ${notesOf(meta).done}`, `${notesOf(meta).done} answered`)}</small>
        </h2>
        {notesOf(meta).open.map((o) => {
          const note = noteDef(o.id);
          return (
            note && (
              <div key={o.id} className="note">
                <p>{tr(note.text, lang)}</p>
                <footer>
                  <span className="bar">
                    <u style={{ width: `${(100 * o.n) / note.goal}%` }} />
                  </span>
                  <span>
                    {o.n}/{note.goal}
                  </span>
                  <b>💠 {note.shards}</b>
                  {canCross(meta, day) && (
                    <button
                      data-journey={`cross-${o.id.split(':')[0]}`}
                      title={L('Gạch đi, đổi lời nhắn khác (mỗi ngày 1 lần)', 'Cross it out for another one (once a day)')}
                      onClick={() => {
                        audio.playSfx('card_flip');
                        onMeta(crossNote(meta, o.id, day));
                      }}
                    >
                      {L('Gạch đi', 'Cross out')}
                    </button>
                  )}
                </footer>
              </div>
            )
          );
        })}
      </aside>
    </div>
  );
};
