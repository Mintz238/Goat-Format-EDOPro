import React, { useMemo, useState } from 'react';
import { TIERS, type JourneyRecords, type JourneyRunSummary, type NodeKind } from '../../journey/types';
import { emptyRecords, loadRun, currentFloor } from '../../journey/run';
import { lastFloor } from '../../journey/map';
import { CHAPTERS, chapterDef, chapterFloors, MAX_DARKNESS, REGIONS } from '../../journey/world';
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
import { Bar, Cols, daysSince, Empty, Facts, fmt, formatMs, L, LOSS, MiniBars, MODE_COLOR, pct, Panel, Portrait, Ring, Row, Spotlight, Stat, StatGrid, WIN } from './ui';

const FLOORS_DEFAULT = 24;

const NODE_NAME: Record<NodeKind, { vi: string; en: string }> = {
  fight: { vi: 'Trận thường', en: 'Duels' },
  elite: { vi: 'Tinh anh', en: 'Elites' },
  boss: { vi: 'Trùm', en: 'Bosses' },
  rest: { vi: 'Lửa trại', en: 'Rests' },
  shop: { vi: 'Cửa hàng', en: 'Shops' },
  event: { vi: 'Sự kiện', en: 'Events' },
  fusion_shop: { vi: 'Shop Fusion', en: 'Fusion shops' },
  treasure: { vi: 'Rương cổ vật', en: 'Relic chests' },
  game: { vi: 'Trò Chơi Bóng Tối', en: 'Shadow Games' },
  wonder: { vi: 'Kỳ quan', en: 'Wonders' },
};

export const JourneyTab: React.FC<TabProps> = ({ profile, campaign, idx, journeyData: data, lang, onInspect }) => {
  const rec: JourneyRecords = profile.journey?.records ?? emptyRecords();
  const run = loadRun(profile.journey?.run);
  const live = run && !run.endedAt ? run : null;
  const meta = profile.journey?.meta ?? emptyMeta();
  // the endless tower goes past the last floor of the other chapters
  const floors = Math.max(data ? data.economy.map.floors.length : FLOORS_DEFAULT, rec.bestFloor);
  const liveFloors = live ? (live.rules ? chapterFloors(chapterDef(live.rules.chapter)) : lastFloor(live.map)) : null;
  const history = rec.history ?? [];
  const totals = rec.totals;
  const [showAll, setShowAll] = useState(false);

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
  const bossIds = [...new Set([...(data?.enemies.pools.boss ?? ['kaiba', 'yugi', 'pegasus', 'marik']), ...Object.keys(meta.bosses).sort((a, b) => meta.bosses[b] - meta.bosses[a])])].slice(0, 12);
  const eliteIds = data?.enemies.pools.elite ?? [];

  // ---- sigils, mods, cards
  const sigils = useMemo(
    () =>
      Object.entries(rec.sigils ?? {})
        .map(([id, v]) => ({ id, ...v, harm: data?.envDefs.get(id)?.kind === 'harm' }))
        .sort((a, b) => b.runs - a.runs || b.wins - a.wins)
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
  const curses = useMemo(
    () =>
      Object.entries(rec.mods ?? {})
        .map(([id, n]) => ({ id, n, def: data?.mods.get(id) }))
        .filter((m) => m.def && m.def.kind === 'debuff')
        .reduce((s, m) => s + m.n, 0),
    [rec.mods, data]
  );
  const starter = useMemo(() => new Set(data ? [...data.starter.main, ...data.starter.extra] : []), [data]);
  const companions = useMemo(
    () =>
      Object.entries(rec.cards ?? {})
        .map(([id, v]) => ({ id: Number(id), ...v }))
        .filter((c) => !starter.has(c.id) && idx.byId.has(c.id))
        .sort((a, b) => b.runs - a.runs || b.wins - a.wins)
        .slice(0, 12),
    [rec.cards, starter, idx]
  );

  const deaths = Array.from({ length: floors }, (_, i) => rec.deaths?.[String(i + 1)] ?? 0);
  const worstFloor = deaths.some((d) => d > 0) ? deaths.indexOf(Math.max(...deaths)) : -1;
  const avgFloor = totals && rec.runs > 0 ? totals.floors / rec.runs : 0;
  const ends = rec.ends ?? { duel: 0, gaveup: 0, abandoned: 0 };

  const facts: { icon: string; text: React.ReactNode }[] = [];
  if (totals) {
    facts.push({
      icon: '📈',
      text: L(lang, `Bạn đã leo tổng cộng ${fmt(totals.floors)} tầng — trung bình ${avgFloor.toFixed(1)} tầng mỗi hành trình.`, `You have climbed ${fmt(totals.floors)} floors in total — ${avgFloor.toFixed(1)} per journey.`),
    });
    if (totals.damageDealt > 0)
      facts.push({
        icon: '💥',
        text: L(lang, `${fmt(totals.damageDealt)} sát thương đã gây ra trên đường đi — bằng ${fmt(totals.damageDealt / 8000)} lần hạ gục 8000 LP.`, `${fmt(totals.damageDealt)} damage dealt on the road — ${fmt(totals.damageDealt / 8000)} full 8000 LP knockouts.`),
      });
    if (totals.mods > 0)
      facts.push({
        icon: '✦',
        text: L(lang, `Đã khắc ${fmt(totals.mods)} modify lên bài${curses > 0 ? `, và phải mang theo ${curses} lời nguyền` : ''}.`, `${fmt(totals.mods)} modifiers carved into cards${curses > 0 ? `, and ${curses} curses carried along` : ''}.`),
      });
    if (totals.playMs > 0)
      facts.push({ icon: '⏳', text: L(lang, `Tổng thời gian trên đường: ${formatMs(totals.playMs, lang)}.`, `Total time on the road: ${formatMs(totals.playMs, lang)}.`) });
    if (worstFloor >= 0)
      facts.push({
        icon: '⚰',
        text: L(lang, `Tầng ${worstFloor + 1} là nơi nguy hiểm nhất với bạn (${deaths[worstFloor]} lần gục ngã).`, `Floor ${worstFloor + 1} is your most dangerous place (${deaths[worstFloor]} falls).`),
      });
    if (nemesis)
      facts.push({ icon: '☠', text: L(lang, `${name(nemesis.id)} đã chặn đường bạn ${nemesis.lostTo} lần.`, `${name(nemesis.id)} has ended ${nemesis.lostTo} of your journeys.`) });
  }

  if (rec.runs === 0 && !live) {
    return (
      <Panel gold accent={MODE_COLOR.journey}>
        <Empty>
          🧭 {L(lang, 'Bạn chưa đi Hành Trình nào. Hãy bắt đầu một Hành Trình — mọi tầng đã leo, kẻ thù đã hạ và lá bài đã cường hóa sẽ được ghi lại ở đây.', 'No journeys yet. Start one — every floor climbed, foe beaten and card enhanced will be recorded here.')}
        </Empty>
      </Panel>
    );
  }

  const shown = showAll ? history : history.slice(0, 8);

  return (
    <>
      {live && (
        <Panel accent={MODE_COLOR.journey} title={`🔥 ${L(lang, 'HÀNH TRÌNH ĐANG DIỄN RA', 'JOURNEY IN PROGRESS')}`} right={<span style={{ fontSize: 10, color: 'var(--text-muted)' }}>{formatShortDate(live.startedAt, lang)}</span>}>
          <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
            <div style={{ flex: '2 1 240px', minWidth: 0, display: 'flex', flexDirection: 'column', gap: 5 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11 }}>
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
                <span key={i} className="pill" style={{ fontSize: 9.5, borderColor: TIER_COLOR[TIERS[e.tier]], color: TIER_COLOR[TIERS[e.tier]] }}>
                  {data.envDefs.get(e.id)?.kind === 'harm' ? '☠ ' : ''}
                  {envName(e.id)}
                </span>
              ))}
            </div>
          )}
        </Panel>
      )}

      {/* hero */}
      <Panel gold accent={MODE_COLOR.journey} style={{ background: 'linear-gradient(120deg, rgba(20, 110, 90, 0.35), rgba(20, 15, 11, 0.95) 55%)' }}>
        <div style={{ display: 'flex', gap: 12, alignItems: 'center', flexWrap: 'wrap' }}>
          <Ring w={rec.wins} l={rec.losses} size={84} label={L(lang, 'chinh phục', 'cleared')} />
          <div style={{ flex: 1, minWidth: 230, display: 'flex', flexDirection: 'column', gap: 6 }}>
            <div style={{ fontSize: 16, fontWeight: 900, color: '#8ff0cf', fontFamily: 'var(--font-display)' }}><span className="emoji">🧭 </span>{L(lang, 'Hành Trình', 'Journey')}</div>
            <div style={{ fontSize: 10.5, color: '#cfe6dc' }}>
              {rec.wins > 0
                ? L(lang, `Đã chinh phục ${rec.wins} trên ${rec.runs} hành trình.`, `Conquered ${rec.wins} of ${rec.runs} journeys.`)
                : L(lang, `${rec.runs} hành trình, chưa lần nào chạm đỉnh — đỉnh núi vẫn đang chờ.`, `${rec.runs} journeys, the summit is still waiting.`)}
            </div>
            {/* summit bar: best floor and average floor on the floor scale */}
            <div style={{ position: 'relative', height: 16 }}>
              <div style={{ position: 'absolute', left: 0, right: 0, top: 6, height: 5, borderRadius: 3, background: '#132520' }} />
              <div style={{ position: 'absolute', left: 0, top: 6, height: 5, borderRadius: 3, width: `${pct(rec.bestFloor, floors)}%`, background: `linear-gradient(90deg, #1f7a62, ${MODE_COLOR.journey})` }} />
              {avgFloor > 0 && (
                <div title={L(lang, 'Tầng trung bình', 'Average floor')} style={{ position: 'absolute', top: 2, left: `calc(${pct(avgFloor, floors)}% - 1px)`, width: 2, height: 13, background: '#ffe07d' }} />
              )}
              {Array.from({ length: Math.floor(floors / 6) }, (_, i) => (i + 1) * 6).map((f) => (
                <div key={f} style={{ position: 'absolute', top: 4, left: `calc(${pct(f, floors)}% - 0.5px)`, width: 1, height: 9, background: '#3a5a50' }} />
              ))}
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 9, color: 'var(--text-muted)', marginTop: -4 }}>
              <span>{L(lang, 'Tầng 1', 'Floor 1')}</span>
              <span style={{ color: '#ffe07d' }}>{avgFloor > 0 ? `▮ ${L(lang, 'TB', 'avg')} ${avgFloor.toFixed(1)}` : ''}</span>
              <span>🏁 {floors}</span>
            </div>
          </div>
          <div className="up-tiles" style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(84px, 1fr))', gap: 5 }}>
            <Stat label={L(lang, 'Số lần đi', 'Journeys')} value={rec.runs} />
            <Stat label={L(lang, 'Chinh phục', 'Cleared')} value={`🏆 ${rec.wins}`} color="#ffe07d" />
            <Stat label={L(lang, 'Tầng cao nhất', 'Best floor')} value={`${rec.bestFloor}/${floors}`} color={MODE_COLOR.journey} />
            <Stat label={L(lang, 'Chuỗi chinh phục', 'Clear streak')} value={rec.streak ?? 0} sub={`${L(lang, 'kỷ lục', 'best')} ${rec.bestStreak ?? 0}`} color="#ffb570" />
            <Stat label={L(lang, 'Thắng nhanh nhất', 'Fastest clear')} value={rec.fastestWinTurns ? `${rec.fastestWinTurns} ${L(lang, 'lượt', 'turns')}` : '—'} color="#7ef2a6" />
            <Stat label={L(lang, 'Trận thắng/lần', 'Most wins/run')} value={rec.mostFightsWon} color="#9ee0ff" />
          </div>
        </div>
      </Panel>

      <Panel
        title={`📖 ${L(lang, 'CUỐN SÁCH', 'THE BOOK')}`}
        right={
          <span style={{ fontSize: 11, color: '#d9c4ff', fontWeight: 800 }}>
            ✦ {fmt(meta.shards)} <small style={{ fontWeight: 400, color: 'var(--text-muted)' }}>{L(lang, `mảnh ký ức, đã nhặt ${fmt(meta.earned)}`, `memory shards, ${fmt(meta.earned)} found`)}</small>
          </span>
        }
      >
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(150px, 1fr))', gap: 5 }}>
          {CHAPTERS.map((c) => {
            const wins = meta.wins[c.id] ?? 0;
            const top = c.arena ? (meta.arena ? L(lang, `Kỷ lục hạ ${meta.arena} trùm`, `Best: ${meta.arena} bosses`) : '') : c.id === 'tower' ? (meta.tower ? L(lang, `Kỷ lục tầng ${meta.tower}`, `Best floor ${meta.tower}`) : '') : (meta.best[c.id] ?? 0) > 0 ? L(lang, `Bóng Tối ${meta.best[c.id]}/${MAX_DARKNESS}`, `Darkness ${meta.best[c.id]}/${MAX_DARKNESS}`) : '';
            return (
              <div key={c.id} style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '5px 8px', borderRadius: 6, background: 'rgba(13,10,8,0.86)', borderLeft: `3px solid ${wins || top ? c.hue[0] : '#3a2e1f'}`, opacity: wins || top ? 1 : 0.6, minWidth: 0 }}>
                <span style={{ fontSize: 20 }}>{c.icon}</span>
                <div style={{ minWidth: 0, fontSize: 11, lineHeight: 1.25 }}>
                  <div style={{ fontWeight: 800, color: '#f3e7cf' }}>{c.name[lang]}</div>
                  <div style={{ fontSize: 10, color: 'var(--text-muted)' }}>{[wins ? L(lang, `Thắng ${wins} lần`, `Won ${wins}×`) : '', top].filter(Boolean).join(' · ') || L(lang, 'Chưa vượt qua', 'Not finished yet')}</div>
                </div>
              </div>
            );
          })}
        </div>
        <StatGrid min={104}>
          <Stat icon="👻" label={L(lang, 'Linh hồn', 'Souls')} value={`${SOULS.filter((x) => soulAwake(meta, x.id)).length}/${SOULS.length}`} color="#d9c4ff" />
          <Stat icon="🗺" label={L(lang, 'Vùng đất đã qua', 'Lands seen')} value={`${meta.regions.length}/${REGIONS.length}`} color={MODE_COLOR.journey} />
          <Stat icon="🗿" label={L(lang, 'Kỳ quan đã ghé', 'Wonders seen')} value={`${meta.wonders?.length ?? 0}/${REGIONS.length}`} color="#e8d28a" />
          <Stat icon="♟" label={L(lang, 'Cờ thế đã giải', 'Endgames solved')} value={`${puzzlesWon(meta)}/${PUZZLES.length}`} color="#a8e0b4" />
          <Stat icon="🎒" label={L(lang, 'Cổ vật đã gặp', 'Relics found')} value={`${meta.relics.length}/${RELICS.length}`} color="#ffb23e" />
          <Stat icon="✍" label={L(lang, 'Trang nhật ký', 'Diary pages')} value={`${PAGES.filter((p) => pageFound(meta, p.region)).length}/${PAGES.length}`} color="#f3e7c6" />
          <Stat icon="🏅" label={L(lang, 'Thành tích', 'Feats')} value={`${meta.feats.length}/${FEATS.length}`} color="#ffe07d" />
        </StatGrid>
      </Panel>

      {!totals ? (
        <Panel title={`📜 ${L(lang, 'NHẬT KÝ HÀNH TRÌNH', 'JOURNEY LOG')}`}>
          <Empty>
            {L(
              lang,
              'Các hành trình trước bản cập nhật này chỉ lưu số lần đi, số lần thắng và kỷ lục. Từ hành trình tiếp theo, hồ sơ sẽ ghi lại từng hành trình: nơi bạn gục ngã, kẻ chặn đường, ấn ký, modify, lá bài đồng hành và nhiều hơn nữa.',
              'Journeys before this update only kept counts and records. From your next journey on, every run is logged: where you fell, who stopped you, sigils, modifiers, companion cards and more.'
            )}
          </Empty>
        </Panel>
      ) : (
        <>
        <Cols min={300}>
          <Panel title={`⚰ ${L(lang, 'NƠI BẠN GỤC NGÃ', 'WHERE YOU FELL')}`}>
            {deaths.some((d) => d > 0) ? (
              <MiniBars
                values={deaths}
                labels={deaths.map((_, i) => ((i + 1) % 4 === 0 || i === 0 ? String(i + 1) : null))}
                titles={deaths.map((v, i) => `${L(lang, 'Tầng', 'Floor')} ${i + 1}: ${v}`)}
                color="#b0524f"
                highlight={worstFloor}
                height={52}
              />
            ) : (
              <Empty>{rec.losses > 0 ? L(lang, 'Chi tiết theo tầng được ghi từ bản cập nhật này.', 'Per-floor details are recorded from this update on.') : L(lang, 'Chưa gục ngã lần nào!', 'Never fallen!')}</Empty>
            )}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 5 }}>
              <Stat label={L(lang, 'Thua trận', 'Lost a duel')} value={ends.duel} color="#ff9e9e" />
              <Stat label={L(lang, 'Bỏ cuộc', 'Gave up')} value={ends.gaveup} color="#cdbfa6" />
              <Stat label={L(lang, 'Bỏ dở giữa trận', 'Abandoned')} value={ends.abandoned} color="#a8a8a8" />
            </div>
          </Panel>

          <Panel title={`👹 ${L(lang, 'KẺ THÙ TRÊN ĐƯỜNG', 'FOES ON THE ROAD')}`}>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6 }}>
              <Spotlight
                caption={L(lang, 'KẺ CHẶN ĐƯỜNG', 'ROADBLOCK')}
                color="#ff8e8e"
                id={art(nemesis?.id)}
                name={name(nemesis?.id)}
                line={nemesis && L(lang, `chặn ${nemesis.lostTo} lần · bị hạ ${nemesis.beaten}`, `ended ${nemesis.lostTo} · beaten ${nemesis.beaten}`)}
                empty={L(lang, 'Chưa ai chặn được bạn', 'No one has stopped you')}
              />
              <Spotlight
                caption={L(lang, 'BẠI TƯỚNG QUEN', 'TOP VICTIM')}
                color="#7ef2a6"
                id={art(victim?.id)}
                name={name(victim?.id)}
                line={victim && L(lang, `bị hạ ${victim.beaten} lần`, `beaten ${victim.beaten}×`)}
                empty="—"
              />
            </div>
            <div style={{ fontSize: 10, color: 'var(--text-muted)' }}><span className="emoji">👑 </span>{L(lang, 'Các Trùm (hạ / bị chặn)', 'Bosses (beaten / ended you)')}</div>
            <div style={{ display: 'grid', gridTemplateColumns: `repeat(${bossIds.length > 4 ? 6 : 4}, 1fr)`, gap: 5 }}>
              {bossIds.map((id) => {
                const e = rec.enemies?.[id];
                return (
                  <div key={id} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 2, minWidth: 0 }}>
                    <Portrait id={id} size={40} dim={!e} border={e && e.beaten > 0 ? '#ffd447' : '#3a2e1f'} title={name(id)} />
                    <span style={{ fontSize: 9.5, fontFamily: 'var(--font-mono)', color: e ? '#e5d8c0' : '#6d6150' }}>
                      {e ? `${e.beaten} / ${e.lostTo}` : '?'}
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
        </Cols>

        <Cols min={300}>
          <Panel title={`🔮 ${L(lang, 'ẤN KÝ ĐỒNG HÀNH', 'SIGILS CARRIED')}`}>
            {sigils.length === 0 ? (
              <Empty>{L(lang, 'Chưa có dữ liệu ấn ký.', 'No sigil data yet.')}</Empty>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                {sigils.map((s) => (
                  <div key={s.id} style={{ display: 'flex', alignItems: 'center', gap: 7, fontSize: 10.5, minWidth: 0 }}>
                    <span style={{ flex: 1, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', color: s.harm ? '#ff9a9a' : '#e9dcff', fontWeight: 700 }}>
                      {s.harm ? '☠ ' : '🔮 '}
                      {envName(s.id)}
                    </span>
                    <span style={{ fontFamily: 'var(--font-mono)', color: 'var(--text-muted)', fontSize: 9.5, flexShrink: 0 }}>
                      ×{s.runs} · {L(lang, 'TB tầng', 'avg fl.')} {(s.floors / s.runs).toFixed(1)}
                    </span>
                    <span style={{ width: 40, textAlign: 'right', fontFamily: 'var(--font-mono)', color: s.wins > 0 ? '#ffe07d' : '#6d6150', flexShrink: 0 }}>
                      🏆{s.wins}
                    </span>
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
                  <div key={m.id} style={{ display: 'flex', alignItems: 'center', gap: 7, fontSize: 10.5 }}>
                    <span style={{ width: 130, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', color: '#bfe6c8', fontWeight: 700, flexShrink: 0 }}>
                      {lang === 'vi' ? m.def!.name_vi : m.def!.name_en}
                    </span>
                    <Bar value={pct(m.n, mods[0].n)} color="#4fbf8f" h={6} />
                    <span style={{ width: 30, textAlign: 'right', fontFamily: 'var(--font-mono)', color: '#e5d8c0', flexShrink: 0 }}>{m.n}</span>
                  </div>
                ))}
              </div>
            )}
          </Panel>
        </Cols>

        <Panel title={`🃏 ${L(lang, 'LÁ BÀI ĐỒNG HÀNH', 'TRAVEL COMPANIONS')}`} right={<span style={{ fontSize: 9.5, color: 'var(--text-muted)' }}>{L(lang, 'lá ngoài bộ khởi đầu, theo số hành trình', 'non-starter cards, by journeys')}</span>}>
          {companions.length === 0 ? (
            <Empty>{L(lang, 'Chưa có dữ liệu.', 'No data yet.')}</Empty>
          ) : (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, 56px)', gap: 8, justifyContent: 'space-between' }}>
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
                      style={{ width: '100%', aspectRatio: '59 / 86', objectFit: 'cover', borderRadius: 4, border: `1px solid ${c.wins > 0 ? '#ffd447' : '#4a3a24'}` }}
                    />
                    <span style={{ fontSize: 9, fontFamily: 'var(--font-mono)', color: '#e5d8c0' }}>
                      ×{c.runs}
                      {c.wins > 0 ? ` 🏆${c.wins}` : ''}
                    </span>
                  </div>
                );
              })}
            </div>
          )}
        </Panel>

          <Panel title={`📊 ${L(lang, 'TỔNG KẾT ĐƯỜNG DÀI', 'ROAD TOTALS')}`}>
            <StatGrid min={128}>
              <Stat icon="📈" label={L(lang, 'Tầng đã leo', 'Floors climbed')} value={fmt(totals.floors)} color={MODE_COLOR.journey} />
              <Stat icon="⚔" label={L(lang, 'Trận đã đấu', 'Duels fought')} value={fmt(totals.duels)} />
              <Stat icon="🗡" label={L(lang, 'Thường/Tinh anh/Trùm', 'Duel/Elite/Boss')} value={`${totals.fights}/${totals.elites}/${totals.bosses}`} color="#e5c28a" />
              <Stat icon="🔄" label={L(lang, 'Tổng lượt', 'Turns')} value={fmt(totals.turns)} color="#9ee0ff" />
              <Stat icon="💥" label={L(lang, 'Sát thương gây', 'Damage dealt')} value={fmt(totals.damageDealt)} color="#ffe07d" />
              <Stat icon="💔" label={L(lang, 'Sát thương nhận', 'Damage taken')} value={fmt(totals.damageTaken)} color="#ff9d8a" />
              <Stat icon="☄" label={L(lang, 'Đòn mạnh nhất', 'Biggest hit')} value={fmt(totals.maxHit)} color="#ff9d7a" />
              <Stat icon="💰" label={L(lang, 'Vàng kiếm được', 'Gold earned')} value={fmt(totals.gold)} color="#ffe07d" />
              <Stat icon="🃏" label={L(lang, 'Lá đã thêm', 'Cards added')} value={fmt(totals.cards)} />
              <Stat icon="✦" label={L(lang, 'Modify đã thêm', 'Mods added')} value={fmt(totals.mods)} color="#bfe6c8" />
              <Stat icon="📚" label={L(lang, 'Bộ bài lớn nhất', 'Biggest deck')} value={rec.biggestDeck ?? 0} />
              <Stat icon="🌟" label={L(lang, 'Nhiều modify nhất', 'Most mods')} value={rec.mostMods ?? 0} color="#d58cff" />
              <Stat icon="❤" label={L(lang, 'LP khi chinh phục', 'Best clear LP')} value={fmt(rec.bestWinLp)} color="#8ef5aa" />
              <Stat icon="⏳" label={L(lang, 'Thời gian', 'Time')} value={formatMs(totals.playMs, lang)} color="#e5d8c0" />
            </StatGrid>
            <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap' }}>
              {(Object.keys(NODE_NAME) as NodeKind[]).map((k) => (
                <span key={k} className="pill" style={{ fontSize: 10, borderColor: '#3f5a50', color: '#cfe6dc' }}>
                  {NODE_ICON[k]} {L(lang, NODE_NAME[k].vi, NODE_NAME[k].en)}: <b>{totals.nodes[k] ?? 0}</b>
                </span>
              ))}
            </div>
          </Panel>

        {facts.length > 0 && (
          <Panel title={`📖 ${L(lang, 'NHẬT KÝ LỮ KHÁCH', "TRAVELER'S NOTES")}`}>
            <Facts items={facts} />
          </Panel>
        )}

        <Panel
          title={`📜 ${L(lang, 'CÁC HÀNH TRÌNH ĐÃ QUA', 'PAST JOURNEYS')}`}
          right={
            history.length > 8 ? (
              <button className="btn-stone" style={{ fontSize: 10, padding: '3px 8px' }} onClick={() => setShowAll((v) => !v)}>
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
      <div style={{ fontSize: 9.5, color: '#9c8d74', textAlign: 'center' }}>
        {L(lang, `Lữ khách được ${daysSince(profile.createdAt)} ngày tuổi.`, `Traveler for ${daysSince(profile.createdAt)} days.`)}
      </div>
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
    ? L(lang, 'CHINH PHỤC', 'CLEARED')
    : h.end === 'gaveup'
    ? L(lang, 'BỎ CUỘC', 'GAVE UP')
    : h.end === 'abandoned'
    ? L(lang, 'BỎ DỞ', 'ABANDONED')
    : L(lang, 'GỤC NGÃ', 'FELL');
  const ms = Math.max(0, Date.parse(h.endedAt) - Date.parse(h.startedAt)) || 0;
  return (
    <div
      style={{
        display: 'flex',
        gap: 9,
        alignItems: 'center',
        padding: '6px 8px',
        borderRadius: 6,
        background: h.won ? 'linear-gradient(100deg, rgba(120, 90, 20, 0.35), rgba(13,10,8,0.9) 45%)' : 'rgba(13,10,8,0.86)',
        border: `1px solid ${h.won ? '#8a6a1c' : '#352918'}`,
        borderLeft: `3px solid ${color}`,
        flexWrap: 'wrap',
        minWidth: 0,
      }}
    >
      <div style={{ width: 54, textAlign: 'center', flexShrink: 0 }}>
        <div style={{ fontSize: 8.5, color: 'var(--text-muted)' }}>#{no}</div>
        <div style={{ fontSize: 18, lineHeight: 1.1 }}>{h.won ? '🏆' : h.end === 'duel' ? '☠' : '🏳'}</div>
        <div style={{ fontSize: 8.5, fontWeight: 900, color }}>{endWord}</div>
      </div>
      {h.foe && <Portrait id={art(h.foe)!} size={38} border={color} title={name(h.foe)} />}
      <div style={{ flex: 1, minWidth: 200, display: 'flex', flexDirection: 'column', gap: 3 }}>
        <div style={{ display: 'flex', gap: 6, alignItems: 'baseline', minWidth: 0 }}>
          <span style={{ fontSize: 12, fontWeight: 900, color: '#f3e7cf', flexShrink: 0 }}>
            {h.chapter ? `${chapterDef(h.chapter).icon} ${chapterDef(h.chapter).name[lang]} · ` : ''}
            {L(lang, 'Tầng', 'Floor')} {h.floor}/{h.floors}
          </span>
          <span style={{ fontSize: 10, color: 'var(--text-muted)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
            {h.foe ? (h.won ? L(lang, `hạ ${name(h.foe)}`, `beat ${name(h.foe)}`) : h.end === 'duel' ? L(lang, `bởi ${name(h.foe)}`, `by ${name(h.foe)}`) : '') : ''}
          </span>
          <span style={{ marginLeft: 'auto', fontSize: 9, color: '#9c8d74', flexShrink: 0 }}>
            {formatShortDate(h.endedAt, lang)}
            {ms > 0 ? ` · ${formatMs(ms, lang)}` : ''}
          </span>
        </div>
        {/* one notch per floor */}
        <div style={{ display: 'flex', gap: 1 }}>
          {Array.from({ length: h.floors }, (_, f) => (
            <div key={f} style={{ flex: 1, height: 4, borderRadius: 1, background: f < h.floor ? (h.won ? '#ffd447' : MODE_COLOR.journey) : '#2a2117' }} />
          ))}
        </div>
        <div style={{ display: 'flex', gap: 8, fontSize: 9.5, color: '#cdbfa6', flexWrap: 'wrap' }}>
          <span>⚔ {h.fights + h.elites + h.bosses}</span>
          <span>🃏 {h.deckSize} ({h.modded}✦)</span>
          <span>💰 {fmt(h.gold)}</span>
          <span>💥 {fmt(h.damageDealt)}</span>
          {h.maxHit > 0 && <span>☄ {fmt(h.maxHit)}</span>}
          <span>❤ {fmt(h.lp)}/{fmt(h.maxLp)}</span>
          {h.soul && <span>👻 {soulName(soulDef(h.soul), lang)}</span>}
          {!!h.level && <span>🌑 {h.level}</span>}
          {!!h.relics?.length && <span>🎒 {h.relics.length}</span>}
          {!!h.shards && <span style={{ color: '#d9c4ff' }}>✦ {h.shards}</span>}
        </div>
        {h.env.length > 0 && (
          <div style={{ display: 'flex', gap: 3, flexWrap: 'wrap' }}>
            {h.env.map((e, i) => (
              <span
                key={i}
                style={{
                  fontSize: 8.5,
                  padding: '0 5px',
                  borderRadius: 3,
                  border: `1px solid ${TIER_COLOR[TIERS[e.tier]] ?? '#888'}`,
                  color: TIER_COLOR[TIERS[e.tier]] ?? '#ccc',
                  background: 'rgba(0,0,0,0.35)',
                  whiteSpace: 'nowrap',
                }}
              >
                {data?.envDefs.get(e.id)?.kind === 'harm' ? '☠ ' : ''}
                {envName(e.id)}
              </span>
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
