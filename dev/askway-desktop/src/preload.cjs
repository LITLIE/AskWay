'use strict';
const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('askwayDesktop', {
  info:() => ipcRenderer.invoke('askway:info'),
  checkService:url => ipcRenderer.invoke('askway:check',url),
  openConnectionSettings:() => ipcRenderer.invoke('askway:settings'),
});
if (location.protocol === 'file:') contextBridge.exposeInMainWorld('askwayConnection', {connect:url=>ipcRenderer.invoke('askway:connect',url)});
