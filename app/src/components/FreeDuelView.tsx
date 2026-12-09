import React, { useState } from 'react';
import { CampaignData, CharacterDef, ColorTier, MysteryDeckDef, ProfileData, SettingsData } from '../types';
import { UI_TEXT } from '../i18n';
import { CatalogIndex } from '../utils/deckRules';
import { clampColorTier, COLOR_TIERS, getMaxClearedTier } from '../utils/rankSystem';
import { OpponentInspectModal } from './OpponentInspectModal';
import { audio } from '../utils/audio';

const FREE_DUEL_MATS: { id: SettingsData['duelMat']; label_vi: string; label_en: string }[] = [
  { id: 'classic_stone', label_vi: 'Sàn 8: Huyền Thoại Đá Cổ', label_en: 'Arena 8: Classic Stone' },
  { id: 'millennium_vault', label_vi: 'Kho Báu Ngàn Năm', label_en: 'Millennium Vault' },
  { id: 'ancient_tablet', label_vi: 'Phiến Đá Bóng Tối', label_en: 'Ancient Tablet' },
  { id: 'duelist_kingdom', label_vi: 'Vương Quốc Bài Thủ', label_en: 'Duelist Kingdom' },
  { id: 'battle_city', label_vi: 'Battle City', label_en: 'Battle City Dome' },
  { id: 'pharaoh_temple', label_vi: 'Đền Thờ Pharaoh', label_en: 'Pharaoh Temple' },
];

interface Props {
  profile: ProfileData;
  campaign: CampaignData;
  idx: CatalogIndex;
  deckValid: boolean;
  onSelectDeckId: (deckId: string) => void;
  onSelectMat: (mat: SettingsData['duelMat']) => void;
  onChallenge: (character: CharacterDef, matchMode: boolean, colorTier?: ColorTier, mysteryDeckId?: string | 'random') => void;
}

export const FreeDuelView: React.FC<Props> = ({
  profile,
  campaign,
  idx,
  deckValid,
  onSelectDeckId,
  onSelectMat,
  onChallenge,
}) => {
  const lang = profile.settings.language;
  const t = UI_TEXT[lang];
  const [matchMode, setMatchMode] = useState(false);
  const [tierSelection, setTierSelection] = useState<Record<string, ColorTier>>({});
  const [phantomDeckIdx, setPhantomDeckIdx] = useState<number>(0); // 0 = Random, 1..20 = specific meta deck
  const [inspectState, setInspectState] = useState<{
    ch: CharacterDef;
    tier: ColorTier;
    mysteryDeck: MysteryDeckDef | null;
    hideMystery: boolean;
  } | null>(null);

  const selectedMat = profile.settings.duelMat || 'classic_stone';

  const getSelectedTier = (charId: string, maxCleared: number): ColorTier => {
    if (tierSelection[charId]) return tierSelection[charId];
    return clampColorTier(Math.max(1, maxCleared));
  };

  const shiftTier = (charId: string, maxCleared: number, delta: number) => {
    audio.playSfx('click');
    const cur = getSelectedTier(charId, maxCleared);
    let next = cur + delta;
    if (next < 1) next = 5;
    if (next > 5) next = 1;
    setTierSelection((prev) => ({ ...prev, [charId]: next as ColorTier }));
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 8, height: '100%' }}>
      <div className="stone-panel" style={{ padding: '7px 10px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexShrink: 0 }}>
        <div style={{ minWidth: 0 }}>
          <div className="gold-title" style={{ fontSize: 13.5, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
            {t.freeDuelTitle}
          </div>
          <div style={{ fontSize: 10, color: 'var(--text-muted)' }}>
            {lang === 'vi'
              ? 'Không ảnh hưởng Điểm Rank (RP) • Dùng ◀ ▶ chọn độ khó 5 màu đã mở khóa'
              : 'Unranked practice (No RP change) • Use ◀ ▶ to choose unlocked color tiers'}
          </div>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexShrink: 0 }}>
          <select
            className="input-stone"
            style={{ fontSize: 10.5, padding: '4px 6px', maxWidth: 165 }}
            value={selectedMat}
            onChange={(e) => {
              audio.playSfx('click');
              onSelectMat(e.target.value as SettingsData['duelMat']);
            }}
            title={lang === 'vi' ? 'Chọn Sàn Đấu Tự Do' : 'Select Free Duel Mat'}
          >
            {FREE_DUEL_MATS.map((m) => (
              <option key={m.id} value={m.id}>{lang === 'vi' ? m.label_vi : m.label_en}</option>
            ))}
          </select>
          <select className="input-stone" style={{ fontSize: 11, padding: '4px 6px', maxWidth: 145 }} value={profile.activeDeckId} onChange={(e) => onSelectDeckId(e.target.value)}>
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

      <div className="scroll-pane">
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(255px, 1fr))', gap: 8 }}>
          {campaign.characters.map((ch) => {
            const isMystery = Boolean(ch.is_mystery_boss);
            const maxCleared = getMaxClearedTier(profile, ch.id);
            const charUnlocked = maxCleared >= 1;
            const selTier = isMystery ? (5 as ColorTier) : getSelectedTier(ch.id, maxCleared);
            const tierUnlocked = isMystery ? charUnlocked : selTier <= maxCleared;
            const tierStyle = COLOR_TIERS[selTier];

            const mysteryList = ch.mystery_decks || [];
            const chosenMysteryDeck: MysteryDeckDef | null =
              isMystery && phantomDeckIdx > 0 ? mysteryList[phantomDeckIdx - 1] || null : null;

            const cardBg = isMystery
              ? 'linear-gradient(150deg, rgba(145, 58, 224, 0.30), rgba(16, 10, 26, 0.97))'
              : tierStyle.cardBg;
            const borderCol = isMystery ? '#c87aff' : tierStyle.borderColor;

            return (
              <div
                key={ch.id}
                className="stone-panel"
                style={{
                  padding: 10,
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 7,
                  opacity: charUnlocked ? (tierUnlocked ? 1 : 0.78) : 0.48,
                  background: cardBg,
                  border: `1.5px solid ${borderCol}`,
                  transition: 'background 0.2s ease, border-color 0.2s ease',
                  overflow: 'hidden',
                  minWidth: 0,
                }}
              >
                <div style={{ display: 'flex', gap: 9, alignItems: 'flex-start' }}>
                  <div style={{ width: 64, height: 64, flexShrink: 0 }}>
                    <img
                      src={`goat://characters/${ch.id}.png`}
                      alt={ch.name_en}
                      style={{
                        width: '100%',
                        height: '100%',
                        borderRadius: 6,
                        objectFit: 'cover',
                        objectPosition: 'top center',
                        border: `1.5px solid ${borderCol}`,
                      }}
                    />
                  </div>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 4 }}>
                      <div style={{ fontSize: 10.5, color: isMystery ? '#dca6ff' : tierStyle.accentText, fontWeight: 700 }}>
                        {t.rank} {ch.rank} {!isMystery && `• ${maxCleared}/5`}
                      </div>
                      <button
                        title={lang === 'vi' ? 'Soi bộ bài đối thủ' : 'Inspect opponent deck'}
                        onClick={(e) => {
                          e.stopPropagation();
                          audio.playSfx('click');
                          setInspectState({
                            ch,
                            tier: selTier,
                            mysteryDeck: chosenMysteryDeck,
                            hideMystery: isMystery && !chosenMysteryDeck,
                          });
                        }}
                        style={{
                          width: 22,
                          height: 22,
                          borderRadius: 4,
                          border: '1.5px solid var(--gold-mid)',
                          background: 'rgba(18, 14, 10, 0.95)',
                          color: 'var(--gold-bright)',
                          cursor: 'pointer',
                          display: 'flex',
                          flexDirection: 'column',
                          alignItems: 'center',
                          justifyContent: 'center',
                          gap: 2,
                          padding: 0,
                          flexShrink: 0,
                        }}
                      >
                        <span style={{ width: 11, height: 1.6, background: 'currentColor', borderRadius: 1 }} />
                        <span style={{ width: 11, height: 1.6, background: 'currentColor', borderRadius: 1 }} />
                        <span style={{ width: 11, height: 1.6, background: 'currentColor', borderRadius: 1 }} />
                      </button>
                    </div>
                    <div style={{ fontSize: 14, fontWeight: 800, color: isMystery ? '#f2c8ff' : 'var(--gold-bright)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      {lang === 'vi' ? ch.name_vi : ch.name_en}
                    </div>
                    <div style={{ fontSize: 11, color: '#dcd0bc', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      {lang === 'vi' ? ch.archetype_vi : ch.archetype_en}
                    </div>
                  </div>
                </div>

                {/* Color Tier / Phantom Meta Deck Selector with ◀ ▶ Arrows */}
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 4,
                    padding: '3px 5px',
                    borderRadius: 5,
                    background: 'rgba(10, 10, 14, 0.65)',
                    border: `1px solid ${borderCol}`,
                  }}
                >
                  <button
                    className="btn-stone"
                    style={{ padding: '2px 7px', fontSize: 10.5, minWidth: 24 }}
                    onClick={() => {
                      if (isMystery) {
                        audio.playSfx('click');
                        const total = mysteryList.length + 1;
                        setPhantomDeckIdx((prev) => (prev - 1 + total) % total);
                      } else {
                        shiftTier(ch.id, maxCleared, -1);
                      }
                    }}
                  >
                    ◀
                  </button>
                  <div
                    style={{
                      flex: 1,
                      textAlign: 'center',
                      fontSize: 10.5,
                      fontWeight: 800,
                      color: isMystery ? '#f0c6ff' : tierStyle.badgeText,
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                      whiteSpace: 'nowrap',
                    }}
                  >
                    {isMystery
                      ? chosenMysteryDeck
                        ? `${phantomDeckIdx}. ${lang === 'vi' ? chosenMysteryDeck.name_vi : chosenMysteryDeck.name_en}`
                        : (lang === 'vi' ? '🎲 Ngẫu Nhiên (20 Bộ)' : '🎲 Random (20 Decks)')
                      : `${tierUnlocked ? '' : '🔒 '}${lang === 'vi' ? tierStyle.name_vi : tierStyle.name_en}`}
                  </div>
                  <button
                    className="btn-stone"
                    style={{ padding: '2px 7px', fontSize: 10.5, minWidth: 24 }}
                    onClick={() => {
                      if (isMystery) {
                        audio.playSfx('click');
                        const total = mysteryList.length + 1;
                        setPhantomDeckIdx((prev) => (prev + 1) % total);
                      } else {
                        shiftTier(ch.id, maxCleared, 1);
                      }
                    }}
                  >
                    ▶
                  </button>
                </div>

                {/* Footer */}
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 11.5, paddingTop: 4, borderTop: '1px solid rgba(255,255,255,0.12)' }}>
                  <span style={{ whiteSpace: 'nowrap' }}>{t.winsCount}: <strong>{profile.characterWins[ch.id] || 0}</strong></span>
                  {charUnlocked && tierUnlocked ? (
                    <button
                      className="btn-gold"
                      style={{ padding: '5px 11px', fontSize: 11, whiteSpace: 'nowrap' }}
                      disabled={!deckValid}
                      onClick={() => {
                        audio.playSfx('confirm');
                        onChallenge(
                          ch,
                          matchMode,
                          selTier,
                          isMystery ? (chosenMysteryDeck ? chosenMysteryDeck.id : 'random') : undefined
                        );
                      }}
                    >
                      ⚔ {t.challengeDuel}
                    </button>
                  ) : (
                    <span className="pill pill-red" style={{ fontSize: 9.5, padding: '2px 7px', whiteSpace: 'nowrap' }}>
                      🔒{' '}
                      {!charUnlocked
                        ? (lang === 'vi' ? 'Thắng Chiến Dịch' : 'Beat in Campaign')
                        : (lang === 'vi' ? `Cần thắng ${tierStyle.short_vi}` : `Beat ${tierStyle.short_en}`)}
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
          character={inspectState.ch}
          allowForbidden={profile.settings.allowForbidden}
          language={lang}
          idx={idx}
          colorTier={inspectState.tier}
          mysteryDeck={inspectState.mysteryDeck}
          hideMysteryDeck={inspectState.hideMystery}
          onClose={() => setInspectState(null)}
        />
      )}
    </div>
  );
};
