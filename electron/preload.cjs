const { contextBridge, ipcRenderer } = require('electron');

const invoke = (channel) => (...args) => ipcRenderer.invoke(channel, ...args);
const channels = [
  'settings:get', 'settings:set',
  'projects:list', 'projects:save', 'projects:delete', 'projects:exportFile', 'projects:importFile',
  'presets:list', 'presets:save', 'presets:delete',
  'versions:fetch', 'mod:export', 'mod:dir', 'mod:jars', 'file:readBase64',
  'gradle:run', 'gradle:stop', 'java:list', 'java:ensure',
  'git:status', 'git:push', 'shell:open', 'shell:external', 'dialog:dir', 'dialog:image',
  'workspace:ensure', 'workspace:default', 'play:status', 'play:installLoader', 'play:installMod', 'play:openMinecraftDir',
  'update:state', 'update:check', 'update:install', 'update:openPage',
];

const api = {};
for (const c of channels) api[c] = invoke(c);
api.on = (channel, cb) => {
  const listener = (_e, payload) => cb(payload);
  ipcRenderer.on(channel, listener);
  return () => ipcRenderer.removeListener(channel, listener);
};

contextBridge.exposeInMainWorld('mcm', api);
