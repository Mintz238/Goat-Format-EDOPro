import React, { useState } from 'react';
import { InstalledVersionInfo, Language, RemoteUpdateManifest, UpdateChannel, UpdateCheckResult, UpdateProgressEvent } from '../types';
import { audio } from '../utils/audio';
import { MAIN_CHANNEL, checkUpdatesUnified, formatBytes, updateChannels } from '../utils/updater';

const TEXT = {
  vi: {
    title: 'NHÁNH CẬP NHẬT',
    lead: 'Mỗi nhánh là một bản game khác nhau, có save riêng. Đổi nhánh không ghi lên save của nhánh khác.',
    inUse: 'Đang dùng',
    experimental: 'Thử nghiệm',
    pick: 'Chuyển sang nhánh này',
    looking: 'Đang xem...',
    none: 'Nhánh này chưa có bản nào để tải, hoặc máy đang không có mạng.',
    ask: (n: string) => `Chuyển sang ${n}?`,
    size: 'Dung lượng',
    points: (from: string, to: string) => [
      `Game tải trọn bản ${to} rồi cài đè lên bản đang có.`,
      `Save của ${from} được cất nguyên vẹn, chọn lại nhánh này là có lại.`,
      `${to} dùng save riêng. Lần đầu vào sẽ là save trống.`,
    ],
    news: 'Có gì trong bản này',
    later: 'Để sau',
    go: 'Tải và chuyển',
    cancel: 'Hủy tải',
    close: 'Đóng',
    phase: {
      downloading: 'Đang tải...',
      verifying: 'Đang kiểm tra file...',
      applying: 'Đang cài...',
      installing: 'Đang mở trình cài đặt...',
      permission: 'Hãy bật quyền "Cài đặt ứng dụng không xác định" rồi quay lại.',
      done: 'Đã mở trình cài đặt. Hãy chọn "Cập nhật".',
      cancelled: 'Đã hủy tải.',
      error: 'Không cập nhật được.',
    },
  },
  en: {
    title: 'UPDATE BRANCH',
    lead: 'Each branch is a different build of the game with its own save. Switching never writes over the save of another branch.',
    inUse: 'In use',
    experimental: 'Experimental',
    pick: 'Switch to this branch',
    looking: 'Looking...',
    none: 'This branch has no build to download yet, or there is no connection.',
    ask: (n: string) => `Switch to ${n}?`,
    size: 'Size',
    points: (from: string, to: string) => [
      `The game downloads all of ${to} and installs it over the present one.`,
      `The save of ${from} is put aside untouched. Pick that branch again to get it back.`,
      `${to} has its own save. The first time it starts empty.`,
    ],
    news: 'What is in this build',
    later: 'Not now',
    go: 'Download and switch',
    cancel: 'Cancel download',
    close: 'Close',
    phase: {
      downloading: 'Downloading...',
      verifying: 'Checking the file...',
      applying: 'Installing...',
      installing: 'Opening the installer...',
      permission: 'Allow "Install unknown apps", then come back.',
      done: 'The installer is open. Choose "Update".',
      cancelled: 'Download cancelled.',
      error: 'The update failed.',
    },
  },
};

interface Props {
  language: Language;
  installed: InstalledVersionInfo;
  /** manifest of the last update check: may know newer branches than this build */
  remote?: RemoteUpdateManifest;
  /** an update of the present branch is running */
  disabled?: boolean;
}

/** The update branches: which one this build belongs to, and the switch to another one. */
export const BranchPanel: React.FC<Props> = ({ language, installed, remote, disabled }) => {
  const t = TEXT[language];
  const current = installed.channel ?? MAIN_CHANNEL;
  const channels = updateChannels(remote, current);
  const nameOf = (id: string) => channels.find((c) => c.id === id)?.name[language] ?? id;
  const [looking, setLooking] = useState<string | null>(null);
  const [offer, setOffer] = useState<UpdateCheckResult | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const [progress, setProgress] = useState<UpdateProgressEvent | null>(null);
  const busy = progress != null && ['downloading', 'verifying', 'applying', 'installing', 'permission'].includes(progress.phase);

  const look = async (c: UpdateChannel) => {
    audio.playSfx('click');
    setLooking(c.id);
    setFailed(null);
    setProgress(null);
    try {
      const res = await checkUpdatesUnified(c.id);
      if (res.ok && res.updateAvailable && (res.remote?.channel ?? MAIN_CHANNEL) === c.id) setOffer({ ...res, channel: c.id });
      else setFailed(c.id);
    } catch {
      setFailed(c.id);
    } finally {
      setLooking(null);
    }
  };

  const go = async () => {
    if (!offer) return;
    audio.playSfx('confirm');
    if (!window.goatAPI?.startUpdate) {
      window.open(offer.releaseUrl, '_blank');
      return;
    }
    setProgress({ phase: 'downloading', percent: 0, downloaded: 0, total: offer.fileSize, message: '', needsReload: false });
    await window.goatAPI.startUpdate(
      {
        updateType: 'apk',
        downloadUrl: offer.downloadUrl,
        fileName: offer.fileName,
        sha256: offer.sha256,
        targetContentVersion: offer.targetContentVersion,
        targetVersionName: offer.targetVersionName,
      },
      setProgress
    );
  };

  if (channels.length < 2) return null; // nothing to choose from

  const target = offer ? nameOf(offer.channel ?? '') : '';
  const news = offer ? (language === 'vi' ? offer.changelogVi || offer.changelogEn : offer.changelogEn || offer.changelogVi) : '';

  return (
    <>
    <div className="stone-panel uu-ch">
      <div className="uu-ch-head">
        <div className="gold-title">{t.title}</div>
        <div className="uu-ch-lead">{t.lead}</div>
      </div>
      <div className="uu-ch-list">
        {channels.map((c) => (
          <div key={c.id} className={`uu-ch-card${c.id === current ? ' is-on' : ''}`}>
            <div className="uu-ch-name">
              <strong>{c.name[language]}</strong>
              {c.id === current && <span className="pill pill-green">{t.inUse}</span>}
              {c.experimental && <span className="pill pill-blue">{t.experimental}</span>}
            </div>
            <div className="uu-ch-about">{failed === c.id ? <em>{t.none}</em> : c.about[language]}</div>
            {c.id !== current && (
              <button className="btn-stone" disabled={disabled || busy || looking != null} onClick={() => void look(c)}>
                {looking === c.id ? t.looking : t.pick}
              </button>
            )}
          </div>
        ))}
      </div>
    </div>

      {offer && (
        <div className="modal-backdrop">
          <div className="stone-panel gold-frame u-modal u-ask uu-ch-ask">
            <div className="uu-ch-name">
              <div className="gold-title">{t.ask(target)}</div>
              <span className="pill pill-gold">v{offer.targetVersionName || '?'}</span>
              <span className="uu-ch-size">
                {t.size}: <strong>{formatBytes(offer.fileSize)}</strong>
              </span>
            </div>
            <ul className="uu-ch-points">
              {t.points(nameOf(current), target).map((p) => (
                <li key={p}>{p}</li>
              ))}
            </ul>
            {news && !progress && (
              <div className="uu-ch-news">
                <strong>{t.news}</strong>
                {'\n' + news}
              </div>
            )}
            {progress && (
              <div className={`uu-ch-bar${progress.phase === 'error' ? ' is-bad' : ''}`}>
                <span>
                  {t.phase[progress.phase]}
                  {progress.phase === 'error' && progress.message ? ` ${progress.message}` : ''}
                </span>
                {progress.total > 0 && busy && (
                  <span>
                    {formatBytes(progress.downloaded)} / {formatBytes(progress.total)} ({progress.percent}%)
                  </span>
                )}
                <i>
                  <b style={{ width: `${Math.max(0, Math.min(100, progress.percent))}%` }} />
                </i>
              </div>
            )}
            <div className="uu-ch-btns">
              {progress?.phase === 'downloading' ? (
                <button
                  className="btn-danger"
                  onClick={() => {
                    audio.playSfx('click');
                    window.goatAPI?.cancelUpdate?.();
                  }}
                >
                  {t.cancel}
                </button>
              ) : (
                <>
                  <button
                    className="btn-stone"
                    data-back
                    disabled={progress?.phase === 'verifying' || progress?.phase === 'applying'}
                    onClick={() => {
                      audio.playSfx('click');
                      setOffer(null);
                      setProgress(null);
                    }}
                  >
                    {progress ? t.close : t.later}
                  </button>
                  {!busy && progress?.phase !== 'done' && (
                    <button className="btn-gold" onClick={() => void go()}>
                      ⬇ {t.go}
                    </button>
                  )}
                </>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
};

/** Corner button of the login page: says which branch is running and opens the panel. */
export const BranchCorner: React.FC<{ language: Language; installed: InstalledVersionInfo }> = ({ language, installed }) => {
  const [open, setOpen] = useState(false);
  const current = installed.channel ?? MAIN_CHANNEL;
  const channels = updateChannels(undefined, current);
  if (channels.length < 2) return null;
  const name = channels.find((c) => c.id === current)?.name[language] ?? current;
  return (
    <>
      <button
        className={`uu-corner${current === MAIN_CHANNEL ? '' : ' is-other'}`}
        onClick={() => {
          audio.playSfx('click');
          setOpen(true);
        }}
      >
        {language === 'vi' ? 'Nhánh' : 'Branch'}: <strong>{name}</strong> · v{installed.displayVersion}
      </button>
      {open && (
        <div className="modal-backdrop">
          <div className="uu-corner-box">
            <BranchPanel language={language} installed={installed} />
            <button
              className="btn-stone"
              data-back
              onClick={() => {
                audio.playSfx('click');
                setOpen(false);
              }}
            >
              {TEXT[language].close}
            </button>
          </div>
        </div>
      )}
    </>
  );
};
