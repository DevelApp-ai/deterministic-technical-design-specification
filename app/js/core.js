/*
 * TDS Authoring Studio - core shell.
 * Built on the FOCUS-Toolkit core pattern (registry, hash routing, UI factories,
 * store, session save/load, error banner). Reused code is MIT-relicensed for
 * this repository per the authorization in issue #56 (decision log).
 * No dependencies, no network calls.
 */
'use strict';
window.TDS = (function () {
  const REG = [];
  const listeners = {};

  function on(evt, fn) { (listeners[evt] = listeners[evt] || []).push(fn); }
  function emit(evt) { (listeners[evt] || []).forEach(fn => { try { fn(); } catch (e) { showError('shell', e); } }); }

  const store = {
    get(key, fallback) {
      try {
        const raw = localStorage.getItem('tds-studio.' + key);
        return raw === null ? fallback : JSON.parse(raw);
      } catch (e) { return fallback; }
    },
    set(key, value) {
      try { localStorage.setItem('tds-studio.' + key, JSON.stringify(value)); } catch (e) { /* ignore */ }
    }
  };

  function el(tag, attrs) {
    const node = document.createElement(tag);
    attrs = attrs || {};
    Object.keys(attrs).forEach(k => {
      const v = attrs[k];
      if (v === null || v === undefined) return;
      if (k === 'class') node.className = v;
      else if (k === 'text') node.textContent = v;
      else if (k === 'checked') node.checked = !!v;
      else if (k === 'disabled') node.disabled = !!v;
      else if (k.slice(0, 2) === 'on' && typeof v === 'function') node.addEventListener(k.slice(2), v);
      else node.setAttribute(k, v);
    });
    for (let i = 2; i < arguments.length; i++) {
      const c = arguments[i];
      if (c === null || c === undefined) continue;
      if (Array.isArray(c)) c.forEach(x => { if (x) node.append(x); });
      else node.append(c.nodeType ? c : document.createTextNode(String(c)));
    }
    return node;
  }

  function showError(toolId, err) {
    const host = document.getElementById('error-banner');
    if (!host) return;
    const detail = (err && (err.stack || err.message)) || String(err);
    const report = 'TDS Authoring Studio bug report\n\nTool: ' + toolId +
      '\nError: ' + detail + '\nURL: ' + location.href +
      '\nUser agent: ' + navigator.userAgent +
      '\nTime: ' + new Date().toISOString();
    host.textContent = '';
    host.append(
      el('div', { class: 'banner-inner' },
        el('strong', { text: 'Something failed in "' + toolId + '"' }),
        el('pre', { text: detail }),
        el('div', { class: 'banner-actions' },
          el('button', { class: 'btn', text: 'Copy bug report', onclick: function () {
            (navigator.clipboard ? navigator.clipboard.writeText(report) : Promise.reject())
              .catch(function () { /* clipboard unavailable without https */ });
          } }),
          el('a', {
            class: 'btn', text: 'Open GitHub bug issue',
            href: 'https://github.com/DevelApp-ai/deterministic-technical-design-specification/issues/new?title=' +
              encodeURIComponent('[app] ' + toolId + ' failed') +
              '&body=' + encodeURIComponent(report)
          })
        )
      )
    );
    host.style.display = 'block';
  }

  function registerTool(def) {
    REG.push(def);
    const sidebar = document.getElementById('sidebar');
    if (sidebar) {
      sidebar.append(el('a', { class: 'sidebar-item', href: '#' + def.id, text: def.title }));
    }
  }

  function currentId() {
    const id = (location.hash || '').slice(1);
    return id || (REG[0] && REG[0].id);
  }

  function render() {
    if (!REG.length) return;
    const def = REG.find(t => t.id === currentId()) || REG[0];
    const host = document.getElementById('pane-host');
    host.textContent = '';
    document.querySelectorAll('.sidebar-item').forEach(n => {
      n.classList.toggle('active', n.getAttribute('href') === '#' + def.id);
    });
    document.getElementById('pane-title').textContent = def.title;
    document.getElementById('pane-ref').textContent = def.ref || '';
    const panel = el('div', { class: 'pane' });
    host.append(panel);
    try { def.render(panel); } catch (err) { showError(def.id, err); }
  }

  window.addEventListener('error', e => showError('shell', e.error || e.message));
  window.addEventListener('unhandledrejection', e => showError('shell', e.reason));
  window.addEventListener('hashchange', render);

  return { registerTool, store, el, on, emit, render, showError, tools: REG };
})();
