import React from 'react';
import { AspectRatioPreset, CatalogData, Language, ProfileData, SettingsData } from '../types';
import { UI_TEXT } from '../i18n';
import { ASPECT_PRESETS, useViewportScale } from '../utils/viewportScale';
import { audio } from '../utils/audio';
import { GiftcodeBar } from './GiftcodeBar';
import { UI_THEMES } from '../ui/themes';
import { useUi } from '../ui/context';
import { SettingPage, SettingsThemed } from '../ui/LobbyThemed';
import { BOT_MODE_NAMES, type BotModeSetting } from '../utils/botMode';

const BOT_LEVELS: BotModeSetting[] = ['auto', 'easy', 'normal', 'hard'];

interface Props {
  profile: ProfileData;
  catalog: CatalogData;
  onUpdateProfile: (updater: (p: ProfileData) => ProfileData) => void;
  onUpdateSettings: (patch: Partial<SettingsData>) => void;
  /** opens the what's-new window */
  onGuide: () => void;
}

export const SettingsView: React.FC<Props> = ({ profile, catalog, onUpdateProfile, onUpdateSettings, onGuide }) => {
  const s = profile.settings;
  const lang: Language = s.language;
  const t = UI_TEXT[lang];
  const ui = useUi();
  const vp = useViewportScale(s.aspectRatio, s.safeArea);
  const currentRatio: AspectRatioPreset = s.aspectRatio || 'auto';
  const [logText, setLogText] = React.useState<string | null>(null);
  const [logNote, setLogNote] = React.useState('');
  const canLog = typeof window.goatAPI.getDebugLog === 'function';

  const picker = (
          <div className="ui-pick">
            {UI_THEMES.map((x) => (
              <button
                key={x.id}
                className={x.id === ui ? 'on' : ''}
                data-ui-pick={x.id}
                aria-pressed={x.id === ui}
                onClick={() => {
                  audio.playSfx('confirm');
                  onUpdateSettings({ uiTheme: x.id });
                }}
              >
                <img src={`./ui/${x.id}.jpg`} alt="" draggable={false} />
                <b>{x[lang]}</b>
                <small>{lang === 'vi' ? x.desc_vi : x.desc_en}</small>
              </button>
            ))}
          </div>
  );
  const logTools = (
    <>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
              <button
                className="btn-stone"
                onClick={async () => {
                  audio.playSfx('click');
                  if (logText !== null) { setLogText(null); return; }
                  setLogText((await window.goatAPI.getDebugLog?.()) || t.logEmpty);
                }}
              >
                {logText !== null ? t.logHide : t.logShow}
              </button>
              <button
                className="btn-gold"
                onClick={async () => {
                  audio.playSfx('confirm');
                  const name = await window.goatAPI.exportDebugLog?.();
                  setLogNote(name ? t.logExported + name : t.logExportFailed);
                }}
              >
                {t.logExport}
              </button>
              {logNote && <span style={{ fontSize: 12, color: 'var(--gold-bright)' }}>{logNote}</span>}
            </div>
            {logText !== null && (
              <pre style={{ margin: 0, maxHeight: 220, overflow: 'auto', fontSize: 10, lineHeight: 1.35, background: '#0d0a06', border: '1px solid #352918', padding: 8, whiteSpace: 'pre-wrap', wordBreak: 'break-all', userSelect: 'text' }}>
                {logText.split('\n').slice(-250).join('\n')}
              </pre>
            )}
    </>
  );

  if (ui !== 'classic') {
    const L = (vi: string, en: string) => (lang === 'vi' ? vi : en);
    const onOff = (value: boolean, key: 'gameMusic' | 'gyroFoil' | 'autoStandby' | 'autoPlace' | 'autoCheckUpdate' | 'safeArea') => [
      { on: value, label: L('Bật', 'On'), set: () => onUpdateSettings({ [key]: true }) },
      { on: !value, label: L('Tắt', 'Off'), set: () => onUpdateSettings({ [key]: false }) },
    ];
    const pages: SettingPage[] = [
      {
        id: 'look',
        icon: 'brush',
        name: L('Giao diện', 'Interface'),
        rows: [{ name: L('Chọn giao diện', 'Choose an interface'), note: L('Đổi ngay khi chạm. Mỗi hồ sơ nhớ giao diện riêng.', 'Changes at once. Each profile keeps its own.'), wide: true, body: picker }],
      },
      {
        id: 'duel',
        icon: 'sword',
        name: L('Trận đấu', 'Duels'),
        rows: [
          {
            name: L('Hiệu ứng trận đấu', 'Duel effects'),
            note: L('Đầy đủ có rung màn hình, tia lửa và khựng hình. Nhẹ cho máy yếu.', 'Full has screen shake, sparks and hit pauses. Light suits weak devices.'),
            options: ([[2, 'Đầy đủ', 'Full'], [1, 'Nhẹ', 'Light'], [0, 'Tắt', 'Off']] as const).map(([v, vi, en]) => ({ on: (s.fxLevel ?? 2) === v, label: L(vi, en), set: () => onUpdateSettings({ fxLevel: v }) })),
          },
          { name: t.botModeLabel, note: t.botModeDesc, options: BOT_LEVELS.map((m) => ({ on: (s.botMode ?? 'auto') === m, label: BOT_MODE_NAMES[m][lang], set: () => onUpdateSettings({ botMode: m }) })) },
          { name: t.autoStandbyLabel, note: t.autoStandbyDesc, options: onOff(s.autoStandby ?? true, 'autoStandby') },
          { name: t.autoPlaceLabel, note: t.autoPlaceDesc, options: onOff(s.autoPlace ?? false, 'autoPlace') },
          {
            name: t.allowForbiddenLabel,
            note: t.allowForbiddenDesc,
            options: [
              { on: !s.allowForbidden, label: L('Tắt', 'Off'), set: () => onUpdateSettings({ allowForbidden: false }) },
              { on: s.allowForbidden, label: L('Bật, 1 lá', 'On, 1 copy'), set: () => onUpdateSettings({ allowForbidden: true }) },
            ],
          },
        ],
      },
      {
        id: 'sound',
        icon: 'sound',
        name: L('Âm thanh', 'Sound'),
        rows: [
          { name: t.sfxVolumeLabel, slider: { value: s.sfxVolume, set: (v) => onUpdateSettings({ sfxVolume: v }) } },
          { name: t.bgmVolumeLabel, slider: { value: s.bgmVolume, set: (v) => onUpdateSettings({ bgmVolume: v }) } },
          {
            name: L('Nhạc của game', 'The game\'s music'),
            note: L('Sảnh và mỗi vùng đất có giai điệu riêng. Nghe lại ở Hành Trình, mục Cuốn sách, ngăn Hộp nhạc.', 'The lobby and every land have a tune. Hear them again in Journey, The book, Music box.'),
            options: onOff(s.gameMusic ?? true, 'gameMusic'),
          },
          {
            name: L('Nhạc của bạn', 'Your own music'),
            note: t.customBgmHint,
            body: (
              <button className="u-btn" onClick={() => void window.goatAPI.openFolder('bgm')}>
                {t.openBgmFolder}
              </button>
            ),
          },
        ],
      },
      {
        id: 'screen',
        icon: 'screen',
        name: L('Màn hình', 'Screen'),
        rows: [
          {
            name: L('Tỉ lệ màn hình', 'Screen shape'),
            note: L(`Đang dùng ${vp.resolvedLabel}, phóng ${Math.round(vp.scale * 100)}%. Màn thật ${vp.winW}×${vp.winH}.`, `Using ${vp.resolvedLabel}, scaled ${Math.round(vp.scale * 100)}%. Real screen ${vp.winW}×${vp.winH}.`),
            wide: true,
            options: [
              { on: currentRatio === 'auto', label: L('Tự động', 'Automatic'), set: () => onUpdateSettings({ aspectRatio: 'auto' }) },
              ...ASPECT_PRESETS.map((p) => ({ on: currentRatio === p.id, label: p.label, set: () => onUpdateSettings({ aspectRatio: p.id }) })),
            ],
          },
          { name: L('Tránh tai thỏ và camera', 'Avoid the notch and camera'), options: onOff(s.safeArea ?? true, 'safeArea') },
          { name: t.gyroFoilLabel, note: t.gyroFoilDesc, options: onOff(s.gyroFoil ?? false, 'gyroFoil') },
        ],
      },
      {
        id: 'more',
        icon: 'globe',
        name: L('Khác', 'More'),
        rows: [
          {
            name: t.langLabel,
            note: t.langDesc,
            options: [
              { on: s.language === 'vi', label: 'Tiếng Việt', set: () => onUpdateSettings({ language: 'vi' }) },
              { on: s.language === 'en', label: 'English', set: () => onUpdateSettings({ language: 'en' }) },
            ],
          },
          { name: t.autoCheckUpdateLabel, note: t.autoCheckUpdateDesc, options: onOff(s.autoCheckUpdate ?? true, 'autoCheckUpdate') },
          {
            name: L('Có gì mới', 'What is new'),
            note: L('Mười hai thứ chỉ nhánh này có, kèm lối đi thẳng tới từng thứ.', 'Twelve things only this branch has, with a way straight to each.'),
            body: <button className="u-btn" data-guide="open" onClick={onGuide}>{L('Mở', 'Open')}</button>,
          },
          { name: 'Giftcode', wide: true, body: <GiftcodeBar profile={profile} catalog={catalog} onUpdateProfile={onUpdateProfile} /> },
          ...(canLog ? [{ name: t.logTitle, note: t.logHint, wide: true, body: <div className="uo-log">{logTools}</div> }] : []),
        ],
      },
    ];
    return <SettingsThemed pages={pages} />;
  }

  return (
    <div className="scroll-pane" style={{ display: 'flex', flexDirection: 'column', gap: 12, width: '100%', height: '100%' }}>
      <div className="stone-panel" style={{ padding: '16px 20px', display: 'flex', flexDirection: 'column', gap: 16, width: '100%' }}>
        <div className="gold-title" style={{ fontSize: 20 }}>{t.settingsTitle}</div>

        {/* Interface */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 9, borderBottom: '1px solid #352918', paddingBottom: 14 }}>
          <div>
            <div style={{ fontWeight: 700, color: 'var(--gold-bright)' }}>{lang === 'vi' ? 'Giao diện' : 'Interface'}</div>
            <div style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 3 }}>
              {lang === 'vi' ? 'Chạm để đổi ngay. Mỗi hồ sơ nhớ giao diện riêng.' : 'Tap to switch at once. Each profile keeps its own.'}
            </div>
          </div>
          {picker}
        </div>

        {/* Duel effects */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 16, borderBottom: '1px solid #352918', paddingBottom: 14 }}>
          <div>
            <div style={{ fontWeight: 700, color: 'var(--gold-bright)' }}>{lang === 'vi' ? 'Hiệu ứng trận đấu' : 'Duel effects'}</div>
            <div style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 3 }}>
              {lang === 'vi'
                ? 'Đầy đủ: rung màn hình, tia lửa, khựng hình khi trúng đòn. Nhẹ: bớt hạt, không rung (máy yếu).'
                : 'Full: screen shake, sparks and hit pauses. Light: fewer particles, no shake (weak devices).'}
            </div>
          </div>
          <div style={{ display: 'flex', gap: 8, flexShrink: 0 }}>
            {([[2, 'Đầy đủ', 'Full'], [1, 'Nhẹ', 'Light'], [0, 'Tắt', 'Off']] as const).map(([v, vi, en]) => (
              <button
                key={v}
                className={(s.fxLevel ?? 2) === v ? 'btn-gold' : 'btn-stone'}
                onClick={() => { audio.playSfx('confirm'); onUpdateSettings({ fxLevel: v }); }}
              >
                {lang === 'vi' ? vi : en}
              </button>
            ))}
          </div>
        </div>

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
            <div style={{ fontWeight: 700, color: 'var(--gold-bright)' }}>{lang === 'vi' ? 'Có gì mới' : 'What is new'}</div>
            <div style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 3 }}>
              {lang === 'vi' ? 'Mười hai thứ chỉ nhánh này có, kèm lối đi thẳng tới từng thứ.' : 'Twelve things only this branch has, with a way straight to each.'}
            </div>
          </div>
          <button className="btn-stone" data-guide="open" onClick={onGuide}>{lang === 'vi' ? 'Mở' : 'Open'}</button>
        </div>

        {/* The game's own tunes */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 16, borderBottom: '1px solid #352918', paddingBottom: 14 }}>
          <div>
            <div style={{ fontWeight: 700, color: 'var(--gold-bright)' }}>{lang === 'vi' ? 'Nhạc của game' : "The game's music"}</div>
            <div style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 3 }}>
              {lang === 'vi' ? 'Sảnh và mỗi vùng đất có giai điệu riêng. Có nhạc của bạn trong thư mục BGM thì nhạc đó được phát thay.' : 'The lobby and every land have a tune. Music of your own in the BGM folder plays instead.'}
            </div>
          </div>
          <div style={{ display: 'flex', gap: 8, flexShrink: 0 }}>
            {[true, false].map((v) => (
              <button key={String(v)} className={(s.gameMusic ?? true) === v ? 'btn-gold' : 'btn-stone'} onClick={() => { audio.playSfx('confirm'); onUpdateSettings({ gameMusic: v }); }}>
                {v ? (lang === 'vi' ? 'Bật' : 'On') : lang === 'vi' ? 'Tắt' : 'Off'}
              </button>
            ))}
          </div>
        </div>

        {/* Display Aspect Ratio & Fixed Virtual Canvas */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10, borderBottom: '1px solid #352918', paddingBottom: 14 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
            <div>
              <div style={{ fontWeight: 700, color: 'var(--gold-bright)' }}>
                {lang === 'vi' ? 'Tỉ Lệ Màn Hình Cố Định (Scale Chuẩn)' : 'Fixed Aspect Ratio & Scaling'}
              </div>
              <div style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 2 }}>
                {lang === 'vi'
                  ? `Đang hiển thị: ${vp.resolvedLabel} • Tỉ lệ phóng ${Math.round(vp.scale * 100)}% (Màn thật: ${vp.winW}×${vp.winH})`
                  : `Active Canvas: ${vp.resolvedLabel} • Scale ${Math.round(vp.scale * 100)}% (Screen: ${vp.winW}×${vp.winH})`}
              </div>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexShrink: 0 }}>
              <span style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>
                {lang === 'vi' ? 'Vùng an toàn (Tai thỏ/Camera):' : 'Safe Area (Notch/Cutout):'}
              </span>
              <button
                className={(s.safeArea ?? true) ? 'btn-gold' : 'btn-stone'}
                style={{ padding: '4px 10px', fontSize: 11 }}
                onClick={() => { audio.playSfx('confirm'); onUpdateSettings({ safeArea: true }); }}
              >
                ON
              </button>
              <button
                className={!(s.safeArea ?? true) ? 'btn-gold' : 'btn-stone'}
                style={{ padding: '4px 10px', fontSize: 11 }}
                onClick={() => { audio.playSfx('confirm'); onUpdateSettings({ safeArea: false }); }}
              >
                OFF
              </button>
            </div>
          </div>

          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            <button
              className={currentRatio === 'auto' ? 'btn-gold' : 'btn-stone'}
              style={{ padding: '5px 10px', fontSize: 11 }}
              onClick={() => { audio.playSfx('confirm'); onUpdateSettings({ aspectRatio: 'auto' }); }}
            >
              {lang === 'vi' ? 'Tự động (Khớp máy)' : 'Auto (Match Device)'}
            </button>
            {ASPECT_PRESETS.map((p) => (
              <button
                key={p.id}
                className={currentRatio === p.id ? 'btn-gold' : 'btn-stone'}
                style={{ padding: '5px 10px', fontSize: 11 }}
                onClick={() => { audio.playSfx('confirm'); onUpdateSettings({ aspectRatio: p.id }); }}
              >
                {p.label}
              </button>
            ))}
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
            <div style={{ fontWeight: 700, color: 'var(--gold-bright)' }}>{t.botModeLabel}</div>
            <div style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 3 }}>{t.botModeDesc}</div>
          </div>
          <div style={{ display: 'flex', gap: 8, flexShrink: 0 }}>
            {BOT_LEVELS.map((m) => (
              <button
                key={m}
                className={(s.botMode ?? 'auto') === m ? 'btn-gold' : 'btn-stone'}
                onClick={() => { audio.playSfx('confirm'); onUpdateSettings({ botMode: m }); }}
              >
                {BOT_MODE_NAMES[m][lang]}
              </button>
            ))}
          </div>
        </div>

        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 16, borderBottom: '1px solid #352918', paddingBottom: 14 }}>
          <div>
            <div style={{ fontWeight: 700, color: 'var(--gold-bright)' }}>{t.autoStandbyLabel}</div>
            <div style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 3 }}>{t.autoStandbyDesc}</div>
          </div>
          <div style={{ display: 'flex', gap: 8, flexShrink: 0 }}>
            <button
              className={!(s.autoStandby ?? true) ? 'btn-gold' : 'btn-stone'}
              onClick={() => { audio.playSfx('confirm'); onUpdateSettings({ autoStandby: false }); }}
            >
              OFF
            </button>
            <button
              className={(s.autoStandby ?? true) ? 'btn-gold' : 'btn-stone'}
              onClick={() => { audio.playSfx('confirm'); onUpdateSettings({ autoStandby: true }); }}
            >
              ON
            </button>
          </div>
        </div>

        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 16, borderBottom: '1px solid #352918', paddingBottom: 14 }}>
          <div>
            <div style={{ fontWeight: 700, color: 'var(--gold-bright)' }}>{t.autoPlaceLabel}</div>
            <div style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 3 }}>{t.autoPlaceDesc}</div>
          </div>
          <div style={{ display: 'flex', gap: 8, flexShrink: 0 }}>
            <button
              className={!(s.autoPlace ?? false) ? 'btn-gold' : 'btn-stone'}
              onClick={() => { audio.playSfx('confirm'); onUpdateSettings({ autoPlace: false }); }}
            >
              OFF
            </button>
            <button
              className={(s.autoPlace ?? false) ? 'btn-gold' : 'btn-stone'}
              onClick={() => { audio.playSfx('confirm'); onUpdateSettings({ autoPlace: true }); }}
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
        {canLog && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8, borderTop: '1px solid #352918', paddingTop: 12 }}>
            <div style={{ fontWeight: 700, color: 'var(--gold-bright)' }}>{t.logTitle}</div>
            <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>{t.logHint}</div>
            {logTools}
          </div>
        )}
      </div>

      <GiftcodeBar
        profile={profile}
        catalog={catalog}
        onUpdateProfile={onUpdateProfile}
      />
    </div>
  );
};
