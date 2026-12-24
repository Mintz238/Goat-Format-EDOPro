import { plural, dec, numLang } from '../../utils/num';
import { Ico } from '../../ui/icons';
import React, { useMemo, useState } from 'react';
import { UI_TEXT } from '../../i18n';
import { emptyRecords } from '../../journey/run';
import { emptyMeta } from '../../journey/meta';
import { journeyProgress } from '../../journey/progress';
import { PUZZLES, puzzlesWon } from '../../journey/puzzles';
import { MAX_DARKNESS } from '../../journey/world';
import { answeredCount } from '../../mail/mail';
import { WRITERS } from '../../mail/letters';
import { ODDS } from '../../odd/odd';
import { isMonsterCard } from '../../utils/deckRules';
import { getCardKindTag, normalizeRarity } from '../../utils/rarity';
import {
  AchievementItem,
  computeAchievements,
  computeCollectionBreakdown,
  computeOpponentHighlights,
  computePlaystyleProfile,
  computeSignatureCard,
  formatDurationHuman,
  formatShortDate,
} from '../../utils/playerStats';
import { getNextRankDef, getProfileRp, MAX_RANK } from '../../utils/rankSystem';
import { audio } from '../../utils/audio';
import { useUi } from '../../ui/context';
import { CardArtwork } from '../CardArtwork';
import { CardTile } from '../CardTile';
import { GiftcodeBar } from '../GiftcodeBar';
import { modeView, ProfileTab, TabProps } from './common';
import { Bar, daysSince, DoneRing, Facts, fmt, L, MiniBars, MODE_COLOR, pct, Panel, Ring, Row, Stat, StatGrid, wl } from './ui';

const ATTR_VI: Record<string, string> = { EARTH: 'Đất', WATER: 'Nước', FIRE: 'Lửa', WIND: 'Gió', LIGHT: 'Sáng', DARK: 'Tối', DIVINE: 'Thần' };

export const OverviewTab: React.FC<TabProps & { claimable: AchievementItem[]; onClaimAll: () => void }> = (props) => {
  const { profile, catalog, campaign, idx, stats, lang, onInspect, onGo, onUpdateProfile, claimable, onClaimAll } = props;
  const t = UI_TEXT[lang];
  const themed = useUi() !== 'classic';
  const [editingName, setEditingName] = useState(false);
  const [nameDraft, setNameDraft] = useState(profile.name);

  const signature = useMemo(() => computeSignatureCard(profile, idx), [profile, idx]);
  const playstyle = useMemo(() => computePlaystyleProfile(profile, idx, catalog.total_unique), [profile, idx, catalog.total_unique]);
  const collection = useMemo(() => computeCollectionBreakdown(catalog, profile.inventory), [catalog, profile.inventory]);
  const highlights = useMemo(() => computeOpponentHighlights(profile, campaign), [profile, campaign]);
  const achievements = useMemo(() => computeAchievements(profile, campaign, catalog), [profile, campaign, catalog]);

  const camp = modeView(stats, 'campaign');
  const free = modeView(stats, 'free_duel');
  const jr = profile.journey?.records ?? emptyRecords();
  const meta = profile.journey?.meta ?? emptyMeta();
  const way = useMemo(() => journeyProgress(meta, jr), [meta, jr]);
  const cups = profile.draft?.stats;
  const journeyDuels = jr.totals?.duels ?? 0;
  const duelsAll = profile.totalWins + profile.totalLosses + stats.totalDraws + journeyDuels;
  const winsAll = profile.totalWins + (jr.totals ? jr.totals.fights + jr.totals.elites + jr.totals.bosses : 0);

  const starterDef = campaign.starters.find((s) => s.id === profile.starterId);
  const curRank = campaign.ranks.find((r) => r.rank === profile.rank);
  const nextRank = getNextRankDef(profile.rank, campaign.ranks);
  const rp = getProfileRp(profile);
  const curMin = curRank?.min_rp ?? 0;
  const nextMin = nextRank?.min_rp ?? curMin;
  const rankPct = nextRank && nextMin > curMin ? ((rp - curMin) / (nextMin - curMin)) * 100 : 100;
  const activeDeck = profile.decks.find((d) => d.id === profile.activeDeckId) || profile.decks[0];

  const hours = useMemo(() => {
    const out = new Array(24).fill(0);
    for (const m of [stats.modes?.campaign, stats.modes?.free_duel]) m?.hours?.forEach((v, i) => (out[i] += v || 0));
    return out as number[];
  }, [stats.modes]);
  const peak = hours.some((h) => h > 0) ? hours.indexOf(Math.max(...hours)) : -1;
  const days = daysSince(profile.createdAt);
  // campaign + free duels (the per-mode counts can be ahead of old profiles' totals)
  const totalDuels = Math.max(profile.totalWins + profile.totalLosses + stats.totalDraws, camp.duels + free.duels);

  const commitRename = () => {
    const trimmed = nameDraft.trim();
    if (!trimmed) return;
    audio.playSfx('confirm');
    if (trimmed !== profile.name) onUpdateProfile((p) => ({ ...p, name: trimmed }));
    setEditingName(false);
  };

  const facts: { icon: string; text: React.ReactNode }[] = [
    {
      icon: '📅',
      text: L(lang, `Bạn đã là bài thủ được ${days} ngày, trung bình ${dec(duelsAll / days)} trận mỗi ngày.`, `Dueling for ${plural(days, 'day')} — ${plural(duelsAll / days, 'duel', dec(duelsAll / days))} a day.`),
    },
  ];
  if (stats.totalDamageDealt > 0)
    facts.push({
      icon: '💥',
      text: L(lang, `${fmt(stats.totalDamageDealt)} sát thương đã gây ra — đủ hạ gục ${fmt(stats.totalDamageDealt / 8000)} đối thủ 8000 LP.`, `${fmt(stats.totalDamageDealt)} damage dealt — enough to knock out ${fmt(stats.totalDamageDealt / 8000)} 8000 LP opponents.`),
    });
  if (stats.cardsDrawn > 0)
    facts.push({
      icon: '🃏',
      text: L(lang, `Đã rút ${fmt(stats.cardsDrawn)} lá — xếp chồng lên cao khoảng ${dec(stats.cardsDrawn * 0.032)} cm.`, `${plural(stats.cardsDrawn, 'card', fmt(stats.cardsDrawn))} drawn — a stack about ${dec(stats.cardsDrawn * 0.032)} cm tall.`),
    });
  if (stats.monstersSummoned > 0 && totalDuels > 0)
    facts.push({
      icon: '🐉',
      text: L(lang, `${fmt(stats.monstersSummoned)} quái thú được triệu hồi, ${dec(stats.monstersSummoned / totalDuels)} con mỗi trận.`, `${fmt(stats.monstersSummoned)} monsters summoned, ${dec(stats.monstersSummoned / totalDuels)} per duel.`),
    });
  if (stats.totalDurationSec > 0)
    facts.push({ icon: '⏱', text: L(lang, `Tổng thời gian trên sàn đấu: ${formatDurationHuman(stats.totalDurationSec, lang)}.`, `Total time on the mat: ${formatDurationHuman(stats.totalDurationSec, lang)}.`) });
  if (stats.packsOpened > 0)
    facts.push({ icon: '🎴', text: L(lang, `Đã xé ${fmt(stats.packsOpened)} gói bài và mua ${stats.traderPurchases} lá lẻ.`, `${fmt(stats.packsOpened)} packs ripped and ${stats.traderPurchases} singles bought.`) });
  if (highlights.nemesis)
    facts.push({
      icon: '☠',
      text: L(lang, `${highlights.nemesis.character.name_vi} là khắc tinh với ${highlights.nemesis.losses} lần đánh bại bạn.`, `${highlights.nemesis.character.name_en} is your nemesis with ${plural(highlights.nemesis.losses, 'win')} over you.`),
    });

  const unlocked = achievements.filter((a) => a.unlocked).length;
  const cats: { id: AchievementItem['category']; icon: string; vi: string; en: string }[] = [
    { id: 'combat', icon: '⚔', vi: 'Chiến đấu', en: 'Combat' },
    { id: 'tactics', icon: '🧠', vi: 'Chiến thuật', en: 'Tactics' },
    { id: 'campaign', icon: '🏆', vi: 'Chiến dịch', en: 'Campaign' },
    { id: 'journey', icon: '🧭', vi: 'Hành trình', en: 'Journey' },
    { id: 'collection', icon: '📖', vi: 'Sưu tập', en: 'Collection' },
    { id: 'economy', icon: '💰', vi: 'Kinh tế', en: 'Economy' },
    { id: 'worlds', icon: '🌍', vi: 'Thế giới', en: 'Worlds' },
  ];

  const wld = (m: { w: number; d: number; l: number }) => wl(lang, m.w, m.l, m.d);
  const modeCards: {
    tab: ProfileTab;
    icon: string;
    title: string;
    color: string;
    bg: string;
    ring: React.ReactNode;
    /** the line under the name */
    record: string;
    lines: [string, string][];
  }[] = [
    {
      tab: 'campaign',
      icon: '🏆',
      title: L(lang, 'Chiến Dịch', 'Campaign'),
      color: MODE_COLOR.campaign,
      bg: 'rgba(120, 82, 20, 0.32)',
      ring: <Ring w={camp.w} d={camp.d} l={camp.l} size={72} />,
      record: wld(camp),
      lines: [
        [L(lang, 'Hạng', 'Rank'), `${profile.rank}/${MAX_RANK}`],
        [L(lang, 'Đã hạ', 'Defeated'), `${highlights.clearedCount}/${highlights.totalOpponents}`],
        [L(lang, 'Trận', 'Duels'), String(camp.duels)],
      ],
    },
    {
      tab: 'free',
      icon: '⚔',
      title: L(lang, 'Đấu Tự Do', 'Free Duel'),
      color: MODE_COLOR.free,
      bg: 'rgba(30, 80, 140, 0.32)',
      ring: <Ring w={free.w} d={free.d} l={free.l} size={72} />,
      record: wld(free),
      lines: [
        [L(lang, 'Trận', 'Duels'), String(free.duels)],
        [L(lang, 'Trận 3 ván', 'Best of 3'), `${free.m?.matchWins ?? 0}-${free.m?.matchLosses ?? 0}`],
        [L(lang, 'Chuỗi kỷ lục', 'Best streak'), String(free.m?.bestStreak ?? 0)],
      ],
    },
    {
      tab: 'journey',
      icon: '🧭',
      title: L(lang, 'Hành Trình', 'Journey'),
      color: MODE_COLOR.journey,
      bg: 'rgba(20, 110, 90, 0.32)',
      // chapters done, not a win rate: a journey is meant to be lost many times
      ring: <DoneRing v={way.done} max={way.total} size={72} label={L(lang, 'chương', 'chapters')} color={MODE_COLOR.journey} />,
      record: L(lang, `Về đích ${jr.wins} lần`, `Finished ${jr.wins}×`),
      lines: [
        [L(lang, 'Bóng Tối', 'Darkness'), way.dark >= 0 ? `${way.dark}/${MAX_DARKNESS}` : '—'],
        [L(lang, 'Tháp Vô Tận', 'Endless Tower'), meta.tower ? L(lang, `Tầng ${meta.tower}`, `Floor ${meta.tower}`) : '—'],
        [L(lang, 'Trùm đã hạ', 'Bosses beaten'), String(way.bosses)],
      ],
    },
  ];

  return (
    <>
      {/* identity: the themed interfaces keep it beside the tabs (src/ui/LobbyThemed.tsx) */}
      {themed && (
        <div className="up-top">
          <Stat big label={L(lang, 'Tổng trận', 'Duels')} value={fmt(duelsAll)} sub={`${fmt(winsAll)} ${L(lang, 'thắng', winsAll === 1 ? 'win' : 'wins')}`} />
          <Stat big label={L(lang, 'Chuỗi thắng', 'Win streak')} value={stats.currentWinStreak} sub={`${L(lang, 'kỷ lục', 'best')} ${stats.bestWinStreak}`} color="#ff9e66" />
          <Stat big label={L(lang, 'Sưu tập', 'Collection')} value={`${collection.pct.toLocaleString(numLang.id)}%`} sub={`${collection.unlockedUnique}/${collection.totalUnique}`} color="#9ee0ff" />
          <Stat big label={L(lang, 'Bộ bài đang dùng', 'Active deck')} value={activeDeck?.name ?? ''} sub={starterDef ? (lang === 'vi' ? starterDef.name_vi : starterDef.name_en) : ''} color="var(--gold-bright)" />
        </div>
      )}
      <div className="stone-panel gold-frame up-old" style={{ padding: 11, display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap', minWidth: 0 }}>
        <div
          style={{ cursor: signature ? 'pointer' : 'default', flexShrink: 0 }}
          onClick={() => {
            if (signature) {
              audio.playSfx('click');
              onInspect(signature.card);
            }
          }}
          title={signature ? L(lang, 'Xem lá bài chủ đạo', 'Inspect signature card') : undefined}
        >
          <CardArtwork artId={signature?.card.id || 46986414} alt={signature?.card.name_en || profile.name} rarity={normalizeRarity(signature?.card.rarity || 'S')} size={80} />
        </div>
        <div style={{ flex: 1, minWidth: 230, display: 'flex', flexDirection: 'column', gap: 5 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', minWidth: 0 }}>
            {editingName ? (
              <>
                <input
                  className="input-stone"
                  style={{ fontSize: 15, fontWeight: 800, padding: '4px 9px', minWidth: 140, flex: '0 1 220px' }}
                  value={nameDraft}
                  maxLength={24}
                  autoFocus
                  placeholder={t.enterNamePlaceholder}
                  onChange={(e) => setNameDraft(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && nameDraft.trim()) commitRename();
                    if (e.key === 'Escape') setEditingName(false);
                  }}
                />
                <button className="btn-gold" style={{ fontSize: 13, padding: '4px 10px' }} disabled={!nameDraft.trim()} onClick={commitRename}>
                  ✓ {t.saveBtn}
                </button>
                <button className="btn-stone" style={{ fontSize: 13, padding: '4px 9px' }} onClick={() => setEditingName(false)}>
                  {t.cancel}
                </button>
              </>
            ) : (
              <>
                <div className="gold-title" style={{ fontSize: 20, letterSpacing: 0.6, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', minWidth: 0 }}>
                  {profile.name}
                </div>
                <button
                  className="btn-stone"
                  style={{ fontSize: 12.5, padding: '3px 8px' }}
                  onClick={() => {
                    audio.playSfx('click');
                    setNameDraft(profile.name);
                    setEditingName(true);
                  }}
                >
                  ✎ {t.renameBtn}
                </button>
                <span className="pill" style={{ fontSize: 12.5, borderColor: playstyle.color, color: playstyle.color, background: 'var(--pf-box, rgba(16, 12, 9, 0.9))' }}>
                  ★ {lang === 'vi' ? playstyle.title_vi : playstyle.title_en}
                </span>
              </>
            )}
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 5, flexWrap: 'wrap', fontSize: 12.5 }}>
            <span className="pill" style={{ fontSize: 12, borderColor: 'var(--pf-line, #5b4628)', color: 'var(--pf-soft, #e6d8be)' }}>
              Slot #{profile.slot}
            </span>
            {starterDef && (
              <span className="pill" style={{ fontSize: 12, borderColor: 'var(--pf-line, #4d3b1f)', color: 'var(--pf-soft, #cfc0a6)' }}>
                {lang === 'vi' ? starterDef.name_vi : starterDef.name_en}
              </span>
            )}
            <span className="pill" style={{ fontSize: 12, borderColor: 'var(--pf-line, #4d3b1f)', color: 'var(--pf-soft, #cfc0a6)' }}>
              {profile.settings.allowForbidden ? L(lang, 'Truyền Thống x1', 'Trad x1') : 'Goat 04/05'}
            </span>
            {activeDeck && (
              <span className="pill pill-blue" style={{ fontSize: 12 }}>
                🃏 {activeDeck.name}
              </span>
            )}
            <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>
              {L(lang, 'Gia nhập', 'Joined')} {formatShortDate(profile.createdAt, lang)} · {days} {L(lang, 'ngày', 'days')}
            </span>
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13, gap: 8 }}>
              <span style={{ color: 'var(--gold-bright)', fontWeight: 700, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                {curRank ? (lang === 'vi' ? curRank.name_vi : curRank.name_en) : `${t.rank} ${profile.rank}`}
              </span>
              <span style={{ fontFamily: 'var(--font-mono)', color: 'var(--pf-soft, #e5d8c0)', flexShrink: 0 }}>
                {profile.rank < MAX_RANK && nextRank ? `${rp}/${nextMin} RP` : `${rp} RP (MAX)`}
              </span>
            </div>
            <Bar value={rankPct} h={7} color="linear-gradient(90deg, #b88424, #ffd966)" bg="var(--pf-well, #0c0907)" />
          </div>
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(92px, 1fr))', gap: 5, flexShrink: 0 }}>
          <Stat label="DP" value={fmt(profile.dp)} color="var(--gold-bright)" />
          <Stat label={L(lang, 'Tổng trận (mọi chế độ)', 'Duels (all modes)')} value={fmt(duelsAll)} sub={`${fmt(winsAll)} ${L(lang, 'thắng', winsAll === 1 ? 'win' : 'wins')}`} color="var(--pf-ink, #f3e7cf)" />
          <Stat label={L(lang, 'Chuỗi thắng', 'Win streak')} value={`🔥 ${stats.currentWinStreak}`} sub={`${L(lang, 'kỷ lục', 'best')} ${stats.bestWinStreak}`} color="#ff9e66" />
          <Stat label={L(lang, 'Sưu tập', 'Collection')} value={`${collection.pct.toLocaleString(numLang.id)}%`} sub={`${collection.unlockedUnique}/${collection.totalUnique}`} color="#9ee0ff" />
        </div>
      </div>

      {/* the three modes */}
      <div className="up-modes" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(230px, 1fr))', gap: 9 }}>
        {modeCards.map((mc) => (
          <div
            key={mc.tab}
            className="stone-panel up-mode"
            onClick={() => {
              audio.playSfx('click');
              onGo(mc.tab);
            }}
            style={{
              padding: '9px 11px',
              display: 'flex',
              alignItems: 'center',
              gap: 10,
              cursor: 'pointer',
              borderTop: `2px solid ${mc.color}`,
              background: `linear-gradient(135deg, ${mc.bg}, rgba(20, 15, 11, 0.95) 65%)`,
              minWidth: 0,
            }}
          >
            {mc.ring}
            <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 2 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
                <span className="up-title" style={{ fontSize: 15, fontWeight: 900, color: mc.color, fontFamily: 'var(--font-display)' }}>
                  {themed ? '' : mc.icon} {mc.title}
                </span>
                <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>›</span>
              </div>
              <div style={{ fontSize: 12.5, fontFamily: 'var(--font-mono)', color: 'var(--pf-soft, #e5d8c0)' }}>
                {mc.record}
              </div>
              {mc.lines.map(([k, v]) => (
                <Row key={k} k={k} v={v} />
              ))}
            </div>
          </div>
        ))}
      </div>

      <Panel title={`🎲 ${L(lang, 'NHỮNG BÀN CHƠI KHÁC', 'OTHER TABLES')}`}>
        <StatGrid cols={4}>
          <Stat icon="🎴" label={L(lang, 'Bàn Draft', 'Draft Table')} value={L(lang, `${cups ? cups.won[0] + cups.won[1] + cups.won[2] : 0} cúp`, `${plural(cups ? cups.won[0] + cups.won[1] + cups.won[2] : 0, 'cup')}`)} sub={L(lang, `qua ${cups?.cups ?? 0} giải`, `in ${plural(cups?.cups ?? 0, 'tournament')}`)} color="#ffe07d" />
          <Stat icon="🎲" label={L(lang, 'Trò Lạ', 'Odd Duel')} value={L(lang, `${profile.odd?.stamps.length ?? 0}/${ODDS.length} tem`, `${profile.odd?.stamps.length ?? 0}/${ODDS.length} stamps`)} sub={L(lang, `thắng ${profile.odd?.wins ?? 0} trận`, `${plural(profile.odd?.wins ?? 0, 'duel')} won`)} color="#c9a6ff" />
          <Stat icon="♟" label={L(lang, 'Cờ Thế', 'Endgames')} value={`${puzzlesWon(meta)}/${PUZZLES.length}`} sub={L(lang, 'thế cờ đã giải', 'solved')} color="#a8e0b4" />
          <Stat icon="✉" label={L(lang, 'Bạn thư', 'Pen friends')} value={`${profile.mail?.gifts.length ?? 0}/${WRITERS.length}`} sub={L(lang, `trả lời ${profile.mail ? answeredCount(profile.mail) : 0} lá thư`, `${plural(profile.mail ? answeredCount(profile.mail) : 0, 'letter')} answered`)} color="#9ee0ff" />
        </StatGrid>
      </Panel>

      <div className="up-two">
        <div>
        <Panel
          title={`🎭 ${L(lang, 'PHONG CÁCH BÀI THỦ', 'PLAYSTYLE')}`}
          right={
            playstyle.preferredAttr ? (
              <span className="pill" style={{ fontSize: 12, background: playstyle.preferredAttr.bg, borderColor: playstyle.preferredAttr.border, color: '#fff' }}>
                {L(lang, `Hệ ${ATTR_VI[playstyle.preferredAttr.key] ?? playstyle.preferredAttr.label}`, playstyle.preferredAttr.label)}
              </span>
            ) : undefined
          }
        >
          <div style={{ fontSize: 13, color: 'var(--pf-soft, #e2d4bc)', fontStyle: 'italic' }}>{lang === 'vi' ? playstyle.subtitle_vi : playstyle.subtitle_en}</div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
            {playstyle.ratings.map((rt) => (
              <div key={rt.key} style={{ display: 'flex', alignItems: 'center', gap: 7, fontSize: 12.5 }}>
                <span style={{ width: 78, color: 'var(--pf-soft, #dcd0b8)', flexShrink: 0 }}>{lang === 'vi' ? rt.label_vi : rt.label_en}</span>
                <Bar value={rt.value} color={rt.color} h={6} bg="var(--pf-well, #0e0b08)" />
                <span style={{ width: 26, textAlign: 'right', fontFamily: 'var(--font-mono)', color: rt.color, fontWeight: 800 }}>{rt.value}</span>
              </div>
            ))}
          </div>
          {playstyle.deckMix.total > 0 && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 4, borderTop: '1px solid rgba(111,80,26,0.3)', paddingTop: 6 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, color: 'var(--text-muted)' }}>
                <span>{L(lang, 'Cơ cấu bộ chính', 'Main deck mix')}</span>
                <span>
                  {playstyle.deckMix.monsters} {L(lang, 'Quái', 'Mon')} · {playstyle.deckMix.spells} {L(lang, 'Phép', 'Spell')} · {playstyle.deckMix.traps} {L(lang, 'Bẫy', 'Trap')}
                </span>
              </div>
              <div style={{ height: 7, borderRadius: 4, overflow: 'hidden', display: 'flex', gap: 2, background: 'var(--pf-well, #0e0b08)' }}>
                <div style={{ width: `${playstyle.deckMix.monsterPct}%`, background: '#d48d3b' }} />
                <div style={{ width: `${playstyle.deckMix.spellPct}%`, background: '#1ba38a' }} />
                <div style={{ width: `${playstyle.deckMix.trapPct}%`, background: '#b83b82' }} />
              </div>
            </div>
          )}
        </Panel>
        <Panel gold title={`★ ${L(lang, 'LÁ BÀI CHỦ ĐẠO', 'SIGNATURE CARD')}`}>
          {signature ? (
            <div style={{ display: 'flex', gap: 10, alignItems: 'center', minWidth: 0 }}>
              <div style={{ width: 66, flexShrink: 0 }}>
                <CardTile card={signature.card} allowForbidden={profile.settings.allowForbidden} language={lang} onClick={() => onInspect(signature.card)} />
              </div>
              <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 3 }}>
                <div style={{ fontSize: 14, fontWeight: 800, color: 'var(--gold-bright)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  {lang === 'vi' && signature.card.name_vi ? signature.card.name_vi : signature.card.name_en}
                </div>
                <div style={{ fontSize: 12.5, color: 'var(--text-muted)' }}>
                  {isMonsterCard(signature.card)
                    ? `LV ${signature.card.level} • ATK ${signature.card.atk >= 0 ? signature.card.atk : '?'} / DEF ${signature.card.def >= 0 ? signature.card.def : '?'}`
                    : getCardKindTag(signature.card, lang)}
                </div>
                {signature.source === 'duels' ? (
                  <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap' }}>
                    <span className="pill pill-blue" style={{ fontSize: 12 }}>
                      {signature.stat.duels} {L(lang, 'trận', 'duels')}
                    </span>
                    <span className="pill pill-green" style={{ fontSize: 12 }}>
                      {L(lang, `thắng ${signature.winRate}%`, `${signature.winRate}% won`)}
                    </span>
                  </div>
                ) : (
                  <div style={{ fontSize: 12, color: '#b7c9df' }}>
                    {L(lang, `${signature.deckCopies} bản trong ${signature.deckCount} bộ bài`, `${plural(signature.deckCopies, 'copy')} across ${signature.deckCount} deck(s)`)}
                  </div>
                )}
              </div>
            </div>
          ) : (
            <div style={{ fontSize: 13, color: 'var(--text-muted)' }}>—</div>
          )}
        </Panel>
        <GiftcodeBar profile={profile} catalog={catalog} onUpdateProfile={onUpdateProfile} />
        </div>
        <div>
        <Panel title={`📖 ${L(lang, 'DẤU ẤN BÀI THỦ', 'DUELIST NOTES')}`}>
          <Facts items={facts} />
          <div style={{ display: 'flex', flexDirection: 'column', gap: 3, marginTop: 'auto' }}>
            <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
              <Ico e="⏰" />{' '}{L(lang, 'Giờ vàng thi đấu', 'Golden hours')}
              {peak >= 0 ? (
                <b style={{ color: '#ffe07d' }}> · {L(lang, `bạn hay đấu nhất lúc ${peak}h`, `you duel most at ${peak}h`)}</b>
              ) : (
                <span> · {L(lang, 'ghi từ bản cập nhật này', 'recorded from this update')}</span>
              )}
            </div>
            <MiniBars
              values={hours}
              labels={hours.map((_, h) => (h % 6 === 0 ? `${h}h` : null))}
              titles={hours.map((v, h) => `${h}h: ${v}`)}
              highlight={peak}
              height={30}
            />
          </div>
        </Panel>
        <Panel
          title={`🏅 ${L(lang, 'THÀNH TỰU', 'ACHIEVEMENTS')}`}
          right={
            claimable.length > 0 ? (
              <button className="btn-gold" style={{ fontSize: 12, padding: '3px 9px' }} onClick={onClaimAll}>
                <Ico e="🎁" />{' '}{L(lang, 'Nhận', 'Claim')} {claimable.length}
              </button>
            ) : (
              <span className="pill pill-gold" style={{ fontSize: 12 }}>
                {unlocked}/{achievements.length}
              </span>
            )
          }
        >
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: '6px 12px' }}>
            {cats.map((c) => {
              const list = achievements.filter((a) => a.category === c.id);
              const got = list.filter((a) => a.unlocked).length;
              return (
                <div key={c.id} style={{ display: 'flex', flexDirection: 'column', gap: 2, fontSize: 12.5, minWidth: 0 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', gap: 6 }}>
                    <span style={{ color: 'var(--pf-soft, #dcd0b8)' }}>
                      {themed ? '' : c.icon} {L(lang, c.vi, c.en)}
                    </span>
                    <span style={{ fontFamily: 'var(--font-mono)', color: 'var(--pf-soft, #e5d8c0)' }}>
                      {got}/{list.length}
                    </span>
                  </div>
                  <Bar value={pct(got, list.length)} color="#c79838" h={4} />
                </div>
              );
            })}
          </div>
          <button className="btn-stone" style={{ fontSize: 12.5, padding: '4px 0' }} onClick={() => onGo('badges')}>
            {L(lang, 'Xem tất cả huy hiệu ›', 'All badges ›')}
          </button>
        </Panel>
        </div>
      </div>
    </>
  );
};
