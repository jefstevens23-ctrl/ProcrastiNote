'use strict';

// Bridge between a post-it pop-up and the main process.

const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('postit', {
  getStrings: () => ipcRenderer.invoke('app:strings'),
  load: () => ipcRenderer.invoke('postit:get'),
  ready: (height) => ipcRenderer.invoke('postit:ready', height),
  resize: (height) => ipcRenderer.invoke('postit:resize', height),
  answer: (value) => ipcRenderer.invoke('postit:answer', value),
  reveal: () => ipcRenderer.invoke('postit:reveal'),
  close: () => ipcRenderer.invoke('postit:close'),
  onAttention: (callback) => ipcRenderer.on('postit:attention', () => callback())
});
