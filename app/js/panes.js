/*
 * The seven authoring panes (R3, sub-issues #59-#63).
 * One shared in-memory repository model feeds every pane, so the tools work
 * together: pickers draw from the loaded MoSCoW files and ADRs, the citation
 * helper resolves against the loaded model, edits mark the changed-files tracker.
 */
'use strict';
(function () {
  var el = TDS.el;

  function notice(text, warn) {
    return el('p', { class: 'notice' + (warn ? ' warn' : ''), text: text });
  }
  function checklist(items, selected) {
    var wrap = el('div', { class: 'checklist' });
    items.forEach(function (it, idx) {
      var id = 'cb-' + idx + '-' + Math.random().toString(36).slice(2, 7);
      var cb = el('input', { type: 'checkbox', id: id });
      if (selected.indexOf(it.value) >= 0) cb.checked = true;
      cb.dataset.value = it.value;
      wrap.append(cb, el('label', { for: id, text: it.label }));
    });
    wrap.values = function () {
      return Array.prototype.slice.call(wrap.querySelectorAll('input:checked')).map(function (c) { return c.dataset.value; });
    };
    return wrap;
  }
  function diffDetails(original, current) {
    var a = (original === null ? '' : original).split('\n');
    var b = current.split('\n');
    var n = a.length, m = b.length;
    var dp = [];
    for (var i = n; i >= 0; i--) { dp[i] = []; for (var j = m; j >= 0; j--) dp[i][j] = 0; }
    for (var x = n - 1; x >= 0; x--) for (var y = m - 1; y >= 0; y--)
      dp[x][y] = a[x] === b[y] ? dp[x + 1][y + 1] + 1 : Math.max(dp[x + 1][y], dp[x][y + 1]);
    var out = [], p = 0, q = 0;
    while (p < n && q < m) {
      if (a[p] === b[q]) { out.push({ t: ' ', s: a[p] }); p++; q++; }
      else if (dp[p + 1][q] >= dp[p][q + 1]) { out.push({ t: '-', s: a[p] }); p++; }
      else { out.push({ t: '+', s: b[q] }); q++; }
    }
    while (p < n) out.push({ t: '-', s: a[p++] });
    while (q < m) out.push({ t: '+', s: b[q++] });
    var host = el('details', {});
    host.append(el('summary', { text: 'Diff preview' }));
    var pre = el('pre', { class: 'diff' });
    out.forEach(function (line) {
      pre.append(el('div', { class: line.t === '+' ? 'add' : (line.t === '-' ? 'del' : ''), text: line.t + ' ' + line.s }));
    });
    host.append(pre);
    return host;
  }
  function changed(path, content, msg) {
    var st = TDS.folder.state();
    if (st.model.files.has(path)) TDS.folder.markChanged(path, content);
    else TDS.folder.addNewFile(path, content);
    var e = st.model.files.get(path);
    return el('div', {},
      el('p', { class: 'notice', text: msg }),
      diffDetails(st.changed.get(path) ? st.changed.get(path).original : null, content)
    );
  }
  function modelOrNotice(panel) {
    var st = TDS.folder.state();
    if (!st.model) {
      panel.append(notice('No repository folder is loaded. Use "Open repository folder" (Chromium, Tier A) or "Load repository folder" (all browsers, Tier B) in the header.'));
      return null;
    }
    return st.model;
  }

  // ---------------- 1. ADR workbench (#59) ----------------
  var STATUSES = ['Proposed', 'Accepted', 'Rejected', 'Superseded'];

  function renderAdrEditor(host, path) {
    host.textContent = '';
    var st = TDS.folder.state();
    var adr = st.model.adrs.filter(function (a) { return a.path === path; })[0];
    if (!adr) return;
    var statusSel = el('select', {});
    STATUSES.forEach(function (s) {
      var o = el('option', { value: s, text: s });
      if (s === adr.status) o.selected = true;
      statusSel.append(o);
    });
    var reqList = checklist(st.model.requirementRows.map(function (r) { return { value: r.id, label: r.id }; }), adr.related_requirements);
    var supList = checklist(st.model.adrs.map(function (a) { return { value: a.id, label: a.id + ' ' + (a.title || '') }; }), adr.supersedes);
    var governs = el('textarea', { text: adr.governs.join('\n') });
    var out = el('div', {});
    host.append(
      el('div', { class: 'row' }, el('label', { text: 'Status' }), statusSel),
      el('div', { class: 'row' }, el('label', { text: 'related_requirements' }), reqList),
      el('div', { class: 'row' }, el('label', { text: 'supersedes' }), supList),
      el('div', { class: 'row' }, el('label', { text: 'governs (one path per line)' }), governs),
      el('button', { class: 'btn primary', text: 'Apply front-matter changes', onclick: function () {
        var newPairs = adr.pairs.map(function (p) {
          if (p.key === 'status') return { key: 'status', value: statusSel.value };
          if (p.key === 'related_requirements') return { key: 'related_requirements', value: reqList.values() };
          if (p.key === 'supersedes') return { key: 'supersedes', value: supList.values() };
          if (p.key === 'governs') return { key: 'governs', value: governs.value.split('\n').map(function (s) { return s.trim(); }).filter(Boolean) };
          return p;
        });
        var content = TDS.repo.serializeFmPairs(newPairs) + adr.body;
        out.textContent = '';
        out.append(changed(path, content, 'Front-matter updated. The body is preserved verbatim. Use the header to write back (Tier N/A) or download (Tier B).'));
      } }),
      out
    );
  }

  function renderNewAdrForm(model, host) {
    var num = model.nextAdrNumber;
    var pad = ('0000' + num).slice(-4);
    var title = el('input', { type: 'text', size: '60' });
    var statusSel = el('select', {});
    STATUSES.forEach(function (s) { statusSel.append(el('option', { value: s, text: s })); });
    var date = el('input', { type: 'text', value: new Date().toISOString().slice(0, 10) });
    var author = el('input', { type: 'text', size: '30' });
    var tags = el('input', { type: 'text', size: '40', placeholder: 'comma,separated' });
    var reqList = checklist(model.requirementRows.map(function (r) { return { value: r.id, label: r.id }; }), []);
    var supList = checklist(model.adrs.map(function (a) { return { value: a.id, label: a.id + ' ' + (a.title || '') }; }), []);
    var governs = el('textarea', { placeholder: 'one path per line, e.g. terraform/ or scripts/generate-docs.sh' });
    var context = el('textarea', {});
    var decision = el('textarea', {});
    var consequences = el('textarea', {});
    var out = el('div', {});
    host.append(
      el('div', { class: 'row' }, el('label', { text: 'Next ADR number (auto)' }), el('span', { text: 'ADR-' + pad })),
      el('div', { class: 'row' }, el('label', { text: 'Title' }), title),
      el('div', { class: 'row' }, el('label', { text: 'Status' }), statusSel),
      el('div', { class: 'row' }, el('label', { text: 'Date' }), date),
      el('div', { class: 'row' }, el('label', { text: 'Author' }), author),
      el('div', { class: 'row' }, el('label', { text: 'Tags' }), tags),
      el('div', { class: 'row' }, el('label', { text: 'related_requirements' }), reqList),
      el('div', { class: 'row' }, el('label', { text: 'supersedes' }), supList),
      el('div', { class: 'row' }, el('label', { text: 'governs' }), governs),
      el('h2', { text: 'Body scaffold' }),
      el('div', { class: 'row' }, el('label', { text: 'Context' }), context),
      el('div', { class: 'row' }, el('label', { text: 'Decision' }), decision),
      el('div', { class: 'row' }, el('label', { text: 'Consequences' }), consequences),
      el('button', { class: 'btn primary', text: 'Create ADR', onclick: function () {
        var t = title.value.trim();
        if (!t) { out.textContent = ''; out.append(notice('A title is required.', true)); return; }
        var slug = t.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60);
        var path = model.adrDir + '/' + pad + '-' + slug + '.md';
        var pairs = [
          { key: 'id', value: 'ADR-' + pad },
          { key: 'title', value: t },
          { key: 'status', value: statusSel.value },
          { key: 'date', value: date.value },
          { key: 'author', value: author.value },
          { key: 'tags', value: tags.value.split(',').map(function (s) { return s.trim(); }).filter(Boolean) },
          { key: 'supersedes', value: supList.values() },
          { key: 'related_requirements', value: reqList.values() },
          { key: 'governs', value: governs.value.split('\n').map(function (s) { return s.trim(); }).filter(Boolean) }
        ];
        var body = '\n# ADR-' + pad + ' \u2014 ' + t + '\n\n## Status\n\n' + statusSel.value +
          '\n\n## Context\n\n' + context.value + '\n\n## Decision\n\n' + decision.value +
          '\n\n## Consequences\n\n' + consequences.value + '\n';
        var content = TDS.repo.serializeFmPairs(pairs) + body;
        out.textContent = '';
        out.append(changed(path, content, 'ADR-' + pad + ' created and added to the changed files. Write back or download from the header, then commit it to your repository.'));
      } }),
      out
    );
  }

  TDS.registerTool({
    id: 'adr', title: 'ADR Workbench', ref: 'R3.1 · sub-issue #59',
    render: function (panel) {
      var model = modelOrNotice(panel);
      if (!model) return;
      panel.append(el('h2', { text: 'Edit an existing ADR' }));
      var sel = el('select', {});
      sel.append(el('option', { value: '', text: '\u2014 select an ADR \u2014' }));
      model.adrs.forEach(function (a) {
        sel.append(el('option', { value: a.path, text: a.id + ' \u2014 ' + a.title + ' (' + a.status + ')' }));
      });
      var editor = el('div', {});
      sel.addEventListener('change', function () { renderAdrEditor(editor, sel.value); });
      panel.append(sel, editor, el('h2', { text: 'Create a new ADR' }));
      var form = el('div', {});
      panel.append(form);
      renderNewAdrForm(model, form);
    }
  });

  // ---------------- 2. MoSCoW editor (#60) ----------------
  TDS.registerTool({
    id: 'moscow', title: 'MoSCoW Editor', ref: 'R3.2 · sub-issue #60',
    render: function (panel) {
      var model = modelOrNotice(panel);
      if (!model) return;
      if (!model.requirements) { panel.append(notice('No requirements file found under a requirements/ directory.')); return; }
      var mosc = model.requirements;
      var working = mosc.sections.map(function (sec) {
        return { name: sec.name, rows: sec.rows.map(function (r) { return { id: r.id, requirement: r.requirement, satisfiedBy: r.satisfiedBy }; }) };
      });
      var out = el('div', {});
      working.forEach(function (sec) {
        var tbl = el('table', { class: 'grid' });
        tbl.append(el('tr', {}, el('th', { text: 'ID' }), el('th', { text: 'Requirement' }), el('th', { text: 'Satisfied By' }), el('th', { text: '' })));
        sec.rows.forEach(function (row) {
          var idIn = el('input', { type: 'text', value: row.id });
          var reqIn = el('input', { type: 'text', value: row.requirement });
          var satIn = el('input', { type: 'text', value: row.satisfiedBy });
          idIn.addEventListener('input', function () { row.id = idIn.value; });
          reqIn.addEventListener('input', function () { row.requirement = reqIn.value; });
          satIn.addEventListener('input', function () { row.satisfiedBy = satIn.value; });
          tbl.append(el('tr', {},
            el('td', {}, idIn), el('td', {}, reqIn), el('td', {}, satIn),
            el('td', {}, el('button', { class: 'btn', text: 'Delete', onclick: function () {
              sec.rows.splice(sec.rows.indexOf(row), 1);
              TDS.render();
            } }))
          ));
        });
        panel.append(el('h2', { text: sec.name }), tbl,
          el('button', { class: 'btn', text: 'Add row', onclick: function () {
            sec.rows.push({ id: '', requirement: '', satisfiedBy: '' });
            TDS.render();
          } }));
      });
      panel.append(
        el('div', { class: 'row' },
          el('button', { class: 'btn', text: 'Run priority audit', onclick: function () {
            var findings = TDS.repo.auditMoscow({ sections: working });
            out.textContent = '';
            if (!findings.length) { out.append(el('p', { class: 'notice', text: 'Audit clean: no duplicate ids, no empty statements, no prefix mismatches.' })); return; }
            findings.forEach(function (f) {
              out.append(el('p', { class: 'finding ' + f.severity }, el('span', { class: 'sev', text: f.severity }), f.finding + ': ' + f.detail));
            });
          } }),
          el('button', { class: 'btn primary', text: 'Apply changes to ' + mosc.path.split('/').pop(), onclick: function () {
            var content = TDS.repo.applyMoscowRows(mosc, working);
            out.textContent = '';
            out.append(changed(mosc.path, content, 'Requirement tables updated in place; surrounding prose is preserved.'));
          } })
        ), out);
    }
  });

  // ---------------- 3. Policy metadoc editor (#61) ----------------
  TDS.registerTool({
    id: 'metadoc', title: 'Policy Metadoc Editor', ref: 'R3.3 · sub-issue #61',
    render: function (panel) {
      var model = modelOrNotice(panel);
      if (!model) return;
      if (!model.metadocs.length) { panel.append(notice('No __rego__metadoc__ blocks found in the loaded .rego files.')); return; }
      var sel = el('select', {});
      model.metadocs.forEach(function (md, i) {
        sel.append(el('option', { value: String(i), text: md.id + ' (' + md.path.split('/').pop() + ')' }));
      });
      var host = el('div', {});
      function renderEditor() {
        host.textContent = '';
        var md = model.metadocs[parseInt(sel.value, 10)];
        if (!md) return;
        var idIn = el('input', { type: 'text', value: md.id, size: '20' });
        var titleIn = el('input', { type: 'text', value: md.title, size: '60' });
        var adrIn = el('input', { type: 'text', value: md.related_adr.join(', '), size: '40' });
        var reqIn = el('input', { type: 'text', value: md.related_requirements.join(', '), size: '40' });
        var out = el('div', {});
        function splitList(v) { return v.split(',').map(function (s) { return s.trim(); }).filter(Boolean); }
        host.append(
          el('div', { class: 'row' }, el('label', { text: 'id' }), idIn),
          el('div', { class: 'row' }, el('label', { text: 'title' }), titleIn),
          el('div', { class: 'row' }, el('label', { text: 'related_adr (comma-sep)' }), adrIn),
          el('div', { class: 'row' }, el('label', { text: 'related_requirements (comma-sep)' }), reqIn),
          el('div', { class: 'row' },
            el('button', { class: 'btn', text: 'Copy new block to clipboard', onclick: function () {
              var block = TDS.repo.serializeMetadoc({ id: idIn.value, title: titleIn.value, related_adr: splitList(adrIn.value), related_requirements: splitList(reqIn.value) });
              if (navigator.clipboard) navigator.clipboard.writeText(block);
              out.textContent = '';
              out.append(el('pre', { text: block }));
            } }),
            el('button', { class: 'btn primary', text: 'Apply in place (Tier N/A)', onclick: function () {
              var st = TDS.folder.state();
              if (st.mode !== 'A' && st.mode !== 'N') { out.textContent = ''; out.append(notice('In-place edit needs a Tier N (desktop) or Tier A (Chromium) session. Use Copy to clipboard instead, or download the changed file after applying.', true)); return; }
              var entry = st.model.files.get(md.path);
              var block = TDS.repo.serializeMetadoc({ id: idIn.value, title: titleIn.value, related_adr: splitList(adrIn.value), related_requirements: splitList(reqIn.value) });
              var content = entry.current.replace(md.blockText, block);
              out.textContent = '';
              out.append(changed(md.path, content, 'Metadoc updated in ' + md.path.split('/').pop() + '.'));
            } })
          ), out);
      }
      sel.addEventListener('change', renderEditor);
      panel.append(sel, host);
      renderEditor();
    }
  });

  // ---------------- 4. Catalog viewer (#62) ----------------
  TDS.registerTool({
    id: 'catalog', title: 'Catalog Viewer', ref: 'R3.4 · sub-issue #62 · read-only',
    render: function (panel) {
      var model = modelOrNotice(panel);
      if (!model) return;
      if (!model.catalog) { panel.append(notice('No catalog JSON found in the loaded folder (expected an architecture-catalog.json). The catalog is pipeline-generated; this pane is read-only.')); return; }
      var adrs = model.catalog.adrs || [];
      var eff = TDS.repo.effectiveDecisions(adrs);
      var tbl = el('table', { class: 'grid' });
      tbl.append(el('tr', {}, el('th', { text: 'ADR' }), el('th', { text: 'Status' }), el('th', { text: 'Effective decision' }), el('th', { text: 'Governs' })));
      adrs.forEach(function (a) {
        var e = eff[a.id] || {};
        tbl.append(el('tr', {},
          el('td', { text: a.id + ' ' + (a.title || '') }),
          el('td', { text: a.status }),
          el('td', { text: e.cyclic ? 'chain defect (cyclic or over the 8-hop cap)' : (e.effective || a.id) + (e.hops ? ' (' + e.hops + ' hops)' : ' (current)') }),
          el('td', { text: (a.governs || []).join(', ') })
        ));
      });
      panel.append(el('h2', { text: 'ADR chains (effective decisions)' }), tbl);
      var dangling = [];
      var reqIds = {};
      (model.catalog.requirements || []).forEach(function (r) { reqIds[r.id] = true; });
      adrs.forEach(function (a) {
        (a.related_requirements || []).forEach(function (rid) { if (!reqIds[rid]) dangling.push(a.id + ' cites unknown requirement ' + rid); });
      });
      panel.append(el('h2', { text: 'Dangling references' }));
      if (!dangling.length) panel.append(el('p', { class: 'notice', text: 'No dangling requirement references in the catalog.' }));
      else dangling.forEach(function (d) { panel.append(el('p', { class: 'finding ERROR' }, el('span', { class: 'sev', text: 'ERROR' }), d)); });
    }
  });

  // ---------------- 5. Validation panel (#63, opa-wasm lane) ----------------
  TDS.registerTool({
    id: 'validation', title: 'Validation Panel', ref: 'R3.5 + R4 · sub-issue #63 · opa-wasm',
    render: function (panel) {
      panel.append(el('p', {}, el('span', { class: 'badge preflight', text: 'pre-flight only \u2014 the merge gate re-checks on the pipeline' })));
      var st = TDS.folder.state();
      if (st.model) {
        panel.append(el('p', { text: 'Loaded model: ' + st.model.adrs.length + ' ADRs, ' + st.model.requirementRows.length + ' requirements, ' + st.model.metadocs.length + ' policy metadocs.' }));
      }
      if (!st.model) {
        panel.append(notice('Load a repository folder first: the WASM validator runs over the repository\'s generated catalog (architecture-catalog.json).'));
        return;
      }
      if (!st.model.catalog) {
        panel.append(notice('No catalog JSON found in the loaded folder. The pipeline validator runs over the generated architecture-catalog.json; regenerate it on the pipeline, then reload the folder here.', true));
        return;
      }
      if (!window.TDSOpa) {
        panel.append(notice('The vendored opa-wasm SDK is not present. It is generated-then-committed by .github/workflows/app-ci.yml; see app/vendor/opa-wasm/README.md.', true));
        return;
      }
      fetch('policies/policy.wasm').then(function (res) {
        if (!res.ok) throw new Error('HTTP ' + res.status);
        return res.arrayBuffer();
      }).then(function (buf) {
        return window.TDSOpa.loadPolicy(new Uint8Array(buf));
      }).then(function (policy) {
        policy.setData({});
        var rs = policy.evaluate(st.model.catalog, 0); // entrypoint 0: data.architecture.validate.report
        var report = (rs && rs[0] && rs[0].result) || {};
        var findings = report.findings || [];
        panel.append(el('p', { class: 'notice', text: 'WASM evaluation complete (opa build -t wasm, OPA pinned 0.69.0): ' + (report.finding_count || 0) + ' findings, valid=' + String(report.valid) + '. Parity with opa eval is enforced by app-ci.yml before the bundle is committed.' }));
        if (!findings.length) return;
        findings.forEach(function (f) {
          panel.append(el('p', { class: 'finding ' + f.severity },
            el('span', { class: 'sev', text: f.severity }),
            f.rule + ' \u2014 ' + f.message,
            el('div', { class: 'ref', text: f.path })
          ));
        });
      }).catch(function (err) {
        panel.append(notice('No policy.wasm committed yet. It is generated-then-committed by .github/workflows/app-ci.yml (sub-issue #63). Detail: ' + (err && err.message ? err.message : String(err)), true));
      });
    }
  });

  // ---------------- 6. Traceability preview (#62) ----------------
  TDS.registerTool({
    id: 'trace', title: 'Traceability Preview', ref: 'R3.6 · sub-issue #62 · textual preview',
    render: function (panel) {
      var model = modelOrNotice(panel);
      if (!model) return;
      panel.append(notice('This is the textual preview over the loaded model. The Mermaid requirement-to-ADR-to-policy graph (vendored mermaid, no rendering service) lands with sub-issue #62.'));
      model.requirementRows.forEach(function (row) {
        var linked = model.adrs.filter(function (a) { return a.related_requirements.indexOf(row.id) >= 0; });
        var policies = model.metadocs.filter(function (md) { return md.related_requirements.indexOf(row.id) >= 0; });
        panel.append(el('p', {},
          el('strong', { text: row.id }),
          ' ' + row.requirement.slice(0, 90),
          el('div', { class: 'finding', text: linked.length
            ? '  \u2192 ADRs: ' + linked.map(function (a) { return a.id; }).join(', ')
            : '  \u2192 no ADR cites this requirement' }),
          policies.length ? el('div', { class: 'finding', text: '  \u2192 policies: ' + policies.map(function (p) { return p.id; }).join(', ') }) : null
        ));
      });
    }
  });

  // ---------------- 7. Citation helper (#63) ----------------
  TDS.registerTool({
    id: 'citation', title: 'Citation Helper', ref: 'R3.7 · sub-issue #63 · gate.rego semantics',
    render: function (panel) {
      var model = modelOrNotice(panel);
      if (!model) return;
      var input = el('textarea', { placeholder: 'one changed path per line, e.g. terraform/main.tf' });
      var out = el('div', {});
      panel.append(
        notice('Matching semantics are gate.rego\u2019s: a changed path is governed by an Accepted ADR when the path equals one of its governs entries, or starts with a governs entry that ends in "/". Cite the named ADR ids in the PR description.'),
        input,
        el('button', { class: 'btn primary', text: 'Resolve citations', onclick: function () {
          out.textContent = '';
          var paths = input.value.split('\n').map(function (s) { return s.trim(); }).filter(Boolean);
          if (!paths.length) { out.append(notice('Type or paste the changed paths first.', true)); return; }
          paths.forEach(function (p) {
            var governing = model.adrs.filter(function (a) {
              if (a.status !== 'Accepted') return false;
              return (a.governs || []).some(function (g) { return p === g || (g.slice(-1) === '/' && p.indexOf(g) === 0); });
            });
            if (governing.length) {
              out.append(el('p', { class: 'finding' }, el('strong', { text: p }), ' \u2192 cite: ' + governing.map(function (a) { return a.id; }).join(', ')));
            } else {
              out.append(el('p', { class: 'finding WARN' }, el('strong', { text: p }), ' \u2192 no governing ADR found (ungoverned path; the boundary gate will not demand a citation).'));
            }
          });
        } }),
        out
      );
    }
  });
})();
