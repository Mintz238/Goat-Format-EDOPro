import { numLang } from '../utils/num';
import React from 'react';
import { AppScreen, CatalogData, Language, ProfileData } from '../types';
import { UI_TEXT } from '../i18n';
import { DeckValidationResult, getCollectionStats } from '../utils/deckRules';
import { getProfileRp, MAX_RANK } from '../utils/rankSystem';
import { audio } from '../utils/audio';
import { Icon } from '../ui/icons';
import { MailDot } from '../ui/Mailbox';

interface Props {
  profile: ProfileData;
  catalog: CatalogData;
  screen: AppScreen;
  activeDeckValidation: DeckValidationResult;
  onNavigate: (s: AppScreen) => void;
  onMail: () => void;
  onSwitchProfile: () => void;
  onToggleLanguage: (lang: Language) => void;
}

export const TopStatusBar: React.FC<Props> = ({
  profile,
  catalog,
  activeDeckValidation,
  onNavigate,
  onMail,
  onToggleLanguage,
}) => {
  const lang = profile.settings.language;
  const t = UI_TEXT[lang];
  const stats = getCollectionStats(catalog, profile.inventory);
  const activeDeck = profile.decks.find((d) => d.id === profile.activeDeckId) || profile.decks[0];

  return (
    <div className="hub-topbar">
      <div style={{ display: 'flex', alignItems: 'center', gap: 7, minWidth: 0 }}>
        <span style={{ color: 'var(--gold-bright)', fontSize: 14 }}>◈</span>
        <span className="gold-title" style={{ fontSize: 12.5 }}>CLASSIC GOAT PRO</span>
        <span style={{ color: '#5b4628' }}>|</span>
        <button
          type="button"
          title={lang === 'vi' ? 'Mở tab Thông Tin Bài Thủ' : 'Open Duelist Info'}
          onClick={() => {
            audio.playSfx('click');
            onNavigate('info');
          }}
          style={{
            background: 'transparent',
            border: 'none',
            padding: '0 8px',
            minHeight: 34,
            borderRadius: 4,
            cursor: 'pointer',
            fontSize: 11.5,
            color: '#e8dcc6',
            fontWeight: 700,
            overflow: 'hidden',
            textOverflow: 'ellipsis',
            whiteSpace: 'nowrap',
            transition: 'background 0.12s',
          }}
          onMouseEnter={(e) => { e.currentTarget.style.background = 'rgba(245, 209, 108, 0.12)'; }}
          onMouseLeave={(e) => { e.currentTarget.style.background = 'transparent'; }}
        >
          {profile.name} • <span style={{ color: 'var(--gold-bright)' }}>{t.rank} {profile.rank}/{MAX_RANK}</span> • <span style={{ color: '#8cd4ff' }}>{getProfileRp(profile)} RP</span>
        </button>
      </div>

      <div style={{ display: 'flex', alignItems: 'center', gap: 5, flexShrink: 0 }}>
        <button className="btn-stone ml-top" data-nav="mail" aria-label={lang === 'vi' ? 'Hộp thư' : 'Letters'} onClick={() => { audio.playSfx('click'); onMail(); }}>
          <Icon name="mail" size={19} />
          <MailDot mail={profile.mail} />
        </button>
        <span className="pill pill-gold" style={{ fontSize: 10.5, padding: '2px 7px' }}>{profile.dp.toLocaleString(numLang.id)} DP</span>
        <span className="pill pill-blue" style={{ fontSize: 10.5, padding: '2px 7px' }}>{stats.unlockedUnique}/{stats.totalUnique} ({stats.pct}%)</span>
        <span
          className={`pill ${activeDeckValidation.valid ? 'pill-green' : 'pill-red'}`}
          style={{ fontSize: 10.5, padding: '2px 7px', maxWidth: 145, overflow: 'hidden', textOverflow: 'ellipsis' }}
        >
          {activeDeck?.name}: {activeDeckValidation.valid ? '✓' : '✕'}
        </span>
        <span className={`pill ${profile.settings.allowForbidden ? 'pill-gold' : 'pill-stone'}`} style={{ borderColor: 'var(--gold-dark)', fontSize: 10, padding: '2px 6px' }}>
          {profile.settings.allowForbidden ? (lang === 'vi' ? 'Cấm x1' : 'Trad x1') : 'Goat 04/05'}
        </span>
        <div style={{ display: 'flex', border: '1px solid var(--gold-dark)', borderRadius: 4, overflow: 'hidden' }}>
          <button
            className={lang === 'vi' ? 'btn-gold' : 'btn-stone'}
            style={{ border: 'none', borderRadius: 0, padding: '0 10px', minHeight: 34, minWidth: 38, fontSize: 11.5 }}
            onClick={() => { audio.playSfx('click'); onToggleLanguage('vi'); }}
          >
            VI
          </button>
          <button
            className={lang === 'en' ? 'btn-gold' : 'btn-stone'}
            style={{ border: 'none', borderRadius: 0, padding: '0 10px', minHeight: 34, minWidth: 38, fontSize: 11.5 }}
            onClick={() => { audio.playSfx('click'); onToggleLanguage('en'); }}
          >
            EN
          </button>
        </div>
      </div>
    </div>
  );
};

export const LeftNavRail: React.FC<{
  language: Language;
  screen: AppScreen;
  hasUpdate?: boolean;
  unclaimedAchievementsCount?: number;
  onNavigate: (s: AppScreen) => void;
  onSwitchProfile: () => void;
}> = ({ language, screen, hasUpdate, unclaimedAchievementsCount = 0, onNavigate, onSwitchProfile }) => {
  const t = UI_TEXT[language];
  const tabs: { key: AppScreen; icon: string; label: string }[] = [
    { key: 'info', icon: '👤', label: t.navInfo },
    { key: 'campaign', icon: '⚔', label: t.navCampaign },
    { key: 'journey', icon: '🧭', label: t.navJourney },
    { key: 'free_duel', icon: '⚡', label: t.navFreeDuel },
    { key: 'draft', icon: '🏆', label: t.navDraft },
    { key: 'odd', icon: '🎲', label: t.navOdd },
    { key: 'shop', icon: '🎴', label: t.navShop },
    { key: 'trader', icon: '⚖', label: t.navTrader },
    { key: 'deck_builder', icon: '🃏', label: t.navDeckBuilder },
    { key: 'album', icon: '📖', label: t.navAlbum },
    { key: 'replays', icon: '▶', label: t.navReplays },
    { key: 'settings', icon: '⚙', label: t.navSettings },
    { key: 'update', icon: '⟳', label: t.navUpdate },
  ];

  return (
    <div className="hub-rail">
      <div className="rail-list">
        {tabs.map((tb) => (
          <button
            key={tb.key}
            className={`rail-tab ${screen === tb.key ? 'active' : ''}`}
            style={{ position: 'relative' }}
            onClick={() => {
              audio.playSfx('click');
              onNavigate(tb.key);
            }}
          >
            <span style={{ width: 18, textAlign: 'center', fontSize: 14, flexShrink: 0 }}>{tb.icon}</span>
            <span style={{ minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis' }}>{tb.label}</span>
            {tb.key === 'info' && unclaimedAchievementsCount > 0 && (
              <span
                style={{
                  position: 'absolute',
                  right: 6,
                  top: '50%',
                  transform: 'translateY(-50%)',
                  minWidth: 16,
                  height: 16,
                  padding: '0 4px',
                  borderRadius: 8,
                  background: '#ffd54f',
                  color: '#1b1307',
                  fontSize: 9,
                  fontWeight: 900,
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                {unclaimedAchievementsCount}
              </span>
            )}
            {tb.key === 'update' && hasUpdate && (
              <span
                style={{
                  position: 'absolute',
                  right: 8,
                  top: '50%',
                  transform: 'translateY(-50%)',
                  width: 8,
                  height: 8,
                  borderRadius: '50%',
                  background: '#ff5252',
                  boxShadow: '0 0 8px rgba(255, 82, 82, 0.9)',
                }}
              />
            )}
          </button>
        ))}
      </div>
      <button
        className="btn-stone"
        style={{ width: '100%', fontSize: 12, padding: '8px 10px' }}
        onClick={() => {
          audio.playSfx('click');
          onSwitchProfile();
        }}
      >
        ⇄ {t.switchProfile}
      </button>
    </div>
  );
};
