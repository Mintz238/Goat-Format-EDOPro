import React, { useState } from 'react';
import { CampaignData, CharacterDef, ColorTier, MysteryDeckDef, ProfileData, SettingsData } from '../types';
import { UI_TEXT } from '../i18n';
import { CatalogIndex } from '../utils/deckRules';
import { clampColorTier, COLOR_TIERS, getMaxClearedTier } from '../utils/rankSystem';
import { OpponentInspectModal } from './OpponentInspectModal';
import { audio } from '../utils/audio';
import { useUi } from '../ui/context';
import { FreeDuelThemed } from '../ui/DuelShopThemed';
import { landLabel, LandPicker } from '../ui/LandPicker';
import { landChoice } from '../journey/landDuel';
import type { JourneyData } from '../journey/types';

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
  /** missing while the journey data did not load: no lands then */
  journeyData?: JourneyData;
  onSelectArena: (patch: Pick<Partial<SettingsData>, 'duelMat' | 'duelArena' | 'duelLand' | 'duelPower'>) => void;
  onChallenge: (character: CharacterDef, matchMode: boolean, colorTier?: ColorTier, mysteryDeckId?: string | 'random') => void;
}

export const FreeDuelView: React.FC<Props> = ({
  profile,
  campaign,
  idx,
  deckValid,
  journeyData,
  onSelectDeckId,
  onSelectArena,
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

  /** the land picker is open; foe: the opponent on the screen (themed interfaces) */
  const [landFor, setLandFor] = useState<{ ch?: CharacterDef; tier: ColorTier } | null>(null);
  const choice = landChoice(profile.settings);
  const picker = landFor && journeyData && (
    <LandPicker
      data={journeyData}
      lang={lang}
      choice={choice}
      foe={landFor.ch && { id: landFor.ch.id, name: lang === 'vi' ? landFor.ch.name_vi : landFor.ch.name_en }}
      colorTier={landFor.tier}
      onPick={(c) => onSelectArena({ duelLand: c.land, duelPower: c.power })}
      onClose={() => setLandFor(null)}
    />
  );

  const themed = useUi() !== 'classic';
  // the new interfaces have their own background; an arena picked here still wins
  const selectedMat = themed ? (profile.settings.duelArena ?? 'theme') : profile.settings.duelMat || 'classic_stone';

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

  if (themed) {
    return (
      <>
        <FreeDuelThemed botMode={profile.settings.botMode}
          lang={lang}
          foes={campaign.characters.map((ch) => ({ ch, cleared: getMaxClearedTier(profile, ch.id), wins: profile.characterWins[ch.id] || 0 }))}
          decks={profile.decks}
          deckId={profile.activeDeckId}
          deckValid={deckValid}
          badDeck={t.deckInvalid}
          arenas={[
            { id: 'theme', name: lang === 'vi' ? 'Sàn theo giao diện' : 'Interface arena' },
            ...FREE_DUEL_MATS.map((m) => ({ id: m.id, name: lang === 'vi' ? m.label_vi : m.label_en })),
          ]}
          arena={selectedMat}
          match={matchMode}
          phantom={phantomDeckIdx}
          onPhantom={setPhantomDeckIdx}
          onDeck={onSelectDeckId}
          onArena={(id) => onSelectArena({ duelArena: id as SettingsData['duelArena'] })}
          onMatch={setMatchMode}
          land={landLabel(choice, lang)}
          onLand={(ch, tier) => setLandFor({ ch, tier })}
          onInspect={(ch, tier, deck) => setInspectState({ ch, tier, mysteryDeck: deck, hideMystery: Boolean(ch.is_mystery_boss) && !deck })}
          onDuel={(ch, tier, deck) => onChallenge(ch, matchMode, tier, ch.is_mystery_boss ? (deck ? deck.id : 'random') : undefined)}
        />
        {inspectState && (
          <OpponentInspectModal
            botMode={profile.settings.botMode}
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
        {picker}
      </>
    );
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 8, height: '100%' }}>
      <div className="stone-panel" style={{ padding: '7px 10px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexShrink: 0 }}>
        <div style={{ minWidth: 0 }}>
          <div className="gold-title" style={{ fontSize: 13, lineHeight: 1.15, textWrap: 'balance' }}>
            {t.freeDuelTitle}
          </div>
          <div style={{ fontSize: 10, color: 'var(--text-muted)' }}>
            {lang === 'vi'
              ? 'Không ảnh hưởng Điểm Rank (RP) • Dùng ◀ ▶ chọn độ khó 5 màu đã mở khóa'
              : 'Unranked practice (No RP change) • Use ◀ ▶ to choose unlocked color tiers'}
          </div>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexShrink: 0 }}>
          <select
            className="input-stone"
            style={{ fontSize: 12, padding: '6px 8px', maxWidth: 185 }}
            value={selectedMat}
            onChange={(e) => {
              audio.playSfx('click');
              const v = e.target.value as SettingsData['duelMat'];
              onSelectArena(themed ? { duelArena: v } : { duelMat: v });
            }}
            title={lang === 'vi' ? 'Chọn Sàn Đấu Tự Do' : 'Select Free Duel Mat'}
          >
            {themed && <option value="theme">{lang === 'vi' ? 'Sàn theo giao diện' : 'Interface arena'}</option>}
            {FREE_DUEL_MATS.map((m) => (
              <option key={m.id} value={m.id}>{lang === 'vi' ? m.label_vi : m.label_en}</option>
            ))}
          </select>
          <select className="input-stone" style={{ fontSize: 12, padding: '6px 8px', maxWidth: 165 }} value={profile.activeDeckId} onChange={(e) => onSelectDeckId(e.target.value)}>
            {profile.decks.map((d) => (
              <option key={d.id} value={d.id}>{d.name}</option>
            ))}
          </select>
          <button className="btn-stone" style={{ fontSize: 12, padding: '7px 10px', whiteSpace: 'nowrap' }} onClick={() => { audio.playSfx('click'); setLandFor({ tier: 3 }); }}>
            {landLabel(choice, lang)}
          </button>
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

      <div className="scroll-pane">
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(260px, 1fr))', gap: 9 }}>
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
                  padding: 12,
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 9,
                  opacity: charUnlocked ? (tierUnlocked ? 1 : 0.78) : 0.48,
                  background: cardBg,
                  border: `2px solid ${borderCol}`,
                  transition: 'background 0.2s ease, border-color 0.2s ease',
                  overflow: 'hidden',
                  minWidth: 0,
                }}
              >
                <div style={{ display: 'flex', gap: 11, alignItems: 'flex-start' }}>
                  <div style={{ width: 84, height: 84, flexShrink: 0 }}>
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
                  </div>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
                      <div style={{ fontSize: 12, color: isMystery ? '#dca6ff' : tierStyle.accentText, fontWeight: 800 }}>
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
                          width: 30,
                          height: 30,
                          borderRadius: 5,
                          border: '1.5px solid var(--gold-mid)',
                          background: 'rgba(18, 14, 10, 0.95)',
                          color: 'var(--gold-bright)',
                          cursor: 'pointer',
                          display: 'flex',
                          flexDirection: 'column',
                          alignItems: 'center',
                          justifyContent: 'center',
                          gap: 3,
                          padding: 0,
                          flexShrink: 0,
                        }}
                      >
                        <span style={{ width: 14, height: 2, background: 'currentColor', borderRadius: 1 }} />
                        <span style={{ width: 14, height: 2, background: 'currentColor', borderRadius: 1 }} />
                        <span style={{ width: 14, height: 2, background: 'currentColor', borderRadius: 1 }} />
                      </button>
                    </div>
                    <div style={{ fontSize: 16.5, fontWeight: 800, color: isMystery ? '#f2c8ff' : 'var(--gold-bright)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', marginTop: 2 }}>
                      {lang === 'vi' ? ch.name_vi : ch.name_en}
                    </div>
                    <div style={{ fontSize: 12, color: '#dcd0bc', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', marginTop: 2 }}>
                      {lang === 'vi' ? ch.archetype_vi : ch.archetype_en}
                    </div>
                  </div>
                </div>

                {/* Color Tier / Phantom Meta Deck Selector with Big ◀ ▶ Arrows */}
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 6,
                    padding: '5px 6px',
                    borderRadius: 6,
                    background: 'rgba(10, 10, 14, 0.72)',
                    border: `1.5px solid ${borderCol}`,
                  }}
                >
                  <button
                    className="btn-stone"
                    style={{ padding: 0, width: 38, height: 34, fontSize: 15, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}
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
                      fontSize: 12.5,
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
                    style={{ padding: 0, width: 38, height: 34, fontSize: 15, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}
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
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 12.5, paddingTop: 6, borderTop: '1px solid rgba(255,255,255,0.14)' }}>
                  <span style={{ whiteSpace: 'nowrap' }}>{t.winsCount}: <strong>{profile.characterWins[ch.id] || 0}</strong></span>
                  {charUnlocked && tierUnlocked ? (
                    <button
                      className="btn-gold"
                      style={{ padding: '8px 16px', fontSize: 12.5, whiteSpace: 'nowrap' }}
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
                    <span className="pill pill-red" style={{ fontSize: 11, padding: '4px 10px', whiteSpace: 'nowrap' }}>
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
            botMode={profile.settings.botMode}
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
      {picker}
    </div>
  );
};
