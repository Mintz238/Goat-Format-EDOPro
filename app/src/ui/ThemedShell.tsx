// Frame of the themed interfaces: grouped navigation, a header with the pages of the open group, the page.
// Where each part sits (left rail, top tabs, bottom dock, right rail) is up to src/styles/themes.css.
import React, { useState } from 'react';
import type { AppScreen, CatalogData, Language, ProfileData } from '../types';
import { UI_TEXT } from '../i18n';
import { audio } from '../utils/audio';
import { MAX_RANK } from '../utils/rankSystem';
import { MailDot } from './Mailbox';
import { Icon, IconName } from './icons';
import { LangSwitch, MainMenu } from './MainMenu';

interface Group {
  key: string;
  icon: IconName;
  vi: string;
  en: string;
  screens: AppScreen[];
}

const GROUPS: Group[] = [
  { key: 'home', icon: 'home', vi: 'Trang chủ', en: 'Home', screens: ['home'] },
  { key: 'duel', icon: 'sword', vi: 'Đấu', en: 'Duel', screens: ['campaign', 'free_duel', 'draft', 'odd'] },
  { key: 'journey', icon: 'compass', vi: 'Hành Trình', en: 'Journey', screens: ['journey'] },
  { key: 'deck', icon: 'cards', vi: 'Bộ bài', en: 'Cards', screens: ['deck_builder', 'album'] },
  { key: 'shop', icon: 'shop', vi: 'Cửa hàng', en: 'Shop', screens: ['shop', 'trader'] },
  { key: 'me', icon: 'user', vi: 'Hồ sơ', en: 'Profile', screens: ['info', 'replays'] },
];
const SYSTEM: Group = { key: 'system', icon: 'gear', vi: 'Cài đặt', en: 'Settings', screens: ['settings', 'update'] };

export const ThemedShell: React.FC<{
  profile: ProfileData;
  catalog: CatalogData;
  screen: AppScreen;
  deckValid: boolean;
  hasUpdate: boolean;
  gifts: number;
  /** a Journey run is open: its status bar sits in the header */
  hud: boolean;
  onNavigate: (s: AppScreen) => void;
  onMail: () => void;
  onSwitchProfile: () => void;
  onLanguage: (lang: Language) => void;
  children: React.ReactNode;
}> = ({ profile, catalog, screen, deckValid, hasUpdate, gifts, hud, onNavigate, onMail, onSwitchProfile, onLanguage, children }) => {
  const [menu, setMenu] = useState(false);
  const lang: Language = profile.settings.language;
  const t = UI_TEXT[lang];
  const label: Partial<Record<AppScreen, string>> = {
    campaign: t.navCampaign,
    free_duel: t.navFreeDuel,
    draft: t.navDraft,
    odd: t.navOdd,
    deck_builder: t.navDeckBuilder,
    album: t.navAlbum,
    shop: t.navShop,
    trader: t.navTrader,
    info: t.navInfo,
    replays: t.navReplays,
    settings: t.navSettings,
    update: t.navUpdate,
  };
  const group = [...GROUPS, SYSTEM].find((g) => g.screens.includes(screen)) ?? GROUPS[0];
  const go = (s: AppScreen) => {
    audio.playSfx('click');
    onNavigate(s);
  };
  const dot = (g: Group) => (g.key === 'me' && gifts > 0 ? <em className="u-dot">{gifts}</em> : null);

  return (
    <div className="u-shell" data-group={group.key} data-page={screen} data-hud={hud ? 1 : undefined}>
      <nav className="u-nav">
        {GROUPS.map((g) => (
          <button key={g.key} className={g === group ? 'on' : ''} data-nav={g.screens[0]} aria-current={g === group ? 'page' : undefined} onClick={() => go(g.screens[0])}>
            <Icon name={g.icon} size={21} />
            <span>{g[lang]}</span>
            {dot(g)}
          </button>
        ))}
      </nav>
      <header className="u-head">
        {screen !== 'home' && (
          <button className="u-back" data-nav-back aria-label={lang === 'vi' ? 'Về trang chủ' : 'Back to home'} onClick={() => go('home')}>
            <Icon name="back" size={22} />
          </button>
        )}
        <div className="u-title">{screen === 'home' ? 'Classic Goat Pro' : group[lang]}</div>
        {group.screens.length > 1 && (
          <div className="u-sub">
            {group.screens.map((s) => (
              <button key={s} className={s === screen ? 'on' : ''} data-sub={s} onClick={() => go(s)}>
                {label[s]}
                {s === 'update' && hasUpdate && <em className="u-dot" />}
              </button>
            ))}
            {group.key === 'me' && (
              <button
                data-sub="switch"
                onClick={() => {
                  audio.playSfx('click');
                  onSwitchProfile();
                }}
              >
                {t.switchProfile}
              </button>
            )}
          </div>
        )}
        <div className="u-gap" />
        <span className="u-who">{profile.name}</span>
        <span className="u-rank">
          <span>
            {t.rank} <b>{profile.rank}</b>/{MAX_RANK}
          </span>
        </span>
        <span className="u-dp">
          <b>{profile.dp.toLocaleString(lang === 'vi' ? 'vi-VN' : 'en-US')}</b> DP
        </span>
        {screen === 'home' && <LangSwitch lang={lang} onLanguage={onLanguage} />}
        {!hud && (
          <button
            className="u-gear"
            data-nav="mail"
            aria-label={lang === 'vi' ? 'Hộp thư' : 'Letters'}
            onClick={() => {
              audio.playSfx('click');
              onMail();
            }}
          >
            <Icon name="mail" size={21} />
            <MailDot mail={profile.mail} />
          </button>
        )}
        <button className={`u-gear ${group === SYSTEM ? 'on' : ''}`} data-nav="settings" aria-label={t.navSettings} onClick={() => go('settings')}>
          <Icon name="gear" size={21} />
          {hasUpdate && <em className="u-dot" />}
        </button>
        <button
          className="u-gear u-menu"
          data-nav="menu"
          aria-label="Menu"
          onClick={() => {
            audio.playSfx('click');
            setMenu(true);
          }}
        >
          <Icon name="menu" size={23} />
          {hud && <MailDot mail={profile.mail} />}
        </button>
      </header>
      <main className="u-body">{children}</main>
      {menu && (
        <MainMenu
          profile={profile}
          catalog={catalog}
          screen={screen}
          deckValid={deckValid}
          hasUpdate={hasUpdate}
          gifts={gifts}
          onNavigate={onNavigate}
          onMail={onMail}
          onSwitchProfile={onSwitchProfile}
          onLanguage={onLanguage}
          onClose={() => setMenu(false)}
        />
      )}
    </div>
  );
};
