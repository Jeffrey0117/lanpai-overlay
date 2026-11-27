const { contextBridge, ipcRenderer } = require('electron')

contextBridge.exposeInMainWorld('lanpai', {
  onAddSmart: (callback) => ipcRenderer.on('add-smart', () => callback()),
  onAddImage: (callback) => ipcRenderer.on('add-image', (_event, source) => callback(source)),
  onClearAll: (callback) => ipcRenderer.on('clear-all', () => callback()),
  onUndo: (callback) => ipcRenderer.on('undo', () => callback()),
  onShowHistory: (callback) => ipcRenderer.on('show-history', () => callback()),
  onExitSpotlight: (callback) => ipcRenderer.on('exit-spotlight', () => callback()),
  onShowHelp: (callback) => ipcRenderer.on('show-help', () => callback()),
  onToggleInk: (callback) => ipcRenderer.on('toggle-ink', () => callback()),
  setIgnoreMouse: (ignore) => ipcRenderer.send('set-ignore-mouse', ignore),
  getPlan: () => ipcRenderer.invoke('get-plan'),
  startUpgrade: () => ipcRenderer.invoke('start-upgrade'),
  onPlanChanged: (callback) => ipcRenderer.on('plan-changed', (_event, plan) => callback(plan))
})
