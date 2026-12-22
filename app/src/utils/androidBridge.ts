import {
  DuelResult,
  InstalledVersionInfo,
  ProfileData,
  ReplayEntry,
  StaticGameData,
  UpdateCheckResult,
  UpdateProgressEvent,
} from '../types';
import { CdbSpec, DuelHost, DuelHostInfo, journeyDuelResult, launchDuel, writeDuelUi } from './duelLaunch';

interface NativeBridge {
  loadStaticData(): string;
  listProfiles(): string;
  saveProfile(slot: number, json: string): boolean;
  deleteProfile(slot: number): boolean;
  listCustomBgm(): string;
  listReplays(): string;
  deleteReplay(fileName: string): boolean;
  deleteAllReplays(): boolean;
  openFolder(kind: string): boolean;
  getDebugLog?(): string;
  exportDebugLog?(): string;
  /** Old APKs (before the shared duelLaunch.ts): the whole duel preparation in Java. */
  launchDuel?(payloadJson: string): void;
  journeyDuelResult?(slot: number, duelId: string): string;
  // Duel host primitives used by duelLaunch.ts (same on every platform).
  hostInfo?(): string;
  fileExists?(path: string): boolean;
  writeTextFile?(path: string, text: string): boolean;
  /** JSON {"exists": bool, "text": string} */
  readTextFile?(path: string): string;
  removePath?(path: string): boolean;
  /** JSON {"ok": true, "results": [...]} or {"ok": false, "error": "..."} */
  cdbRun?(specJson: string): string;
  /** result text (null = not started) arrives in window.__onGoatDuelFinished */
  startDuel?(launchCfgJson: string): void;
  playReplay(payloadJson: string): void;
  getVersionInfo?(): string;
  checkForUpdate?(): void;
  checkForUpdateIn?(channel: string): void;
  startUpdate?(payloadJson: string): void;
  cancelUpdate?(): void;
  reloadLobby?(): void;
  openExternalUrl?(url: string): boolean;
  setGyroEnabled?(enabled: boolean): void;
}

declare global {
  interface Window {
    AndroidGoatBridge?: NativeBridge;
    __onGoatDuelComplete?: (result: DuelResult) => void;
    /** null: the duel engine could not be started */
    __onGoatDuelFinished?: (resultText: string | null) => void;
    __onGoatReplayComplete?: (ok: boolean) => void;
    __onGoatUpdateCheck?: (result: UpdateCheckResult) => void;
    __onGoatUpdateProgress?: (event: UpdateProgressEvent) => void;
    __onGoatGyro?: (nx: number, ny: number) => void;
  }
}

/** duelLaunch.ts primitives on top of the synchronous Android JavascriptInterface. */
function androidDuelHost(bridge: NativeBridge): DuelHost {
  const need = <T,>(fn: T | undefined, name: string): T => {
    if (!fn) throw new Error(`AndroidGoatBridge.${name} missing`);
    return fn;
  };
  return {
    info: async (): Promise<DuelHostInfo> => JSON.parse(need(bridge.hostInfo, 'hostInfo').call(bridge)),
    exists: async (path) => Boolean(need(bridge.fileExists, 'fileExists').call(bridge, path)),
    writeText: async (path, text) => {
      if (!need(bridge.writeTextFile, 'writeTextFile').call(bridge, path, text)) throw new Error(`cannot write ${path}`);
    },
    readText: async (path) => {
      const r = JSON.parse(need(bridge.readTextFile, 'readTextFile').call(bridge, path));
      return r.exists ? String(r.text) : null;
    },
    remove: async (path) => {
      need(bridge.removePath, 'removePath').call(bridge, path);
    },
    cdb: async (spec: CdbSpec) => {
      const r = JSON.parse(need(bridge.cdbRun, 'cdbRun').call(bridge, JSON.stringify(spec)));
      if (!r.ok) throw new Error(r.error || 'cdbRun failed');
      return r.results;
    },
    startDuel: (launchCfg) =>
      new Promise<string | null>((resolve) => {
        window.__onGoatDuelFinished = (text: string | null) => {
          window.__onGoatDuelFinished = undefined;
          resolve(text === null ? null : typeof text === 'string' ? text : '');
        };
        need(bridge.startDuel, 'startDuel').call(bridge, JSON.stringify(launchCfg));
      }),
  };
}

export function installAndroidBridgeIfNeeded() {
  if (window.goatAPI || !window.AndroidGoatBridge) return;
  const bridge = window.AndroidGoatBridge;
  const host = typeof bridge.startDuel === 'function' ? androidDuelHost(bridge) : null;

  window.goatAPI = {
    loadStaticData: async (): Promise<StaticGameData> => {
      return JSON.parse(bridge.loadStaticData());
    },
    listProfiles: async (): Promise<(ProfileData | null)[]> => {
      return JSON.parse(bridge.listProfiles());
    },
    saveProfile: async (slot, data): Promise<boolean> => {
      return bridge.saveProfile(slot, JSON.stringify(data));
    },
    deleteProfile: async (slot): Promise<boolean> => {
      return bridge.deleteProfile(slot);
    },
    listCustomBgm: async (): Promise<string[]> => {
      return JSON.parse(bridge.listCustomBgm());
    },
    listReplays: async (): Promise<ReplayEntry[]> => {
      return JSON.parse(bridge.listReplays());
    },
    deleteReplay: async (file): Promise<boolean> => {
      return typeof bridge.deleteReplay === 'function' ? bridge.deleteReplay(file) : false;
    },
    deleteAllReplays: async (): Promise<boolean> => {
      return typeof bridge.deleteAllReplays === 'function' ? bridge.deleteAllReplays() : false;
    },
    openFolder: async (kind): Promise<boolean> => {
      return bridge.openFolder(kind);
    },
    getDebugLog: async (): Promise<string> => {
      return typeof bridge.getDebugLog === 'function' ? bridge.getDebugLog() : '';
    },
    exportDebugLog: async (): Promise<string> => {
      return typeof bridge.exportDebugLog === 'function' ? bridge.exportDebugLog() : '';
    },
    launchDuel: (payload): Promise<DuelResult> => {
      if (host) return launchDuel(host, payload as Record<string, unknown>);
      return new Promise((resolve) => {
        window.__onGoatDuelComplete = (res: DuelResult) => {
          window.__onGoatDuelComplete = undefined;
          resolve(res);
        };
        bridge.launchDuel?.(JSON.stringify(payload));
      });
    },
    journeyDuelResult: async (slot, duelId): Promise<DuelResult | null> => {
      if (host) return journeyDuelResult(host, slot, duelId);
      if (typeof bridge.journeyDuelResult !== 'function') return null;
      try {
        const raw = bridge.journeyDuelResult(slot, duelId);
        return raw ? JSON.parse(raw) : null;
      } catch {
        return null;
      }
    },
    playReplay: async (payload): Promise<boolean> => {
      if (host) await writeDuelUi(host, payload.ui).catch((e) => console.warn('duel_ui.json', e));
      return new Promise((resolve) => {
        window.__onGoatReplayComplete = (ok: boolean) => {
          window.__onGoatReplayComplete = undefined;
          resolve(Boolean(ok));
        };
        bridge.playReplay(JSON.stringify(payload));
      });
    },
    getVersionInfo: async (): Promise<InstalledVersionInfo> => {
      if (typeof bridge.getVersionInfo === 'function') {
        return JSON.parse(bridge.getVersionInfo());
      }
      throw new Error('getVersionInfo not supported on this native shell');
    },
    checkForUpdate: (channel?: string): Promise<UpdateCheckResult> => {
      return new Promise((resolve) => {
        if (typeof bridge.checkForUpdate !== 'function') {
          resolve({
            ok: false,
            error: 'Native updater unavailable',
            checkedAt: Date.now(),
            installed: {
              platform: 'android',
              repo: 'Mintz238/Goat-Format-EDOPro',
              releasesUrl: 'https://github.com/Mintz238/Goat-Format-EDOPro/releases',
              appVersionCode: 1,
              appVersionName: '1.0.0',
              contentVersion: 1,
              displayVersion: '1.0.0',
              canInstallPackages: true,
            },
            updateAvailable: false,
            updateType: 'none',
            downloadUrl: '',
            fileName: '',
            fileSize: 0,
            sha256: '',
            changelogVi: '',
            changelogEn: '',
            releaseUrl: 'https://github.com/Mintz238/Goat-Format-EDOPro/releases',
          });
          return;
        }
        window.__onGoatUpdateCheck = (res: UpdateCheckResult) => {
          window.__onGoatUpdateCheck = undefined;
          resolve(res);
        };
        if (typeof bridge.checkForUpdateIn === 'function') bridge.checkForUpdateIn(channel ?? '');
        else bridge.checkForUpdate();
      });
    },
    startUpdate: (payload, onProgress): Promise<UpdateProgressEvent> => {
      return new Promise((resolve) => {
        if (typeof bridge.startUpdate !== 'function') {
          const errEv: UpdateProgressEvent = {
            phase: 'error',
            percent: 0,
            downloaded: 0,
            total: 0,
            message: 'Native updater unavailable',
            needsReload: false,
          };
          onProgress(errEv);
          resolve(errEv);
          return;
        }
        window.__onGoatUpdateProgress = (ev: UpdateProgressEvent) => {
          onProgress(ev);
          if (ev.phase === 'done' || ev.phase === 'cancelled' || ev.phase === 'error') {
            window.__onGoatUpdateProgress = undefined;
            resolve(ev);
          }
        };
        bridge.startUpdate(JSON.stringify(payload));
      });
    },
    cancelUpdate: () => {
      if (typeof bridge.cancelUpdate === 'function') bridge.cancelUpdate();
    },
    reloadLobby: () => {
      if (typeof bridge.reloadLobby === 'function') bridge.reloadLobby();
      else window.location.reload();
    },
    openExternalUrl: async (url: string): Promise<boolean> => {
      if (typeof bridge.openExternalUrl === 'function') {
        return bridge.openExternalUrl(url);
      }
      window.open(url, '_blank');
      return true;
    },
    setGyroEnabled: (enabled: boolean) => {
      if (typeof bridge.setGyroEnabled === 'function') {
        bridge.setGyroEnabled(Boolean(enabled));
      }
    },
  };
}
