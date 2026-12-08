import versionMeta from '../../../version.json';
import { InstalledVersionInfo, RemoteUpdateManifest, UpdateCheckResult } from '../types';

const REPO = `${versionMeta.repoOwner}/${versionMeta.repoName}`;
const RELEASES_URL = `https://github.com/${REPO}/releases`;
const MANIFEST_URL = `https://github.com/${REPO}/releases/latest/download/update_manifest.json`;

export function getFallbackInstalledInfo(): InstalledVersionInfo {
  return {
    platform: window.AndroidGoatBridge ? 'android' : 'desktop',
    repo: REPO,
    releasesUrl: RELEASES_URL,
    appVersionCode: versionMeta.appVersionCode,
    appVersionName: versionMeta.versionName,
    contentVersion: versionMeta.contentVersion,
    displayVersion: versionMeta.versionName,
    canInstallPackages: true,
  };
}

export async function getInstalledVersionInfo(): Promise<InstalledVersionInfo> {
  if (window.goatAPI?.getVersionInfo) {
    try {
      return await window.goatAPI.getVersionInfo();
    } catch {
      // fall through
    }
  }
  return getFallbackInstalledInfo();
}

export async function checkUpdatesUnified(): Promise<UpdateCheckResult> {
  if (window.goatAPI?.checkForUpdate) {
    return window.goatAPI.checkForUpdate();
  }
  const installed = getFallbackInstalledInfo();
  try {
    const resp = await fetch(`${MANIFEST_URL}?t=${Date.now()}`, { cache: 'no-store' });
    if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
    const remote = (await resp.json()) as RemoteUpdateManifest;
    const remoteApp = remote.appVersionCode || 0;
    const remoteMin = remote.minAppVersionCode || 0;
    const remoteContent = remote.contentVersion || 0;
    const requiresApk = remoteApp > installed.appVersionCode || remoteMin > installed.appVersionCode;

    let updateAvailable = false;
    let updateType: 'none' | 'patch' | 'apk' = 'none';
    let downloadUrl = '';
    let fileName = '';
    let fileSize = 0;
    let sha256 = '';

    if (requiresApk && remote.apk?.url) {
      updateAvailable = true;
      updateType = 'apk';
      downloadUrl = remote.apk.url;
      fileName = remote.apk.fileName;
      fileSize = remote.apk.size || 0;
      sha256 = remote.apk.sha256 || '';
    } else if (remoteContent > installed.contentVersion && remote.patch?.url) {
      updateAvailable = true;
      updateType = 'patch';
      downloadUrl = remote.patch.url;
      fileName = remote.patch.fileName;
      fileSize = remote.patch.size || 0;
      sha256 = remote.patch.sha256 || '';
    } else if (remoteContent > installed.contentVersion && remote.apk?.url) {
      updateAvailable = true;
      updateType = 'apk';
      downloadUrl = remote.apk.url;
      fileName = remote.apk.fileName;
      fileSize = remote.apk.size || 0;
      sha256 = remote.apk.sha256 || '';
    }

    return {
      ok: true,
      checkedAt: Date.now(),
      installed,
      remote,
      updateAvailable,
      updateType,
      downloadUrl,
      fileName,
      fileSize,
      sha256,
      changelogVi: remote.changelog?.vi || '',
      changelogEn: remote.changelog?.en || '',
      releaseUrl: remote.releaseUrl || RELEASES_URL,
      targetContentVersion: remoteContent,
      targetVersionName: remote.versionName,
    };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Network error',
      checkedAt: Date.now(),
      installed,
      updateAvailable: false,
      updateType: 'none',
      downloadUrl: '',
      fileName: '',
      fileSize: 0,
      sha256: '',
      changelogVi: '',
      changelogEn: '',
      releaseUrl: RELEASES_URL,
    };
  }
}

export function formatBytes(bytes: number): string {
  if (!bytes || bytes <= 0) return '—';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}
