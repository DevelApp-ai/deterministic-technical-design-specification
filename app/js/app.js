/*
 * Boot: header wiring, tier indicator, changed-files tracker, session controls.
 * Tiers: A (Chromium in-place), B (Firefox/Safari load + download), N (desktop native).
 */
'use strict';
(function () {
  function updateHeader() {
    var st = TDS.folder.state();
    var tierEl = document.getElementById('tier-indicator');
    var wb = document.getElementById('btn-write-back');
    var dl = document.getElementById('btn-download');
    var chEl = document.getElementById('changed-indicator');
    var n = st.changed.size;
    if (st.mode === 'A') {
      tierEl.textContent = 'Tier A \u2014 in-place (' + st.rootName + ')';
      tierEl.className = 'tier a';
      wb.disabled = n === 0;
      dl.disabled = true;
    } else if (st.mode === 'N') {
      tierEl.textContent = 'Tier N \u2014 native in-place (' + st.rootName + ')';
      tierEl.className = 'tier a';
      wb.disabled = n === 0;
      dl.disabled = true;
    } else if (st.mode === 'B') {
      tierEl.textContent = 'Tier B \u2014 download (' + st.rootName + ')';
      tierEl.className = 'tier b';
      wb.disabled = true;
      dl.disabled = n === 0;
    } else {
      tierEl.textContent = 'no folder session';
      tierEl.className = 'tier none';
      wb.disabled = true;
      dl.disabled = true;
    }
    chEl.textContent = n ? (n + ' changed file' + (n > 1 ? 's' : '')) : '';
  }

  document.getElementById('btn-open-folder').addEventListener('click', function () {
    if (!window.tdsDesktop && !window.showDirectoryPicker) {
      TDS.showError('folder', new Error('This browser does not support the File System Access API. Use "Load repository folder" (Tier B) instead \u2014 Firefox and Safari are fully supported. The desktop release (Tier N) provides native in-place access on every platform.'));
      return;
    }
    TDS.folder.openRepoFolder().then(function (model) { if (model === null) return; }).catch(function (e) {
      if (e && e.name === 'AbortError') return;
      TDS.showError('folder', e);
    });
  });

  var dirInput = document.getElementById('dir-input');
  document.getElementById('btn-load-folder').addEventListener('click', function () { dirInput.click(); });
  dirInput.addEventListener('change', function () {
    TDS.folder.loadDirectoryInput(dirInput).catch(function (e) { TDS.showError('folder', e); });
  });

  document.getElementById('btn-save-session').addEventListener('click', function () {
    if (!TDS.folder.state().model) { TDS.showError('session', new Error('Nothing to save: no folder session.')); return; }
    TDS.folder.sessionSave();
  });
  var sessionInput = document.getElementById('session-input');
  document.getElementById('btn-load-session').addEventListener('click', function () { sessionInput.click(); });
  sessionInput.addEventListener('change', function () {
    if (!sessionInput.files.length) return;
    TDS.folder.sessionLoadFile(sessionInput.files[0]).catch(function (e) { TDS.showError('session', e); });
  });

  document.getElementById('btn-write-back').addEventListener('click', function () {
    TDS.folder.writeBack().catch(function (e) { TDS.showError('write-back', e); });
  });
  document.getElementById('btn-download').addEventListener('click', function () { TDS.folder.downloadChanged(); });

  TDS.on('repo-loaded', function () { updateHeader(); TDS.render(); });
  TDS.on('changed-files', updateHeader);

  if (!location.hash) location.hash = '#adr';
  TDS.render();
  updateHeader();
})();
