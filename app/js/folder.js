/*
 * Dual-tier folder session (R2, sub-issue #58) + native desktop tier (R6, #66).
 * Tier A (Chromium): File System Access API - in-place read/write.
 * Tier B (Firefox/Safari, co-equal): webkitdirectory load + changed-files download.
 * Tier N (desktop): Electron bridge - native in-place read/write on Win/Linux/macOS.
 * Write-back is always an explicit user action; the changed-files tracker is
 * always visible. No network calls anywhere.
 */
'use strict';
(function () {
  var SKIP_DIRS = { '.git': 1, 'node_modules': 1, '.vscode': 1, 'site': 1, 'bin': 1, 'obj': 1, 'dist': 1 };
  var state = {
    mode: null,           // 'A' | 'B' | 'N' | null
    dirHandle: null,      // Tier A root handle
    rootPath: null,       // Tier N root path (Electron)
    rootName: null,
    model: null,
    changed: new Map()    // path -> { original, current }
  };

  async function readDir(handle, prefix, out, depth) {
    if (depth > 8) return;
    for await (var entry of handle.entries()) {
      var name = entry[0], h = entry[1];
      if (SKIP_DIRS[name]) continue;
      var p = prefix ? prefix + '/' + name : name;
      if (h.kind === 'directory') {
        await readDir(h, p, out, depth + 1);
      } else if (/\.(md|rego|json)$/i.test(name)) {
        var file = await h.getFile();
        out.push({ path: p, content: await file.text() });
      }
    }
  }

  async function openRepoFolder() {
    if (window.tdsDesktop) return openRepoFolderDesktop();
    if (!window.showDirectoryPicker) throw new Error('This browser has no File System Access API. Use "Load repository folder" (Tier B).');
    var handle = await window.showDirectoryPicker({ mode: 'readwrite' });
    var files = [];
    await readDir(handle, '', files, 0);
    state.mode = 'A';
    state.dirHandle = handle;
    state.rootPath = null;
    state.rootName = handle.name;
    state.model = TDS.repo.loadModel(files);
    state.changed.clear();
    TDS.emit('repo-loaded');
    return state.model;
  }

  async function openRepoFolderDesktop() {
    var root = await window.tdsDesktop.pickFolder();
    if (!root) return null;
    var files = await window.tdsDesktop.readTree(root, Object.keys(SKIP_DIRS), ['md', 'rego', 'json']);
    state.mode = 'N';
    state.dirHandle = null;
    state.rootPath = root;
    state.rootName = root.split(/[\\/]/).filter(Boolean).pop() || root;
    state.model = TDS.repo.loadModel(files);
    state.changed.clear();
    TDS.emit('repo-loaded');
    return state.model;
  }

  function loadDirectoryInput(input) {
    var fileWrappers = [];
    var root = '';
    var list = Array.prototype.slice.call(input.files);
    if (list.length && list[0].webkitRelativePath) root = list[0].webkitRelativePath.split('/')[0];
    list.forEach(function (f) {
      var p = f.webkitRelativePath || f.name;
      if (root && p.indexOf(root + '/') === 0) p = p.slice(root.length + 1);
      if (/\.(md|rego|json)$/i.test(p)) fileWrappers.push({ path: p, file: f });
    });
    return (async function () {
      var files = [];
      for (var i = 0; i < fileWrappers.length; i++) {
        files.push({ path: fileWrappers[i].path, content: await fileWrappers[i].file.text() });
      }
      state.mode = 'B';
      state.dirHandle = null;
      state.rootPath = null;
      state.rootName = root || 'loaded-folder';
      state.model = TDS.repo.loadModel(files);
      state.changed.clear();
      TDS.emit('repo-loaded');
      return state.model;
    })();
  }

  function markChanged(path, current) {
    var entry = state.model.files.get(path);
    if (!entry) throw new Error('Unknown file in session: ' + path);
    entry.current = current;
    if (current === entry.original) state.changed.delete(path);
    else state.changed.set(path, { original: entry.original, current: current });
    TDS.emit('changed-files');
  }

  function addNewFile(path, content) {
    if (state.model.files.has(path)) throw new Error('File already exists in this repository: ' + path);
    state.model.files.set(path, { original: null, current: content, kind: TDS.repo.classify(path) });
    state.changed.set(path, { original: null, current: content });
    TDS.emit('changed-files');
  }

  async function writeBack() {
    if (state.mode === 'N' && window.tdsDesktop) {
      var nPaths = Array.from(state.changed.keys());
      for (var k = 0; k < nPaths.length; k++) {
        var np = nPaths[k];
        await window.tdsDesktop.writeFile(state.rootPath, np, state.changed.get(np).current);
        var nEntry = state.model.files.get(np);
        if (nEntry) nEntry.original = state.changed.get(np).current;
      }
      state.changed.clear();
      TDS.emit('changed-files');
      return;
    }
    if (state.mode !== 'A' || !state.dirHandle) throw new Error('In-place write-back needs a Tier A (Chromium) or Tier N (desktop) folder session. Use "Download changed files" otherwise.');
    var paths = Array.from(state.changed.keys());
    for (var i = 0; i < paths.length; i++) {
      var path = paths[i];
      var parts = path.split('/');
      var dir = state.dirHandle;
      for (var j = 0; j < parts.length - 1; j++) dir = await dir.getDirectoryHandle(parts[j], { create: true });
      var fh = await dir.getFileHandle(parts[parts.length - 1], { create: true });
      var w = await fh.createWritable();
      await w.write(state.changed.get(path).current);
      await w.close();
      var entry = state.model.files.get(path);
      if (entry) entry.original = state.changed.get(path).current;
    }
    state.changed.clear();
    TDS.emit('changed-files');
  }

  function downloadChanged() {
    if (!state.changed.size) return;
    var paths = Array.from(state.changed.keys());
    var delay = 0;
    paths.forEach(function (path) {
      var ch = state.changed.get(path);
      var blob = new Blob([ch.current], { type: 'text/plain' });
      var a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = path.split('/').pop();
      document.body.append(a);
      setTimeout(function () { a.click(); a.remove(); URL.revokeObjectURL(a.href); }, delay);
      delay += 350;
    });
  }

  function sessionData() {
    var files = {};
    state.model.files.forEach(function (entry, path) { files[path] = entry.current; });
    return { app: 'tds-authoring-studio', rootName: state.rootName, files: files };
  }

  function sessionSave() {
    if (!state.model) return;
    var data = sessionData();
    TDS.store.set('session', data);
    var blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    var a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'tds-studio-session.json';
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 5000);
  }

  async function sessionLoadFile(file) {
    var text = await file.text();
    var data = JSON.parse(text);
    if (!data || data.app !== 'tds-authoring-studio' || !data.files) throw new Error('Not a TDS Authoring Studio session file.');
    var files = Object.keys(data.files).map(function (p) { return { path: p, content: data.files[p] }; });
    state.mode = state.mode || 'B';
    state.rootName = data.rootName || 'session';
    state.model = TDS.repo.loadModel(files);
    state.changed.clear();
    TDS.emit('repo-loaded');
    return state.model;
  }

  window.TDS = window.TDS || {};
  TDS.folder = {
    state: function () { return state; },
    openRepoFolder: openRepoFolder,
    loadDirectoryInput: loadDirectoryInput,
    markChanged: markChanged,
    addNewFile: addNewFile,
    writeBack: writeBack,
    downloadChanged: downloadChanged,
    sessionSave: sessionSave,
    sessionLoadFile: sessionLoadFile
  };
})();
