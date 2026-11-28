/*
 * TDS Authoring Studio - Electron main process (R6, issue #56 / sub-issue #66).
 * The only native addition to the browser app: a thin, audited bridge with
 * contextIsolation, no nodeIntegration, sandboxed renderer, and a
 * path-traversal guard refusing writes outside the opened folder.
 * Zero network by construction: no requests leave this process.
 *
 * The renderer is served from a privileged local scheme (tds://) mapped to
 * the app/ directory, because Chromium blocks ES modules and fetch() on
 * file:// origins. tds:// resolves to local files only - never the network -
 * so the CSP's 'self' still means "this app, offline".
 */
'use strict';
var electron = require('electron');
var app = electron.app;
var BrowserWindow = electron.BrowserWindow;
var ipcMain = electron.ipcMain;
var dialog = electron.dialog;
var protocol = electron.protocol;
var net = electron.net;
var fsp = require('fs').promises;
var path = require('path');
var pathToFileURL = require('url').pathToFileURL;

var SKIP_DEFAULT = ['.git', 'node_modules', '.vscode', 'site', 'bin', 'obj', 'dist'];
var EXT_DEFAULT = ['md', 'rego', 'json'];
var win = null;
var APP_ROOT = path.join(__dirname, '..', 'app');

// Must run before app ready: makes tds:// a standard, secure, fetch-capable
// scheme so the renderer can use ES modules (the opa-wasm bridge) and fetch
// the compiled policy bundle, exactly like the hosted static build.
protocol.registerSchemesAsPrivileged([
  { scheme: 'tds', privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true } }
]);

function createWindow() {
  win = new BrowserWindow({
    width: 1280,
    height: 860,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true
    }
  });
  win.removeMenu();
  win.loadURL('tds://app/index.html');
}

function insideRoot(rootAbs, targetAbs) {
  var rel = path.relative(rootAbs, targetAbs);
  if (rel === '') return true;
  if (path.isAbsolute(rel)) return false;
  return rel.split(path.sep).indexOf('..') === -1;
}

async function readTree(rootAbs, skipDirs, exts, relDir, out) {
  var absDir = path.join(rootAbs, relDir);
  var entries = await fsp.readdir(absDir, { withFileTypes: true });
  for (var i = 0; i < entries.length; i++) {
    var e = entries[i];
    if ((skipDirs || SKIP_DEFAULT).indexOf(e.name) >= 0) continue;
    var rel = relDir ? relDir + '/' + e.name : e.name;
    var abs = path.join(rootAbs, rel);
    if (!insideRoot(rootAbs, abs)) continue;
    if (e.isDirectory()) {
      await readTree(rootAbs, skipDirs, exts, rel, out);
    } else if (e.isFile()) {
      var ext = path.extname(e.name).slice(1).toLowerCase();
      if ((exts || EXT_DEFAULT).indexOf(ext) >= 0) {
        out.push({ path: rel, content: await fsp.readFile(abs, 'utf8') });
      }
    }
  }
}

ipcMain.handle('tds:pick-folder', async function () {
  var res = await dialog.showOpenDialog(win, { properties: ['openDirectory'] });
  if (res.canceled || !res.filePaths.length) return null;
  return res.filePaths[0];
});

ipcMain.handle('tds:read-tree', async function (_e, root, skipDirs, exts) {
  var rootAbs = path.resolve(root);
  var out = [];
  await readTree(rootAbs, skipDirs, exts, '', out);
  return out;
});

ipcMain.handle('tds:write-file', async function (_e, root, relPath, content) {
  var rootAbs = path.resolve(root);
  var abs = path.resolve(rootAbs, relPath);
  if (!insideRoot(rootAbs, abs)) {
    throw new Error('Refusing to write outside the opened folder: ' + relPath);
  }
  await fsp.mkdir(path.dirname(abs), { recursive: true });
  await fsp.writeFile(abs, content, 'utf8');
  return true;
});

ipcMain.handle('tds:exists', async function (_e, root, relPath) {
  try {
    await fsp.access(path.resolve(root, relPath));
    return true;
  } catch (_err) {
    return false;
  }
});

app.whenReady().then(function () {
  // Serve the static app from local files over the tds:// scheme.
  protocol.handle('tds', function (request) {
    var url = new URL(request.url);
    var rel = decodeURIComponent(url.pathname).replace(/^\/+/, '');
    if (!rel) rel = 'index.html';
    var abs = path.resolve(APP_ROOT, rel);
    if (!insideRoot(APP_ROOT, abs)) {
      return new Response('Refusing to serve outside the app bundle: ' + rel, { status: 403 });
    }
    return net.fetch(pathToFileURL(abs).toString());
  });
  createWindow();
  app.on('activate', function () {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', function () {
  if (process.platform !== 'darwin') app.quit();
});
