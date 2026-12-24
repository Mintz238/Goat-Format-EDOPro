import React, { useEffect } from 'react';
import {
  InstalledVersionInfo,
  Language,
  UpdateCheckResult,
  UpdateProgressEvent,
} from '../types';
import { UI_TEXT } from '../i18n';
import { audio } from '../utils/audio';
import { formatBytes } from '../utils/updater';
import { BranchPanel } from './BranchPanel';
import { ICON_AUTHORS } from '../ui/iconData';

interface Props {
  language: Language;
  versionInfo: InstalledVersionInfo;
  checking: boolean;
  updateCheck: UpdateCheckResult | null;
  updateProgress: UpdateProgressEvent | null;
  onCheck: () => void;
  onStartUpdate: () => void;
  onCancelUpdate: () => void;
  onReloadLobby: () => void;
  onOpenExternal: (url: string) => void;
}

export const UpdateView: React.FC<Props> = ({
  language,
  versionInfo,
  checking,
  updateCheck,
  updateProgress,
  onCheck,
  onStartUpdate,
  onCancelUpdate,
  onReloadLobby,
  onOpenExternal,
}) => {
  const t = UI_TEXT[language];

  useEffect(() => {
    if (!updateCheck && !checking) {
      onCheck();
    }
  }, [updateCheck, checking, onCheck]);

  const installed = updateCheck?.installed || versionInfo;
  const isBusy =
    updateProgress != null &&
    (updateProgress.phase === 'downloading' ||
      updateProgress.phase === 'verifying' ||
      updateProgress.phase === 'applying' ||
      updateProgress.phase === 'installing');

  const phaseText = (() => {
    if (!updateProgress) return '';
    switch (updateProgress.phase) {
      case 'downloading':
        return t.updatePhaseDownloading;
      case 'verifying':
        return t.updatePhaseVerifying;
      case 'applying':
        return t.updatePhaseApplying;
      case 'installing':
        return t.updatePhaseInstalling;
      case 'permission':
        return t.updatePhasePermission;
      case 'done':
        return updateProgress.needsReload ? t.updatePhaseDonePatch : t.updatePhaseDoneApk;
      case 'cancelled':
        return t.updatePhaseCancelled;
      case 'error':
        return updateProgress.message || 'Error';
    }
  })();

  const changelog =
    language === 'vi'
      ? updateCheck?.changelogVi || updateCheck?.changelogEn || ''
      : updateCheck?.changelogEn || updateCheck?.changelogVi || '';

  return (
    <div className="scroll-pane uu" style={{ display: 'flex', flexDirection: 'column', gap: 14, maxWidth: 920 }}>
      {/* Installed Version Summary */}
      <div className="stone-panel uu-now" style={{ padding: 18, display: 'flex', flexDirection: 'column', gap: 14 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
          <div>
            <div className="gold-title" style={{ fontSize: 20 }}>{t.updateTitle}</div>
            <div style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 4 }}>
              {t.updateRepoLabel}:{' '}
              <button
                type="button"
                onClick={() => {
                  audio.playSfx('click');
                  onOpenExternal(installed.releasesUrl);
                }}
                style={{
                  background: 'none',
                  border: 'none',
                  padding: 0,
                  color: 'var(--gold-bright)',
                  textDecoration: 'underline',
                  cursor: 'pointer',
                  fontSize: 12,
                  fontWeight: 700,
                }}
              >
                github.com/{installed.repo}
              </button>
            </div>
          </div>

          <button
            className="btn-gold"
            disabled={checking || isBusy}
            onClick={() => {
              audio.playSfx('click');
              onCheck();
            }}
          >
            {checking ? `⟳ ${t.updateChecking}` : `⟳ ${t.updateCheckBtn}`}
          </button>
        </div>

        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))',
            gap: 10,
            paddingTop: 4,
          }}
        >
          <div className="stone-panel" style={{ padding: '10px 14px', background: 'rgba(12, 9, 7, 0.7)' }}>
            <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>{t.updateInstalledLabel}</div>
            <div style={{ fontSize: 18, fontWeight: 800, color: 'var(--gold-bright)', marginTop: 2 }}>
              v{installed.displayVersion}
            </div>
          </div>
          <div className="stone-panel" style={{ padding: '10px 14px', background: 'rgba(12, 9, 7, 0.7)' }}>
            <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>{t.updateAppBuild}</div>
            <div style={{ fontSize: 16, fontWeight: 700, color: 'var(--text-main)', marginTop: 3 }}>
              #{installed.appVersionCode} (v{installed.appVersionName})
            </div>
          </div>
          <div className="stone-panel" style={{ padding: '10px 14px', background: 'rgba(12, 9, 7, 0.7)' }}>
            <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>{t.updateContentPatch}</div>
            <div style={{ fontSize: 16, fontWeight: 700, color: 'var(--text-main)', marginTop: 3 }}>
              Patch #{installed.contentVersion}
            </div>
          </div>
        </div>
      </div>

      {/* Remote Status / Update Action Card */}
      <div className="stone-panel gold-frame uu-next" style={{ padding: 18, display: 'flex', flexDirection: 'column', gap: 12 }}>
        {checking && (
          <div style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '8px 0' }}>
            <div className="goat-spinner" style={{ width: 26, height: 26, margin: 0 }} />
            <div style={{ fontSize: 14, color: 'var(--gold-bright)', fontWeight: 600 }}>{t.updateChecking}</div>
          </div>
        )}

        {!checking && updateCheck && !updateCheck.ok && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <span className="pill pill-red">!</span>
              <span style={{ fontWeight: 700, color: '#ff8a80' }}>
                {updateCheck.error || 'Failed to check updates'}
              </span>
            </div>
            <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
              <button className="btn-gold" onClick={() => { audio.playSfx('click'); onCheck(); }}>
                {t.updateRetryBtn}
              </button>
              <button
                className="btn-stone"
                onClick={() => { audio.playSfx('click'); onOpenExternal(updateCheck.releaseUrl); }}
              >
                {t.updateOpenGithubBtn}
              </button>
            </div>
          </div>
        )}

        {!checking && updateCheck && updateCheck.ok && !updateCheck.updateAvailable && (
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <span className="pill pill-green">✓</span>
              <div>
                <div style={{ fontWeight: 700, color: '#9cf5b8', fontSize: 15 }}>{t.updateUpToDate}</div>
                <div style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 2 }}>
                  {t.updateLatestLabel}: v{updateCheck.remote?.versionName || installed.displayVersion} • {t.updateLastCheckedLabel}{' '}
                  {new Date(updateCheck.checkedAt).toLocaleTimeString()}
                </div>
              </div>
            </div>
            <button
              className="btn-stone"
              onClick={() => { audio.playSfx('click'); onOpenExternal(updateCheck.releaseUrl); }}
            >
              {t.updateOpenGithubBtn}
            </button>
          </div>
        )}

        {!checking && updateCheck && updateCheck.ok && updateCheck.updateAvailable && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                <span className="gold-title" style={{ fontSize: 17 }}>{t.updateAvailableTitle}</span>
                <span className="pill pill-gold" style={{ fontSize: 12 }}>
                  v{updateCheck.targetVersionName || updateCheck.remote?.versionName || '?'}
                </span>
                <span className={`pill ${updateCheck.updateType === 'patch' ? 'pill-green' : 'pill-blue'}`}>
                  {updateCheck.updateType === 'patch' ? t.updateTypePatch : t.updateTypeApk}
                </span>
              </div>
              <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                {t.updateSizeLabel}: <strong style={{ color: 'var(--text-main)' }}>{formatBytes(updateCheck.fileSize)}</strong>
              </div>
            </div>

            {changelog && (
              <div
                style={{
                  background: 'rgba(10, 8, 6, 0.72)',
                  border: '1px solid #3c2e1c',
                  borderRadius: 6,
                  padding: '10px 12px',
                  fontSize: 12.5,
                  color: '#e8dcc6',
                  whiteSpace: 'pre-wrap',
                  lineHeight: 1.5,
                }}
              >
                <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--gold-bright)', marginBottom: 4 }}>
                  {t.updateChangelogLabel}
                </div>
                {changelog}
              </div>
            )}

            {/* Progress Bar */}
            {updateProgress && (
              <div
                style={{
                  background: 'rgba(10, 8, 6, 0.85)',
                  border: '1px solid var(--gold-dark)',
                  borderRadius: 6,
                  padding: 12,
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 8,
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12.5, fontWeight: 700 }}>
                  <span style={{ color: updateProgress.phase === 'error' ? '#ff8a80' : 'var(--gold-bright)' }}>
                    {phaseText}
                  </span>
                  <span style={{ color: 'var(--text-main)' }}>
                    {updateProgress.total > 0
                      ? `${formatBytes(updateProgress.downloaded)} / ${formatBytes(updateProgress.total)} (${updateProgress.percent}%)`
                      : `${updateProgress.percent}%`}
                  </span>
                </div>
                <div style={{ width: '100%', height: 8, background: '#1e1711', borderRadius: 4, overflow: 'hidden' }}>
                  <div
                    style={{
                      width: `${Math.max(0, Math.min(100, updateProgress.percent))}%`,
                      height: '100%',
                      background:
                        updateProgress.phase === 'error'
                          ? '#d32f2f'
                          : 'linear-gradient(90deg, #a57723, #f5d16c)',
                      transition: 'width 0.15s ease',
                    }}
                  />
                </div>
              </div>
            )}

            {/* Action Buttons */}
            <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center' }}>
              {installed.platform === 'android' || installed.platform === 'windows' ? (
                <>
                  {!isBusy && (
                    <button
                      className="btn-gold"
                      onClick={() => {
                        audio.playSfx('confirm');
                        onStartUpdate();
                      }}
                    >
                      ⬇ {t.updateNowBtn}
                    </button>
                  )}
                  {isBusy && updateProgress?.phase === 'downloading' && (
                    <button
                      className="btn-danger"
                      onClick={() => {
                        audio.playSfx('click');
                        onCancelUpdate();
                      }}
                    >
                      ✕ {t.updateCancelBtn}
                    </button>
                  )}
                  {updateProgress?.phase === 'done' && updateProgress.needsReload && (
                    <button
                      className="btn-gold"
                      onClick={() => {
                        audio.playSfx('confirm');
                        onReloadLobby();
                      }}
                    >
                      ⟳ {t.updateReloadBtn}
                    </button>
                  )}
                </>
              ) : (
                <div style={{ fontSize: 12.5, color: 'var(--text-muted)' }}>{t.updateDesktopHint}</div>
              )}

              <button
                className="btn-stone"
                onClick={() => {
                  audio.playSfx('click');
                  onOpenExternal(updateCheck.releaseUrl);
                }}
              >
                {t.updateOpenGithubBtn}
              </button>
            </div>
          </div>
        )}
      </div>

      <BranchPanel language={language} installed={installed} remote={updateCheck?.remote} disabled={isBusy} />

      {/* the licences of the icons ask to name who drew them */}
      <p className="uu-credits">
        {language === 'vi' ? 'Biểu tượng' : 'Icons'}: {ICON_AUTHORS.join(', ')} · game-icons.net (CC BY 3.0) · Phosphor Icons (MIT)
      </p>
    </div>
  );
};
