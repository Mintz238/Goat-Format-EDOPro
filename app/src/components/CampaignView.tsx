import React, { useState } from 'react';
import { CampaignData, CharacterDef, ProfileData } from '../types';
import { UI_TEXT } from '../i18n';
import { CatalogIndex } from '../utils/deckRules';
import { OpponentInspectModal } from './OpponentInspectModal';
import { audio } from '../utils/audio';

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
  const [inspectChar, setInspectChar] = useState<CharacterDef | null>(null);

  const rankObj = campaign.ranks.find((r) => r.rank === selectedRank) || campaign.ranks[0];
  const currentRankObj = campaign.ranks.find((r) => r.rank === profile.rank) || campaign.ranks[0];
  const currentWins = profile.rankWins[profile.rank] || 0;
  const rankChars = campaign.characters.filter((c) => c.rank === selectedRank);

  const selectedRankTitle = lang === 'vi' ? rankObj.name_vi : rankObj.name_en;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 7, height: '100%' }}>
      {/* Compact Rank & Controls Header */}
      <div className="stone-panel" style={{ padding: '7px 10px', display: 'flex', flexDirection: 'column', gap: 6, flexShrink: 0 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
          <div style={{ minWidth: 0 }}>
            <div className="gold-title" style={{ fontSize: 13.5, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
              {selectedRankTitle}
            </div>
            <div style={{ fontSize: 10.5, color: 'var(--text-muted)', marginTop: 1 }}>
              {profile.rank < 7
                ? `${t.rankProgress}: ${currentWins}/${currentRankObj.wins_to_advance} ${t.winsNeeded} • Packs: ${rankObj.unlock_packs.join(', ')}`
                : t.rankMaxed}
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexShrink: 0 }}>
            <select
              className="input-stone"
              style={{ fontSize: 11, padding: '4px 6px', maxWidth: 165 }}
              value={profile.activeDeckId}
              onChange={(e) => onSelectDeckId(e.target.value)}
            >
              {profile.decks.map((d) => (
                <option key={d.id} value={d.id}>{d.name}</option>
              ))}
            </select>

            <div style={{ display: 'flex', border: '1px solid var(--gold-dark)', borderRadius: 4, overflow: 'hidden' }}>
              <button
                className={!matchMode ? 'btn-gold' : 'btn-stone'}
                style={{ border: 'none', borderRadius: 0, padding: '4px 9px', fontSize: 11 }}
                onClick={() => { audio.playSfx('click'); setMatchMode(false); }}
              >
                Single
              </button>
              <button
                className={matchMode ? 'btn-gold' : 'btn-stone'}
                style={{ border: 'none', borderRadius: 0, padding: '4px 9px', fontSize: 11 }}
                onClick={() => { audio.playSfx('click'); setMatchMode(true); }}
              >
                BO3
              </button>
            </div>
          </div>
        </div>

        {/* 7-Rank Selector */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, minmax(0, 1fr))', gap: 5 }}>
          {campaign.ranks.map((rk) => {
            const unlocked = rk.rank <= profile.rank;
            const active = rk.rank === selectedRank;
            return (
              <button
                key={rk.rank}
                onClick={() => { audio.playSfx('click'); setSelectedRank(rk.rank); }}
                className="stone-panel"
                style={{
                  padding: '5px 4px',
                  cursor: 'pointer',
                  textAlign: 'center',
                  opacity: unlocked ? 1 : 0.48,
                  borderColor: active ? 'var(--gold-bright)' : unlocked ? 'var(--gold-mid)' : '#3a2f22',
                  background: active ? 'linear-gradient(180deg, rgba(168,120,38,0.38), rgba(24,19,14,0.96))' : undefined,
                }}
              >
                <div style={{ fontSize: 11, fontWeight: 800, color: unlocked ? 'var(--gold-bright)' : 'var(--text-muted)', whiteSpace: 'nowrap' }}>
                  {unlocked ? `★ ${t.rank} ${rk.rank}` : `🔒 R${rk.rank}`}
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Opponent Cards Grid */}
      <div className="scroll-pane">
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(330px, 1fr))', gap: 9 }}>
          {rankChars.map((ch) => {
            const unlocked = ch.rank <= profile.rank;
            const isCleared = Boolean(profile.campaignCleared?.[ch.id] || (profile.characterWins[ch.id] || 0) > 0);
            const dpReward = matchMode ? ch.reward_dp_match : ch.reward_dp_single;
            const wins = profile.characterWins[ch.id] || 0;
            return (
              <div key={ch.id} className="stone-panel gold-frame" style={{ padding: 10, display: 'flex', flexDirection: 'column', gap: 8, opacity: unlocked ? (isCleared ? 0.85 : 1) : 0.62, overflow: 'hidden', minWidth: 0 }}>
                <div style={{ display: 'flex', gap: 10, alignItems: 'flex-start' }}>
                  <div style={{ width: 88, height: 88, flexShrink: 0 }}>
                    <img
                      src={`goat://characters/${ch.id}.png`}
                      alt={ch.name_en}
                      style={{ width: '100%', height: '100%', borderRadius: 6, objectFit: 'cover', objectPosition: 'top center', border: '2px solid var(--gold-mid)' }}
                    />
                  </div>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
                      <div style={{ fontSize: 15, fontWeight: 800, color: 'var(--gold-bright)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        {lang === 'vi' ? ch.name_vi : ch.name_en}
                      </div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 4, flexShrink: 0 }}>
                        {ch.is_bonus_master && <span className="pill pill-gold" style={{ fontSize: 9.5, padding: '1px 6px' }}>MASTER</span>}
                        <button
                          title={lang === 'vi' ? 'Soi bộ bài đối thủ' : 'Inspect opponent deck'}
                          onClick={(e) => {
                            e.stopPropagation();
                            audio.playSfx('click');
                            setInspectChar(ch);
                          }}
                          style={{
                            width: 24,
                            height: 24,
                            borderRadius: 4,
                            border: '1.5px solid var(--gold-mid)',
                            background: 'rgba(18, 14, 10, 0.95)',
                            color: 'var(--gold-bright)',
                            cursor: 'pointer',
                            display: 'flex',
                            flexDirection: 'column',
                            alignItems: 'center',
                            justifyContent: 'center',
                            gap: 2.5,
                            padding: 0,
                          }}
                        >
                          <span style={{ width: 12, height: 1.8, background: 'currentColor', borderRadius: 1 }} />
                          <span style={{ width: 12, height: 1.8, background: 'currentColor', borderRadius: 1 }} />
                          <span style={{ width: 12, height: 1.8, background: 'currentColor', borderRadius: 1 }} />
                        </button>
                      </div>
                    </div>
                    <div style={{ fontSize: 11.5, color: '#e2d4bc', marginTop: 2, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      {lang === 'vi' ? ch.title_vi : ch.title_en} • <span style={{ color: 'var(--gold-mid)' }}>{lang === 'vi' ? ch.archetype_vi : ch.archetype_en}</span>
                    </div>
                    <div style={{ fontSize: 11, color: 'var(--text-muted)', fontStyle: 'italic', marginTop: 4, display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}>
                      “{lang === 'vi' ? ch.quote_vi : ch.quote_en}”
                    </div>
                  </div>
                </div>

                {/* Clean 1-line Meta + Compact Action Button/Lock Pill (Zero Overflow / Wrapping) */}
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 6, paddingTop: 4, borderTop: '1px solid rgba(111, 80, 26, 0.35)', minWidth: 0 }}>
                  <div style={{ fontSize: 11, color: '#ddd0b8', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', minWidth: 0 }}>
                    <strong style={{ color: 'var(--gold-bright)' }}>+{dpReward} DP</strong> • {lang === 'vi' ? 'Thắng' : 'Wins'}: <strong>{wins}</strong>
                  </div>
                  {isCleared ? (
                    <span className="pill pill-green" style={{ fontSize: 10.5, padding: '3px 10px', whiteSpace: 'nowrap', flexShrink: 0 }}>
                      ✓ {lang === 'vi' ? 'ĐÃ VƯỢT QUA (PASS)' : 'PASSED'}
                    </span>
                  ) : unlocked ? (
                    <button
                      className="btn-gold"
                      style={{ padding: '5px 12px', fontSize: 11, whiteSpace: 'nowrap', flexShrink: 0 }}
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
                    <span className="pill pill-red" style={{ fontSize: 10, padding: '2px 8px', whiteSpace: 'nowrap', flexShrink: 0 }}>
                      🔒 {lang === 'vi' ? `Cần Hạng ${ch.rank}` : `Rank ${ch.rank}`}
                    </span>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {inspectChar && (
        <OpponentInspectModal
          character={inspectChar}
          allowForbidden={profile.settings.allowForbidden}
          language={lang}
          idx={idx}
          onClose={() => setInspectChar(null)}
        />
      )}
    </div>
  );
};
