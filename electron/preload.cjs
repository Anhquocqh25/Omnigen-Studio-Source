const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('workflowApi', {
  saveFile: (payload) => ipcRenderer.invoke('workflow:saveFile', payload),
  openFile: () => ipcRenderer.invoke('workflow:openFile'),
  selectImage: () => ipcRenderer.invoke('workflow:selectImage'),
  saveImage: (payload) => ipcRenderer.invoke('workflow:saveImage', payload),
  saveMediaBundle: (payload) => ipcRenderer.invoke('workflow:saveMediaBundle', payload),
  upscaleMedia: (payload) => ipcRenderer.invoke('workflow:upscaleMedia', payload),
  selectDownloadDirectory: () => ipcRenderer.invoke('workflow:selectDownloadDirectory'),
  getDownloadDirectory: () => ipcRenderer.invoke('settings:getDownloadDirectory'),
  setDownloadDirectory: (downloadDirectory) => ipcRenderer.invoke('settings:setDownloadDirectory', downloadDirectory),
  getFfmpegPath: () => ipcRenderer.invoke('settings:getFfmpegPath'),
  setFfmpegPath: (ffmpegPath) => ipcRenderer.invoke('settings:setFfmpegPath', ffmpegPath),
  checkFfmpeg: () => ipcRenderer.invoke('settings:checkFfmpeg'),
  selectCredentialFile: () => ipcRenderer.invoke('settings:selectCredentialFile'),
  loginGoogleCloud: () => ipcRenderer.invoke('settings:loginGoogleCloud'),
  getUpdateStatus: () => ipcRenderer.invoke('updates:getStatus'),
  checkForUpdates: () => ipcRenderer.invoke('updates:check'),
  downloadUpdate: () => ipcRenderer.invoke('updates:download'),
  installUpdate: () => ipcRenderer.invoke('updates:install'),
  onUpdateStatus: (callback) => {
    const listener = (_event, status) => callback(status);
    ipcRenderer.on('updates:status', listener);
    return () => ipcRenderer.removeListener('updates:status', listener);
  },
});
