/**
 * window.goatAPI for the Windows build (desktop/GoatPro.cpp hosts this page in WebView2).
 *
 * Same API as utils/androidBridge.ts, and the duel itself goes through the same utils/duelLaunch.ts:
 * only the transport differs (WebView2 messages instead of Android's JavascriptInterface).
 */
import type { DuelResult, InstalledVersionInfo, ProfileData, ReplayEntry, StaticGameData, UpdateCheckResult, UpdateProgressEvent } from '../types';
import { CdbSpec, DuelHost, DuelHostInfo, journeyDuelResult, launchDuel, writeDuelUi } from './duelLaunch';

interface WebView2Channel {
  postMessage(message: unknown): void;
  addEventListener(type: 'message', listener: (event: { data: any }) => void): void;
}

function channel(): WebView2Channel | null {
  const wv = (window as unknown as { chrome?: { webview?: WebView2Channel } }).chrome?.webview;
  return wv && typeof wv.postMessage === 'function' ? wv : null;
}

export function installDesktopBridgeIfNeeded() {
  const wv = channel();
  if (window.goatAPI || window.AndroidGoatBridge || !wv) return;

  let seq = 0;
  const pending = new Map<number, { resolve: (v: any) => void; reject: (e: Error) => void }>();
  const listeners = new Map<string, (data: any) => void>();
  wv.addEventListener('message', (event) => {
    const msg = event.data;
    if (msg && typeof msg.id === 'number') {
      const p = pending.get(msg.id);
      if (!p) return;
      pending.delete(msg.id);
      if ('e' in msg) p.reject(new Error(String(msg.e)));
      else p.resolve(msg.r);
    } else if (msg && typeof msg.ev === 'string') {
      listeners.get(msg.ev)?.(msg.d);
    }
  });
  const call = <T,>(m: string, ...a: unknown[]): Promise<T> =>
    new Promise<T>((resolve, reject) => {
      const id = ++seq;
      pending.set(id, { resolve, reject });
      wv.postMessage({ id, m, a });
    });

  const host: DuelHost = {
    info: () => call<DuelHostInfo>('hostInfo'),
    exists: (path) => call<boolean>('fileExists', path),
    writeText: async (path, text) => {
      if (!(await call<boolean>('writeTextFile', path, text))) throw new Error(`cannot write ${path}`);
    },
    readText: async (path) => {
      const r = await call<{ exists: boolean; text: string }>('readTextFile', path);
      return r.exists ? r.text : null;
    },
    remove: async (path) => {
      await call<boolean>('removePath', path);
    },
    cdb: async (spec: CdbSpec) => {
      const r = JSON.parse(await call<string>('cdbRun', JSON.stringify(spec)));
      if (!r.ok) throw new Error(r.error || 'cdbRun failed');
      return r.results;
    },
    startDuel: (launchCfg) => call<string | null>('startDuel', JSON.stringify(launchCfg)),
  };

  window.goatAPI = {
    loadStaticData: () => call<StaticGameData>('loadStaticData'),
    listProfiles: () => call<(ProfileData | null)[]>('listProfiles'),
    saveProfile: (slot, data) => call<boolean>('saveProfile', slot, JSON.stringify(data)),
    deleteProfile: (slot) => call<boolean>('deleteProfile', slot),
    listCustomBgm: () => call<string[]>('listCustomBgm'),
    listReplays: () => call<ReplayEntry[]>('listReplays'),
    deleteReplay: (file) => call<boolean>('deleteReplay', file),
    deleteAllReplays: () => call<boolean>('deleteAllReplays'),
    openFolder: (kind) => call<boolean>('openFolder', kind),
    getDebugLog: () => call<string>('getDebugLog'),
    exportDebugLog: () => call<string>('exportDebugLog'),
    launchDuel: (payload): Promise<DuelResult> => launchDuel(host, payload as Record<string, unknown>),
    journeyDuelResult: (slot, duelId) => journeyDuelResult(host, slot, duelId),
    playReplay: async (payload) => {
      await writeDuelUi(host, payload.ui).catch((e) => console.warn('duel_ui.json', e));
      return call<boolean>('playReplay', JSON.stringify(payload)).catch(() => false);
    },
    getVersionInfo: () => call<InstalledVersionInfo>('getVersionInfo'),
    checkForUpdate: (channel) => call<UpdateCheckResult>('checkForUpdate', channel ?? ''),
    startUpdate: (payload, onProgress) =>
      new Promise<UpdateProgressEvent>((resolve) => {
        listeners.set('updateProgress', (ev: UpdateProgressEvent) => {
          onProgress(ev);
          if (ev.phase === 'done' || ev.phase === 'cancelled' || ev.phase === 'error') {
            listeners.delete('updateProgress');
            resolve(ev);
          }
        });
        void call('startUpdate', JSON.stringify(payload));
      }),
    cancelUpdate: () => {
      void call('cancelUpdate');
    },
    reloadLobby: () => {
      void call('reloadLobby');
    },
    openExternalUrl: (url) => call<boolean>('openExternalUrl', url),
    setGyroEnabled: () => {
      // no motion sensor on a PC; utils/gyro.ts uses the mouse instead
    },
  };
}
