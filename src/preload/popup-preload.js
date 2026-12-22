'use strict';

// Bridge between a recall pop-up and the main process.

const { contextBridge, ipcRenderer } = require('electron');

const invoke = (channel) => (...args) => ipcRenderer.invoke(channel, ...args);

contextBridge.exposeInMainWorld('popup', {
  getStrings: invoke('app:strings'),
  load: invoke('popup:get'),
  ready: invoke('popup:ready'),
  resize: invoke('popup:resize'),
  answer: invoke('popup:answer'),
  reveal: invoke('popup:reveal'),
  close: invoke('popup:close'),
  onAttention: (callback) => ipcRenderer.on('popup:attention', () => callback())
});
