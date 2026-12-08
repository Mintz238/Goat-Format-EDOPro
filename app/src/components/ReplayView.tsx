import React, { useEffect, useState } from 'react';
import { Language, ReplayEntry } from '../types';
import { UI_TEXT } from '../i18n';
import { audio } from '../utils/audio';

interface Props {
  language: Language;
  autoSaveReplay: boolean;
  onToggleAutoSave: (nextVal: boolean) => void;
  onBusyChange: (msg: string | null) => void;
}

function formatSize(bytes: number): string {
  if (!bytes || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  return `${(bytes / 1024).toFixed(1)} KB`;
}

export const ReplayView: React.FC<Props> = ({
  language,
  autoSaveReplay,
  onToggleAutoSave,
  onBusyChange,
}) => {
  const t = UI_TEXT[language];
  const [replays, setReplays] = useState<ReplayEntry[]>([]);

  const load = async () => {
    const list = await window.goatAPI.listReplays();
    setReplays(list || []);
  };

  useEffect(() => {
    void load();
  }, []);

  const handleWatch = async (fileName: string) => {
    audio.playSfx('confirm');
    onBusyChange(language === 'vi' ? 'Đang mở Replay trong Đấu Trường...' : 'Loading Replay in Duel Arena...');
    try {
      const ok = await window.goatAPI.playReplay({ file: fileName, language });
      if (!ok) {
        alert(language === 'vi' ? 'Không thể phát file replay này.' : 'Unable to play this replay file.');
      }
    } finally {
      onBusyChange(null);
      void load();
    }
  };

  const handleDeleteOne = async (fileName: string) => {
    audio.playSfx('click');
    await window.goatAPI.deleteReplay(fileName);
    await load();
  };

  const handleDeleteAll = async () => {
    if (replays.length === 0) return;
    audio.playSfx('click');
    await window.goatAPI.deleteAllReplays();
    await load();
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 10, height: '100%' }}>
      <div className="stone-panel" style={{ padding: '10px 14px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexShrink: 0 }}>
        <div className="gold-title" style={{ fontSize: 16, whiteSpace: 'nowrap' }}>{t.replaysTitle}</div>
        <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
          <button
            className={autoSaveReplay ? 'btn-gold' : 'btn-stone'}
            style={{ fontSize: 11, padding: '5px 10px', whiteSpace: 'nowrap' }}
            onClick={() => {
              audio.playSfx('confirm');
              onToggleAutoSave(!autoSaveReplay);
            }}
          >
            {autoSaveReplay ? '✓ ' : ''}{t.autoSaveReplay}: {autoSaveReplay ? 'ON' : 'OFF'}
          </button>
          {replays.length > 0 && (
            <button
              className="btn-danger"
              style={{ fontSize: 11, padding: '5px 10px', whiteSpace: 'nowrap' }}
              onClick={() => void handleDeleteAll()}
            >
              🗑 {t.deleteAllReplays}
            </button>
          )}
          <button className="btn-stone" style={{ fontSize: 11, padding: '5px 9px' }} onClick={() => void window.goatAPI.openFolder('replays')}>
            {t.openReplayFolder}
          </button>
          <button className="btn-stone" style={{ fontSize: 11, padding: '5px 9px' }} onClick={() => void load()}>↻</button>
        </div>
      </div>

      <div className="stone-panel scroll-pane" style={{ padding: 12 }}>
        {replays.length === 0 ? (
          <div style={{ textAlign: 'center', color: 'var(--text-muted)', padding: 48 }}>{t.noReplays}</div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {replays.map((rp) => {
              const winTag =
                rp.winner === 'player'
                  ? { label: language === 'vi' ? 'THẮNG' : 'WIN', cls: 'pill-green' }
                  : rp.winner === 'bot'
                  ? { label: language === 'vi' ? 'THUA' : 'LOSS', cls: 'pill-red' }
                  : rp.winner === 'draw'
                  ? { label: language === 'vi' ? 'HOÀ' : 'DRAW', cls: 'pill-blue' }
                  : null;
              return (
                <div key={rp.name} className="stone-panel" style={{ padding: '10px 14px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}>
                  <div style={{ minWidth: 0 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                      <span style={{ fontWeight: 800, color: 'var(--gold-bright)', fontSize: 13.5 }}>
                        {rp.opponent ? `vs ${rp.opponent}` : rp.name}
                      </span>
                      {winTag && <span className={`pill ${winTag.cls}`} style={{ fontSize: 10, padding: '1px 7px' }}>{winTag.label}</span>}
                      {rp.turns ? (
                        <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                          {rp.turns} {language === 'vi' ? 'lượt' : 'turns'}
                        </span>
                      ) : null}
                    </div>
                    <div style={{ fontSize: 11.5, color: 'var(--text-muted)', marginTop: 2 }}>
                      {rp.name} • {new Date(rp.mtimeMs).toLocaleString()} • {formatSize(rp.size)}
                    </div>
                  </div>
                  <div style={{ display: 'flex', gap: 6, flexShrink: 0 }}>
                    <button
                      className="btn-gold"
                      style={{ padding: '6px 12px', fontSize: 11.5, whiteSpace: 'nowrap' }}
                      onClick={() => void handleWatch(rp.name)}
                    >
                      ▶ {t.watchReplay}
                    </button>
                    <button
                      className="btn-danger"
                      style={{ padding: '6px 10px', fontSize: 11.5, whiteSpace: 'nowrap' }}
                      onClick={() => void handleDeleteOne(rp.name)}
                    >
                      🗑 {t.deleteReplay}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
