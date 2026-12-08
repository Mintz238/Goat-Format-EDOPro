import React, { useState } from 'react';
import { CampaignData, CharacterDef, ProfileData, SettingsData } from '../types';
import { UI_TEXT } from '../i18n';
import { CatalogIndex } from '../utils/deckRules';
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
  onChallenge: (character: CharacterDef, matchMode: boolean) => void;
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
  const [inspectChar, setInspectChar] = useState<CharacterDef | null>(null);
  const selectedMat = profile.settings.duelMat || 'classic_stone';

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 8, height: '100%' }}>
      <div className="stone-panel" style={{ padding: '7px 10px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexShrink: 0 }}>
        <div style={{ minWidth: 0 }}>
          <div className="gold-title" style={{ fontSize: 13.5, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{t.freeDuelTitle}</div>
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
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(230px, 1fr))', gap: 8 }}>
          {campaign.characters.map((ch) => {
            // Free Duel requires defeating this character in Campaign first
            const unlocked = Boolean(profile.campaignCleared?.[ch.id] || (profile.characterWins[ch.id] || 0) > 0);
            return (
              <div key={ch.id} className="stone-panel" style={{ padding: 10, display: 'flex', flexDirection: 'column', gap: 8, opacity: unlocked ? 1 : 0.56, overflow: 'hidden', minWidth: 0 }}>
                <div style={{ display: 'flex', gap: 9, alignItems: 'flex-start' }}>
                  <div style={{ width: 64, height: 64, flexShrink: 0 }}>
                    <img
                      src={`goat://characters/${ch.id}.png`}
                      alt={ch.name_en}
                      style={{ width: '100%', height: '100%', borderRadius: 6, objectFit: 'cover', objectPosition: 'top center', border: '1.5px solid var(--gold-mid)' }}
                    />
                  </div>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 4 }}>
                      <div style={{ fontSize: 10.5, color: 'var(--gold-mid)', fontWeight: 700 }}>{t.rank} {ch.rank}</div>
                      <button
                        title={lang === 'vi' ? 'Soi bộ bài đối thủ' : 'Inspect opponent deck'}
                        onClick={(e) => {
                          e.stopPropagation();
                          audio.playSfx('click');
                          setInspectChar(ch);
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
                    <div style={{ fontSize: 14, fontWeight: 800, color: 'var(--gold-bright)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      {lang === 'vi' ? ch.name_vi : ch.name_en}
                    </div>
                    <div style={{ fontSize: 11, color: 'var(--text-muted)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      {lang === 'vi' ? ch.archetype_vi : ch.archetype_en}
                    </div>
                  </div>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 11.5, paddingTop: 4, borderTop: '1px solid rgba(111,80,26,0.35)' }}>
                  <span style={{ whiteSpace: 'nowrap' }}>{t.winsCount}: <strong>{profile.characterWins[ch.id] || 0}</strong></span>
                  {unlocked ? (
                    <button
                      className="btn-gold"
                      style={{ padding: '5px 11px', fontSize: 11, whiteSpace: 'nowrap' }}
                      disabled={!deckValid}
                      onClick={() => {
                        audio.playSfx('confirm');
                        onChallenge(ch, matchMode);
                      }}
                    >
                      ⚔ {t.challengeDuel}
                    </button>
                  ) : (
                    <span className="pill pill-red" style={{ fontSize: 10, padding: '2px 7px', whiteSpace: 'nowrap' }}>
                      🔒 {lang === 'vi' ? 'Thắng Chiến Dịch' : 'Beat in Campaign'}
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
