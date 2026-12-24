import { ask } from '../ui/Ask';
import React, { useEffect, useRef, useState } from 'react';
import { InstalledVersionInfo, Language, ProfileData, ProfileSlot, StarterDef } from '../types';
import { UI_TEXT } from '../i18n';
import { audio } from '../utils/audio';
import { useUi } from '../ui/context';
import { LoginThemed } from '../ui/LobbyThemed';
import { BranchCorner } from './BranchPanel';
import { shownSlots } from '../utils/profileSlots';

interface Props {
  profiles: (ProfileData | null)[];
  starters: StarterDef[];
  language: Language;
  versionInfo: InstalledVersionInfo;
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
                      <div>{t.dp}: <strong style={{ color: 'var(--gold-bright)' }}>{prof.dp.toLocaleString()} DP</strong></div>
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
          <div className="stone-panel gold-frame u-modal ul-new" style={{ width: 620, maxWidth: '94%', maxHeight: '92%', padding: 18, display: 'flex', flexDirection: 'column', gap: 12, overflowY: 'auto' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 10 }}>
              <div style={{ minWidth: 0 }}>
                <div className="gold-title" style={{ fontSize: 16.5 }}>
                  {isFirstTimePrompt ? t.welcomeTitle : `${t.createNewDuelist} (Slot #${creatingSlot})`}
                </div>
                {isFirstTimePrompt && (
                  <div style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 3 }}>
                    {t.welcomeSubtitle}
                  </div>
                )}
              </div>
              <div style={{ display: 'flex', border: '1px solid var(--gold-dark)', borderRadius: 4, overflow: 'hidden', flexShrink: 0 }}>
                <button
                  className={language === 'vi' ? 'btn-gold' : 'btn-stone'}
                  style={{ border: 'none', borderRadius: 0, padding: '3px 9px', fontSize: 11 }}
                  onClick={() => { audio.playSfx('click'); onChangeLanguage('vi'); }}
                >
                  VI
                </button>
                <button
                  className={language === 'en' ? 'btn-gold' : 'btn-stone'}
                  style={{ border: 'none', borderRadius: 0, padding: '3px 9px', fontSize: 11 }}
                  onClick={() => { audio.playSfx('click'); onChangeLanguage('en'); }}
                >
                  EN
                </button>
              </div>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
              <div style={{ fontSize: 12, color: 'var(--text-muted)', whiteSpace: 'nowrap' }}>{t.duelistName}:</div>
              <input
                className="input-stone"
                style={{ flex: 1 }}
                value={nameInput}
                maxLength={24}
                autoFocus
                placeholder={t.enterNamePlaceholder}
                onChange={(e) => setNameInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && nameInput.trim() && chosenStarter) {
                    handleSubmitCreate();
                  }
                }}
              />
            </div>

            <div>
              <div style={{ fontSize: 12, color: 'var(--text-muted)', marginBottom: 6 }}>{t.chooseStarter}</div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 10 }}>
                {starters.map((st) => {
                  const active = st.id === selectedStarterId;
                  const leadId = st.id.includes('kaiba') ? 89631139 : st.id.includes('jonouchi') ? 74677422 : 46986414;
                  return (
                    <div
                      key={st.id}
                      onClick={() => { audio.playSfx('click'); setSelectedStarterId(st.id); }}
                      className={`stone-panel ul-starter ${active ? 'on' : ''}`}
                      style={{
                        padding: 8,
                        cursor: 'pointer',
                        borderColor: active ? 'var(--gold-bright)' : 'var(--gold-dark)',
                        boxShadow: active ? '0 0 14px rgba(244,207,106,0.35)' : undefined,
                        textAlign: 'center',
                      }}
                    >
                      <img src={`goat://pics/${leadId}.jpg`} style={{ width: 78, borderRadius: 4, marginBottom: 4 }} alt={st.name_en} />
                      <div style={{ fontSize: 12, fontWeight: 700, color: active ? 'var(--gold-bright)' : 'var(--text-main)' }}>
                        {language === 'vi' ? st.name_vi : st.name_en}
                      </div>
                      <div style={{ fontSize: 10, color: 'var(--text-muted)', marginTop: 2 }}>
                        Main: {st.main.length} | Extra: {st.extra.length}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
              <button
                className="btn-stone"
                onClick={() => {
                  setCreatingSlot(null);
                  setIsFirstTimePrompt(false);
                }}
              >
                {t.cancel}
              </button>
              <button
                className="btn-gold"
                disabled={!nameInput.trim() || !chosenStarter}
                onClick={handleSubmitCreate}
              >
                {t.startJourney}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
