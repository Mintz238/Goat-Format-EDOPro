import { numLang } from '../../utils/num';
import { Ico } from '../../ui/icons';
import React, { useMemo, useState } from 'react';
import { AchievementCategory, AchievementItem, AchievementTier } from '../../utils/playerStats';
import { audio } from '../../utils/audio';
import { TabProps } from './common';
import { useUi } from '../../ui/context';
import { L, lead } from './ui';

export const BadgesTab: React.FC<
  TabProps & { achievements: AchievementItem[]; claimableAchs: AchievementItem[]; claimAchievements: (items: AchievementItem[]) => void }
> = ({ lang, achievements, claimableAchs, claimAchievements }) => {
  const [achCategory, setAchCategory] = useState<'all' | AchievementCategory>('all');
  const [achStatus, setAchStatus] = useState<'all' | 'claimable' | 'unlocked' | 'locked'>('all');
  const unlockedAchCount = achievements.filter((a) => a.unlocked).length;
  const totalClaimableDp = claimableAchs.reduce((sum, a) => sum + a.rewardDp, 0);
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

  return (
    <>
            {/* Achievements / Medals */}
            <div className="stone-panel" style={{ padding: 11, display: 'flex', flexDirection: 'column', gap: 9 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                  <div className="gold-title" style={{ fontSize: 13.5 }}>
                    <Ico e="🏅" />{' '}{lang === 'vi' ? 'HUY HIỆU & THÀNH TỰU' : 'ACHIEVEMENTS & MEDALS'}
                  </div>
                  <span className="pill pill-gold" style={{ fontSize: 12.5 }}>
                    {unlockedAchCount} / {achievements.length}
                  </span>
                </div>

                {claimableAchs.length > 0 && (
                  <button
                    className="btn-gold"
                    style={{ fontSize: 13, padding: '5px 12px' }}
                    onClick={() => claimAchievements(claimableAchs)}
                  >
                    <Ico e="🎁" />{' '}{lang === 'vi'
                      ? `Nhận Tất Cả (${claimableAchs.length}) +${totalClaimableDp.toLocaleString(numLang.id)} DP`
                      : `Claim All (${claimableAchs.length}) +${totalClaimableDp.toLocaleString(numLang.id)} DP`}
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
                      { id: 'journey', vi: '🧭 Hành Trình', en: '🧭 Journey' },
                      { id: 'collection', vi: '📖 Sưu Tập', en: '📖 Collection' },
                      { id: 'economy', vi: '💰 Kinh Tế', en: '💰 Economy' },
                      { id: 'worlds', vi: '🌍 Thế Giới', en: '🌍 Worlds' },
                    ] as const
                  ).map((cat) => {
                    const cnt = cat.id === 'all'
                      ? achievements.length
                      : achievements.filter((a) => a.category === cat.id).length;
                    return (
                      <button
                        key={cat.id}
                        className={achCategory === cat.id ? 'btn-gold' : 'btn-stone'}
                        style={{ fontSize: 12, padding: '3px 8px' }}
                        onClick={() => {
                          audio.playSfx('click');
                          setAchCategory(cat.id);
                        }}
                      >
                        {lead(lang === 'vi' ? cat.vi : cat.en)} ({cnt})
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
                      style={{ fontSize: 12, padding: '3px 8px' }}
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
                      label: L(lang, 'Đồng', 'Bronze'),
                      cardBg: 'linear-gradient(155deg, rgba(95, 55, 22, 0.36), var(--pf-box, rgba(16, 12, 9, 0.96)))',
                    },
                    silver: {
                      border: '#9eb6c7',
                      badgeBg: 'rgba(65, 86, 104, 0.92)',
                      label: L(lang, 'Bạc', 'Silver'),
                      cardBg: 'linear-gradient(155deg, rgba(72, 96, 118, 0.36), var(--pf-box, rgba(16, 12, 9, 0.96)))',
                    },
                    gold: {
                      border: '#f2c14e',
                      badgeBg: 'rgba(128, 86, 16, 0.94)',
                      label: L(lang, 'Vàng', 'Gold'),
                      cardBg: 'linear-gradient(155deg, rgba(118, 80, 18, 0.42), var(--pf-box, rgba(16, 12, 9, 0.96)))',
                    },
                    millennium: {
                      border: '#ffe67a',
                      badgeBg: 'linear-gradient(135deg, #b8297a, #3d6be8, #e69d1e)',
                      label: L(lang, 'Ngàn Năm', 'Millennium'),
                      cardBg: 'linear-gradient(145deg, rgba(130, 40, 110, 0.34), rgba(45, 76, 155, 0.24), var(--pf-box, rgba(16, 12, 9, 0.96)))',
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
                        borderColor: isClaimable ? '#ffe066' : ach.unlocked ? ts.border : 'var(--pf-line, #3a2d1b)',
                        boxShadow: isClaimable ? '0 0 12px rgba(255, 224, 102, 0.32)' : undefined,
                        background: ach.unlocked ? ts.cardBg : undefined,
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
                        <span style={{ fontSize: 22 }}><Ico e={ach.icon} /></span>
                        <div style={{ flex: 1, minWidth: 0 }}>
                          <div style={{ fontSize: 13, fontWeight: 800, color: ach.unlocked ? 'var(--gold-bright)' : 'var(--pf-soft, #d8ccb4)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                            {lang === 'vi' ? ach.title_vi : ach.title_en}
                          </div>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 5, marginTop: 2 }}>
                            <span
                              style={{
                                fontSize: 11,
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
                            <span style={{ fontSize: 12, color: ach.claimed ? '#7ef2a6' : isClaimable ? '#ffe066' : 'var(--text-muted)', fontWeight: 700 }}>
                              {ach.claimed
                                ? (lang === 'vi' ? '✓ Đã nhận' : '✓ Claimed')
                                : isClaimable
                                ? (lang === 'vi' ? 'Nhận được rồi' : 'Ready')
                                : ach.progressLabel}
                            </span>
                          </div>
                        </div>
                      </div>

                      <div style={{ fontSize: 12, color: 'var(--text-muted)', lineHeight: 1.35 }}>
                        {lang === 'vi' ? ach.desc_vi : ach.desc_en}
                      </div>

                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, marginTop: 'auto', paddingTop: 2 }}>
                        {!ach.unlocked ? (
                          <div style={{ flex: 1, height: 4, background: 'var(--pf-well, #120e0a)', borderRadius: 2, overflow: 'hidden' }}>
                            <div style={{ width: `${ach.pct}%`, height: '100%', background: ts.border }} />
                          </div>
                        ) : isClaimable ? (
                          <span />
                        ) : (
                          <span style={{ fontSize: 12, fontWeight: 700, color: '#ffe08a' }}>
                            +{ach.rewardDp.toLocaleString(numLang.id)} DP
                          </span>
                        )}

                        {isClaimable ? (
                          <button
                            className="btn-gold"
                            style={{ fontSize: 12, padding: '3px 9px' }}
                            onClick={() => claimAchievements([ach])}
                          >
                            {lang === 'vi' ? `Nhận ${ach.rewardDp} DP` : `Claim ${ach.rewardDp} DP`}
                          </button>
                        ) : !ach.unlocked ? (
                          <span style={{ fontSize: 12, fontFamily: 'var(--font-mono)', color: 'var(--pf-soft, #d8c394)', flexShrink: 0 }}>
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
  );
};
