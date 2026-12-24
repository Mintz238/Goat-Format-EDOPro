// Pieces used by more than one profile tab, and the props every tab gets.
import { dec } from '../../utils/num';
import React from 'react';
import {
  CampaignData,
  CardEntry,
  CatalogData,
  CharacterDef,
  Language,
  ModeDuelStats,
  OpponentRecord,
  PlayerStats,
  ProfileData,
  RecentMatchEntry,
} from '../../types';
import type { JourneyData } from '../../journey/types';
import { CatalogIndex } from '../../utils/deckRules';
import { formatDurationHuman, formatShortDate } from '../../utils/playerStats';
import { clampColorTier, COLOR_TIERS } from '../../utils/rankSystem';
import { Bar, Empty, fmt, L, LOSS, pct, Portrait, Stat, StatGrid, WIN, wl } from './ui';

export type ProfileTab = 'overview' | 'campaign' | 'free' | 'journey' | 'cards' | 'badges';

export interface TabProps {
  profile: ProfileData;
  catalog: CatalogData;
  campaign: CampaignData;
  idx: CatalogIndex;
  journeyData?: JourneyData;
  stats: PlayerStats;
  lang: Language;
  onInspect: (card: CardEntry) => void;
  onGo: (tab: ProfileTab) => void;
  onUpdateProfile: (updater: (p: ProfileData) => ProfileData) => void;
}

export interface ModeView {
  w: number;
  l: number;
  d: number;
  duels: number;
  /** per-mode details (null before the version that records them) */
  m: ModeDuelStats | null;
  /** details cover fewer duels than the win/loss counts */
  partial: boolean;
}

/** Win/loss of a mode from the long-kept counters, plus the newer per-mode details. */
export function modeView(stats: PlayerStats, mode: 'campaign' | 'free_duel'): ModeView {
  const m = stats.modes?.[mode] ?? null;
  const w = Math.max(mode === 'campaign' ? stats.campaignWins : stats.freeDuelWins, m?.wins ?? 0);
  const l = Math.max(mode === 'campaign' ? stats.campaignLosses : stats.freeDuelLosses, m?.losses ?? 0);
  const d = m?.draws ?? 0;
  const duels = w + l + d;
  return { w, l, d, duels, m, partial: !m || m.duels < duels };
}

export function charName(ch: CharacterDef | undefined, id: string, lang: Language): string {
  if (!ch) return id;
  return lang === 'vi' ? ch.name_vi : ch.name_en;
}

/** Combat numbers of one mode. */
export const ModeCombat: React.FC<{ m: ModeDuelStats | null; lang: Language }> = ({ m, lang }) => {
  if (!m || m.duels === 0) {
    return <Empty>{L(lang, 'Chưa có trận nào được ghi chi tiết ở chế độ này.', 'No detailed duels recorded in this mode yet.')}</Empty>;
  }
  const avgTurns = m.turns / m.duels;
  const avgLp = m.wins > 0 ? m.lpLeftOnWins / m.wins : 0;
  return (
    <StatGrid min={112}>
      <Stat icon="💥" label={L(lang, 'Tổng sát thương', 'Damage dealt')} value={fmt(m.damageDealt)} color="#ffe07d" />
      <Stat icon="💔" label={L(lang, 'Sát thương nhận', 'Damage taken')} value={fmt(m.damageTaken)} color="#ff9d8a" />
      <Stat icon="☄" label={L(lang, 'Đòn mạnh nhất', 'Biggest hit')} value={fmt(m.highestHit)} color="#ff9d7a" />
      <Stat icon="⚡" label={L(lang, 'Thắng nhanh nhất', 'Fastest win')} value={m.fastestWinTurns > 0 ? `${m.fastestWinTurns} ${L(lang, 'lượt', m.fastestWinTurns === 1 ? 'turn' : 'turns')}` : '—'} color="#7ef2a6" />
      <Stat icon="⏳" label={L(lang, 'Trận dài nhất', 'Longest duel')} value={`${m.longestTurns} ${L(lang, 'lượt', m.longestTurns === 1 ? 'turn' : 'turns')}`} color="#9ee0ff" />
      <Stat icon="🔄" label={L(lang, 'TB lượt / trận', 'Avg turns')} value={dec(avgTurns)} color="#9ee0ff" />
      <Stat icon="❤" label={L(lang, 'LP TB khi thắng', 'Avg LP on wins')} value={m.wins > 0 ? fmt(avgLp) : '—'} color="#8ef5aa" />
      <Stat icon="⏱" label={L(lang, 'Thời gian đấu', 'Time dueling')} value={formatDurationHuman(m.durationSec, lang)} color="var(--pf-soft, #e5d8c0)" />
      <Stat icon="🌟" label={L(lang, 'Thắng hoàn hảo', 'Flawless wins')} value={m.perfectWins} color="#f5d16c" title="8000 LP" />
      <Stat icon="💎" label={L(lang, 'Lội ngược dòng', 'Clutch wins')} value={m.clutchWins} color="#c9a6ff" title="≤ 2000 LP" />
      <Stat icon="⚡" label={L(lang, 'Thắng chớp nhoáng', 'Blitz wins')} value={m.blitzWins} color="#ffd36e" title="≤ 5" />
      <Stat icon="🏳" label={L(lang, 'Đầu hàng', 'Surrenders')} value={m.surrenders} color="var(--pf-soft, #cdbfa6)" />
      <Stat icon="🐉" label={L(lang, 'Triệu hồi / trận', 'Summons / duel')} value={dec(m.summons / m.duels)} color="#e5c28a" />
      <Stat icon="✨" label={L(lang, 'Phép / Bẫy', 'Spells / Traps')} value={`${m.spells}/${m.traps}`} color="#7fd8c6" />
      <Stat icon="💀" label={L(lang, 'Quái tiêu diệt', 'Destroyed')} value={m.destroyed} color="#ff9e9e" />
      <Stat icon="💰" label={L(lang, 'DP kiếm được', 'DP earned')} value={fmt(m.dpEarned)} color="#ffe07d" />
    </StatGrid>
  );
};

/** Recent matches of one mode. */
export const MatchList: React.FC<{ matches: RecentMatchEntry[]; campaign: CampaignData; lang: Language; max?: number }> = ({
  matches,
  campaign,
  lang,
  max = 12,
}) => {
  if (matches.length === 0) return <Empty>{L(lang, 'Chưa có trận nào.', 'No duels yet.')}</Empty>;
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
      {matches.slice(0, max).map((m, i) => {
        const ch = campaign.characters.find((c) => c.id === m.opponentId);
        const isWin = m.winner === 'player';
        const isDraw = m.winner === 'draw';
        const color = isWin ? WIN : isDraw ? '#7aa7e0' : LOSS;
        const word = isWin
          ? L(lang, 'THẮNG', 'WIN')
          : isDraw
          ? L(lang, 'HOÀ', 'DRAW')
          : m.winner === 'surrender'
          ? L(lang, 'BỎ CUỘC', 'SURR')
          : L(lang, 'THUA', 'LOSS');
        const tier = m.colorTier ? COLOR_TIERS[clampColorTier(m.colorTier)] : null;
        return (
          <div
            key={`${m.timestamp}_${i}`}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 8,
              padding: '4px 7px',
              background: 'var(--pf-box, rgba(13, 10, 8, 0.84))',
              border: '1px solid var(--pf-line, #352918)',
              borderLeft: `3px solid ${color}`,
              borderRadius: 5,
              minWidth: 0,
            }}
          >
            <Portrait id={m.opponentId} size={30} />
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 6, minWidth: 0 }}>
                <span style={{ fontSize: 12, fontWeight: 900, color, flexShrink: 0 }}>{word}</span>
                <span style={{ fontSize: 13, fontWeight: 800, color: 'var(--pf-ink, #f3e7cf)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  {charName(ch, m.opponentName, lang)}
                </span>
                {tier && (
                  <span
                    style={{
                      fontSize: 11,
                      padding: '0 5px',
                      borderRadius: 3,
                      border: `1px solid ${tier.borderColor}`,
                      color: tier.badgeText,
                      background: tier.badgeBg,
                      flexShrink: 0,
                    }}
                  >
                    {lang === 'vi' ? tier.short_vi : tier.short_en}
                  </span>
                )}
                {m.matchMode && <span style={{ fontSize: 11, color: 'var(--gold-mid)', flexShrink: 0 }}>{L(lang, '3 ván', 'Best of 3')}</span>}
              </div>
              <div style={{ fontSize: 12, color: 'var(--text-muted)', display: 'flex', gap: 8, whiteSpace: 'nowrap', overflow: 'hidden' }}>
                <span>LP {fmt(m.playerLp)}–{fmt(m.botLp)}</span>
                <span>{m.turns} {L(lang, 'lượt', 'turns')}</span>
                {m.maxSingleHit > 0 && <span>☄ {fmt(m.maxSingleHit)}</span>}
                {(m.dpEarned ?? 0) > 0 && <span style={{ color: '#e8cf7f' }}>+{fmt(m.dpEarned ?? 0)} DP</span>}
                <span style={{ marginLeft: 'auto', overflow: 'hidden', textOverflow: 'ellipsis' }}>🃏 {m.deckName}</span>
              </div>
            </div>
            <span style={{ fontSize: 11.5, color: 'var(--pf-dim, #9c8d74)', flexShrink: 0, textAlign: 'right' }}>{formatShortDate(m.timestamp, lang)}</span>
          </div>
        );
      })}
    </div>
  );
};

export interface H2H {
  ch: CharacterDef;
  rec: OpponentRecord;
  rate: number;
}

export function headToHead(opponents: Record<string, OpponentRecord>, campaign: CampaignData): H2H[] {
  const out: H2H[] = [];
  for (const ch of campaign.characters) {
    const rec = opponents[ch.id];
    if (!rec || rec.duels <= 0) continue;
    out.push({ ch, rec, rate: pct(rec.wins, rec.duels) });
  }
  return out.sort((a, b) => b.rec.duels - a.rec.duels || b.rec.wins - a.rec.wins);
}

/** Head-to-head records as small cards. */
export const H2HGrid: React.FC<{ list: H2H[]; lang: Language; max?: number }> = ({ list, lang, max = 24 }) => {
  if (list.length === 0) return <Empty>{L(lang, 'Chưa có dữ liệu đối đầu.', 'No head-to-head records yet.')}</Empty>;
  return (
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(168px, 1fr))', gap: 6 }}>
      {list.slice(0, max).map((h) => (
        <div
          key={h.ch.id}
          style={{
            background: 'var(--pf-box, rgba(13, 10, 8, 0.84))',
            border: '1px solid var(--pf-line, #352918)',
            borderRadius: 5,
            padding: 6,
            display: 'flex',
            alignItems: 'center',
            gap: 7,
            minWidth: 0,
          }}
        >
          <Portrait id={h.ch.id} size={34} border={h.rate >= 50 ? '#3f8f5f' : '#8f3f3f'} />
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ fontSize: 13, fontWeight: 800, color: 'var(--gold-bright)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
              {charName(h.ch, h.ch.id, lang)}
            </div>
            <div style={{ fontSize: 12, fontFamily: 'var(--font-mono)', color: 'var(--pf-soft, #dcd0b8)' }}>
              {wl(lang, h.rec.wins, h.rec.losses, h.rec.draws)}
            </div>
            <div style={{ marginTop: 3, display: 'flex' }}>
              <Bar value={h.rate} color={h.rate >= 50 ? WIN : '#e07a5a'} h={4} />
            </div>
          </div>
        </div>
      ))}
    </div>
  );
};

/** Rival picks from a set of opponent records. */
export function rivals(list: H2H[]) {
  const victim = [...list].filter((e) => e.rec.wins > 0).sort((a, b) => b.rec.wins - a.rec.wins || b.rate - a.rate)[0] ?? null;
  const nemesis = [...list].filter((e) => e.rec.losses > 0).sort((a, b) => b.rec.losses - a.rec.losses || a.rate - b.rate)[0] ?? null;
  const regular = list[0] ?? null;
  return { victim, nemesis, regular };
}
