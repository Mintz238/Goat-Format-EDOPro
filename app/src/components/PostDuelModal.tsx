import { numLang } from '../utils/num';
import React from 'react';
import { CharacterDef, ColorTier, DuelResult, Language, MysteryDeckDef, ProfileData, PulledCard, RankDef } from '../types';
import { UI_TEXT } from '../i18n';
import { CatalogIndex } from '../utils/deckRules';
import { COLOR_TIERS, getNextRankDef, getProfileRp, MAX_RANK, MilestoneRewardGrant } from '../utils/rankSystem';
import { audio } from '../utils/audio';
import { computeSignatureCard } from '../utils/playerStats';
import { useUi } from '../ui/context';
import { ResultThemed } from '../ui/DuelFlowThemed';
import { STARTER_ART } from '../ui/LobbyThemed';
import { CardTile } from './CardTile';
import { missingPic } from '../utils/missingPic';
import { botLabel } from '../utils/botMode';

export interface DpBreakdownLine {
  label_vi: string;
  label_en: string;
  amount: number;
}

export interface PostDuelSummaryData {
  character: CharacterDef;
  source: 'campaign' | 'free_duel';
  matchMode: boolean;
  colorTier?: ColorTier;
  mysteryDeckUsed?: MysteryDeckDef;
  mysteryDeckChoice?: string | 'random';
  result: DuelResult;
  dpEarned: number;
  dpBreakdown: DpBreakdownLine[];
  prizeCards: PulledCard[];
  canReroll: boolean;
  rankedUpTo: number | null;
  demotedTo?: number | null;
  rpDelta?: number;
  prevRp?: number;
  nextRp?: number;
  unlockedPacks: string[];
  milestoneGrants?: MilestoneRewardGrant[];
  evolvedToTier?: ColorTier | null;
}

interface Props {
  summary: PostDuelSummaryData;
  profile: ProfileData;
  ranks: RankDef[];
  idx: CatalogIndex;
  onReroll: () => void;
  onRematch: () => void;
  onWatchReplay: () => void;
  onClose: () => void;
}

function formatDuration(sec: number | undefined): string {
  if (!sec || sec <= 0) return '00:10';
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

function getDuelTitle(result: DuelResult, lang: Language): { label: string; color: string } {
  const isWin = result.winner === 'player';
  if (isWin) {
    if (result.player_lp >= 8000 && !result.bot_wins) {
      return {
        label: lang === 'vi' ? '★ Không mất một điểm LP' : '★ Not a scratch',
        color: '#ffe67a',
      };
    }
    if (result.turns > 0 && result.turns <= 5) {
      return {
        label: lang === 'vi' ? '⚡ Thắng chớp nhoáng' : '⚡ Blitz victory',
        color: '#8ce6ff',
      };
    }
    if (result.player_lp > 0 && result.player_lp <= 2000) {
      return {
        label: lang === 'vi' ? '🔥 Lội ngược dòng' : '🔥 Clutch comeback',
        color: '#ff9666',
      };
    }
    if (result.max_single_hit >= 3000) {
      return {
        label: lang === 'vi' ? '💥 Đòn đánh hủy diệt' : '💥 Devastating hit',
        color: '#ffa8e6',
      };
    }
    return {
      label: lang === 'vi' ? '⚔ Thắng bằng bản lĩnh' : '⚔ A true duelist',
      color: '#f5d16c',
    };
  }
  if (result.winner === 'draw') {
    return {
      label: lang === 'vi' ? '⚖ Bất phân thắng bại' : '⚖ Nobody gave way',
      color: '#9ed4ff',
    };
  }
  return {
    label: lang === 'vi' ? '🛡 Đã đấu hết mình' : '🛡 Fought to the end',
    color: '#ff9e9e',
  };
}

export const PostDuelModal: React.FC<Props> = ({
  summary,
  profile,
  ranks,
  idx,
  onReroll,
  onRematch,
  onWatchReplay,
  onClose,
}) => {
  const lang = profile.settings.language;
  const t = UI_TEXT[lang];
  const themed = useUi() !== 'classic';
  const {
    result,
    dpBreakdown,
    dpEarned,
    prizeCards,
    canReroll,
    source,
    rankedUpTo,
    demotedTo,
    rpDelta = 0,
    prevRp,
    nextRp,
    unlockedPacks,
    character,
    milestoneGrants = [],
    evolvedToTier,
    mysteryDeckUsed,
  } = summary;
  const titleBadge = getDuelTitle(result, lang);
  const canRematchBtn = source === 'free_duel' || (!demotedTo || profile.rank >= character.rank);

  const curRankDef = ranks.find((r) => r.rank === profile.rank);
  const nextRankDef = getNextRankDef(profile.rank, ranks);
  const rp = getProfileRp(profile);
  const curMinRp = curRankDef?.min_rp ?? 0;
  const nextMinRp = nextRankDef?.min_rp ?? curMinRp;
  const rankPct =
    nextRankDef && nextMinRp > curMinRp
      ? Math.max(0, Math.min(100, Math.round(((rp - curMinRp) / (nextMinRp - curMinRp)) * 100)))
      : 100;
  const hasReplay = Boolean(result.replay_file && result.replay_file.trim().length > 0);

  const statItems: { label: string; val: string; color?: string }[] = [
    {
      label: lang === 'vi' ? 'LP cuối, bạn / địch' : 'Final LP, you / foe',
      val: `${result.player_lp} / ${result.bot_lp}`,
      color: result.player_lp >= result.bot_lp ? '#8ef5aa' : '#ff9898',
    },
    { label: t.turns, val: String(result.turns || 0) },
    { label: lang === 'vi' ? 'Thời lượng' : 'Duration', val: formatDuration(result.duration_sec) },
    { label: t.damageDealt, val: result.damage_dealt.toLocaleString(numLang.id), color: '#ffe07d' },
    { label: t.maxHit, val: result.max_single_hit.toLocaleString(numLang.id) },
    {
      label: lang === 'vi' ? 'Quái đã triệu hồi' : 'Monsters summoned',
      val: String(result.monsters_summoned ?? 0),
    },
    {
      label: lang === 'vi' ? 'Phép / Bẫy đã dùng' : 'Spells / Traps used',
      val: `${result.spells_activated ?? 0} / ${result.traps_activated ?? 0}`,
    },
    {
      label: lang === 'vi' ? 'Quái địch đã hạ' : 'Monsters destroyed',
      val: String(result.monsters_destroyed ?? 0),
    },
  ];

  // a best of three shows its score: 2–1
  const score = (result.player_wins || 0) + (result.bot_wins || 0) > 1 ? ` ${result.player_wins}–${result.bot_wins}` : '';

  if (themed) {
    const name = lang === 'vi' ? character.name_vi : character.name_en;
    const news: React.ComponentProps<typeof ResultThemed>['news'] = [];
    if (rankedUpTo)
      news.push({ key: 'up', tone: 'good', text: `${t.rankUpBanner} ${t.rank} ${rankedUpTo}${unlockedPacks.length ? `. ${t.unlockedPacksBanner} ${unlockedPacks.join(', ')}` : ''}` });
    if (demotedTo)
      news.push({
        key: 'down',
        tone: 'bad',
        text: lang === 'vi' ? `Xuống hạng ${demotedTo}. Khu vực và pack hạng cao tạm khoá tới khi bạn đủ RP.` : `Down to rank ${demotedTo}. Higher areas and packs stay locked until you climb back.`,
      });
    if (evolvedToTier) {
      const tier = COLOR_TIERS[evolvedToTier];
      news.push({
        key: 'tier',
        tone: 'good',
        text: lang === 'vi' ? `${name} mạnh lên bậc ${tier.short_vi}. Bậc trước đã mở trong Đấu tự do.` : `${name} grew to ${tier.short_en}. The previous level is open in Free Duel.`,
      });
    }
    if (milestoneGrants.length) {
      const dp = milestoneGrants.reduce((s, g) => s + g.dp + g.refundDp, 0).toLocaleString(numLang.id);
      const cards = milestoneGrants.flatMap((g) => g.cards).map((c) => idx.byId.get(c.baseId)?.name_en ?? c.baseId);
      news.push({ key: 'gift', tone: 'gift', text: `${lang === 'vi' ? 'Quà lên hạng' : 'Rank gift'}: +${dp} DP${cards.length ? `, ${cards.join(', ')}` : ''}` });
    }
    return (
      <div className="modal-backdrop ux-bg">
        <ResultThemed
          lang={lang}
          result={result.winner === 'player' ? 'win' : result.winner === 'bot' ? 'loss' : result.winner === 'draw' ? 'draw' : 'closed'}
          title={result.winner === 'player' ? (lang === 'vi' ? 'Chiến thắng' : 'Victory') + score : result.winner === 'bot' ? (lang === 'vi' ? 'Thất bại' : 'Defeat') + score : result.winner === 'draw' ? (lang === 'vi' ? 'Hoà' : 'Draw') : lang === 'vi' ? 'Trận đã dừng' : 'Duel ended'}
          grade={titleBadge.label.replace(/^[^\p{L}]+/u, '')}
          foe={{ id: character.id, name: mysteryDeckUsed ? `${name} (${lang === 'vi' ? mysteryDeckUsed.name_vi : mysteryDeckUsed.name_en})` : name }}
          art={computeSignatureCard(profile, idx)?.card.id ?? STARTER_ART(profile.starterId)}
          dp={dpEarned}
          dpLines={dpBreakdown.map((l) => ({ label: lang === 'vi' ? l.label_vi : l.label_en, amount: l.amount }))}
          rp={
            source === 'campaign'
              ? {
                  delta: rpDelta,
                  name: `${t.rank} ${profile.rank}/${MAX_RANK}`,
                  pct: rankPct,
                  text: profile.rank < MAX_RANK && nextRankDef ? `${rp}/${nextMinRp} RP` : `${rp} RP`,
                }
              : null
          }
          news={news}
          prizes={prizeCards.map((pc, i) => {
            const card = idx.byId.get(pc.baseId);
            return {
              key: `${pc.id}_${i}`,
              name: card?.name_en ?? '',
              note: `${pc.rarity}${pc.isAltArt ? ' Alt' : ''}, ${pc.fromOpponent ? `${lang === 'vi' ? 'từ' : 'from'} ${name}` : lang === 'vi' ? 'ngẫu nhiên' : 'random'}`,
              high: pc.rarity === 'SSS' || pc.rarity === 'SS' || pc.rarity === 'S',
              fresh: pc.isNew,
              tile: card ? <CardTile card={card} artId={pc.id} rarityOverride={pc.rarity} allowForbidden language={lang} jitterIndex={i} /> : null,
            };
          })}
          onReroll={
            canReroll && prizeCards.length > 0
              ? () => {
                  audio.playSfx('pack_open');
                  onReroll();
                }
              : null
          }
          stats={statItems}
          rematch={
            canRematchBtn
              ? () => {
                  audio.playSfx('click');
                  onRematch();
                }
              : null
          }
          replay={
            hasReplay
              ? () => {
                  audio.playSfx('click');
                  onWatchReplay();
                }
              : null
          }
          onClose={() => {
            audio.playSfx('click');
            onClose();
          }}
          texts={{ rematch: t.rematchBtn, replay: t.watchReplayShort, next: t.continueBtn }}
        />
      </div>
    );
  }

  return (
    <div className="modal-backdrop">
      <div
        className="stone-panel gold-frame u-modal ui-end"
        style={{
          width: 'min(760px, 95%)',
          maxHeight: '92%',
          padding: 14,
          display: 'flex',
          flexDirection: 'column',
          gap: 10,
          overflow: 'hidden',
        }}
      >
        {/* Header Banner */}
        <div style={{ textAlign: 'center', flexShrink: 0 }}>
          <div
            className="gold-title"
            style={{
              fontSize: 19,
              color:
                result.winner === 'player'
                  ? '#ffe07d'
                  : result.winner === 'draw'
                  ? '#9ed4ff'
                  : '#ff8e8e',
            }}
          >
            {result.winner === 'player'
              ? t.postDuelVictory
              : result.winner === 'bot'
              ? t.postDuelDefeat
              : result.winner === 'draw'
              ? t.postDuelDraw
              : t.postDuelClosed}
          </div>
          <div style={{ fontSize: 11.5, marginTop: 3, display: 'flex', justifyContent: 'center', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            <span style={{ color: 'var(--text-muted)' }}>
              vs <strong style={{ color: '#f3e7cf' }}>{lang === 'vi' ? character.name_vi : character.name_en}</strong>
            </span>
            {mysteryDeckUsed && (
              <span className="pill" style={{ background: 'rgba(130, 50, 200, 0.35)', borderColor: '#d88cff', color: '#f2ccff', fontSize: 10.5 }}>
                🃏 {lang === 'vi' ? mysteryDeckUsed.name_vi : mysteryDeckUsed.name_en}
              </span>
            )}
            {source === 'campaign' && (
              <span
                className={`pill ${rpDelta >= 0 ? 'pill-green' : 'pill-red'}`}
                style={{ fontSize: 10.5, fontWeight: 800 }}
              >
                {rpDelta >= 0 ? `+${rpDelta}` : rpDelta} RP ({prevRp ?? rp} → {nextRp ?? rp})
              </span>
            )}
            <span
              className="pill"
              style={{
                background: 'rgba(20, 15, 10, 0.9)',
                borderColor: titleBadge.color,
                color: titleBadge.color,
                fontSize: 10.5,
              }}
            >
              {titleBadge.label}
            </span>
          </div>
        </div>

        {/* Rank Up Banner */}
        {rankedUpTo && (
          <div
            className="stone-panel"
            style={{
              padding: '7px 12px',
              background: 'rgba(180, 128, 25, 0.24)',
              borderColor: 'var(--gold-bright)',
              textAlign: 'center',
              flexShrink: 0,
            }}
          >
            <span style={{ fontWeight: 800, color: 'var(--gold-bright)', fontSize: 13 }}>
              ★ {t.rankUpBanner} {t.rank} {rankedUpTo} ★
            </span>
            {unlockedPacks.length > 0 && (
              <span style={{ fontSize: 11, color: '#fff0c2', marginLeft: 10 }}>
                {t.unlockedPacksBanner} <strong>{unlockedPacks.join(', ')}</strong>
              </span>
            )}
          </div>
        )}

        {/* Demotion Warning Banner */}
        {demotedTo && (
          <div
            className="stone-panel"
            style={{
              padding: '7px 12px',
              background: 'rgba(175, 32, 46, 0.28)',
              borderColor: '#ff5c6c',
              textAlign: 'center',
              flexShrink: 0,
            }}
          >
            <span style={{ fontWeight: 800, color: '#ff9ca6', fontSize: 12.5 }}>
              ▼ {lang === 'vi' ? `GIÁNG HẠNG XUỐNG HẠNG ${demotedTo}! Khu vực & Pack hạng cao tạm khóa cho đến khi bạn leo lại đủ RP.` : `DEMOTED TO RANK ${demotedTo}! Higher-rank areas & packs are locked until you climb back.`}
            </span>
          </div>
        )}

        {/* Opponent Evolved Color Tier Notice */}
        {evolvedToTier && (
          <div
            className="stone-panel"
            style={{
              padding: '5px 10px',
              background: COLOR_TIERS[evolvedToTier].badgeBg,
              borderColor: COLOR_TIERS[evolvedToTier].borderColor,
              textAlign: 'center',
              fontSize: 11,
              fontWeight: 700,
              color: COLOR_TIERS[evolvedToTier].badgeText,
              flexShrink: 0,
            }}
          >
            ⬆ {lang === 'vi'
              ? `${character.name_vi} đã tiến hóa lên bậc ${COLOR_TIERS[evolvedToTier].name_vi} (${botLabel(profile.settings.botMode, COLOR_TIERS[evolvedToTier].difficulty, lang)}) và mở khóa bậc trước trong Đấu Tự Do!`
              : `${character.name_en} evolved to ${COLOR_TIERS[evolvedToTier].name_en} (${botLabel(profile.settings.botMode, COLOR_TIERS[evolvedToTier].difficulty, lang)}) and unlocked the previous tier in Free Duel!`}
          </div>
        )}

        {/* One-time Milestone Rewards */}
        {milestoneGrants.length > 0 && (
          <div
            className="stone-panel"
            style={{
              padding: '7px 10px',
              background: 'rgba(42, 118, 212, 0.20)',
              borderColor: '#6ec4ff',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 10,
              flexWrap: 'wrap',
              flexShrink: 0,
            }}
          >
            <div style={{ fontSize: 11.5, fontWeight: 800, color: '#a8dcff' }}>
              🎁 {lang === 'vi' ? 'QUÀ VƯỢT MỐC (1 LẦN DUY NHẤT):' : 'ONE-TIME RANK MILESTONE REWARD:'}{' '}
              <span style={{ color: '#ffe47a' }}>
                +{milestoneGrants.reduce((s, g) => s + g.dp + g.refundDp, 0).toLocaleString(numLang.id)} DP
              </span>
            </div>
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
              {milestoneGrants.flatMap((g) => g.cards).map((mc, mi) => (
                <span key={`${mc.id}_${mi}`} className="pill pill-gold" style={{ fontSize: 10, padding: '2px 7px' }}>
                  [{mc.rarity}] {idx.byId.get(mc.baseId)?.name_en || mc.baseId}
                  {mc.refundedDp > 0 ? ` (+${mc.refundedDp} DP)` : ''}
                </span>
              ))}
            </div>
          </div>
        )}

        {/* 2-Column Body */}
        <div
          className="scroll-pane"
          style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}
        >
          {/* Left: DP Breakdown + Prize Card + Rank Bar */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            <div className="stone-panel" style={{ padding: 10 }}>
              <div style={{ fontSize: 11.5, fontWeight: 800, color: 'var(--gold-bright)', marginBottom: 6 }}>
                {lang === 'vi' ? 'PHÂN TÍCH THƯỞNG DP' : 'DP REWARD BREAKDOWN'} ({dpBreakdown.length})
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 11.5, maxHeight: 165, overflowY: 'auto', paddingRight: 4 }}>
                {dpBreakdown.map((line, i) => (
                  <div key={i} style={{ display: 'flex', justifyContent: 'space-between', gap: 8, color: '#dcd0b8' }}>
                    <span>{lang === 'vi' ? line.label_vi : line.label_en}</span>
                    <strong style={{ color: '#ffe07d', flexShrink: 0 }}>+{line.amount} DP</strong>
                  </div>
                ))}
              </div>
              <div
                style={{
                  borderTop: '1px solid #3f311c',
                  paddingTop: 5,
                  marginTop: 5,
                  display: 'flex',
                  justifyContent: 'space-between',
                  fontSize: 13,
                  fontWeight: 800,
                  color: 'var(--gold-bright)',
                }}
              >
                <span>{lang === 'vi' ? 'Tổng DP Nhận Được' : 'Total DP Earned'}</span>
                <span>+{dpEarned} DP</span>
              </div>
            </div>

            {prizeCards.length > 0 && (
              <div className="stone-panel" style={{ padding: 8, display: 'flex', flexDirection: 'column', gap: 6 }}>
                <div style={{ fontSize: 10, color: 'var(--gold-mid)', fontWeight: 700, display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
                  <span>{t.cardDropTitle} ({prizeCards.length})</span>
                  {canReroll && (
                    <button
                      className="btn-stone"
                      style={{ fontSize: 10, padding: '2px 8px', borderColor: '#f5d16c', color: '#ffe67a' }}
                      onClick={() => {
                        audio.playSfx('pack_open');
                        onReroll();
                      }}
                    >
                      🎲 {lang === 'vi' ? 'Roll Lại (1 lần)' : 'Re-roll (1x)'}
                    </button>
                  )}
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: prizeCards.length >= 4 ? '1fr 1fr' : '1fr', gap: 6 }}>
                  {prizeCards.map((pc, pi) => (
                    <div key={`${pc.id}_${pi}`} style={{ display: 'flex', gap: 7, alignItems: 'center', minWidth: 0 }}>
                      <div className={`card-tile tier-${pc.rarity}`} style={{ width: 40, flexShrink: 0 }}>
                        <img src={`goat://pics/${pc.id}.jpg`} alt="" onError={missingPic} />
                        <div className={`badge-tier badge-tier-${pc.rarity}`}>{pc.rarity}</div>
                      </div>
                      <div style={{ minWidth: 0, flex: 1 }}>
                        <div style={{ fontSize: 11, fontWeight: 800, color: 'var(--gold-bright)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                          {idx.byId.get(pc.baseId)?.name_en || ''}
                        </div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 4, marginTop: 2, flexWrap: 'wrap' }}>
                          <span
                            className={pc.fromOpponent ? 'pill pill-gold' : 'pill pill-blue'}
                            style={{ fontSize: 8.5, padding: '1px 5px' }}
                          >
                            {pc.fromOpponent
                              ? `${lang === 'vi' ? 'Từ' : 'From'} ${character.name_en}`
                              : lang === 'vi' ? 'Ngẫu nhiên' : 'Random'}
                          </span>
                          <span style={{ fontSize: 9.5, color: 'var(--text-muted)' }}>
                            {pc.rarity}{pc.isAltArt ? ` • ALT` : ''}
                          </span>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="stone-panel" style={{ padding: 9 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11, marginBottom: 4 }}>
                <span style={{ color: 'var(--text-muted)' }}>
                  {t.rank} {profile.rank}/{MAX_RANK} • {curRankDef ? (lang === 'vi' ? curRankDef.name_vi : curRankDef.name_en) : ''}
                </span>
                <strong style={{ color: 'var(--gold-bright)' }}>
                  {profile.rank < MAX_RANK && nextRankDef ? `${rp}/${nextMinRp} RP` : `${rp} RP (MAX)`}
                </strong>
              </div>
              <div style={{ height: 7, background: '#0e0b08', borderRadius: 4, overflow: 'hidden', border: '1px solid #3f311c' }}>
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

          {/* Right: Telemetry Stats Grid */}
          <div className="stone-panel" style={{ padding: 10, display: 'flex', flexDirection: 'column', gap: 6 }}>
            <div style={{ fontSize: 11.5, fontWeight: 800, color: 'var(--gold-bright)' }}>
              {t.duelStats.toUpperCase()}
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6 }}>
              {statItems.map((st, i) => (
                <div
                  key={i}
                  style={{
                    background: 'rgba(14, 11, 8, 0.78)',
                    border: '1px solid #332717',
                    borderRadius: 5,
                    padding: '6px 8px',
                  }}
                >
                  <div style={{ fontSize: 9.5, color: 'var(--text-muted)' }}>{st.label}</div>
                  <div style={{ fontSize: 13.5, fontWeight: 800, color: st.color || '#f4ead2', marginTop: 1 }}>
                    {st.val}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Footer Action Buttons */}
        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, flexShrink: 0 }}>
          {canRematchBtn && (
            <button
              className="btn-stone"
              style={{ fontSize: 12, padding: '7px 14px' }}
              onClick={() => {
                audio.playSfx('click');
                onRematch();
              }}
            >
              ⚔ {t.rematchBtn}
            </button>
          )}
          <button
            className="btn-stone"
            style={{ fontSize: 12, padding: '7px 14px' }}
            disabled={!hasReplay}
            onClick={() => {
              audio.playSfx('click');
              onWatchReplay();
            }}
          >
            ▶ {t.watchReplayShort}
          </button>
          <button
            className="btn-gold"
            style={{ fontSize: 12, padding: '7px 20px' }}
            onClick={() => {
              audio.playSfx('click');
              onClose();
            }}
          >
            {t.continueBtn}
          </button>
        </div>
      </div>
    </div>
  );
};
