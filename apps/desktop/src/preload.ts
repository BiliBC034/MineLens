import type { Bridge } from '@minelens/core';
import { contextBridge, ipcRenderer } from 'electron';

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
  shots: call('shots'),
  status: call('status'),
  edit: call('edit'),
  setting: call('setting'),
  connect: call('connect'),
  disconnect: call('disconnect'),
  installAi: call('installAi'),
  addFolder: call('addFolder'),
  reveal: call('reveal'),
  onShots: on('shots-changed'),
  onStatus: on('status-changed'),
} as unknown as Bridge;

contextBridge.exposeInMainWorld('minelens', bridge);
