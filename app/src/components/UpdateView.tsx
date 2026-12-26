import React, { useEffect } from 'react';
import {
  InstalledVersionInfo,
  Language,
  UpdateCheckResult,
  UpdateProgressEvent,
} from '../types';
import { UI_TEXT } from '../i18n';
import { audio } from '../utils/audio';
import { CLOCK_WRONG, updateProblem } from '../utils/updateProblem';
import { formatBytes } from '../utils/updater';
import { BranchPanel } from './BranchPanel';
import { News } from '../ui/News';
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

const BUSY: UpdateProgressEvent['phase'][] = ['downloading', 'verifying', 'applying', 'installing'];

/** Left: the version in use and the one button to look for a newer one. Right: what was found, and what is new in it. */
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
    if (!updateCheck && !checking) onCheck();
  }, [updateCheck, checking, onCheck]);

  const installed = updateCheck?.installed || versionInfo;
  const isBusy = updateProgress != null && BUSY.includes(updateProgress.phase);
  const canInstall = installed.platform === 'android' || installed.platform === 'windows';
  const newest = updateCheck?.targetVersionName || updateCheck?.remote?.versionName || '';
  const found = !!updateCheck?.ok && updateCheck.updateAvailable;
  const changelog =
    language === 'vi'
      ? updateCheck?.changelogVi || updateCheck?.changelogEn || ''
      : updateCheck?.changelogEn || updateCheck?.changelogVi || '';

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
        return updateProblem(updateProgress.message, language);
    }
  })();

  const press = (sfx: 'click' | 'confirm', run: () => void) => () => {
    audio.playSfx(sfx);
    run();
  };

  return (
    <div className="scroll-pane uu">
      <section className="stone-panel uu-now">
        <span className="uu-label">{t.updateInstalledLabel}</span>
        <strong className="uu-ver">{installed.displayVersion}</strong>
        <button className="btn-gold" data-update="check" disabled={checking || isBusy} onClick={press('click', onCheck)}>
          {checking ? t.updateChecking : t.updateCheckBtn}
        </button>
        <button className="uu-link" onClick={press('click', () => onOpenExternal(updateCheck?.releaseUrl || installed.releasesUrl))}>
          {t.updateOpenGithubBtn}
        </button>
      </section>

      <section className={`stone-panel gold-frame uu-next${found ? ' found' : ''}`}>
        {checking && (
          <div className="uu-wait">
            <div className="goat-spinner" />
            <span>{t.updateChecking}</span>
          </div>
        )}

        {!checking && updateCheck && !updateCheck.ok && (
          <>
            <h2 className="bad">{t.updateFailed}</h2>
            <p className="uu-sub">{CLOCK_WRONG.test(updateCheck.error ?? '') ? updateProblem(updateCheck.error!, language) : t.updateFailedHint}</p>
            <div className="uu-btns">
              <button className="btn-gold" onClick={press('click', onCheck)}>
                {t.updateRetryBtn}
              </button>
            </div>
          </>
        )}

        {!checking && updateCheck?.ok && (
          <>
            <h2 className={found ? '' : 'good'}>{found ? `${t.updateAvailableTitle}: ${newest || '?'}` : t.updateUpToDate}</h2>
            <p className="uu-sub">
              {found
                ? `${updateCheck.updateType === 'patch' ? t.updateTypePatch : t.updateTypeApk} · ${formatBytes(updateCheck.fileSize)}`
                : `${t.updateLastCheckedLabel} ${new Date(updateCheck.checkedAt).toLocaleTimeString(language === 'vi' ? 'vi-VN' : 'en-GB', { hour: '2-digit', minute: '2-digit' })}`}
            </p>

            {found && updateProgress && (
              <div className={`uu-prog${updateProgress.phase === 'error' ? ' bad' : ''}`}>
                <span>{phaseText}</span>
                <b>
                  {updateProgress.total > 0
                    ? `${formatBytes(updateProgress.downloaded)} / ${formatBytes(updateProgress.total)}`
                    : `${updateProgress.percent}%`}
                </b>
                <i>
                  <u style={{ width: `${Math.max(0, Math.min(100, updateProgress.percent))}%` }} />
                </i>
              </div>
            )}

            {changelog && (
              <div className="uu-news">
                <h3>{t.updateChangelogLabel}</h3>
                <News text={changelog} />
              </div>
            )}

            {found && (
              <div className="uu-btns">
                {!canInstall && (
                  <button className="btn-gold" onClick={press('confirm', () => onOpenExternal(updateCheck.releaseUrl))}>
                    {t.updateOpenGithubBtn}
                  </button>
                )}
                {canInstall && !isBusy && !(updateProgress?.phase === 'done' && updateProgress.needsReload) && (
                  <button className="btn-gold" onClick={press('confirm', onStartUpdate)}>
                    {t.updateNowBtn}
                  </button>
                )}
                {canInstall && updateProgress?.phase === 'downloading' && (
                  <button className="btn-danger" onClick={press('click', onCancelUpdate)}>
                    {t.updateCancelBtn}
                  </button>
                )}
                {canInstall && updateProgress?.phase === 'done' && updateProgress.needsReload && (
                  <button className="btn-gold" onClick={press('confirm', onReloadLobby)}>
                    {t.updateReloadBtn}
                  </button>
                )}
              </div>
            )}
          </>
        )}
      </section>

      <BranchPanel language={language} installed={installed} remote={updateCheck?.remote} disabled={isBusy} />

      {/* the licences of the icons ask to name who drew them */}
      <p className="uu-credits">
        {language === 'vi' ? 'Biểu tượng' : 'Icons'}: {ICON_AUTHORS.join(', ')} · game-icons.net (CC BY 3.0) · Phosphor Icons (MIT)
      </p>
    </div>
  );
};
