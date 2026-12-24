import { numLang } from '../utils/num';
import React, { useEffect, useState } from 'react';
import { CampaignData, CharacterDef, ColorTier, ProfileData } from '../types';
import { UI_TEXT } from '../i18n';
import { CatalogIndex } from '../utils/deckRules';
import {
  checkCampaignCharacterUnlock,
  COLOR_TIERS,
  getCampaignCharacterTier,
  getMaxClearedTier,
  getNextRankDef,
  getProfileRp,
  MAX_RANK,
} from '../utils/rankSystem';
import { OpponentInspectModal } from './OpponentInspectModal';
import { audio } from '../utils/audio';
import { botLabel } from '../utils/botMode';

interface Props {
  profile: ProfileData;
  campaign: CampaignData;
  idx: CatalogIndex;
  deckValid: boolean;
  onSelectDeckId: (deckId: string) => void;
  onChallenge: (character: CharacterDef, matchMode: boolean) => void;
}

export const CampaignView: React.FC<Props> = ({
  profile,
  campaign,
  idx,
  deckValid,
  onSelectDeckId,
  onChallenge,
}) => {
  const lang = profile.settings.language;
  const t = UI_TEXT[lang];
  const [selectedRank, setSelectedRank] = useState<number>(profile.rank);
  const [matchMode, setMatchMode] = useState<boolean>(false);
  const [inspectState, setInspectState] = useState<{ ch: CharacterDef; tier: ColorTier } | null>(null);

  useEffect(() => {
    if (selectedRank > profile.rank) {
      setSelectedRank(profile.rank);
    }
  }, [profile.rank]);

  const rp = getProfileRp(profile);
  const rankObj = campaign.ranks.find((r) => r.rank === selectedRank) || campaign.ranks[0];
  const currentRankObj = campaign.ranks.find((r) => r.rank === profile.rank) || campaign.ranks[0];
  const nextRankObj = getNextRankDef(profile.rank, campaign.ranks);
  const rankChars = campaign.characters
    .filter((c) => c.rank === selectedRank)
    .sort((a, b) => (a.order_index ?? 0) - (b.order_index ?? 0));

  const selectedRankTitle = lang === 'vi' ? rankObj.name_vi : rankObj.name_en;
  const curMinRp = currentRankObj.min_rp ?? 0;
  const nextMinRp = nextRankObj?.min_rp ?? curMinRp;
  const rpProgressPct =
    nextRankObj && nextMinRp > curMinRp
      ? Math.max(0, Math.min(100, Math.round(((rp - curMinRp) / (nextMinRp - curMinRp)) * 100)))
      : 100;

  const claimedSet = new Set(profile.claimedRankMilestones || []);
  const selectedRankClaimed = selectedRank === 1 || claimedSet.has(selectedRank);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 7, height: '100%' }}>
      {/* Compact Rank, RP & Controls Header */}
      <div className="stone-panel" style={{ padding: '7px 10px', display: 'flex', flexDirection: 'column', gap: 6, flexShrink: 0 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
          <div style={{ minWidth: 0, flex: 1 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              <div className="gold-title" style={{ fontSize: 13.5, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                {selectedRankTitle}
              </div>
              <span className="pill pill-gold" style={{ fontSize: 10, padding: '1px 7px' }}>
                {rp.toLocaleString(numLang.id)} RP
              </span>
              {rankObj.milestone_reward && (
                <span
                  className={`pill ${selectedRankClaimed ? 'pill-green' : 'pill-blue'}`}
                  style={{ fontSize: 9.5, padding: '1px 6px' }}
                  title={lang === 'vi' ? 'Quà vượt mốc 1 lần duy nhất' : 'One-time rank milestone reward'}
                >
                  {selectedRankClaimed ? '✓ ' : '🎁 '}
                  +{rankObj.milestone_reward.dp} DP &{' '}
                  {rankObj.milestone_reward.cards.map((c) => `${c.count}x${c.rarity}`).join('+')}
                </span>
              )}
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 3 }}>
              <div style={{ width: 150, height: 6, borderRadius: 4, background: 'rgba(12,10,8,0.85)', border: '1px solid #4a3a22', overflow: 'hidden', flexShrink: 0 }}>
                <div style={{ width: `${rpProgressPct}%`, height: '100%', background: 'linear-gradient(90deg, #b88424, #ffe270)' }} />
              </div>
              <div style={{ fontSize: 10.5, color: 'var(--text-muted)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                {profile.rank < MAX_RANK && nextRankObj
                  ? `${lang === 'vi' ? 'Lên Hạng' : 'Next Rank'} ${nextRankObj.rank}: ${rp}/${nextMinRp} RP`
                  : lang === 'vi'
                  ? '★ ĐÃ ĐẠT HẠNG TỐI ĐA (10/10) — CHẠM TRÁN KẺ VÔ DANH!'
                  : '★ MAX RANK (10/10) — FACE THE PHANTOM DUELIST!'}
                {rankObj.unlock_packs.length > 0 ? ` • Packs: ${rankObj.unlock_packs.join(', ')}` : ''}
              </div>
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexShrink: 0 }}>
            <select
              className="input-stone"
              style={{ fontSize: 12.5, padding: '6px 10px', maxWidth: 190 }}
              value={profile.activeDeckId}
              onChange={(e) => onSelectDeckId(e.target.value)}
            >
              {profile.decks.map((d) => (
                <option key={d.id} value={d.id}>{d.name}</option>
              ))}
            </select>

            <div style={{ display: 'flex', border: '1px solid var(--gold-dark)', borderRadius: 5, overflow: 'hidden' }}>
              <button
                className={!matchMode ? 'btn-gold' : 'btn-stone'}
                style={{ border: 'none', borderRadius: 0, padding: '7px 14px', fontSize: 12.5 }}
                onClick={() => { audio.playSfx('click'); setMatchMode(false); }}
              >
                Single
              </button>
              <button
                className={matchMode ? 'btn-gold' : 'btn-stone'}
                style={{ border: 'none', borderRadius: 0, padding: '7px 14px', fontSize: 12.5 }}
                onClick={() => { audio.playSfx('click'); setMatchMode(true); }}
              >
                BO3
              </button>
            </div>
          </div>
        </div>

        {/* 10-Rank Selector */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(10, minmax(0, 1fr))', gap: 5 }}>
          {campaign.ranks.map((rk) => {
            const unlocked = rk.rank <= profile.rank;
            const active = rk.rank === selectedRank;
            const isApex = rk.rank === MAX_RANK;
            return (
              <button
                key={rk.rank}
                onClick={() => { audio.playSfx('click'); setSelectedRank(rk.rank); }}
                className="stone-panel"
                style={{
                  padding: '7px 3px',
                  cursor: 'pointer',
                  textAlign: 'center',
                  opacity: unlocked ? 1 : 0.48,
                  borderColor: active
                    ? (isApex ? '#d88cff' : 'var(--gold-bright)')
                    : unlocked
                    ? (isApex ? '#9e52d8' : 'var(--gold-mid)')
                    : '#3a2f22',
                  background: active
                    ? (isApex
                        ? 'linear-gradient(180deg, rgba(154, 62, 214, 0.45), rgba(22, 12, 34, 0.96))'
                        : 'linear-gradient(180deg, rgba(168,120,38,0.38), rgba(24,19,14,0.96))')
                    : undefined,
                }}
              >
                <div style={{ fontSize: 12.5, fontWeight: 800, color: unlocked ? (isApex ? '#ecc2ff' : 'var(--gold-bright)') : 'var(--text-muted)', whiteSpace: 'nowrap' }}>
                  {unlocked ? (isApex ? '🌌 R10' : `★ R${rk.rank}`) : `🔒 R${rk.rank}`}
                </div>
                <div style={{ fontSize: 10, color: 'var(--text-muted)', marginTop: 2 }}>
                  {rk.min_rp ?? 0} RP
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Opponent Cards Grid */}
      <div className="scroll-pane">
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(360px, 1fr))', gap: 9 }}>
          {rankChars.map((ch) => {
            const unlockCheck = checkCampaignCharacterUnlock(profile, ch, campaign.characters);
            const isMystery = Boolean(ch.is_mystery_boss);
            const curTier: ColorTier = isMystery ? 5 : getCampaignCharacterTier(profile, ch.id);
            const maxCleared = getMaxClearedTier(profile, ch.id);
            const tierStyle = COLOR_TIERS[curTier];
            const dpReward = Math.round((matchMode ? ch.reward_dp_match : ch.reward_dp_single) * (isMystery ? 1 : tierStyle.dpMult));
            const wins = profile.characterWins[ch.id] || 0;

            const cardBg = isMystery
              ? 'linear-gradient(150deg, rgba(145, 58, 224, 0.30), rgba(16, 10, 26, 0.97))'
              : unlockCheck.unlocked
              ? tierStyle.cardBg
              : undefined;
            const borderCol = isMystery
              ? '#c87aff'
              : unlockCheck.unlocked
              ? tierStyle.borderColor
              : '#3b3022';

            return (
              <div
                key={ch.id}
                className="stone-panel"
                style={{
                  padding: 13,
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 10,
                  opacity: unlockCheck.unlocked ? 1 : 0.58,
                  background: cardBg,
                  border: `2px solid ${borderCol}`,
                  overflow: 'hidden',
                  minWidth: 0,
                }}
              >
                <div style={{ display: 'flex', gap: 12, alignItems: 'flex-start' }}>
                  <div style={{ width: 108, height: 108, flexShrink: 0, position: 'relative' }}>
                    <img
                      src={`goat://characters/${ch.id}.png`}
                      alt={ch.name_en}
                      style={{
                        width: '100%',
                        height: '100%',
                        borderRadius: 7,
                        objectFit: 'cover',
                        objectPosition: 'top center',
                        border: `2px solid ${borderCol}`,
                      }}
                    />
                    {!isMystery && (
                      <div
                        style={{
                          position: 'absolute',
                          bottom: 4,
                          left: 4,
                          right: 4,
                          fontSize: 10.5,
                          fontWeight: 800,
                          textAlign: 'center',
                          padding: '2px 4px',
                          borderRadius: 4,
                          background: 'rgba(10,10,12,0.88)',
                          border: `1px solid ${tierStyle.borderColor}`,
                          color: tierStyle.badgeText,
                        }}
                      >
                        {lang === 'vi' ? tierStyle.short_vi : tierStyle.short_en} • {botLabel(profile.settings.botMode, tierStyle.difficulty, lang)}
                      </div>
                    )}
                  </div>

                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
                      <div style={{ fontSize: 17.5, fontWeight: 800, color: isMystery ? '#f0c4ff' : 'var(--gold-bright)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        {lang === 'vi' ? ch.name_vi : ch.name_en}
                      </div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexShrink: 0 }}>
                        {isMystery ? (
                          <span className="pill" style={{ fontSize: 10.5, padding: '2px 8px', background: 'rgba(155,65,235,0.35)', border: '1px solid #d88cff', color: '#f4d4ff' }}>
                            APEX BOSS
                          </span>
                        ) : (
                          <span
                            className="pill"
                            style={{
                              fontSize: 10.5,
                              padding: '2px 8px',
                              background: tierStyle.badgeBg,
                              border: `1px solid ${tierStyle.borderColor}`,
                              color: tierStyle.badgeText,
                            }}
                          >
                            {lang === 'vi' ? `Cấp ${curTier}/5` : `Tier ${curTier}/5`}
                          </span>
                        )}
                        <button
                          title={lang === 'vi' ? 'Soi bộ bài đối thủ' : 'Inspect opponent deck'}
                          onClick={(e) => {
                            e.stopPropagation();
                            audio.playSfx('click');
                            setInspectState({ ch, tier: curTier });
                          }}
                          style={{
                            width: 32,
                            height: 32,
                            borderRadius: 5,
                            border: '1.5px solid var(--gold-mid)',
                            background: 'rgba(18, 14, 10, 0.95)',
                            color: 'var(--gold-bright)',
                            cursor: 'pointer',
                            display: 'flex',
                            flexDirection: 'column',
                            alignItems: 'center',
                            justifyContent: 'center',
                            gap: 3.5,
                            padding: 0,
                          }}
                        >
                          <span style={{ width: 15, height: 2, background: 'currentColor', borderRadius: 1 }} />
                          <span style={{ width: 15, height: 2, background: 'currentColor', borderRadius: 1 }} />
                          <span style={{ width: 15, height: 2, background: 'currentColor', borderRadius: 1 }} />
                        </button>
                      </div>
                    </div>

                    <div style={{ fontSize: 12.5, color: '#e2d4bc', marginTop: 3, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      {lang === 'vi' ? ch.title_vi : ch.title_en} • <span style={{ color: isMystery ? '#dca6ff' : tierStyle.accentText }}>{lang === 'vi' ? ch.archetype_vi : ch.archetype_en}</span>
                    </div>
                    <div style={{ fontSize: 12, color: 'var(--text-muted)', fontStyle: 'italic', marginTop: 6, display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden', lineHeight: 1.4 }}>
                      “{lang === 'vi' ? ch.quote_vi : ch.quote_en}”
                    </div>
                  </div>
                </div>

                {/* Bottom Action Bar */}
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, paddingTop: 7, borderTop: '1px solid rgba(255,255,255,0.14)', minWidth: 0 }}>
                  <div style={{ fontSize: 12.5, color: '#ddd0b8', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', minWidth: 0 }}>
                    <strong style={{ color: 'var(--gold-bright)' }}>+{dpReward} DP</strong> • {lang === 'vi' ? 'Thắng' : 'Wins'}: <strong>{wins}</strong>
                    {maxCleared > 0 && !isMystery && (
                      <span style={{ color: '#8ef5aa', marginLeft: 6 }}>✓ {maxCleared}/5</span>
                    )}
                  </div>

                  {unlockCheck.unlocked ? (
                    <button
                      className="btn-gold"
                      style={{ padding: '9px 18px', fontSize: 13, whiteSpace: 'nowrap', flexShrink: 0 }}
                      disabled={!deckValid}
                      title={!deckValid ? t.deckInvalid : ''}
                      onClick={() => {
                        audio.playSfx('confirm');
                        onChallenge(ch, matchMode);
                      }}
                    >
                      ⚔ {t.challengeDuel}
                    </button>
                  ) : (
                    <span
                      className="pill pill-red"
                      style={{ fontSize: 11.5, padding: '5px 12px', whiteSpace: 'nowrap', flexShrink: 0 }}
                      title={
                        !unlockCheck.prevCleared && unlockCheck.prevChar
                          ? (lang === 'vi' ? `Cần đánh bại ${unlockCheck.prevChar.name_vi} trước` : `Defeat ${unlockCheck.prevChar.name_en} first`)
                          : ''
                      }
                    >
                      🔒{' '}
                      {!unlockCheck.prevCleared && unlockCheck.prevChar
                        ? (lang === 'vi' ? `Hạ ${unlockCheck.prevChar.name_vi}` : `Beat ${unlockCheck.prevChar.name_en}`)
                        : `${unlockCheck.needRp} RP`}
                    </span>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {inspectState && (
        <OpponentInspectModal
          botMode={profile.settings.botMode}
          character={inspectState.ch}
          allowForbidden={profile.settings.allowForbidden}
          language={lang}
          idx={idx}
          colorTier={inspectState.tier}
          hideMysteryDeck={Boolean(inspectState.ch.is_mystery_boss)}
          onClose={() => setInspectState(null)}
        />
      )}
    </div>
  );
};
