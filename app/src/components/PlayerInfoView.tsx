import React, { useMemo, useState } from 'react';
import { CampaignData, CardEntry, CatalogData, ProfileData } from '../types';
import type { JourneyData } from '../journey/types';
import { CatalogIndex } from '../utils/deckRules';
import { AchievementItem, computeAchievements, ensurePlayerStats } from '../utils/playerStats';
import { audio } from '../utils/audio';
import { CardDetailPanel } from './CardDetailPanel';
import { ProfileTab, TabProps } from './profile/common';
import { OverviewTab } from './profile/OverviewTab';
import { CampaignTab } from './profile/CampaignTab';
import { FreeDuelTab } from './profile/FreeDuelTab';
import { JourneyTab } from './profile/JourneyTab';
import { CardsTab } from './profile/CardsTab';
import { BadgesTab } from './profile/BadgesTab';
import { MODE_COLOR } from './profile/ui';

interface Props {
  profile: ProfileData;
  catalog: CatalogData;
  campaign: CampaignData;
  idx: CatalogIndex;
  journeyData?: JourneyData;
  onUpdateProfile: (updater: (p: ProfileData) => ProfileData) => void;
}

const TABS: { id: ProfileTab; icon: string; vi: string; en: string; color?: string }[] = [
  { id: 'overview', icon: '👤', vi: 'Tổng Quan', en: 'Overview' },
  { id: 'campaign', icon: '🏆', vi: 'Chiến Dịch', en: 'Campaign', color: MODE_COLOR.campaign },
  { id: 'free', icon: '⚔', vi: 'Đấu Tự Do', en: 'Free Duel', color: MODE_COLOR.free },
  { id: 'journey', icon: '🧭', vi: 'Hành Trình', en: 'Journey', color: MODE_COLOR.journey },
  { id: 'cards', icon: '🃏', vi: 'Bài & Sưu Tập', en: 'Cards' },
  { id: 'badges', icon: '🏅', vi: 'Thành Tựu', en: 'Badges' },
];

export const PlayerInfoView: React.FC<Props> = ({ profile, catalog, campaign, idx, journeyData, onUpdateProfile }) => {
  const lang = profile.settings.language;
  const [tab, setTab] = useState<ProfileTab>('overview');
  const [inspectCard, setInspectCard] = useState<CardEntry | null>(null);

  const stats = useMemo(() => ensurePlayerStats(profile.stats), [profile.stats]);
  const achievements = useMemo(() => computeAchievements(profile, campaign, catalog), [profile, campaign, catalog]);
  const claimable = useMemo(() => achievements.filter((a) => a.unlocked && !a.claimed), [achievements]);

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
      return { ...p, dp: p.dp + rewardSum, claimedAchievements: Array.from(nextClaimed), stats: nextStats };
    });
  };

  const go = (next: ProfileTab) => {
    setTab(next);
    // a new tab starts at the top
    requestAnimationFrame(() => document.querySelector('.profile-scroll')?.scrollTo({ top: 0 }));
  };

  const tabProps: TabProps = {
    profile,
    catalog,
    campaign,
    idx,
    journeyData,
    stats,
    lang,
    onInspect: (c) => {
      audio.playSfx('click');
      setInspectCard(c);
    },
    onGo: go,
    onUpdateProfile,
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 7, height: '100%', minWidth: 0 }}>
      <div
        className="stone-panel"
        style={{ padding: '5px 7px', display: 'flex', alignItems: 'center', gap: 5, flexShrink: 0, overflowX: 'auto', scrollbarWidth: 'none' }}
      >
        {TABS.map((tb) => {
          const active = tab === tb.id;
          return (
            <button
              key={tb.id}
              className={active ? 'btn-gold' : 'btn-stone'}
              style={{
                fontSize: 11,
                padding: '5px 10px',
                whiteSpace: 'nowrap',
                flexShrink: 0,
                flex: '1 0 auto',
                borderBottom: !active && tb.color ? `2px solid ${tb.color}` : undefined,
              }}
              onClick={() => {
                audio.playSfx('click');
                go(tb.id);
              }}
            >
              {tb.icon} {lang === 'vi' ? tb.vi : tb.en}
              {tb.id === 'badges' && claimable.length > 0 && (
                <span style={{ marginLeft: 5, padding: '0 5px', borderRadius: 9, background: '#ffd54f', color: '#1b1307', fontSize: 9.5, fontWeight: 900 }}>
                  +{claimable.length}
                </span>
              )}
            </button>
          );
        })}
      </div>

      <div className="scroll-pane profile-scroll" style={{ display: 'flex', flexDirection: 'column', gap: 9 }}>
        {tab === 'overview' && <OverviewTab {...tabProps} claimable={claimable} onClaimAll={() => claimAchievements(claimable)} />}
        {tab === 'campaign' && <CampaignTab {...tabProps} />}
        {tab === 'free' && <FreeDuelTab {...tabProps} />}
        {tab === 'journey' && <JourneyTab {...tabProps} />}
        {tab === 'cards' && <CardsTab {...tabProps} />}
        {tab === 'badges' && (
          <BadgesTab {...tabProps} achievements={achievements} claimableAchs={claimable} claimAchievements={claimAchievements} />
        )}
      </div>

      {inspectCard && (
        <div className="modal-backdrop" onClick={() => setInspectCard(null)}>
          <div
            className="stone-panel gold-frame"
            onClick={(e) => e.stopPropagation()}
            style={{ width: 'min(420px, 92%)', height: 'min(540px, 88%)', padding: 10, display: 'flex', flexDirection: 'column', gap: 8 }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexShrink: 0 }}>
              <div className="gold-title" style={{ fontSize: 13 }}>
                {lang === 'vi' ? 'CHI TIẾT THẺ BÀI' : 'CARD DETAILS'}
              </div>
              <button className="btn-danger" style={{ fontSize: 11, padding: '4px 9px' }} onClick={() => setInspectCard(null)}>
                ✕
              </button>
            </div>
            <div style={{ flex: 1, minHeight: 0 }}>
              <CardDetailPanel card={inspectCard} language={lang} allowForbidden={profile.settings.allowForbidden} />
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
