import React, { useMemo, useState } from 'react';
import {
  CampaignData,
  CardEntry,
  CatalogData,
  ProfileData,
} from '../types';
import { UI_TEXT } from '../i18n';
import { CatalogIndex, isMonsterCard } from '../utils/deckRules';
import { getCardKindTag, normalizeRarity, RARITY_META } from '../utils/rarity';
import {
  AchievementCategory,
  AchievementItem,
  AchievementTier,
  computeAchievements,
  computeCollectionBreakdown,
  computeHighestWinRateCard,
  computeOpponentHighlights,
  computePlaystyleProfile,
  computeSignatureCard,
  computeTopCards,
  ensurePlayerStats,
  formatDurationHuman,
  formatShortDate,
} from '../utils/playerStats';
import { CardArtwork } from './CardArtwork';
import { CardTile } from './CardTile';
import { CardDetailPanel } from './CardDetailPanel';
import { GiftcodeBar } from './GiftcodeBar';
import { getNextRankDef, getProfileRp, MAX_RANK } from '../utils/rankSystem';
import { audio } from '../utils/audio';

interface Props {
  profile: ProfileData;
  catalog: CatalogData;
  campaign: CampaignData;
  idx: CatalogIndex;
  onUpdateProfile: (updater: (p: ProfileData) => ProfileData) => void;
}

type InfoSubTab = 'overview' | 'cards' | 'collection' | 'history';

export const PlayerInfoView: React.FC<Props> = ({
  profile,
  catalog,
  campaign,
  idx,
  onUpdateProfile,
}) => {
  const lang = profile.settings.language;
  const t = UI_TEXT[lang];
  const [subTab, setSubTab] = useState<InfoSubTab>('overview');
  const [cardSort, setCardSort] = useState<'most_used' | 'win_rate' | 'most_wins'>('most_used');
  const [inspectCard, setInspectCard] = useState<CardEntry | null>(null);

  const [editingName, setEditingName] = useState(false);
  const [nameDraft, setNameDraft] = useState(profile.name);
  const [achCategory, setAchCategory] = useState<'all' | AchievementCategory>('all');
  const [achStatus, setAchStatus] = useState<'all' | 'claimable' | 'unlocked' | 'locked'>('all');

  const stats = useMemo(() => ensurePlayerStats(profile.stats), [profile.stats]);

  const totalWins = profile.totalWins;
  const totalLosses = profile.totalLosses;
  const totalDraws = stats.totalDraws;
  const totalDuels = totalWins + totalLosses + totalDraws;
  const winRate = totalDuels > 0 ? Math.round((totalWins / totalDuels) * 1000) / 10 : 0;

  const winPctBar = totalDuels > 0 ? (totalWins / totalDuels) * 100 : 0;
  const drawPctBar = totalDuels > 0 ? (totalDraws / totalDuels) * 100 : 0;
  const lossPctBar = totalDuels > 0 ? Math.max(0, 100 - winPctBar - drawPctBar) : 0;

  const signature = useMemo(() => computeSignatureCard(profile, idx), [profile, idx]);
  const highestWinCard = useMemo(() => computeHighestWinRateCard(profile, idx), [profile, idx]);
  const topCards = useMemo(() => computeTopCards(profile, idx, cardSort, 12), [profile, idx, cardSort]);
  const playstyle = useMemo(
    () => computePlaystyleProfile(profile, idx, catalog.total_unique),
    [profile, idx, catalog.total_unique]
  );
  const opponentHighlights = useMemo(
    () => computeOpponentHighlights(profile, campaign),
    [profile, campaign]
  );
  const collectionBreakdown = useMemo(
    () => computeCollectionBreakdown(catalog, profile.inventory),
    [catalog, profile.inventory]
  );
  const achievements = useMemo(
    () => computeAchievements(profile, campaign, catalog),
    [profile, campaign, catalog]
  );

  const starterDef = campaign.starters.find((s) => s.id === profile.starterId);
  const currentRankDef = campaign.ranks.find((r) => r.rank === profile.rank);
  const nextRankDef = getNextRankDef(profile.rank, campaign.ranks);
  const rp = getProfileRp(profile);
  const curMinRp = currentRankDef?.min_rp ?? 0;
  const nextMinRp = nextRankDef?.min_rp ?? curMinRp;
  const rankPct =
    nextRankDef && nextMinRp > curMinRp
      ? Math.max(0, Math.min(100, Math.round(((rp - curMinRp) / (nextMinRp - curMinRp)) * 100)))
      : 100;
  const activeDeck = profile.decks.find((d) => d.id === profile.activeDeckId) || profile.decks[0];

  const deckRecords = useMemo(() => {
    const list = Object.values(stats.deckStats).map((d) => ({
      ...d,
      winRate: d.duels > 0 ? Math.round((d.wins / d.duels) * 1000) / 10 : 0,
    }));
    list.sort((a, b) => b.wins - a.wins || b.winRate - a.winRate || b.duels - a.duels);
    return list;
  }, [stats.deckStats]);

  const bestDeck = deckRecords[0] || null;
  const avgTurns = totalDuels > 0 ? Math.round((stats.totalTurns / totalDuels) * 10) / 10 : 0;

  const startRename = () => {
    audio.playSfx('click');
    setNameDraft(profile.name);
    setEditingName(true);
  };

  const commitRename = () => {
    const trimmed = nameDraft.trim();
    if (!trimmed) return;
    audio.playSfx('confirm');
    if (trimmed !== profile.name) {
      onUpdateProfile((p) => ({ ...p, name: trimmed }));
    }
    setEditingName(false);
  };

  const cancelRename = () => {
    audio.playSfx('click');
    setNameDraft(profile.name);
    setEditingName(false);
  };

  const subTabs: { id: InfoSubTab; label: string }[] = [
    { id: 'overview', label: lang === 'vi' ? 'Tổng Quan' : 'Overview' },
    { id: 'cards', label: lang === 'vi' ? 'Bài & Bộ Bài' : 'Cards & Decks' },
    { id: 'collection', label: lang === 'vi' ? 'Sưu Tập & Huy Hiệu' : 'Collection & Badges' },
    { id: 'history', label: lang === 'vi' ? 'Lịch Sử & Đối Thủ' : 'History & Rivals' },
  ];

  const renderCardStatRow = (card: CardEntry) => {
    const isMon = isMonsterCard(card);
    if (isMon) {
      return `LV ${card.level} • ATK ${card.atk >= 0 ? card.atk : '?'} / DEF ${card.def >= 0 ? card.def : '?'}`;
    }
    return getCardKindTag(card, lang);
  };

  const unlockedAchCount = achievements.filter((a) => a.unlocked).length;
  const claimableAchs = useMemo(() => achievements.filter((a) => a.unlocked && !a.claimed), [achievements]);
  const totalClaimableDp = useMemo(
    () => claimableAchs.reduce((sum, a) => sum + a.rewardDp, 0),
    [claimableAchs]
  );

  const filteredAchievements = useMemo(() => {
    const list = achievements.filter((a) => {
      if (achCategory !== 'all' && a.category !== achCategory) return false;
      if (achStatus === 'claimable' && !(a.unlocked && !a.claimed)) return false;
      if (achStatus === 'unlocked' && !a.unlocked) return false;
      if (achStatus === 'locked' && a.unlocked) return false;
      return true;
    });
    return [...list].sort((a, b) => {
      const ra = a.unlocked && !a.claimed ? 0 : a.unlocked ? 1 : 2;
      const rb = b.unlocked && !b.claimed ? 0 : b.unlocked ? 1 : 2;
      if (ra !== rb) return ra - rb;
      return b.pct - a.pct;
    });
  }, [achievements, achCategory, achStatus]);

  const claimAchievements = (items: AchievementItem[]) => {
    const eligible = items.filter((a) => a.unlocked && !a.claimed);
    if (eligible.length === 0) return;
    const rewardSum = eligible.reduce((sum, a) => sum + a.rewardDp, 0);
    const hasHigh = eligible.some((a) => a.tier === 'millennium' || a.tier === 'gold');
    audio.playSfx(hasHigh ? 'ultra_pull' : 'confirm');
    onUpdateProfile((p) => {
      const nextClaimed = new Set(p.claimedAchievements || []);
      for (const item of eligible) nextClaimed.add(item.id);
      const nextStats = ensurePlayerStats(p.stats);
      nextStats.totalDpEarned += rewardSum;
      return {
        ...p,
        dp: p.dp + rewardSum,
        claimedAchievements: Array.from(nextClaimed),
        stats: nextStats,
      };
    });
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 8, height: '100%', minWidth: 0 }}>
      {/* Top Header & Sub-Tabs */}
      <div
        className="stone-panel"
        style={{
          padding: '7px 10px',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: 8,
          flexWrap: 'wrap',
          flexShrink: 0,
        }}
      >
        <div className="gold-title" style={{ fontSize: 13.5 }}>
          {lang === 'vi' ? 'HỒ SƠ BÀI THỦ' : 'DUELIST PROFILE'}
        </div>
        <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap' }}>
          {subTabs.map((tb) => (
            <button
              key={tb.id}
              className={subTab === tb.id ? 'btn-gold' : 'btn-stone'}
              style={{ fontSize: 11, padding: '4px 10px' }}
              onClick={() => {
                audio.playSfx('click');
                setSubTab(tb.id);
              }}
            >
              {tb.label}
              {tb.id === 'collection' && claimableAchs.length > 0 && (
                <span
                  style={{
                    marginLeft: 6,
                    padding: '1px 5px',
                    borderRadius: 10,
                    background: '#ffd54f',
                    color: '#1b1307',
                    fontSize: 9.5,
                    fontWeight: 900,
                  }}
                >
                  +{claimableAchs.length}
                </span>
              )}
            </button>
          ))}
        </div>
      </div>

      {/* Scrollable Content */}
      <div className="scroll-pane" style={{ display: 'flex', flexDirection: 'column', gap: 9 }}>
        {subTab === 'overview' && (
          <>
            {/* 1. Duelist Identity Hero Card */}
            <div
              className="stone-panel gold-frame"
              style={{
                padding: 12,
                display: 'flex',
                alignItems: 'center',
                gap: 12,
                flexWrap: 'wrap',
                minWidth: 0,
              }}
            >
              {/* Avatar Artwork */}
              <div
                style={{ cursor: signature ? 'pointer' : 'default', flexShrink: 0 }}
                onClick={() => {
                  if (signature) {
                    audio.playSfx('click');
                    setInspectCard(signature.card);
                  }
                }}
                title={signature ? (lang === 'vi' ? 'Xem lá bài chủ đạo' : 'Inspect signature card') : undefined}
              >
                <CardArtwork
                  artId={signature?.card.id || 46986414}
                  alt={signature?.card.name_en || profile.name}
                  rarity={normalizeRarity(signature?.card.rarity || 'S')}
                  size={84}
                />
              </div>

              {/* Center Identity + Rename + Rank */}
              <div style={{ flex: 1, minWidth: 230, display: 'flex', flexDirection: 'column', gap: 6 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                  {editingName ? (
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap', flex: 1 }}>
                      <input
                        className="input-stone"
                        style={{ fontSize: 15, fontWeight: 800, padding: '4px 9px', minWidth: 160, flex: '0 1 220px' }}
                        value={nameDraft}
                        maxLength={24}
                        autoFocus
                        placeholder={t.enterNamePlaceholder}
                        onChange={(e) => setNameDraft(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' && nameDraft.trim()) commitRename();
                          if (e.key === 'Escape') cancelRename();
                        }}
                      />
                      <button
                        className="btn-gold"
                        style={{ fontSize: 11, padding: '4px 10px' }}
                        disabled={!nameDraft.trim()}
                        onClick={commitRename}
                      >
                        ✓ {t.saveBtn}
                      </button>
                      <button
                        className="btn-stone"
                        style={{ fontSize: 11, padding: '4px 9px' }}
                        onClick={cancelRename}
                      >
                        {t.cancel}
                      </button>
                    </div>
                  ) : (
                    <>
                      <div
                        className="gold-title"
                        style={{ fontSize: 20, letterSpacing: 0.6, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}
                      >
                        {profile.name}
                      </div>
                      <button
                        className="btn-stone"
                        style={{ fontSize: 10.5, padding: '3px 8px' }}
                        onClick={startRename}
                      >
                        ✎ {t.renameBtn}
                      </button>
                      <span
                        className="pill"
                        style={{
                          fontSize: 10.5,
                          borderColor: playstyle.color,
                          color: playstyle.color,
                          background: 'rgba(16, 12, 9, 0.9)',
                        }}
                      >
                        ★ {lang === 'vi' ? playstyle.title_vi : playstyle.title_en}
                      </span>
                    </>
                  )}
                </div>

                {/* Metadata pills */}
                <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap', fontSize: 11, color: '#ddd0b8' }}>
                  <span className="pill" style={{ fontSize: 10, borderColor: '#5b4628', color: '#e6d8be' }}>
                    Slot #{profile.slot}
                  </span>
                  {starterDef && (
                    <span className="pill" style={{ fontSize: 10, borderColor: '#4d3b1f', color: '#cfc0a6' }}>
                      {lang === 'vi' ? starterDef.name_vi : starterDef.name_en}
                    </span>
                  )}
                  <span className="pill" style={{ fontSize: 10, borderColor: '#4d3b1f', color: '#cfc0a6' }}>
                    {profile.settings.allowForbidden ? (lang === 'vi' ? 'Truyền Thống x1' : 'Trad x1') : 'Goat 04/05'}
                  </span>
                  {activeDeck && (
                    <span className="pill pill-blue" style={{ fontSize: 10 }}>
                      🃏 {activeDeck.name}
                    </span>
                  )}
                  <span style={{ fontSize: 10.5, color: 'var(--text-muted)' }}>
                    {lang === 'vi' ? 'Ngày gia nhập:' : 'Joined:'} {formatShortDate(profile.createdAt, lang)}
                  </span>
                </div>

                {/* Rank Progress Bar */}
                <div style={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11, gap: 8 }}>
                    <span style={{ color: 'var(--gold-bright)', fontWeight: 700, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      {currentRankDef ? (lang === 'vi' ? currentRankDef.name_vi : currentRankDef.name_en) : `${t.rank} ${profile.rank}`}
                    </span>
                    <span style={{ fontFamily: 'var(--font-mono)', color: '#e5d8c0', flexShrink: 0 }}>
                      {profile.rank < MAX_RANK && nextRankDef ? `${rp}/${nextMinRp} RP` : `${rp} RP (MAX)`}
                    </span>
                  </div>
                  <div style={{ height: 7, background: '#0c0907', borderRadius: 4, overflow: 'hidden', border: '1px solid #3f311c' }}>
                    <div
                      style={{
                        width: `${rankPct}%`,
                        height: '100%',
                        background: 'linear-gradient(90deg, #b88424, #ffd966)',
                      }}
                    />
                  </div>
                </div>
              </div>

              {/* Right Quick KPI Grid */}
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(92px, 1fr))', gap: 6, flexShrink: 0 }}>
                <div className="stone-panel" style={{ padding: '6px 9px', textAlign: 'center' }}>
                  <div style={{ fontSize: 9.5, color: 'var(--text-muted)' }}>DP</div>
                  <div style={{ fontSize: 14, fontWeight: 800, fontFamily: 'var(--font-mono)', color: 'var(--gold-bright)' }}>
                    {profile.dp.toLocaleString()}
                  </div>
                </div>
                <div className="stone-panel" style={{ padding: '6px 9px', textAlign: 'center' }}>
                  <div style={{ fontSize: 9.5, color: 'var(--text-muted)' }}>{lang === 'vi' ? 'Tỉ lệ thắng' : 'Win Rate'}</div>
                  <div style={{ fontSize: 14, fontWeight: 800, fontFamily: 'var(--font-mono)', color: winRate >= 50 ? '#8ef5aa' : '#ffd07d' }}>
                    {winRate}%
                  </div>
                </div>
                <div className="stone-panel" style={{ padding: '6px 9px', textAlign: 'center' }}>
                  <div style={{ fontSize: 9.5, color: 'var(--text-muted)' }}>{lang === 'vi' ? 'Chuỗi thắng' : 'Streak'}</div>
                  <div style={{ fontSize: 14, fontWeight: 800, fontFamily: 'var(--font-mono)', color: '#ff9e66' }}>
                    🔥 {stats.currentWinStreak}
                  </div>
                </div>
                <div className="stone-panel" style={{ padding: '6px 9px', textAlign: 'center' }}>
                  <div style={{ fontSize: 9.5, color: 'var(--text-muted)' }}>{lang === 'vi' ? 'Sưu tập' : 'Collection'}</div>
                  <div style={{ fontSize: 14, fontWeight: 800, fontFamily: 'var(--font-mono)', color: '#9ee0ff' }}>
                    {collectionBreakdown.pct}%
                  </div>
                </div>
              </div>
            </div>

            {/* Giftcode Redemption Bar */}
            <GiftcodeBar
              profile={profile}
              catalog={catalog}
              onUpdateProfile={onUpdateProfile}
            />

            {/* 2. Win/Loss & Combat Highlights Row */}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: 9 }}>
              {/* Win/Loss Ratio Card */}
              <div className="stone-panel" style={{ padding: 11, display: 'flex', flexDirection: 'column', gap: 8, minWidth: 0 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <div className="gold-title" style={{ fontSize: 12.5 }}>
                    ⚖ {lang === 'vi' ? 'TỈ LỆ THẮNG / THUA' : 'WIN / LOSS RATIO'}
                  </div>
                  <span style={{ fontSize: 18, fontWeight: 900, fontFamily: 'var(--font-mono)', color: winRate >= 50 ? '#7ef2a6' : '#f5d16c' }}>
                    {winRate}%
                  </span>
                </div>

                {/* 3-segment W / D / L bar */}
                <div style={{ height: 10, borderRadius: 5, overflow: 'hidden', background: '#0e0b08', border: '1px solid #3c2d18', display: 'flex' }}>
                  {totalDuels > 0 ? (
                    <>
                      <div style={{ width: `${winPctBar}%`, background: 'linear-gradient(90deg, #2b8a57, #5ce096)' }} />
                      <div style={{ width: `${drawPctBar}%`, background: '#5b82b8' }} />
                      <div style={{ width: `${lossPctBar}%`, background: 'linear-gradient(90deg, #992b2b, #e05a5a)' }} />
                    </>
                  ) : (
                    <div style={{ width: '100%', background: '#241d15' }} />
                  )}
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 5, textAlign: 'center' }}>
                  <div style={{ background: 'rgba(15,12,9,0.8)', border: '1px solid #2b3f2f', borderRadius: 4, padding: '5px 4px' }}>
                    <div style={{ fontSize: 9.5, color: 'var(--text-muted)' }}>{lang === 'vi' ? 'Thắng' : 'Wins'}</div>
                    <div style={{ fontSize: 13.5, fontWeight: 800, color: '#7ef2a6', fontFamily: 'var(--font-mono)' }}>{totalWins}</div>
                  </div>
                  <div style={{ background: 'rgba(15,12,9,0.8)', border: '1px solid #442727', borderRadius: 4, padding: '5px 4px' }}>
                    <div style={{ fontSize: 9.5, color: 'var(--text-muted)' }}>{lang === 'vi' ? 'Thua' : 'Losses'}</div>
                    <div style={{ fontSize: 13.5, fontWeight: 800, color: '#ff8e8e', fontFamily: 'var(--font-mono)' }}>{totalLosses}</div>
                  </div>
                  <div style={{ background: 'rgba(15,12,9,0.8)', border: '1px solid #2b384a', borderRadius: 4, padding: '5px 4px' }}>
                    <div style={{ fontSize: 9.5, color: 'var(--text-muted)' }}>{lang === 'vi' ? 'Hoà' : 'Draws'}</div>
                    <div style={{ fontSize: 13.5, fontWeight: 800, color: '#9ec5ff', fontFamily: 'var(--font-mono)' }}>{totalDraws}</div>
                  </div>
                  <div style={{ background: 'rgba(15,12,9,0.8)', border: '1px solid #3f311c', borderRadius: 4, padding: '5px 4px' }}>
                    <div style={{ fontSize: 9.5, color: 'var(--text-muted)' }}>{lang === 'vi' ? 'Tổng trận' : 'Total'}</div>
                    <div style={{ fontSize: 13.5, fontWeight: 800, color: 'var(--gold-bright)', fontFamily: 'var(--font-mono)' }}>{totalDuels}</div>
                  </div>
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 11, color: '#dcd0b8', borderTop: '1px solid rgba(111,80,26,0.3)', paddingTop: 6 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                    <span>{lang === 'vi' ? 'Chuỗi thắng hiện tại / Kỷ lục' : 'Current / Best Win Streak'}</span>
                    <strong style={{ color: '#ffb570', fontFamily: 'var(--font-mono)' }}>
                      {stats.currentWinStreak} / {stats.bestWinStreak}
                    </strong>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                    <span>{lang === 'vi' ? 'Chiến Dịch (W / L)' : 'Campaign (W / L)'}</span>
                    <strong style={{ fontFamily: 'var(--font-mono)' }}>
                      {stats.campaignWins}W - {stats.campaignLosses}L
                    </strong>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                    <span>{lang === 'vi' ? 'Đấu Tự Do / BO3 (W / L)' : 'Free Duel / Bo3 (W / L)'}</span>
                    <strong style={{ fontFamily: 'var(--font-mono)' }}>
                      {stats.freeDuelWins}W-{stats.freeDuelLosses}L • BO3: {stats.matchModeWins}W-{stats.matchModeLosses}L
                    </strong>
                  </div>
                </div>
              </div>

              {/* Combat Records Card */}
              <div className="stone-panel" style={{ padding: 11, display: 'flex', flexDirection: 'column', gap: 8, minWidth: 0 }}>
                <div className="gold-title" style={{ fontSize: 12.5 }}>
                  💥 {lang === 'vi' ? 'KỶ LỤC CHIẾN ĐẤU' : 'COMBAT RECORDS'}
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6 }}>
                  {[
                    {
                      label: lang === 'vi' ? 'Tổng Sát Thương' : 'Total Damage Dealt',
                      val: stats.totalDamageDealt.toLocaleString(),
                      color: '#ffe07d',
                    },
                    {
                      label: lang === 'vi' ? 'Đòn Mạnh Nhất' : 'Highest Single Hit',
                      val: stats.highestSingleHit.toLocaleString(),
                      color: '#ff9d7a',
                    },
                    {
                      label: lang === 'vi' ? 'TB Lượt / Trận' : 'Avg Turns / Duel',
                      val: avgTurns > 0 ? String(avgTurns) : '—',
                      color: '#9ee0ff',
                    },
                    {
                      label: lang === 'vi' ? 'Thắng Nhanh Nhất' : 'Fastest Victory',
                      val: stats.fastestWinTurns > 0 ? `${stats.fastestWinTurns} ${lang === 'vi' ? 'lượt' : 'turns'}` : '—',
                      color: '#7ef2a6',
                    },
                    {
                      label: lang === 'vi' ? 'Thắng Full LP / Blitz' : 'Perfect / Blitz Wins',
                      val: `${stats.perfectWins} / ${stats.blitzWins}`,
                      color: '#f5d16c',
                    },
                    {
                      label: lang === 'vi' ? 'Lội Ngược Dòng / Thời Gian' : 'Clutch / Duel Time',
                      val: `${stats.clutchWins} • ${formatDurationHuman(stats.totalDurationSec, lang)}`,
                      color: '#e5d8c0',
                    },
                  ].map((item, idxItem) => (
                    <div
                      key={idxItem}
                      style={{
                        background: 'rgba(13, 10, 8, 0.8)',
                        border: '1px solid #352918',
                        borderRadius: 5,
                        padding: '6px 8px',
                        minWidth: 0,
                      }}
                    >
                      <div style={{ fontSize: 9.5, color: 'var(--text-muted)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                        {item.label}
                      </div>
                      <div style={{ fontSize: 13, fontWeight: 800, fontFamily: 'var(--font-mono)', color: item.color, marginTop: 1 }}>
                        {item.val}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {/* 3. Signature Card & Highest Win-Rate Card Spotlights */}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: 9 }}>
              {/* Signature Card (Most Used) */}
              <div className="stone-panel gold-frame" style={{ padding: 11, display: 'flex', flexDirection: 'column', gap: 8, minWidth: 0 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
                  <div className="gold-title" style={{ fontSize: 12.5 }}>
                    ★ {lang === 'vi' ? 'LÁ BÀI CHỦ ĐẠO (DÙNG NHIỀU NHẤT)' : 'SIGNATURE CARD (MOST USED)'}
                  </div>
                  {signature && (
                    <span className="pill pill-gold" style={{ fontSize: 9.5, padding: '1px 7px' }}>
                      {signature.source === 'duels'
                        ? `${signature.stat.duels} ${lang === 'vi' ? 'trận' : 'duels'}`
                        : lang === 'vi' ? 'Từ bộ bài' : 'From Deck'}
                    </span>
                  )}
                </div>

                {signature ? (
                  <div style={{ display: 'flex', gap: 10, alignItems: 'center', minWidth: 0 }}>
                    <div style={{ width: 70, flexShrink: 0 }}>
                      <CardTile
                        card={signature.card}
                        allowForbidden={profile.settings.allowForbidden}
                        language={lang}
                        onClick={() => {
                          audio.playSfx('click');
                          setInspectCard(signature.card);
                        }}
                      />
                    </div>
                    <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 3 }}>
                      <div style={{ fontSize: 14, fontWeight: 800, color: 'var(--gold-bright)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        {signature.card.name_en}
                      </div>
                      {lang === 'vi' && signature.card.name_vi && signature.card.name_vi !== signature.card.name_en && (
                        <div style={{ fontSize: 11, color: '#d8cbb4', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                          {signature.card.name_vi}
                        </div>
                      )}
                      <div style={{ fontSize: 10.5, color: 'var(--text-muted)' }}>
                        {renderCardStatRow(signature.card)}
                      </div>
                      {signature.source === 'duels' ? (
                        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 3, fontSize: 11 }}>
                          <span className="pill pill-blue" style={{ fontSize: 10 }}>
                            {lang === 'vi' ? 'Mang vào trận:' : 'Copies:'} {signature.stat.copiesUsed}
                          </span>
                          <span className="pill pill-green" style={{ fontSize: 10 }}>
                            {signature.winRate}% ({signature.stat.wins}W-{signature.stat.losses}L)
                          </span>
                        </div>
                      ) : (
                        <div style={{ fontSize: 10.5, color: '#b7c9df', marginTop: 3 }}>
                          {lang === 'vi'
                            ? `Góp mặt ${signature.deckCopies} bản trong ${signature.deckCount} bộ bài (chưa có trận đấu mới)`
                            : `${signature.deckCopies} copies across ${signature.deckCount} deck(s) — duel to track live win rate`}
                        </div>
                      )}
                    </div>
                  </div>
                ) : (
                  <div style={{ fontSize: 11.5, color: 'var(--text-muted)', padding: '14px 0' }}>
                    {lang === 'vi' ? 'Chưa có dữ liệu lá bài chủ đạo.' : 'No signature card data yet.'}
                  </div>
                )}
              </div>

              {/* Highest Win-Rate Card */}
              <div className="stone-panel gold-frame" style={{ padding: 11, display: 'flex', flexDirection: 'column', gap: 8, minWidth: 0 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
                  <div className="gold-title" style={{ fontSize: 12.5 }}>
                    🏆 {lang === 'vi' ? 'LÁ BÀI TỈ LỆ THẮNG CAO NHẤT' : 'HIGHEST WIN-RATE CARD'}
                  </div>
                  {highestWinCard && (
                    <span className="pill pill-green" style={{ fontSize: 10, padding: '1px 7px' }}>
                      {highestWinCard.winRate}%
                    </span>
                  )}
                </div>

                {highestWinCard ? (
                  <div style={{ display: 'flex', gap: 10, alignItems: 'center', minWidth: 0 }}>
                    <div style={{ width: 70, flexShrink: 0 }}>
                      <CardTile
                        card={highestWinCard.card}
                        allowForbidden={profile.settings.allowForbidden}
                        language={lang}
                        onClick={() => {
                          audio.playSfx('click');
                          setInspectCard(highestWinCard.card);
                        }}
                      />
                    </div>
                    <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 3 }}>
                      <div style={{ fontSize: 14, fontWeight: 800, color: 'var(--gold-bright)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        {highestWinCard.card.name_en}
                      </div>
                      {lang === 'vi' && highestWinCard.card.name_vi && highestWinCard.card.name_vi !== highestWinCard.card.name_en && (
                        <div style={{ fontSize: 11, color: '#d8cbb4', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                          {highestWinCard.card.name_vi}
                        </div>
                      )}
                      <div style={{ fontSize: 10.5, color: 'var(--text-muted)' }}>
                        {renderCardStatRow(highestWinCard.card)}
                      </div>
                      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 3, alignItems: 'center' }}>
                        <span style={{ fontSize: 16, fontWeight: 900, fontFamily: 'var(--font-mono)', color: '#7ef2a6' }}>
                          {highestWinCard.winRate}%
                        </span>
                        <span style={{ fontSize: 11, color: '#dcd0b8', fontFamily: 'var(--font-mono)' }}>
                          ({highestWinCard.stat.wins}W - {highestWinCard.stat.losses}L - {highestWinCard.stat.draws}D)
                        </span>
                        <span style={{ fontSize: 9.5, color: 'var(--text-muted)' }}>
                          • {lang === 'vi' ? `Ngưỡng ≥ ${highestWinCard.minThreshold} trận` : `Min ≥ ${highestWinCard.minThreshold} duel(s)`}
                        </span>
                      </div>
                    </div>
                  </div>
                ) : (
                  <div style={{ fontSize: 11.5, color: 'var(--text-muted)', padding: '16px 0', lineHeight: 1.45 }}>
                    {lang === 'vi'
                      ? 'Hãy hoàn thành ít nhất 1 trận đấu để hệ thống thống kê tỉ lệ thắng cho từng lá bài trong bộ bài của bạn!'
                      : 'Complete at least 1 duel to track per-card win rates across your decks!'}
                  </div>
                )}
              </div>
            </div>

            {/* 4. Interesting Extras Row */}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: 9 }}>
              {/* Playstyle & Duelist Ratings */}
              <div className="stone-panel" style={{ padding: 11, display: 'flex', flexDirection: 'column', gap: 8, minWidth: 0 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
                  <div className="gold-title" style={{ fontSize: 12.5 }}>
                    🎭 {lang === 'vi' ? 'PHONG CÁCH & CHỈ SỐ BÀI THỦ' : 'PLAYSTYLE & DUELIST RATINGS'}
                  </div>
                  {playstyle.preferredAttr && (
                    <span
                      className="pill"
                      style={{
                        fontSize: 9.5,
                        background: playstyle.preferredAttr.bg,
                        borderColor: playstyle.preferredAttr.border,
                        color: '#fff',
                      }}
                    >
                      {lang === 'vi' ? 'Hệ:' : 'Attr:'} {playstyle.preferredAttr.label}
                    </span>
                  )}
                </div>

                <div style={{ fontSize: 11, color: '#e2d4bc', fontStyle: 'italic' }}>
                  {lang === 'vi' ? playstyle.subtitle_vi : playstyle.subtitle_en}
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
                  {playstyle.ratings.map((rt) => (
                    <div key={rt.key} style={{ display: 'flex', alignItems: 'center', gap: 7, fontSize: 10.5 }}>
                      <span style={{ width: 78, color: '#dcd0b8', flexShrink: 0 }}>
                        {lang === 'vi' ? rt.label_vi : rt.label_en}
                      </span>
                      <div style={{ flex: 1, height: 6, background: '#0e0b08', borderRadius: 3, overflow: 'hidden', border: '1px solid #332717' }}>
                        <div style={{ width: `${rt.value}%`, height: '100%', background: rt.color }} />
                      </div>
                      <span style={{ width: 28, textAlign: 'right', fontFamily: 'var(--font-mono)', color: rt.color, fontWeight: 800 }}>
                        {rt.value}
                      </span>
                    </div>
                  ))}
                </div>

                {/* Active Deck Mix */}
                {playstyle.deckMix.total > 0 && (
                  <div style={{ borderTop: '1px solid rgba(111,80,26,0.3)', paddingTop: 6, display: 'flex', flexDirection: 'column', gap: 4 }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 10, color: 'var(--text-muted)' }}>
                      <span>{lang === 'vi' ? 'Cơ cấu Bộ Chính' : 'Main Deck Ratio'}</span>
                      <span>
                        {playstyle.deckMix.monsters}M / {playstyle.deckMix.spells}S / {playstyle.deckMix.traps}T
                      </span>
                    </div>
                    <div style={{ height: 6, borderRadius: 3, overflow: 'hidden', display: 'flex', background: '#0e0b08' }}>
                      <div style={{ width: `${playstyle.deckMix.monsterPct}%`, background: '#d48d3b' }} />
                      <div style={{ width: `${playstyle.deckMix.spellPct}%`, background: '#1ba38a' }} />
                      <div style={{ width: `${playstyle.deckMix.trapPct}%`, background: '#b83b82' }} />
                    </div>
                  </div>
                )}

                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 4, fontSize: 10, textAlign: 'center', color: '#dcd0b8' }}>
                  <div style={{ background: 'rgba(13,10,8,0.75)', borderRadius: 4, padding: '4px 3px', border: '1px solid #2e2315' }}>
                    <div style={{ color: 'var(--text-muted)', fontSize: 9 }}>{lang === 'vi' ? 'Triệu hồi' : 'Summons'}</div>
                    <strong style={{ fontFamily: 'var(--font-mono)' }}>{stats.monstersSummoned}</strong>
                  </div>
                  <div style={{ background: 'rgba(13,10,8,0.75)', borderRadius: 4, padding: '4px 3px', border: '1px solid #2e2315' }}>
                    <div style={{ color: 'var(--text-muted)', fontSize: 9 }}>{lang === 'vi' ? 'Phép / Bẫy' : 'Spell/Trap'}</div>
                    <strong style={{ fontFamily: 'var(--font-mono)' }}>{stats.spellsActivated}/{stats.trapsActivated}</strong>
                  </div>
                  <div style={{ background: 'rgba(13,10,8,0.75)', borderRadius: 4, padding: '4px 3px', border: '1px solid #2e2315' }}>
                    <div style={{ color: 'var(--text-muted)', fontSize: 9 }}>{lang === 'vi' ? 'Tiêu diệt / Rút' : 'Destr/Draw'}</div>
                    <strong style={{ fontFamily: 'var(--font-mono)' }}>{stats.monstersDestroyed}/{stats.cardsDrawn}</strong>
                  </div>
                </div>
              </div>

              {/* Rivals, Best Deck & Economy */}
              <div className="stone-panel" style={{ padding: 11, display: 'flex', flexDirection: 'column', gap: 8, minWidth: 0 }}>
                <div className="gold-title" style={{ fontSize: 12.5 }}>
                  ⚔ {lang === 'vi' ? 'ĐỐI THỦ, BỘ BÀI & KINH TẾ' : 'RIVALS, DECKS & ECONOMY'}
                </div>

                {/* Favorite Rival & Nemesis */}
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6 }}>
                  <div style={{ background: 'rgba(13,10,8,0.8)', border: '1px solid #2b4432', borderRadius: 5, padding: 7, display: 'flex', alignItems: 'center', gap: 7, minWidth: 0 }}>
                    {opponentHighlights.favoriteRival ? (
                      <>
                        <img
                          src={`goat://characters/${opponentHighlights.favoriteRival.character.id}.png`}
                          alt={opponentHighlights.favoriteRival.character.name_en}
                          style={{ width: 36, height: 36, borderRadius: 5, objectFit: 'cover', objectPosition: 'top', border: '1px solid #5ce096', flexShrink: 0 }}
                        />
                        <div style={{ minWidth: 0 }}>
                          <div style={{ fontSize: 9, color: '#7ef2a6', fontWeight: 700 }}>{lang === 'vi' ? 'Bại Tướng Quen' : 'Top Victim'}</div>
                          <div style={{ fontSize: 11, fontWeight: 800, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                            {lang === 'vi' ? opponentHighlights.favoriteRival.character.name_vi : opponentHighlights.favoriteRival.character.name_en}
                          </div>
                          <div style={{ fontSize: 9.5, color: 'var(--text-muted)', fontFamily: 'var(--font-mono)' }}>
                            {opponentHighlights.favoriteRival.wins}W-{opponentHighlights.favoriteRival.losses}L
                          </div>
                        </div>
                      </>
                    ) : (
                      <div style={{ fontSize: 10, color: 'var(--text-muted)' }}>
                        {lang === 'vi' ? 'Chưa có đối thủ bị hạ gục' : 'No rivals defeated yet'}
                      </div>
                    )}
                  </div>

                  <div style={{ background: 'rgba(13,10,8,0.8)', border: '1px solid #4a2828', borderRadius: 5, padding: 7, display: 'flex', alignItems: 'center', gap: 7, minWidth: 0 }}>
                    {opponentHighlights.nemesis ? (
                      <>
                        <img
                          src={`goat://characters/${opponentHighlights.nemesis.character.id}.png`}
                          alt={opponentHighlights.nemesis.character.name_en}
                          style={{ width: 36, height: 36, borderRadius: 5, objectFit: 'cover', objectPosition: 'top', border: '1px solid #ff7a7a', flexShrink: 0 }}
                        />
                        <div style={{ minWidth: 0 }}>
                          <div style={{ fontSize: 9, color: '#ff8e8e', fontWeight: 700 }}>{lang === 'vi' ? 'Kỳ Phùng Địch Thủ' : 'Nemesis'}</div>
                          <div style={{ fontSize: 11, fontWeight: 800, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                            {lang === 'vi' ? opponentHighlights.nemesis.character.name_vi : opponentHighlights.nemesis.character.name_en}
                          </div>
                          <div style={{ fontSize: 9.5, color: 'var(--text-muted)', fontFamily: 'var(--font-mono)' }}>
                            {opponentHighlights.nemesis.wins}W-{opponentHighlights.nemesis.losses}L
                          </div>
                        </div>
                      </>
                    ) : (
                      <div style={{ fontSize: 10, color: 'var(--text-muted)' }}>
                        {lang === 'vi' ? 'Chưa có khắc tinh nào' : 'No nemesis recorded'}
                      </div>
                    )}
                  </div>
                </div>

                {/* Best Deck & Economy Lines */}
                <div style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 11, color: '#dcd0b8', borderTop: '1px solid rgba(111,80,26,0.3)', paddingTop: 6 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}>
                    <span>{lang === 'vi' ? 'Bộ bài thắng nhiều nhất' : 'Best Deck'}</span>
                    <strong style={{ color: 'var(--gold-bright)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      {bestDeck ? `${bestDeck.deckName} (${bestDeck.wins}W/${bestDeck.duels})` : (activeDeck?.name || '—')}
                    </strong>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                    <span>{lang === 'vi' ? 'Tiến độ Chiến Dịch' : 'Campaign Cleared'}</span>
                    <strong style={{ fontFamily: 'var(--font-mono)', color: '#7ef2a6' }}>
                      {opponentHighlights.clearedCount} / {opponentHighlights.totalOpponents}
                    </strong>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                    <span>{lang === 'vi' ? 'Pack đã mở / Mua bài lẻ' : 'Packs Opened / Trader Buys'}</span>
                    <strong style={{ fontFamily: 'var(--font-mono)' }}>
                      {stats.packsOpened} / {stats.traderPurchases}
                    </strong>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                    <span>{lang === 'vi' ? 'Tổng DP Kiếm / Đã Tiêu' : 'Total DP Earned / Spent'}</span>
                    <strong style={{ fontFamily: 'var(--font-mono)', color: '#ffe07d' }}>
                      +{stats.totalDpEarned.toLocaleString()} / -{stats.totalDpSpent.toLocaleString()}
                    </strong>
                  </div>
                </div>
              </div>
            </div>
          </>
        )}

        {subTab === 'cards' && (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: 9 }}>
            {/* Top Cards Analytics */}
            <div className="stone-panel" style={{ padding: 11, display: 'flex', flexDirection: 'column', gap: 8, minWidth: 0 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                <div className="gold-title" style={{ fontSize: 12.5 }}>
                  🃏 {lang === 'vi' ? 'THỐNG KÊ TỪNG LÁ BÀI' : 'CARD PERFORMANCE'}
                </div>
                <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>
                  {(
                    [
                      { id: 'most_used', vi: 'Dùng Nhiều', en: 'Most Used' },
                      { id: 'win_rate', vi: 'Tỉ Lệ Thắng', en: 'Win Rate' },
                      { id: 'most_wins', vi: 'Thắng Nhiều', en: 'Most Wins' },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      className={cardSort === opt.id ? 'btn-gold' : 'btn-stone'}
                      style={{ fontSize: 10, padding: '3px 7px' }}
                      onClick={() => {
                        audio.playSfx('click');
                        setCardSort(opt.id);
                      }}
                    >
                      {lang === 'vi' ? opt.vi : opt.en}
                    </button>
                  ))}
                </div>
              </div>

              {topCards.length === 0 ? (
                <div style={{ fontSize: 11.5, color: 'var(--text-muted)', padding: '20px 6px', textAlign: 'center' }}>
                  {lang === 'vi'
                    ? 'Chưa có thống kê trận đấu cho từng lá bài. Hãy thi đấu một trận để xem bảng xếp hạng!'
                    : 'No card battle stats recorded yet. Finish a duel to populate rankings!'}
                </div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                  {topCards.map((entry, idxRank) => {
                    const r = normalizeRarity(entry.card.rarity);
                    const meta = RARITY_META[r];
                    return (
                      <div
                        key={entry.card.id}
                        onClick={() => {
                          audio.playSfx('click');
                          setInspectCard(entry.card);
                        }}
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          gap: 8,
                          padding: '5px 7px',
                          borderRadius: 5,
                          background: 'rgba(13, 10, 8, 0.84)',
                          border: '1px solid #352918',
                          cursor: 'pointer',
                          minWidth: 0,
                        }}
                      >
                        <span style={{ width: 18, fontFamily: 'var(--font-mono)', fontSize: 11, fontWeight: 800, color: idxRank < 3 ? 'var(--gold-bright)' : 'var(--text-muted)', textAlign: 'center', flexShrink: 0 }}>
                          #{idxRank + 1}
                        </span>
                        <img
                          src={`goat://pics/${entry.card.id}.jpg`}
                          alt={entry.card.name_en}
                          style={{ width: 32, height: 46, borderRadius: 3, objectFit: 'cover', border: `1px solid ${meta.border}`, flexShrink: 0 }}
                        />
                        <div style={{ flex: 1, minWidth: 0 }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
                            <span style={{ fontSize: 11.5, fontWeight: 800, color: '#f3e7cf', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                              {entry.card.name_en}
                            </span>
                            <span className={`badge-tier badge-tier-${r}`} style={{ position: 'static', fontSize: 8.5, flexShrink: 0 }}>
                              {r}
                            </span>
                          </div>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginTop: 3 }}>
                            <div style={{ flex: 1, height: 5, background: '#1a140e', borderRadius: 3, overflow: 'hidden' }}>
                              <div style={{ width: `${entry.winRate}%`, height: '100%', background: entry.winRate >= 50 ? '#5ce096' : '#d89b3c' }} />
                            </div>
                            <span style={{ fontSize: 10, fontFamily: 'var(--font-mono)', color: '#dcd0b8', flexShrink: 0 }}>
                              {entry.winRate}% ({entry.stat.wins}W-{entry.stat.losses}L • {entry.stat.duels} {lang === 'vi' ? 'trận' : 'duels'})
                            </span>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Deck Performance */}
            <div className="stone-panel" style={{ padding: 11, display: 'flex', flexDirection: 'column', gap: 8, minWidth: 0 }}>
              <div className="gold-title" style={{ fontSize: 12.5 }}>
                🏛 {lang === 'vi' ? 'HIỆU SUẤT BỘ BÀI' : 'DECK PERFORMANCE'}
              </div>

              {deckRecords.length === 0 ? (
                <div style={{ fontSize: 11.5, color: 'var(--text-muted)', padding: '20px 6px', textAlign: 'center' }}>
                  {lang === 'vi'
                    ? 'Chưa có thống kê theo bộ bài. Số bộ bài hiện có: ' + profile.decks.length
                    : 'No deck battle records yet. Saved decks: ' + profile.decks.length}
                </div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                  {deckRecords.map((dk) => (
                    <div
                      key={dk.deckId}
                      style={{
                        background: 'rgba(13, 10, 8, 0.84)',
                        border: `1px solid ${dk.deckId === profile.activeDeckId ? 'var(--gold-mid)' : '#352918'}`,
                        borderRadius: 5,
                        padding: '7px 9px',
                        display: 'flex',
                        flexDirection: 'column',
                        gap: 4,
                      }}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
                        <span style={{ fontSize: 12, fontWeight: 800, color: 'var(--gold-bright)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                          {dk.deckName}
                        </span>
                        <span style={{ fontSize: 11, fontFamily: 'var(--font-mono)', color: dk.winRate >= 50 ? '#7ef2a6' : '#ffd07d', fontWeight: 800 }}>
                          {dk.winRate}%
                        </span>
                      </div>
                      <div style={{ height: 5, background: '#1a140e', borderRadius: 3, overflow: 'hidden' }}>
                        <div style={{ width: `${dk.winRate}%`, height: '100%', background: 'linear-gradient(90deg, #b88424, #5ce096)' }} />
                      </div>
                      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 10, color: 'var(--text-muted)', fontFamily: 'var(--font-mono)' }}>
                        <span>{dk.wins}W - {dk.losses}L - {dk.draws}D</span>
                        <span>{dk.duels} {lang === 'vi' ? 'trận' : 'duels'}</span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {subTab === 'collection' && (
          <>
            {/* Collection Tier Breakdown */}
            <div className="stone-panel" style={{ padding: 11, display: 'flex', flexDirection: 'column', gap: 8 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
                <div className="gold-title" style={{ fontSize: 12.5 }}>
                  📖 {lang === 'vi' ? 'PHÂN BỔ BỘ SƯU TẬP & GIÁ TRỊ KHO BÀI' : 'COLLECTION TIERS & TRUNK VALUE'}
                </div>
                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                  <span className="pill pill-blue" style={{ fontSize: 10.5 }}>
                    {collectionBreakdown.unlockedUnique}/{collectionBreakdown.totalUnique} ({collectionBreakdown.pct}%)
                  </span>
                  <span className="pill pill-gold" style={{ fontSize: 10.5 }}>
                    Alt-Art: {collectionBreakdown.unlockedAltArts}/{collectionBreakdown.totalAltArts}
                  </span>
                  <span className="pill" style={{ fontSize: 10.5, borderColor: '#5b4628', color: '#e5d8c0' }}>
                    {lang === 'vi' ? 'Tổng lá:' : 'Copies:'} {collectionBreakdown.totalCopies.toLocaleString()}
                  </span>
                  <span className="pill pill-gold" style={{ fontSize: 10.5 }}>
                    ≈ {collectionBreakdown.estimatedDpValue.toLocaleString()} DP
                  </span>
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: 7 }}>
                {collectionBreakdown.tiers.map((tr) => {
                  const meta = RARITY_META[tr.tier];
                  return (
                    <div
                      key={tr.tier}
                      style={{
                        background: 'rgba(13, 10, 8, 0.84)',
                        border: `1px solid ${meta.border}`,
                        borderRadius: 5,
                        padding: '6px 9px',
                        display: 'flex',
                        flexDirection: 'column',
                        gap: 4,
                      }}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 11 }}>
                        <span style={{ fontWeight: 900, color: meta.color }}>Tier {tr.tier}</span>
                        <span style={{ fontFamily: 'var(--font-mono)', color: '#e5d8c0', fontSize: 10.5 }}>
                          {tr.owned}/{tr.total} ({tr.pct}%)
                        </span>
                      </div>
                      <div style={{ height: 6, background: '#1a140e', borderRadius: 3, overflow: 'hidden' }}>
                        <div style={{ width: `${tr.pct}%`, height: '100%', background: meta.color }} />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Achievements / Medals */}
            <div className="stone-panel" style={{ padding: 11, display: 'flex', flexDirection: 'column', gap: 9 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                  <div className="gold-title" style={{ fontSize: 12.5 }}>
                    🏅 {lang === 'vi' ? 'HUY HIỆU & THÀNH TỰU' : 'ACHIEVEMENTS & MEDALS'}
                  </div>
                  <span className="pill pill-gold" style={{ fontSize: 10.5 }}>
                    {unlockedAchCount} / {achievements.length}
                  </span>
                </div>

                {claimableAchs.length > 0 && (
                  <button
                    className="btn-gold"
                    style={{ fontSize: 11, padding: '5px 12px' }}
                    onClick={() => claimAchievements(claimableAchs)}
                  >
                    🎁 {lang === 'vi'
                      ? `Nhận Tất Cả (${claimableAchs.length}) +${totalClaimableDp.toLocaleString()} DP`
                      : `Claim All (${claimableAchs.length}) +${totalClaimableDp.toLocaleString()} DP`}
                  </button>
                )}
              </div>

              {/* Category & Status Filters */}
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>
                  {(
                    [
                      { id: 'all', vi: 'Tất Cả', en: 'All' },
                      { id: 'combat', vi: '⚔ Chiến Đấu', en: '⚔ Combat' },
                      { id: 'tactics', vi: '🧠 Chiến Thuật', en: '🧠 Tactics' },
                      { id: 'campaign', vi: '🏆 Chiến Dịch', en: '🏆 Campaign' },
                      { id: 'collection', vi: '📖 Sưu Tập', en: '📖 Collection' },
                      { id: 'economy', vi: '💰 Kinh Tế', en: '💰 Economy' },
                    ] as const
                  ).map((cat) => {
                    const cnt = cat.id === 'all'
                      ? achievements.length
                      : achievements.filter((a) => a.category === cat.id).length;
                    return (
                      <button
                        key={cat.id}
                        className={achCategory === cat.id ? 'btn-gold' : 'btn-stone'}
                        style={{ fontSize: 10, padding: '3px 8px' }}
                        onClick={() => {
                          audio.playSfx('click');
                          setAchCategory(cat.id);
                        }}
                      >
                        {lang === 'vi' ? cat.vi : cat.en} ({cnt})
                      </button>
                    );
                  })}
                </div>

                <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>
                  {(
                    [
                      { id: 'all', vi: 'Mọi Trạng Thái', en: 'All' },
                      { id: 'claimable', vi: `Chưa Nhận (${claimableAchs.length})`, en: `Claimable (${claimableAchs.length})` },
                      { id: 'unlocked', vi: 'Đã Mở', en: 'Unlocked' },
                      { id: 'locked', vi: 'Chưa Mở', en: 'Locked' },
                    ] as const
                  ).map((st) => (
                    <button
                      key={st.id}
                      className={achStatus === st.id ? 'btn-gold' : 'btn-stone'}
                      style={{ fontSize: 10, padding: '3px 8px' }}
                      onClick={() => {
                        audio.playSfx('click');
                        setAchStatus(st.id);
                      }}
                    >
                      {lang === 'vi' ? st.vi : st.en}
                    </button>
                  ))}
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(225px, 1fr))', gap: 8 }}>
                {filteredAchievements.map((ach) => {
                  const tierStyle: Record<AchievementTier, { border: string; badgeBg: string; label: string; cardBg: string }> = {
                    bronze: {
                      border: '#a86b32',
                      badgeBg: 'rgba(130, 74, 28, 0.9)',
                      label: 'BRONZE',
                      cardBg: 'linear-gradient(155deg, rgba(95, 55, 22, 0.36), rgba(16, 12, 9, 0.96))',
                    },
                    silver: {
                      border: '#9eb6c7',
                      badgeBg: 'rgba(65, 86, 104, 0.92)',
                      label: 'SILVER',
                      cardBg: 'linear-gradient(155deg, rgba(72, 96, 118, 0.36), rgba(16, 12, 9, 0.96))',
                    },
                    gold: {
                      border: '#f2c14e',
                      badgeBg: 'rgba(128, 86, 16, 0.94)',
                      label: 'GOLD',
                      cardBg: 'linear-gradient(155deg, rgba(118, 80, 18, 0.42), rgba(16, 12, 9, 0.96))',
                    },
                    millennium: {
                      border: '#ffe67a',
                      badgeBg: 'linear-gradient(135deg, #b8297a, #3d6be8, #e69d1e)',
                      label: 'MILLENNIUM',
                      cardBg: 'linear-gradient(145deg, rgba(130, 40, 110, 0.34), rgba(45, 76, 155, 0.24), rgba(16, 12, 9, 0.96))',
                    },
                  };
                  const ts = tierStyle[ach.tier];
                  const isClaimable = ach.unlocked && !ach.claimed;

                  return (
                    <div
                      key={ach.id}
                      className="stone-panel"
                      style={{
                        padding: 9,
                        display: 'flex',
                        flexDirection: 'column',
                        gap: 5,
                        opacity: ach.unlocked ? 1 : 0.65,
                        borderColor: isClaimable ? '#ffe066' : ach.unlocked ? ts.border : '#3a2d1b',
                        boxShadow: isClaimable ? '0 0 12px rgba(255, 224, 102, 0.32)' : undefined,
                        background: ach.unlocked ? ts.cardBg : undefined,
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
                        <span style={{ fontSize: 19 }}>{ach.icon}</span>
                        <div style={{ flex: 1, minWidth: 0 }}>
                          <div style={{ fontSize: 11.5, fontWeight: 800, color: ach.unlocked ? 'var(--gold-bright)' : '#d8ccb4', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                            {lang === 'vi' ? ach.title_vi : ach.title_en}
                          </div>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 5, marginTop: 2 }}>
                            <span
                              style={{
                                fontSize: 8.5,
                                fontWeight: 900,
                                padding: '1px 5px',
                                borderRadius: 3,
                                background: ts.badgeBg,
                                color: '#fff4d6',
                                border: `1px solid ${ts.border}`,
                                letterSpacing: 0.4,
                              }}
                            >
                              {ts.label}
                            </span>
                            <span style={{ fontSize: 9.5, color: ach.claimed ? '#7ef2a6' : isClaimable ? '#ffe066' : 'var(--text-muted)', fontWeight: 700 }}>
                              {ach.claimed
                                ? (lang === 'vi' ? '✓ ĐÃ NHẬN' : '✓ CLAIMED')
                                : isClaimable
                                ? (lang === 'vi' ? '★ SẴN SÀNG NHẬN' : '★ READY')
                                : ach.progressLabel}
                            </span>
                          </div>
                        </div>
                      </div>

                      <div style={{ fontSize: 10, color: 'var(--text-muted)', lineHeight: 1.35 }}>
                        {lang === 'vi' ? ach.desc_vi : ach.desc_en}
                      </div>

                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, marginTop: 'auto', paddingTop: 2 }}>
                        {!ach.unlocked ? (
                          <div style={{ flex: 1, height: 4, background: '#120e0a', borderRadius: 2, overflow: 'hidden' }}>
                            <div style={{ width: `${ach.pct}%`, height: '100%', background: ts.border }} />
                          </div>
                        ) : (
                          <span style={{ fontSize: 10, fontWeight: 700, color: '#ffe08a' }}>
                            +{ach.rewardDp.toLocaleString()} DP
                          </span>
                        )}

                        {isClaimable ? (
                          <button
                            className="btn-gold"
                            style={{ fontSize: 10, padding: '3px 9px' }}
                            onClick={() => claimAchievements([ach])}
                          >
                            {lang === 'vi' ? `Nhận +${ach.rewardDp}` : `Claim +${ach.rewardDp}`}
                          </button>
                        ) : !ach.unlocked ? (
                          <span style={{ fontSize: 9.5, fontFamily: 'var(--font-mono)', color: '#d8c394', flexShrink: 0 }}>
                            +{ach.rewardDp} DP
                          </span>
                        ) : null}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </>
        )}

        {subTab === 'history' && (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: 9 }}>
            {/* Recent 20 Matches */}
            <div className="stone-panel" style={{ padding: 11, display: 'flex', flexDirection: 'column', gap: 8, minWidth: 0 }}>
              <div className="gold-title" style={{ fontSize: 12.5 }}>
                📜 {lang === 'vi' ? 'LỊCH SỬ ĐẤU GẦN ĐÂY (20 TRẬN)' : 'RECENT MATCH HISTORY (20)'}
              </div>
              {stats.recentMatches.length === 0 ? (
                <div style={{ fontSize: 11.5, color: 'var(--text-muted)', padding: '20px 6px', textAlign: 'center' }}>
                  {lang === 'vi'
                    ? 'Chưa có trận đấu nào được ghi nhận.'
                    : 'No duels recorded yet.'}
                </div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                  {stats.recentMatches.map((m, idxM) => {
                    const isWin = m.winner === 'player';
                    const isDraw = m.winner === 'draw';
                    const badgeClass = isWin ? 'pill-green' : isDraw ? 'pill-blue' : 'pill-red';
                    const badgeText = isWin
                      ? (lang === 'vi' ? 'THẮNG' : 'WIN')
                      : isDraw
                      ? (lang === 'vi' ? 'HOÀ' : 'DRAW')
                      : m.winner === 'surrender'
                      ? (lang === 'vi' ? 'ĐẦU HÀNG' : 'SURR')
                      : (lang === 'vi' ? 'THUA' : 'LOSS');
                    return (
                      <div
                        key={`${m.timestamp}_${idxM}`}
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          gap: 8,
                          padding: '6px 8px',
                          background: 'rgba(13, 10, 8, 0.84)',
                          border: '1px solid #352918',
                          borderRadius: 5,
                          minWidth: 0,
                        }}
                      >
                        <img
                          src={`goat://characters/${m.opponentId}.png`}
                          alt={m.opponentName}
                          style={{ width: 34, height: 34, borderRadius: 5, objectFit: 'cover', objectPosition: 'top', border: '1px solid var(--gold-dark)', flexShrink: 0 }}
                        />
                        <div style={{ flex: 1, minWidth: 0 }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 5, flexWrap: 'wrap' }}>
                            <span className={`pill ${badgeClass}`} style={{ fontSize: 9, padding: '1px 6px' }}>
                              {badgeText}
                            </span>
                            <span style={{ fontSize: 11.5, fontWeight: 800, color: '#f3e7cf', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                              vs {m.opponentName}
                            </span>
                            <span style={{ fontSize: 9.5, color: 'var(--gold-mid)' }}>
                              {m.source === 'campaign' ? (lang === 'vi' ? 'Chiến dịch' : 'Campaign') : (lang === 'vi' ? 'Tự do' : 'Free')}
                              {' • '}
                              {m.matchMode ? 'BO3' : 'Single'}
                            </span>
                          </div>
                          <div style={{ fontSize: 10, color: 'var(--text-muted)', marginTop: 2, display: 'flex', justifyContent: 'space-between', gap: 6, flexWrap: 'wrap' }}>
                            <span>🃏 {m.deckName} • LP {m.playerLp}/{m.botLp} • {m.turns}T • Max {m.maxSingleHit.toLocaleString()}</span>
                            <span>{formatShortDate(m.timestamp, lang)}</span>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Head-to-Head Opponent Records */}
            <div className="stone-panel" style={{ padding: 11, display: 'flex', flexDirection: 'column', gap: 8, minWidth: 0 }}>
              <div className="gold-title" style={{ fontSize: 12.5 }}>
                🎯 {lang === 'vi' ? 'THÀNH TÍCH ĐỐI ĐẦU' : 'HEAD-TO-HEAD RECORDS'}
              </div>
              {opponentHighlights.headToHead.length === 0 ? (
                <div style={{ fontSize: 11.5, color: 'var(--text-muted)', padding: '20px 6px', textAlign: 'center' }}>
                  {lang === 'vi'
                    ? 'Chưa có dữ liệu đối đầu với các bài thủ.'
                    : 'No head-to-head records yet.'}
                </div>
              ) : (
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(195px, 1fr))', gap: 7 }}>
                  {opponentHighlights.headToHead.map((h) => (
                    <div
                      key={h.character.id}
                      style={{
                        background: 'rgba(13, 10, 8, 0.84)',
                        border: '1px solid #352918',
                        borderRadius: 5,
                        padding: 7,
                        display: 'flex',
                        alignItems: 'center',
                        gap: 8,
                        minWidth: 0,
                      }}
                    >
                      <img
                        src={`goat://characters/${h.character.id}.png`}
                        alt={h.character.name_en}
                        style={{ width: 38, height: 38, borderRadius: 5, objectFit: 'cover', objectPosition: 'top', border: '1px solid var(--gold-mid)', flexShrink: 0 }}
                      />
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div style={{ fontSize: 11.5, fontWeight: 800, color: 'var(--gold-bright)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                          {lang === 'vi' ? h.character.name_vi : h.character.name_en}
                        </div>
                        <div style={{ fontSize: 10, fontFamily: 'var(--font-mono)', color: '#dcd0b8', marginTop: 1 }}>
                          {h.wins}W - {h.losses}L{h.draws > 0 ? ` - ${h.draws}D` : ''} ({h.winRate}%)
                        </div>
                        <div style={{ height: 4, background: '#1a140e', borderRadius: 2, overflow: 'hidden', marginTop: 3 }}>
                          <div style={{ width: `${h.winRate}%`, height: '100%', background: h.winRate >= 50 ? '#5ce096' : '#e07a5a' }} />
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Card Inspect Modal */}
      {inspectCard && (
        <div className="modal-backdrop" onClick={() => setInspectCard(null)}>
          <div
            className="stone-panel gold-frame"
            onClick={(e) => e.stopPropagation()}
            style={{
              width: 'min(420px, 92vw)',
              height: 'min(540px, 88vh)',
              padding: 10,
              display: 'flex',
              flexDirection: 'column',
              gap: 8,
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexShrink: 0 }}>
              <div className="gold-title" style={{ fontSize: 13 }}>
                {lang === 'vi' ? 'CHI TIẾT THẺ BÀI' : 'CARD DETAILS'}
              </div>
              <button
                className="btn-danger"
                style={{ fontSize: 11, padding: '4px 9px' }}
                onClick={() => setInspectCard(null)}
              >
                ✕
              </button>
            </div>
            <div style={{ flex: 1, minHeight: 0 }}>
              <CardDetailPanel
                card={inspectCard}
                language={lang}
                allowForbidden={profile.settings.allowForbidden}
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
