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
import { daysSince, MODE_COLOR } from './profile/ui';
import { computePlaystyleProfile, computeSignatureCard, formatShortDate } from '../utils/playerStats';
import { getNextRankDef, getProfileRp, MAX_RANK } from '../utils/rankSystem';
import { useUi } from '../ui/context';
import { ProfileSide } from '../ui/LobbyThemed';
import { STARTER_ART } from '../ui/LobbyThemed';
import type { IconName } from '../ui/icons';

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

const TAB_ICON: Record<ProfileTab, IconName> = { overview: 'user', campaign: 'crown', free: 'sword', journey: 'compass', cards: 'cards', badges: 'medal' };

export const PlayerInfoView: React.FC<Props> = ({ profile, catalog, campaign, idx, journeyData, onUpdateProfile }) => {
  const lang = profile.settings.language;
  const themed = useUi() !== 'classic';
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

  const side = () => {
    const vi = lang === 'vi';
    const style = computePlaystyleProfile(profile, idx, catalog.total_unique);
    const rank = campaign.ranks.find((r) => r.rank === profile.rank);
    const next = getNextRankDef(profile.rank, campaign.ranks);
    const rp = getProfileRp(profile);
    const from = rank?.min_rp ?? 0;
    const to = next?.min_rp ?? from;
    return (
      <ProfileSide
        lang={lang}
        name={profile.name}
        title={vi ? style.title_vi : style.title_en}
        art={computeSignatureCard(profile, idx)?.card.id ?? STARTER_ART(profile.starterId)}
        rank={profile.rank}
        rankName={(rank ? (vi ? rank.name_vi : rank.name_en) : '').replace(/^.*?[—–-]\s*/, '')}
        rp={profile.rank < MAX_RANK && next ? `${rp}/${to} RP` : `${rp} RP`}
        rpPct={to > from ? ((rp - from) / (to - from)) * 100 : 100}
        since={`${vi ? 'Từ' : 'Since'} ${formatShortDate(profile.createdAt, lang)}, ${daysSince(profile.createdAt)} ${vi ? 'ngày' : daysSince(profile.createdAt) === 1 ? 'day' : 'days'}`}
        tabs={TABS.map((x) => ({ id: x.id, icon: TAB_ICON[x.id], name: vi ? x.vi : x.en, badge: x.id === 'badges' ? claimable.length : 0 }))}
        tab={tab}
        onTab={(id) => {
          audio.playSfx('click');
          go(id as ProfileTab);
        }}
        onRename={(name) => onUpdateProfile((p) => ({ ...p, name }))}
      />
    );
  };

  return (
    <div className={themed ? 'up' : undefined} style={{ display: 'flex', flexDirection: themed ? undefined : 'column', gap: 7, height: '100%', minWidth: 0 }}>
      {themed && side()}
      {!themed && <div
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
      </div>}

      <div key={themed ? tab : 'all'} className="scroll-pane profile-scroll" style={{ display: 'flex', flexDirection: 'column', gap: 9 }}>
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
            className="stone-panel gold-frame u-modal"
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
