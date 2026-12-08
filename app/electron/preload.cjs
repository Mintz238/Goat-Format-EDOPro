const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('goatAPI', {
  loadStaticData: () => ipcRenderer.invoke('load-static-data'),
  listProfiles: () => ipcRenderer.invoke('list-profiles'),
  saveProfile: (slot, data) => ipcRenderer.invoke('save-profile', slot, data),
  deleteProfile: (slot) => ipcRenderer.invoke('delete-profile', slot),
  listCustomBgm: () => ipcRenderer.invoke('list-custom-bgm'),
  launchDuel: (payload) => ipcRenderer.invoke('launch-duel', payload),
  listReplays: () => ipcRenderer.invoke('list-replays'),
  playReplay: (payload) => ipcRenderer.invoke('play-replay', payload),
  openFolder: (kind) => ipcRenderer.invoke('open-folder', kind),
});
