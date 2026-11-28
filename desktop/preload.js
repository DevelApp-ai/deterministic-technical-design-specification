/*
 * TDS Authoring Studio - preload bridge (R6, sub-issue #66).
 * Exposes exactly five operations. Nothing else crosses the context boundary.
 */
'use strict';
var electron = require('electron');
var contextBridge = electron.contextBridge;
var ipcRenderer = electron.ipcRenderer;

contextBridge.exposeInMainWorld('tdsDesktop', {
  platform: process.platform,
  pickFolder: function () { return ipcRenderer.invoke('tds:pick-folder'); },
  readTree: function (root, skipDirs, exts) { return ipcRenderer.invoke('tds:read-tree', root, skipDirs, exts); },
  writeFile: function (root, relPath, content) { return ipcRenderer.invoke('tds:write-file', root, relPath, content); },
  exists: function (root, relPath) { return ipcRenderer.invoke('tds:exists', root, relPath); }
});
