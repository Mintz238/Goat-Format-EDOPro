import { plural } from '../../utils/num';
import { Ico } from '../../ui/icons';
import React, { useMemo, useState } from 'react';
import { Chip, lookAs } from '../../ui/TierMark';
import { TIERS, type JourneyRecords, type JourneyRunSummary, type NodeKind } from '../../journey/types';
import { emptyRecords, loadRun, currentFloor } from '../../journey/run';
import { lastFloor } from '../../journey/map';
import { chapterDef, chapterFloors, MAX_DARKNESS, REGIONS } from '../../journey/world';
import { journeyProgress, type ChapterProgress } from '../../journey/progress';
import { soulDef, soulName, SOULS } from '../../journey/heroes';
import { RELICS } from '../../journey/relics';
import { emptyMeta, FEATS, soulAwake } from '../../journey/meta';
import { PAGES, pageFound } from '../../journey/story';
import { PUZZLES, puzzlesWon } from '../../journey/puzzles';
import { formatShortDate } from '../../utils/playerStats';
import { moddedEntry, NODE_ICON, RunCardTile, TIER_COLOR } from '../JourneyView';
import { missingPic } from '../../utils/missingPic';
import type { RunCard } from '../../journey/types';
import { charName, TabProps } from './common';
import { Bar, Cols, DoneRing, Empty, fmt, formatMs, L, LOSS, MODE_COLOR, pct, Panel, Portrait, Row, Spotlight, Stat, StatGrid, WIN } from './ui';

/** places on the map; the duels are counted with the records */
const PLACES: [NodeKind, string, string][] = [
  ['rest', 'Lửa trại', 'Rests'],
  ['shop', 'Cửa hàng', 'Shops'],
  ['event', 'Sự kiện', 'Events'],
  ['fusion_shop', 'Tiệm Dung Hợp', 'Fusion shops'],
  ['treasure', 'Rương cổ vật', 'Relic chests'],
  ['game', 'Trò Chơi Bóng Tối', 'Shadow Games'],
  ['wonder', 'Kỳ quan', 'Wonders'],
];

/** What a chapter has brought so far, in a few words, and how full its bar is. */
function chapterLine(c: ChapterProgress, arena: number, lang: 'vi' | 'en'): { text: string; full: number; seen: boolean } {
  const { ch, wins, dark, floor, floors } = c;
  if (ch.arena) return { text: arena ? L(lang, `Kỷ lục hạ ${arena} trùm`, `Best: ${plural(arena, 'boss')}`) : c.open ? L(lang, 'Chưa vào', 'Not entered yet') : L(lang, 'Chưa mở', 'Not open yet'), full: arena ? 100 : 0, seen: arena > 0 };
  if (ch.endless) return { text: floor ? L(lang, `Kỷ lục tầng ${floor}`, `Best floor ${floor}`) : c.open ? L(lang, 'Chưa vào', 'Not entered yet') : L(lang, 'Chưa mở', 'Not open yet'), full: floor ? 100 : 0, seen: floor > 0 };
  if (wins > 0) {
    const times = L(lang, `Về đích ${wins} lần`, `Finished ${wins}×`);
    return ch.levels > 0 ? { text: `${times} · ${L(lang, 'Bóng Tối', 'Darkness')} ${Math.max(0, dark)}/${MAX_DARKNESS}`, full: 100, seen: true } : { text: times, full: 100, seen: true };
  }
  if (floor > 0) return { text: L(lang, `Xa nhất: tầng ${floor}/${floors}`, `Furthest: floor ${floor}/${floors}`), full: pct(floor, floors ?? floor), seen: true };
  return { text: c.open ? L(lang, 'Chưa đi', 'Not started') : L(lang, 'Chưa mở', 'Not open yet'), full: 0, seen: false };
}

export const JourneyTab: React.FC<TabProps> = ({ profile, campaign, idx, journeyData: data, lang, onInspect }) => {
  const rec: JourneyRecords = profile.journey?.records ?? emptyRecords();
  const run = loadRun(profile.journey?.run);
  const live = run && !run.endedAt ? run : null;
  const meta = profile.journey?.meta ?? emptyMeta();
  const liveFloors = live ? (live.rules ? chapterFloors(chapterDef(live.rules.chapter)) : lastFloor(live.map)) : null;
  const history = rec.history ?? [];
  const totals = rec.totals;
  const [showAll, setShowAll] = useState(false);
  const way = useMemo(() => journeyProgress(meta, rec), [meta, rec]);

  const chById = useMemo(() => new Map(campaign.characters.map((c) => [c.id, c])), [campaign.characters]);
  // enemies that only exist in the journey (cores, the Shadow, the Keeper) have no campaign entry
  const specials = useMemo(() => new Map((data?.enemies.enemies ?? []).filter((e) => e.special || !chById.has(e.id)).map((e) => [e.id, e])), [data, chById]);
  const name = (id?: string) => {
    if (!id) return '';
    const sp = specials.get(id);
    if (sp) return lang === 'vi' ? sp.name_vi : sp.name_en;
    return charName(chById.get(id), id, lang);
  };
  /** picture id: special enemies reuse a character's */
  const art = (id?: string) => (id ? specials.get(id)?.art ?? id : id);
  const envName = (id: string) => {
    const d = data?.envDefs.get(id);
    return d ? (lang === 'vi' ? d.name_vi : d.name_en) : id;
  };

  // ---- enemies
  const enemyList = useMemo(
    () => Object.entries(rec.enemies ?? {}).map(([id, v]) => ({ id, ...v })),
    [rec.enemies]
  );
  const nemesis = [...enemyList].filter((e) => e.lostTo > 0).sort((a, b) => b.lostTo - a.lostTo || a.beaten - b.beaten)[0];
  const victim = [...enemyList].filter((e) => e.beaten > 0).sort((a, b) => b.beaten - a.beaten)[0];
  /** bosses beaten: the lands count them; of the old road the enemy's own count */
  const bossWins = (id: string) => meta.bosses[id] ?? rec.enemies?.[id]?.beaten ?? 0;
  const bossIds = [...new Set([...(data?.enemies.pools.boss ?? ['kaiba', 'yugi', 'pegasus', 'marik']), ...Object.keys(meta.bosses)])].sort((a, b) => bossWins(b) - bossWins(a)).slice(0, 12);
  const eliteIds = data?.enemies.pools.elite ?? [];

  // ---- sigils, mods, cards
  const sigils = useMemo(
    () =>
      Object.entries(rec.sigils ?? {})
        .map(([id, v]) => ({ id, ...v, harm: data?.envDefs.get(id)?.kind === 'harm' }))
        .sort((a, b) => b.runs - a.runs || b.floors - a.floors)
        .slice(0, 8),
    [rec.sigils, data]
  );
  const mods = useMemo(() => {
    const list = Object.entries(rec.mods ?? {})
      .map(([id, n]) => ({ id, n, def: data?.mods.get(id) }))
      .filter((m) => m.def && m.def.kind === 'buff')
      .sort((a, b) => b.n - a.n);
    return list.slice(0, 8);
  }, [rec.mods, data]);
  const starter = useMemo(() => new Set(data ? [...data.starter.main, ...data.starter.extra] : []), [data]);
  const companions = useMemo(
    () =>
      Object.entries(rec.cards ?? {})
        .map(([id, v]) => ({ id: Number(id), ...v }))
        .filter((c) => !starter.has(c.id) && idx.byId.has(c.id))
        .sort((a, b) => b.runs - a.runs)
        .slice(0, 18),
    [rec.cards, starter, idx]
  );

  const daily = Math.max(0, ...Object.values(meta.daily ?? {}));

  if (rec.runs === 0 && !live) {
    return (
      <Panel gold accent={MODE_COLOR.journey}>
        <Empty>
          🧭 {L(lang, 'Bạn chưa đi Hành Trình nào. Hãy bắt đầu một Hành Trình — mọi tầng đã leo, kẻ thù đã hạ và lá bài đã cường hóa sẽ được ghi lại ở đây.', 'No journeys yet. Start one — every floor climbed, foe beaten and card enhanced will be recorded here.')}
        </Empty>
      </Panel>
    );
  }

  const shown = showAll ? history : history.slice(0, 6);

  return (
    <>
      {live && (
        <Panel accent={MODE_COLOR.journey} title={`🔥 ${L(lang, 'HÀNH TRÌNH ĐANG DIỄN RA', 'JOURNEY IN PROGRESS')}`} right={<span style={{ fontSize: 12, color: 'var(--text-muted)' }}>{formatShortDate(live.startedAt, lang)}</span>}>
          <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
            <div style={{ flex: '2 1 240px', minWidth: 0, display: 'flex', flexDirection: 'column', gap: 5 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13 }}>
                <span style={{ color: MODE_COLOR.journey, fontWeight: 800 }}>
                  {live.rules ? `${chapterDef(live.rules.chapter).name[lang]}, ${soulName(soulDef(live.rules.soul), lang)}: ` : ''}
                  {L(lang, 'Tầng', 'Floor')} {currentFloor(live)}/{liveFloors ?? '∞'}
                </span>
                <span style={{ fontFamily: 'var(--font-mono)', color: '#ffb3b3' }}>
                  ❤ {fmt(live.lp)}/{fmt(live.maxLp)}
                </span>
              </div>
              <Bar value={pct(currentFloor(live), liveFloors ?? lastFloor(live.map))} color={MODE_COLOR.journey} h={7} />
              <Bar value={pct(live.lp, live.maxLp)} color="linear-gradient(90deg,#b23a3a,#ff7a7a)" h={4} />
            </div>
            <div style={{ flex: '1 1 340px', display: 'grid', gridTemplateColumns: 'repeat(4, minmax(76px, 1fr))', gap: 5 }}>
              <Stat label={L(lang, 'Vàng', 'Gold')} value={`💰 ${fmt(live.gold)}`} color="#ffe07d" />
              <Stat label={L(lang, 'Bộ bài', 'Deck')} value={live.deck.length} sub={`${live.deck.filter((c) => c.mods.length > 0).length} ${L(lang, 'lá có modify', 'modded')}`} />
              <Stat label={L(lang, 'Đã thắng', 'Won')} value={live.stats.fightsWon + live.stats.elitesWon + live.stats.bossesWon} color={WIN} />
              <Stat label={L(lang, 'Ấn ký', 'Sigils')} value={live.env.length} color="#d58cff" />
            </div>
          </div>
          {data && live.env.length > 0 && (
            <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>
              {live.env.map((e, i) => (
                <Chip key={i} look={lookAs(TIERS[e.tier] ?? 'C', data.envDefs.get(e.id)?.kind === 'harm')}>
                  {envName(e.id)}
                </Chip>
              ))}
            </div>
          )}
        </Panel>
      )}

      {/* how far: chapters, darkness, records. No win rate: a journey is there to be lost many times */}
      <Panel gold accent={MODE_COLOR.journey} style={{ background: 'linear-gradient(120deg, rgba(20, 110, 90, 0.35), rgba(20, 15, 11, 0.95) 55%)' }}>
        <div style={{ display: 'flex', gap: 12, alignItems: 'center' }}>
          <DoneRing v={way.done} max={way.total} size={84} label={L(lang, 'chương', 'chapters')} color={MODE_COLOR.journey} />
          <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 4 }}>
            <div className="up-title" style={{ fontSize: 16, fontWeight: 900, color: '#8ff0cf', fontFamily: 'var(--font-display)' }}><Ico e="🧭" />{' '}{L(lang, 'Hành Trình', 'Journey')}</div>
            <div style={{ fontSize: 13.5, color: 'var(--pf-soft, #cfe6dc)' }}>
              {way.done === way.total
                ? L(lang, 'Bạn đã đi hết cuốn sách. Bóng Tối vẫn còn sâu hơn.', 'You have read the whole book. The Darkness goes deeper.')
                : way.next
                ? L(lang, `Chương tiếp theo: ${way.next.name.vi}.`, `Next chapter: ${way.next.name.en}.`)
                : ''}
            </div>
            <div style={{ fontSize: 13, color: '#d9c4ff', fontWeight: 800 }}>
              💠 {fmt(meta.shards)} <small style={{ fontWeight: 400, color: 'var(--text-muted)' }}>{L(lang, `mảnh ký ức đang có, đã nhặt ${fmt(meta.earned)}`, `memory shards now, ${fmt(meta.earned)} found`)}</small>
            </div>
          </div>
        </div>
        <StatGrid cols={3}>
          <Stat icon="🏁" label={L(lang, 'Số lần về đích', 'Journeys finished')} value={rec.wins} sub={(rec.bestStreak ?? 0) > 1 ? L(lang, `dài nhất ${rec.bestStreak} lần liền`, `${rec.bestStreak} in a row at best`) : undefined} color="#ffe07d" />
          <Stat icon="🌑" label={L(lang, 'Bóng Tối cao nhất', 'Highest Darkness')} value={way.dark >= 0 ? `${way.dark}/${MAX_DARKNESS}` : '—'} color="#c9a6ff" />
          <Stat icon="👑" label={L(lang, 'Trùm đã hạ', 'Bosses beaten')} value={way.bosses} color="#ffb570" />
          <Stat icon="♾" label={L(lang, 'Tháp Vô Tận', 'Endless Tower')} value={meta.tower ? L(lang, `Tầng ${meta.tower}`, `Floor ${meta.tower}`) : '—'} color={MODE_COLOR.journey} />
          <Stat icon="🏟" label={L(lang, 'Võ Đài Ký Ức', 'Memory Arena')} value={meta.arena ? L(lang, `${meta.arena} trùm`, `${plural(meta.arena, 'boss')}`) : '—'} color="#ff9d7a" />
          <Stat icon="⏳" label={L(lang, 'Thời gian trên đường', 'Time on the road')} value={totals?.playMs ? formatMs(totals.playMs, lang) : '—'} sub={L(lang, `${rec.runs} lần lên đường`, `${rec.runs} journeys`)} color="var(--pf-soft, #e5d8c0)" />
        </StatGrid>
      </Panel>

      <Panel title={`📖 ${L(lang, 'CUỐN SÁCH', 'THE BOOK')}`}>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 5 }}>
          {way.chapters.map((c) => {
            const line = chapterLine(c, meta.arena ?? 0, lang);
            const color = c.wins > 0 || (line.seen && c.floors === null) ? '#ffd447' : MODE_COLOR.journey;
            return (
              <div key={c.ch.id} style={{ display: 'flex', alignItems: 'center', gap: 9, padding: '5px 9px', borderRadius: 6, background: 'var(--pf-box, rgba(13,10,8,0.86))', borderLeft: `3px solid ${line.seen ? c.ch.hue[0] : 'var(--pf-line, #3a2e1f)'}`, opacity: line.seen || c.open ? 1 : 0.55, minWidth: 0 }}>
                <span style={{ width: 25, fontSize: 21, textAlign: 'center', flexShrink: 0 }}><Ico e={c.open || line.seen ? c.ch.icon : '🔒'} /></span>
                <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 3, lineHeight: 1.2 }}>
                  <div style={{ fontSize: 13.5, fontWeight: 800, color: 'var(--pf-ink, #f3e7cf)' }}>{c.ch.name[lang]}</div>
                  <div style={{ fontSize: 12, color: line.seen ? 'var(--pf-soft, #dcd0b8)' : 'var(--text-muted)' }}>{line.text}</div>
                  <Bar value={line.full} color={color} h={4} />
                </div>
              </div>
            );
          })}
        </div>
        <StatGrid cols={4}>
          <Stat icon="👻" label={L(lang, 'Linh hồn', 'Souls')} value={`${SOULS.filter((x) => soulAwake(meta, x.id)).length}/${SOULS.length}`} color="#d9c4ff" />
          <Stat icon="🗺" label={L(lang, 'Vùng đất', 'Lands')} value={`${meta.regions.length}/${REGIONS.length}`} color={MODE_COLOR.journey} />
          <Stat icon="🗿" label={L(lang, 'Kỳ quan', 'Wonders')} value={`${meta.wonders?.length ?? 0}/${REGIONS.length}`} color="#e8d28a" />
          <Stat icon="🎒" label={L(lang, 'Cổ vật', 'Relics')} value={`${meta.relics.length}/${RELICS.length}`} color="#ffb23e" />
          <Stat icon="✍" label={L(lang, 'Trang nhật ký', 'Diary pages')} value={`${PAGES.filter((p) => pageFound(meta, p.region)).length}/${PAGES.length}`} color="#f3e7c6" />
          <Stat icon="♟" label={L(lang, 'Cờ thế', 'Endgames')} value={`${puzzlesWon(meta)}/${PUZZLES.length}`} color="#a8e0b4" />
          <Stat icon="🏅" label={L(lang, 'Kỳ tích', 'Feats')} value={`${meta.feats.length}/${FEATS.length}`} color="#ffe07d" />
          <Stat icon="💀" label={L(lang, 'Kẻ Nuốt Trang', 'Page Eater')} value={L(lang, `hạ ${meta.raidWins ?? 0} lần`, `beaten ${meta.raidWins ?? 0}×`)} color="#ff9d8a" />
        </StatGrid>
      </Panel>

      {!totals ? (
        <Panel title={`📜 ${L(lang, 'NHẬT KÝ HÀNH TRÌNH', 'JOURNEY LOG')}`}>
          <Empty>
            {L(
              lang,
              'Các hành trình cũ chỉ lưu số lần đi và kỷ lục. Từ hành trình tiếp theo, hồ sơ sẽ ghi lại từng hành trình: kẻ chặn đường, ấn ký, modify, lá bài đồng hành và nhiều hơn nữa.',
              'Older journeys only kept counts and records. From your next journey on, every run is logged: who stopped you, sigils, modifiers, companion cards and more.'
            )}
          </Empty>
        </Panel>
      ) : (
        <>
        <Cols min={255}>
          <Panel title={`👹 ${L(lang, 'KẺ THÙ TRÊN ĐƯỜNG', 'FOES ON THE ROAD')}`}>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 6 }}>
              <Spotlight
                caption={L(lang, 'CHẶN ĐƯỜNG', 'ROADBLOCK')}
                color="#ff8e8e"
                id={art(nemesis?.id)}
                name={name(nemesis?.id)}
                line={nemesis && L(lang, `chặn ${nemesis.lostTo} lần`, `stopped you ${nemesis.lostTo}×`)}
                empty={L(lang, 'Chưa ai chặn được bạn', 'No one has stopped you')}
              />
              <Spotlight
                caption={L(lang, 'BẠI TƯỚNG', 'TOP VICTIM')}
                color="#7ef2a6"
                id={art(victim?.id)}
                name={name(victim?.id)}
                line={victim && L(lang, `bị hạ ${victim.beaten} lần`, `beaten ${victim.beaten}×`)}
                empty="—"
              />
            </div>
            <div style={{ fontSize: 12, color: 'var(--text-muted)' }}><Ico e="👑" />{' '}{L(lang, 'Trùm đã hạ', 'Bosses beaten')}</div>
            <div style={{ display: 'grid', gridTemplateColumns: `repeat(${bossIds.length > 4 ? 6 : 4}, minmax(0, 1fr))`, gap: 5 }}>
              {bossIds.map((id) => {
                const n = bossWins(id);
                return (
                  <div key={id} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 2, minWidth: 0 }}>
                    <Portrait id={id} size={34} dim={!n} border={n > 0 ? '#ffd447' : 'var(--pf-line, #3a2e1f)'} title={name(id)} />
                    <span style={{ fontSize: 12, fontFamily: 'var(--font-mono)', color: n ? 'var(--pf-soft, #e5d8c0)' : 'var(--pf-dim, #6d6150)' }}>
                      {n ? `×${n}` : '?'}
                    </span>
                  </div>
                );
              })}
            </div>
            {eliteIds.length > 0 && (
              <Row
                k={`💀 ${L(lang, 'Tinh anh từng hạ', 'Elites beaten')}`}
                v={`${eliteIds.filter((id) => (rec.enemies?.[id]?.beaten ?? 0) > 0).length}/${eliteIds.length}`}
                color="#d58cff"
              />
            )}
          </Panel>

          <Panel title={`🃏 ${L(lang, 'LÁ BÀI ĐỒNG HÀNH', 'TRAVEL COMPANIONS')}`} right={<span style={{ fontSize: 12, color: 'var(--text-muted)' }}>{L(lang, 'số lần cùng đi', 'journeys')}</span>}>
            {companions.length === 0 ? (
              <Empty>{L(lang, 'Chưa có dữ liệu.', 'No data yet.')}</Empty>
            ) : (
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(6, minmax(0, 1fr))', gap: 6 }}>
                {companions.map((c) => {
                  const card = idx.byId.get(c.id)!;
                  return (
                    <div
                      key={c.id}
                      onClick={() => onInspect(card)}
                      title={lang === 'vi' ? card.name_vi : card.name_en}
                      style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 2, cursor: 'pointer', minWidth: 0 }}
                    >
                      <img
                        src={`goat://pics/${c.id}.jpg`}
                        alt=""
                        draggable={false}
                        onError={missingPic}
                        style={{ width: '100%', aspectRatio: '59 / 86', objectFit: 'cover', borderRadius: 4, border: '1px solid #4a3a24' }}
                      />
                      <span style={{ fontSize: 11.5, fontFamily: 'var(--font-mono)', color: 'var(--pf-soft, #e5d8c0)' }}>
                        ×{c.runs}
                      </span>
                    </div>
                  );
                })}
              </div>
            )}
          </Panel>
        </Cols>

        <Cols min={255}>
          <Panel title={`🔮 ${L(lang, 'ẤN KÝ ĐỒNG HÀNH', 'SIGILS CARRIED')}`}>
            {sigils.length === 0 ? (
              <Empty>{L(lang, 'Chưa có dữ liệu ấn ký.', 'No sigil data yet.')}</Empty>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                {sigils.map((s) => (
                  <div key={s.id} style={{ display: 'flex', alignItems: 'center', gap: 7, fontSize: 12.5 }}>
                    <span style={{ width: 118, flexShrink: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', color: s.harm ? '#ff9a9a' : '#e9dcff', fontWeight: 700 }}>
                      {s.harm ? '☠ ' : '🔮 '}
                      {envName(s.id)}
                    </span>
                    <Bar value={pct(s.runs, sigils[0].runs)} color={s.harm ? '#c25a5a' : '#8f7ae0'} h={6} />
                    <span style={{ width: 24, textAlign: 'right', fontFamily: 'var(--font-mono)', color: 'var(--pf-soft, #e5d8c0)', flexShrink: 0 }}>{s.runs}</span>
                  </div>
                ))}
              </div>
            )}
          </Panel>

          <Panel title={`✦ ${L(lang, 'MODIFY ƯA THÍCH', 'FAVOURITE MODIFIERS')}`}>
            {mods.length === 0 ? (
              <Empty>{L(lang, 'Chưa có dữ liệu modify.', 'No modifier data yet.')}</Empty>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                {mods.map((m) => (
                  <div key={m.id} style={{ display: 'flex', alignItems: 'center', gap: 7, fontSize: 12.5 }}>
                    <span style={{ width: 122, flexShrink: 0, display: 'flex', minWidth: 0 }}>
                      <Chip look={m.def!.levels[m.def!.levels.length - 1].tier}>
                        {lang === 'vi' ? m.def!.name_vi : m.def!.name_en}
                      </Chip>
                    </span>
                    <Bar value={pct(m.n, mods[0].n)} color="#4fbf8f" h={6} />
                    <span style={{ width: 24, textAlign: 'right', fontFamily: 'var(--font-mono)', color: 'var(--pf-soft, #e5d8c0)', flexShrink: 0 }}>{m.n}</span>
                  </div>
                ))}
              </div>
            )}
          </Panel>
        </Cols>

        <Panel title={`🏅 ${L(lang, 'KỶ LỤC TRONG MỘT HÀNH TRÌNH', 'BEST OF ONE JOURNEY')}`}>
          <StatGrid cols={4}>
            <Stat icon="⚔" label={L(lang, 'Trận thắng', 'Duels won')} value={rec.mostFightsWon} color="#9ee0ff" />
            <Stat icon="⚡" label={L(lang, 'Về đích nhanh nhất', 'Fastest finish')} value={rec.fastestWinTurns ? `${rec.fastestWinTurns} ${L(lang, 'lượt', rec.fastestWinTurns === 1 ? 'turn' : 'turns')}` : '—'} color="#7ef2a6" />
            <Stat icon="💥" label={L(lang, 'Sát thương gây', 'Damage dealt')} value={fmt(rec.mostDamage ?? 0)} color="#ffe07d" />
            <Stat icon="☄" label={L(lang, 'Đòn mạnh nhất', 'Biggest hit')} value={fmt(totals.maxHit)} color="#ff9d7a" />
            <Stat icon="📚" label={L(lang, 'Bộ bài lớn nhất', 'Biggest deck')} value={rec.biggestDeck ?? 0} />
            <Stat icon="✦" label={L(lang, 'Nhiều modify nhất', 'Most modifiers')} value={rec.mostMods ?? 0} color="#d58cff" />
            <Stat icon="❤" label={L(lang, 'LP lúc về đích', 'LP at the finish')} value={rec.bestWinLp ? fmt(rec.bestWinLp) : '—'} color="#8ef5aa" />
            <Stat icon="📅" label={L(lang, 'Điểm hằng ngày', 'Daily score')} value={daily ? fmt(daily) : '—'} color="#e8d28a" />
          </StatGrid>
        </Panel>

        <Panel title={`📊 ${L(lang, 'TỔNG CỘNG TRÊN ĐƯỜNG', 'ROAD TOTALS')}`}>
          <StatGrid cols={4}>
            <Stat icon="📈" label={L(lang, 'Tầng đã leo', 'Floors climbed')} value={fmt(totals.floors)} color={MODE_COLOR.journey} />
            <Stat icon="⚔" label={L(lang, 'Trận thắng', 'Duels won')} value={fmt(totals.fights + totals.elites + totals.bosses)} />
            <Stat icon="💀" label={L(lang, 'Tinh anh đã hạ', 'Elites beaten')} value={fmt(totals.elites)} color="#d58cff" />
            <Stat icon="💥" label={L(lang, 'Sát thương gây', 'Damage dealt')} value={fmt(totals.damageDealt)} color="#ffe07d" />
            <Stat icon="💰" label={L(lang, 'Vàng kiếm được', 'Gold earned')} value={fmt(totals.gold)} color="#ffe07d" />
            <Stat icon="🃏" label={L(lang, 'Lá đã thêm', 'Cards added')} value={fmt(totals.cards)} />
            <Stat icon="✦" label={L(lang, 'Modify đã khắc', 'Modifiers added')} value={fmt(totals.mods)} color="#bfe6c8" />
            <Stat icon="🔄" label={L(lang, 'Lượt đã chơi', 'Turns played')} value={fmt(totals.turns)} color="#9ee0ff" />
          </StatGrid>
          <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap' }}>
            {PLACES.map(([k, vi, en]) => (
              <span key={k} className="pill" style={{ fontSize: 12, borderColor: '#3f5a50', color: 'var(--pf-soft, #cfe6dc)' }}>
                {NODE_ICON[k]} {L(lang, vi, en)}: <b>{totals.nodes[k] ?? 0}</b>
              </span>
            ))}
          </div>
        </Panel>

        <Panel
          title={`📜 ${L(lang, 'CÁC HÀNH TRÌNH ĐÃ QUA', 'PAST JOURNEYS')}`}
          right={
            history.length > 6 ? (
              <button className="btn-stone" style={{ fontSize: 12, padding: '3px 8px' }} onClick={() => setShowAll((v) => !v)}>
                {showAll ? L(lang, 'Thu gọn', 'Less') : L(lang, `Xem cả ${history.length}`, `All ${history.length}`)}
              </button>
            ) : undefined
          }
        >
          {history.length === 0 ? (
            <Empty>
              {L(lang, 'Lịch sử chi tiết từng hành trình sẽ được ghi từ hành trình tiếp theo của bạn.', 'A detailed log of each journey starts with your next one.')}
            </Empty>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              {shown.map((h, i) => (
                <RunRow
                  key={`${h.seed}_${i}`}
                  h={h}
                  no={rec.runs - i}
                  lang={lang}
                  name={name}
                  art={art}
                  envName={envName}
                  data={data}
                  onInspect={(card) => {
                    const c = data ? moddedEntry(data, idx, card) : idx.byId.get(card.base);
                    if (c) onInspect(c);
                  }}
                />
              ))}
            </div>
          )}
        </Panel>
        </>
      )}
    </>
  );
};

const RunRow: React.FC<{
  h: JourneyRunSummary;
  no: number;
  lang: 'vi' | 'en';
  name: (id?: string) => string;
  art: (id?: string) => string | undefined;
  envName: (id: string) => string;
  data: TabProps['journeyData'];
  onInspect: (card: RunCard) => void;
}> = ({ h, no, lang, name, art, envName, data, onInspect }) => {
  const color = h.won ? '#ffd447' : LOSS;
  const endWord = h.won
    ? L(lang, 'VỀ ĐÍCH', 'FINISHED')
    : h.end === 'gaveup'
    ? L(lang, 'BỎ CUỘC', 'GAVE UP')
    : h.end === 'abandoned'
    ? L(lang, 'BỎ DỞ', 'ABANDONED')
    : L(lang, 'DỪNG BƯỚC', 'STOPPED');
  // the tower and the arena have no last floor to measure against
  const endless = !!h.chapter && !!chapterDef(h.chapter).endless;
  const ms = Math.max(0, Date.parse(h.endedAt) - Date.parse(h.startedAt)) || 0;
  return (
    <div
      style={{
        display: 'flex',
        gap: 9,
        alignItems: 'center',
        padding: '6px 8px',
        borderRadius: 6,
        background: h.won ? 'linear-gradient(100deg, rgba(120, 90, 20, 0.35), var(--pf-box, rgba(13,10,8,0.9)) 45%)' : 'var(--pf-box, rgba(13,10,8,0.86))',
        border: `1px solid ${h.won ? '#8a6a1c' : 'var(--pf-line, #352918)'}`,
        borderLeft: `3px solid ${color}`,
        flexWrap: 'wrap',
        minWidth: 0,
      }}
    >
      <div style={{ width: 54, textAlign: 'center', flexShrink: 0 }}>
        <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>#{no}</div>
        <div style={{ fontSize: 18, lineHeight: 1.1 }}>{h.won ? '🏆' : h.end === 'duel' ? '☠' : '🏳'}</div>
        <div style={{ fontSize: 11, fontWeight: 900, color }}>{endWord}</div>
      </div>
      {h.foe && <Portrait id={art(h.foe)!} size={38} border={color} title={name(h.foe)} />}
      <div style={{ flex: 1, minWidth: 200, display: 'flex', flexDirection: 'column', gap: 3 }}>
        <div style={{ display: 'flex', gap: 6, alignItems: 'baseline', minWidth: 0 }}>
          <span style={{ fontSize: 13.5, fontWeight: 900, color: 'var(--pf-ink, #f3e7cf)', flexShrink: 0 }}>
            {h.chapter ? `${chapterDef(h.chapter).icon} ${chapterDef(h.chapter).name[lang]} · ` : ''}
            {L(lang, 'Tầng', 'Floor')} {endless ? h.floor : `${h.floor}/${h.floors}`}
          </span>
          <span style={{ marginLeft: 'auto', fontSize: 11.5, color: 'var(--pf-dim, #9c8d74)', flexShrink: 0 }}>
            {formatShortDate(h.endedAt, lang)}
          </span>
        </div>
        <div style={{ fontSize: 12.5, color: 'var(--pf-soft, #dcd0b8)' }}>
          {[
            h.foe ? (h.won ? L(lang, `Hạ ${name(h.foe)} ở trận cuối`, `Beat ${name(h.foe)} in the last duel`) : h.end === 'duel' ? L(lang, `Dừng bước trước ${name(h.foe)}`, `Stopped by ${name(h.foe)}`) : '') : '',
            ms > 0 ? formatMs(ms, lang) : '',
          ].filter(Boolean).join(' · ')}
        </div>
        {/* one notch per floor */}
        <div style={{ display: endless ? 'none' : 'flex', gap: 1 }}>
          {Array.from({ length: h.floors }, (_, f) => (
            <div key={f} style={{ flex: 1, height: 4, borderRadius: 1, background: f < h.floor ? (h.won ? '#ffd447' : MODE_COLOR.journey) : 'var(--pf-well, #2a2117)' }} />
          ))}
        </div>
        <div style={{ display: 'flex', gap: 8, fontSize: 12, color: 'var(--pf-soft, #cdbfa6)', flexWrap: 'wrap' }}>
          <span>⚔ {h.fights + h.elites + h.bosses}</span>
          <span>🃏 {h.deckSize} ({h.modded} ✦)</span>
          <span>💰 {fmt(h.gold)}</span>
          <span>💥 {fmt(h.damageDealt)}</span>
          {h.maxHit > 0 && <span>☄ {fmt(h.maxHit)}</span>}
          {h.won && <span>❤ {fmt(h.lp)}/{fmt(h.maxLp)}</span>}
          {h.soul && <span>👻 {soulName(soulDef(h.soul), lang)}</span>}
          {!!h.level && <span>🌑 {h.level}</span>}
          {!!h.relics?.length && <span>🎒 {h.relics.length}</span>}
          {!!h.shards && <span style={{ color: '#d9c4ff' }}>💠 {h.shards}</span>}
        </div>
        {h.env.length > 0 && (
          <div style={{ display: 'flex', gap: 3, flexWrap: 'wrap' }}>
            {h.env.map((e, i) => (
              <Chip key={i} look={lookAs(TIERS[e.tier] ?? 'C', data?.envDefs.get(e.id)?.kind === 'harm')}>
                {envName(e.id)}
              </Chip>
            ))}
          </div>
        )}
      </div>
      {data && h.top.length > 0 && (
        <div style={{ display: 'flex', gap: 3, flexShrink: 0 }}>
          {h.top.map((c, i) => (
            <RunCardTile key={i} data={data} card={c} size={36} onClick={() => onInspect(c)} />
          ))}
        </div>
      )}
    </div>
  );
};
