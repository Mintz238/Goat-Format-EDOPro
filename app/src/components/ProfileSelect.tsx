import { numLang } from '../utils/num';
import { ask } from '../ui/Ask';
import React, { useEffect, useRef, useState } from 'react';
import { InstalledVersionInfo, Language, ProfileData, ProfileSlot, StarterDef } from '../types';
import { UI_TEXT } from '../i18n';
import { audio } from '../utils/audio';
import { useUi } from '../ui/context';
import { LoginThemed, STARTER_ART } from '../ui/LobbyThemed';
import type { CatalogIndex } from '../utils/deckRules';
import { computeSignatureCard } from '../utils/playerStats';
import { Art } from '../ui/JourneyRooms';
import { BranchCorner } from './BranchPanel';
import { shownSlots } from '../utils/profileSlots';

/** What each first deck is good at, seen from its own cards. */
export const STARTER_FACE: Record<string, { art: number; name: string; vi: string; en: string }> = {
  starter_yugi: { art: 46986414, name: 'Yugi', vi: 'Dark Magician cùng nhiều Phép, Bẫy để xoay xở', en: 'Dark Magician, with Spells and Traps for every trouble' },
  starter_kaiba: { art: 89631139, name: 'Kaiba', vi: 'Blue-Eyes White Dragon 3000 ATK, cứ thế mà tấn công', en: 'Blue-Eyes White Dragon, 3000 ATK and straight ahead' },
  starter_jonouchi: { art: 74677422, name: 'Jonouchi', vi: 'Chiến binh khỏe từ lượt đầu, thêm chút may rủi', en: 'Strong warriors from the first turn, and a little luck' },
};

interface Props {
  profiles: (ProfileData | null)[];
  starters: StarterDef[];
  language: Language;
  versionInfo: InstalledVersionInfo;
  idx: CatalogIndex | null;
  onChangeLanguage: (lang: Language) => void;
  onSelectProfile: (profile: ProfileData) => void;
  onCreateProfile: (slot: ProfileSlot, name: string, starter: StarterDef) => void;
  onDeleteProfile: (slot: ProfileSlot) => void;
}

export const ProfileSelect: React.FC<Props> = ({
  profiles,
  starters,
  language,
  versionInfo,
  idx,
  onChangeLanguage,
  onSelectProfile,
  onCreateProfile,
  onDeleteProfile,
}) => {
  const t = UI_TEXT[language];
  const themed = useUi() !== 'classic';
  const [creatingSlot, setCreatingSlot] = useState<ProfileSlot | null>(null);
  const [isFirstTimePrompt, setIsFirstTimePrompt] = useState(false);
  const [nameInput, setNameInput] = useState('');
  const [selectedStarterId, setSelectedStarterId] = useState(starters[0]?.id || 'starter_yugi');
  const autoPromptedRef = useRef(false);

  useEffect(() => {
    if (!autoPromptedRef.current && profiles.every((p) => p === null)) {
      autoPromptedRef.current = true;
      setCreatingSlot(1);
      setIsFirstTimePrompt(true);
      setNameInput('');
    }
  }, [profiles]);

  const chosenStarter = starters.find((s) => s.id === selectedStarterId) || starters[0];

  const handleSubmitCreate = () => {
    const trimmed = nameInput.trim();
    if (!creatingSlot || !trimmed || !chosenStarter) return;
    audio.playSfx('confirm');
    onCreateProfile(creatingSlot, trimmed, chosenStarter);
    setCreatingSlot(null);
    setIsFirstTimePrompt(false);
    setNameInput('');
  };

  const removal = (slot: number) =>
    ask({
      title: language === 'vi' ? `Xoá hồ sơ ${profiles[slot - 1]?.name ?? ''}?` : `Delete ${profiles[slot - 1]?.name ?? ''}?`,
      text: t.confirmDeleteProfile,
      yes: language === 'vi' ? 'Xoá hẳn' : 'Delete',
      danger: true,
    });

  return (
    <div className={themed ? 'u-shell-lite' : undefined} style={{ width: '100%', height: '100%', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', padding: themed ? 0 : '18px 28px', gap: 16, position: 'relative' }}>
      <BranchCorner language={language} installed={versionInfo} />
      {themed ? (
        <LoginThemed
          lang={language}
          title="Classic Goat Pro"
          subtitle={language === 'vi' ? 'Đấu trường thể thức Goat 2005' : 'The Goat Format arena, 2005'}
          ask={language === 'vi' ? 'Bạn là ai?' : 'Who are you?'}
          profiles={profiles}
          face={(x) => (idx && computeSignatureCard(x, idx)?.card.id) || STARTER_ART(x.starterId)}
          texts={{ load: t.loadProfile, create: t.createNewDuelist, empty: t.emptySlot, rank: t.rank, wins: language === 'vi' ? 'Thắng' : 'Wins' }}
          onLang={onChangeLanguage}
          onLoad={onSelectProfile}
          onDelete={async (slot) => {
            if (await removal(slot)) onDeleteProfile(slot);
          }}
          onCreate={(slot) => {
            setCreatingSlot(slot);
            setIsFirstTimePrompt(false);
            setNameInput('');
          }}
        />
      ) : (
        <>
      <div style={{ position: 'absolute', top: 14, right: 20, display: 'flex', gap: 6 }}>
        <button
          className={language === 'vi' ? 'btn-gold' : 'btn-stone'}
          onClick={() => { audio.playSfx('click'); onChangeLanguage('vi'); }}
        >
          Tiếng Việt
        </button>
        <button
          className={language === 'en' ? 'btn-gold' : 'btn-stone'}
          onClick={() => { audio.playSfx('click'); onChangeLanguage('en'); }}
        >
          English
        </button>
      </div>

      <div style={{ textAlign: 'center' }}>
        <div style={{ fontSize: 28, color: 'var(--gold-bright)', lineHeight: 1 }}>◈</div>
        <div className="gold-title" style={{ fontSize: 28, letterSpacing: 2.2, marginTop: 4 }}>{t.appTitle}</div>
        <div style={{ color: 'var(--text-muted)', fontSize: 12, marginTop: 4, letterSpacing: 1.4 }}>{t.appSubtitle}</div>
      </div>

      <div className="gold-title" style={{ fontSize: 14 }}>{t.selectProfile}</div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(240px, 310px))', gap: 16, width: '100%', justifyContent: 'center' }}>
        {shownSlots(profiles).map((slot) => {
          const prof = profiles[slot - 1];
          return (
            <div key={slot} className="stone-panel gold-frame" style={{ padding: 18, display: 'flex', flexDirection: 'column', justifyContent: 'space-between', minHeight: 210 }}>
              <div style={{ fontSize: 11, color: 'var(--gold-mid)', fontWeight: 800, letterSpacing: 1 }}>SLOT #{slot}</div>
              {prof ? (
                <>
                  <div style={{ margin: '8px 0' }}>
                    <div style={{ fontSize: 21, fontWeight: 800, color: 'var(--gold-bright)' }}>{prof.name}</div>
                    <div style={{ marginTop: 8, display: 'flex', flexDirection: 'column', gap: 4, fontSize: 13, color: '#ddd0b8' }}>
                      <div>{t.rank}: <strong>{prof.rank} / 7</strong></div>
                      <div>{t.dp}: <strong style={{ color: 'var(--gold-bright)' }}>{prof.dp.toLocaleString(numLang.id)} DP</strong></div>
                      <div>{t.winsCount}: <strong>{prof.totalWins}W / {prof.totalLosses}L</strong></div>
                    </div>
                  </div>
                  <div style={{ display: 'flex', gap: 8 }}>
                    <button
                      className="btn-gold"
                      style={{ flex: 1, padding: '8px 10px' }}
                      onClick={() => { audio.playSfx('confirm'); onSelectProfile(prof); }}
                    >
                      {t.loadProfile}
                    </button>
                    <button
                      className="btn-danger"
                      onClick={async () => {
                        if (await removal(slot)) onDeleteProfile(slot);
                      }}
                    >
                      ✕
                    </button>
                  </div>
                </>
              ) : (
                <>
                  <div style={{ color: 'var(--text-muted)', fontSize: 14, textAlign: 'center', margin: '22px 0' }}>
                    — {t.emptySlot} —
                  </div>
                  <button
                    className="btn-gold"
                    style={{ padding: '9px 12px' }}
                    onClick={() => {
                      audio.playSfx('click');
                      setCreatingSlot(slot);
                      setIsFirstTimePrompt(false);
                      setNameInput('');
                    }}
                  >
                    + {t.createNewDuelist}
                  </button>
                </>
              )}
            </div>
          );
        })}
      </div>

        </>
      )}

      {creatingSlot && (
        <div className="modal-backdrop">
          <div className="stone-panel gold-frame u-modal ul-new">
            <header>
              <h2>
                {isFirstTimePrompt ? t.welcomeTitle : t.createNewDuelist}
                {isFirstTimePrompt && <small>{t.welcomeSubtitle}</small>}
              </h2>
              <div className="ul-lang2">
                {(['vi', 'en'] as Language[]).map((l) => (
                  <button key={l} className={l === language ? 'on' : ''} aria-pressed={l === language} onClick={() => { audio.playSfx('click'); onChangeLanguage(l); }}>
                    {l.toUpperCase()}
                  </button>
                ))}
              </div>
            </header>

            <label className="ul-field">
              <span>{t.duelistName}</span>
              <input
                className="input-stone"
                value={nameInput}
                maxLength={24}
                autoFocus
                placeholder={t.enterNamePlaceholder}
                onChange={(e) => setNameInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && nameInput.trim() && chosenStarter) handleSubmitCreate();
                }}
              />
            </label>

            <p className="ul-pick">{t.chooseStarter}</p>
            <div className="ul-starters">
              {starters.map((st) => {
                const face = STARTER_FACE[st.id] ?? STARTER_FACE.starter_yugi;
                const active = st.id === selectedStarterId;
                return (
                  <button
                    key={st.id}
                    type="button"
                    data-starter={st.id}
                    aria-pressed={active}
                    className={`ul-starter${active ? ' on' : ''}`}
                    onClick={() => { audio.playSfx('click'); setSelectedStarterId(st.id); }}
                  >
                    <Art id={face.art} top />
                    <b>{face.name}</b>
                    <span>{language === 'vi' ? face.vi : face.en}</span>
                  </button>
                );
              })}
            </div>

            <footer>
              <button
                className="btn-stone"
                data-back
                onClick={() => {
                  setCreatingSlot(null);
                  setIsFirstTimePrompt(false);
                }}
              >
                {t.cancel}
              </button>
              <button className="btn-gold" data-create disabled={!nameInput.trim() || !chosenStarter} onClick={handleSubmitCreate}>
                {nameInput.trim() ? t.startJourney : language === 'vi' ? 'Nhập tên trước đã' : 'Type a name first'}
              </button>
            </footer>
          </div>
        </div>
      )}
    </div>
  );
};
