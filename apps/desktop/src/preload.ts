import type { Bridge } from '@minelens/core';
import { contextBridge, ipcRenderer } from 'electron';
import { SHARING } from './sharing.ts';

const call =
  (name: string) =>
  (...args: unknown[]) =>
    ipcRenderer.invoke(name, ...args);

const on = (name: string) => (cb: (value: unknown) => void) => {
  const listener = (_: unknown, value: unknown) => cb(value);
  ipcRenderer.on(name, listener);
  return () => ipcRenderer.off(name, listener);
};

const bridge = {
  ...Object.fromEntries(SHARING.map((name) => [name, call(name)])),
  shots: call('shots'),
  worlds: call('worlds'),
  albums: call('albums'),
  status: call('status'),
  edit: call('edit'),
  markDone: call('markDone'),
  skipWelcome: call('skipWelcome'),
  saveWorld: call('saveWorld'),
  refresh: call('refresh'),
  localWorlds: call('localWorlds'),
  setting: call('setting'),
  connect: call('connect'),
  disconnect: call('disconnect'),
  deleteAccount: call('deleteAccount'),
  installAi: call('installAi'),
  installUpdate: call('installUpdate'),
  uninstall: call('uninstall'),
  addFolder: call('addFolder'),
  reveal: call('reveal'),
  onShots: on('shots-changed'),
  onWorlds: on('worlds-changed'),
  onAlbums: on('albums-changed'),
  onStatus: on('status-changed'),
} as unknown as Bridge;

contextBridge.exposeInMainWorld('minelens', bridge);
