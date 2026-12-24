// The menu behind the button at the end of the header: every place of the lobby, letters, language and profile, from any
// page and also in the middle of a Journey run. The same doors as the rail of the first interface.
import React, { useEffect } from 'react';
import type { AppScreen, CatalogData, Language, ProfileData } from '../types';
import { UI_TEXT } from '../i18n';
import { audio } from '../utils/audio';
import { getCollectionStats } from '../utils/deckRules';
import { getProfileRp, MAX_RANK } from '../utils/rankSystem';
import { MailDot } from './Mailbox';
import { Icon, IconName } from './icons';

interface Props {
  profile: ProfileData;
  catalog: CatalogData;
  screen: AppScreen;
  deckValid: boolean;
  hasUpdate: boolean;
  gifts: number;
  onNavigate: (s: AppScreen) => void;
  onMail: () => void;
  onSwitchProfile: () => void;
  onLanguage: (lang: Language) => void;
  onClose: () => void;
}

/** VI / EN */
export const LangSwitch: React.FC<{ lang: Language; onLanguage: (lang: Language) => void }> = ({ lang, onLanguage }) => (
  <div className="u-lang" role="group" aria-label={lang === 'vi' ? 'Ngôn ngữ' : 'Language'}>
    {(['vi', 'en'] as const).map((l) => (
      <button key={l} data-lang={l} className={l === lang ? 'on' : ''} aria-pressed={l === lang} onClick={() => (audio.playSfx('click'), onLanguage(l))}>
        {l.toUpperCase()}
      </button>
    ))}
  </div>
);

export const MainMenu: React.FC<Props> = ({ profile, catalog, screen, deckValid, hasUpdate, gifts, onNavigate, onMail, onSwitchProfile, onLanguage, onClose }) => {
  const lang = profile.settings.language;
  const t = UI_TEXT[lang];
  const L = (vi: string, en: string) => (lang === 'vi' ? vi : en);
  const col = getCollectionStats(catalog, profile.inventory);
  const deck = profile.decks.find((d) => d.id === profile.activeDeckId) || profile.decks[0];
  useEffect(() => {
    const key = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [onClose]);
  const act = (f: () => void) => () => {
    audio.playSfx('click');
    onClose();
    f();
  };
  const place = (key: AppScreen, icon: IconName, name: string, dot?: React.ReactNode) => (
    <button key={key} data-menu={key} className={key === screen ? 'on' : ''} aria-current={key === screen ? 'page' : undefined} onClick={act(() => onNavigate(key))}>
      <Icon name={icon} size={24} width={2.3} />
      <span>{name}</span>
      {dot}
    </button>
  );
  return (
    <div className="modal-backdrop mm-back" onClick={onClose}>
      <section className="mm" role="dialog" aria-label="Menu" onClick={(e) => e.stopPropagation()}>
        <header>
          <h1>Menu</h1>
          <p>
            <b>{profile.name}</b>
            <span>
              {t.rank} {profile.rank}/{MAX_RANK}, {getProfileRp(profile)} RP
            </span>
            <span className="dp">{profile.dp.toLocaleString(lang === 'vi' ? 'vi-VN' : 'en-US')} DP</span>
            <span>
              {L('Đã có', 'Owned')} {col.unlockedUnique}/{col.totalUnique}
            </span>
            <span className={deckValid ? 'ok' : 'bad'}>
              {deck?.name}: {deckValid ? L('hợp lệ', 'legal') : L('chưa hợp lệ', 'not legal')}
            </span>
            <span>{profile.settings.allowForbidden ? L('Lá cấm: 1 bản', 'Banned cards: 1 copy') : L('Luật Goat 04/2005', 'Goat list 04/2005')}</span>
          </p>
          <LangSwitch lang={lang} onLanguage={onLanguage} />
          <button className="u-gear" data-menu="close" aria-label={L('Đóng', 'Close')} onClick={act(() => {})}>
            <Icon name="cross" size={24} width={3} />
          </button>
        </header>
        <div className="mm-grid">
          {place('campaign', 'sword', t.navCampaign)}
          {place('free_duel', 'bolt', t.navFreeDuel)}
          {place('draft', 'crown', t.navDraft)}
          {place('odd', 'dice', t.navOdd)}
          {place('journey', 'compass', t.navJourney)}
          {place('deck_builder', 'cards', t.navDeckBuilder)}
          {place('album', 'book', t.navAlbum)}
          {place('shop', 'pack', t.navShop)}
          {place('trader', 'coin', t.navTrader)}
          <button data-menu="mail" onClick={act(onMail)}>
            <Icon name="mail" size={24} width={2.3} />
            <span>{L('Hộp thư', 'Letters')}</span>
            <MailDot mail={profile.mail} />
          </button>
          {place('info', 'user', t.navInfo, gifts > 0 && <em className="u-dot">{gifts}</em>)}
          {place('replays', 'play', t.navReplays)}
          <button data-menu="switch" onClick={act(onSwitchProfile)}>
            <Icon name="swap" size={24} width={2.3} />
            <span>{t.switchProfile}</span>
          </button>
          {place('settings', 'gear', t.navSettings)}
          {place('update', 'update', t.navUpdate, hasUpdate && <em className="u-dot" />)}
        </div>
      </section>
    </div>
  );
};
