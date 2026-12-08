import React from 'react';
import { CatalogData, Language, ProfileData, SettingsData } from '../types';
import { UI_TEXT } from '../i18n';
import { audio } from '../utils/audio';
import { GiftcodeBar } from './GiftcodeBar';

interface Props {
  profile: ProfileData;
  catalog: CatalogData;
  onUpdateProfile: (updater: (p: ProfileData) => ProfileData) => void;
  onUpdateSettings: (patch: Partial<SettingsData>) => void;
}

export const SettingsView: React.FC<Props> = ({ profile, catalog, onUpdateProfile, onUpdateSettings }) => {
  const s = profile.settings;
  const lang: Language = s.language;
  const t = UI_TEXT[lang];

  return (
    <div className="scroll-pane" style={{ display: 'flex', flexDirection: 'column', gap: 14, maxWidth: 920 }}>
      <div className="stone-panel" style={{ padding: 18, display: 'flex', flexDirection: 'column', gap: 18 }}>
        <div className="gold-title" style={{ fontSize: 20 }}>{t.settingsTitle}</div>

        {/* Language Toggle */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 16, borderBottom: '1px solid #352918', paddingBottom: 14 }}>
          <div>
            <div style={{ fontWeight: 700, color: 'var(--gold-bright)' }}>{t.langLabel}</div>
            <div style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 3 }}>{t.langDesc}</div>
          </div>
          <div style={{ display: 'flex', gap: 8, flexShrink: 0 }}>
            <button
              className={s.language === 'vi' ? 'btn-gold' : 'btn-stone'}
              onClick={() => { audio.playSfx('click'); onUpdateSettings({ language: 'vi' }); }}
            >
              Tiếng Việt
            </button>
            <button
              className={s.language === 'en' ? 'btn-gold' : 'btn-stone'}
              onClick={() => { audio.playSfx('click'); onUpdateSettings({ language: 'en' }); }}
            >
              English
            </button>
          </div>
        </div>

        {/* Allow Forbidden Cards Toggle */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 16, borderBottom: '1px solid #352918', paddingBottom: 14 }}>
          <div>
            <div style={{ fontWeight: 700, color: 'var(--gold-bright)' }}>{t.allowForbiddenLabel}</div>
            <div style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 3 }}>{t.allowForbiddenDesc}</div>
          </div>
          <div style={{ display: 'flex', gap: 8, flexShrink: 0 }}>
            <button
              className={!s.allowForbidden ? 'btn-gold' : 'btn-stone'}
              onClick={() => { audio.playSfx('confirm'); onUpdateSettings({ allowForbidden: false }); }}
            >
              OFF ({t.banStrict})
            </button>
            <button
              className={s.allowForbidden ? 'btn-gold' : 'btn-stone'}
              onClick={() => { audio.playSfx('confirm'); onUpdateSettings({ allowForbidden: true }); }}
            >
              ON (Traditional x1)
            </button>
          </div>
        </div>

        {/* Audio Controls */}
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 18 }}>
          <div>
            <div style={{ fontWeight: 700, fontSize: 13 }}>{t.sfxVolumeLabel}: {Math.round(s.sfxVolume * 100)}%</div>
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={s.sfxVolume}
              style={{ width: '100%', marginTop: 8 }}
              onChange={(e) => onUpdateSettings({ sfxVolume: Number(e.target.value) })}
            />
          </div>
          <div>
            <div style={{ fontWeight: 700, fontSize: 13 }}>{t.bgmVolumeLabel}: {Math.round(s.bgmVolume * 100)}%</div>
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={s.bgmVolume}
              style={{ width: '100%', marginTop: 8 }}
              onChange={(e) => onUpdateSettings({ bgmVolume: Number(e.target.value) })}
            />
          </div>
        </div>

        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 16, borderBottom: '1px solid #352918', paddingBottom: 14 }}>
          <div>
            <div style={{ fontWeight: 700, color: 'var(--gold-bright)' }}>{t.gyroFoilLabel}</div>
            <div style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 3 }}>{t.gyroFoilDesc}</div>
          </div>
          <div style={{ display: 'flex', gap: 8, flexShrink: 0 }}>
            <button
              className={!(s.gyroFoil ?? false) ? 'btn-gold' : 'btn-stone'}
              onClick={() => { audio.playSfx('confirm'); onUpdateSettings({ gyroFoil: false }); }}
            >
              OFF
            </button>
            <button
              className={(s.gyroFoil ?? false) ? 'btn-gold' : 'btn-stone'}
              onClick={() => { audio.playSfx('confirm'); onUpdateSettings({ gyroFoil: true }); }}
            >
              ON
            </button>
          </div>
        </div>

        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 16, borderBottom: '1px solid #352918', paddingBottom: 14 }}>
          <div>
            <div style={{ fontWeight: 700, color: 'var(--gold-bright)' }}>{t.autoCheckUpdateLabel}</div>
            <div style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 3 }}>{t.autoCheckUpdateDesc}</div>
          </div>
          <div style={{ display: 'flex', gap: 8, flexShrink: 0 }}>
            <button
              className={(s.autoCheckUpdate ?? true) ? 'btn-gold' : 'btn-stone'}
              onClick={() => { audio.playSfx('confirm'); onUpdateSettings({ autoCheckUpdate: true }); }}
            >
              ON
            </button>
            <button
              className={!(s.autoCheckUpdate ?? true) ? 'btn-gold' : 'btn-stone'}
              onClick={() => { audio.playSfx('confirm'); onUpdateSettings({ autoCheckUpdate: false }); }}
            >
              OFF
            </button>
          </div>
        </div>

        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, paddingTop: 6 }}>
          <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>{t.customBgmHint}</div>
          <button className="btn-stone" onClick={() => void window.goatAPI.openFolder('bgm')}>
            {t.openBgmFolder}
          </button>
        </div>
      </div>

      <GiftcodeBar
        profile={profile}
        catalog={catalog}
        onUpdateProfile={onUpdateProfile}
      />
    </div>
  );
};
