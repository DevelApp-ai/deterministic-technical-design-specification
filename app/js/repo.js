/*
 * Repository model: parses and serializes the human-written declaration layer
 * of a TDS repository. Formats verified against the real files:
 *   - example/docs/adrs/*.md            (YAML front-matter + body)
 *   - example/docs/requirements/moscow.md (front-matter + MoSCoW section tables)
 *   - example/policies/architecture/*.rego (__rego__metadoc__ blocks)
 *   - docs/generated/architecture-catalog.json (catalog viewer input)
 */
'use strict';
(function () {
  var FM_ORDER = ['id', 'title', 'status', 'date', 'author', 'tags', 'supersedes', 'related_requirements', 'governs'];

  function splitFrontMatter(text) {
    var m = /^---\r?\n([\s\S]*?)\r?\n---\r?\n/.exec(text);
    if (!m) return { fmText: '', body: text };
    return { fmText: m[1], body: text.slice(m[0].length) };
  }

  function parseValue(raw) {
    raw = raw.trim();
    if (raw.charAt(0) === '[' && raw.charAt(raw.length - 1) === ']') {
      var inner = raw.slice(1, -1).trim();
      if (!inner) return [];
      return inner.split(',').map(function (s) { return s.trim().replace(/^['"]|['"]$/g, ''); });
    }
    return raw.replace(/^['"]|['"]$/g, '');
  }

  function parseFmPairs(fmText) {
    var pairs = [];
    (fmText || '').split(/\r?\n/).forEach(function (line) {
      var m = /^([A-Za-z_][\w-]*):\s*(.*)$/.exec(line);
      if (m) pairs.push({ key: m[1], value: parseValue(m[2]) });
    });
    return pairs;
  }

  function fmObject(pairs) {
    var o = {};
    pairs.forEach(function (p) { o[p.key] = p.value; });
    return o;
  }

  function fmtValue(v) {
    if (Array.isArray(v)) return '[' + v.join(', ') + ']';
    return String(v);
  }

  function serializeFmPairs(pairs) {
    return '---\n' + pairs.map(function (p) { return p.key + ': ' + fmtValue(p.value); }).join('\n') + '\n---\n';
  }

  // ---------- ADR ----------
  function parseA(path, content) {
    var s = splitFrontMatter(content);
    var fm = fmObject(parseFmPairs(s.fmText));
    return {
      path: path, file: path.split('/').pop(),
      pairs: parseFmPairs(s.fmText), fm: fm, body: s.body,
      id: fm.id, title: fm.title, status: fm.status,
      supersedes: fm.supersedes || [],
      related_requirements: fm.related_requirements || [],
      governs: fm.governs || []
    };
  }

  function adrNumber(id) {
    var m = /(\d+)/.exec(id || '');
    return m ? parseInt(m[1], 10) : 0;
  }

  // ---------- MoSCoW ----------
  function parseMoscow(path, content) {
    var s = splitFrontMatter(content);
    var fmBlock = s.fmText ? '---\n' + s.fmText + '\n---\n' : '';
    var lines = s.body.split('\n');
    var sections = [];
    var cur = null;
    lines.forEach(function (line, i) {
      var h = /^##\s+(.*\S)\s*$/.exec(line);
      if (h) {
        cur = { name: h[1], rows: [], firstRowIdx: -1, lastRowIdx: -1 };
        sections.push(cur);
        return;
      }
      var r = /^\|\s*(\S+)\s*\|\s*(.*?)\s*\|\s*(.*?)\s*\|\s*$/.exec(line);
      if (r && cur) {
        if (r[1] === 'ID') return;
        if (/^:?-{2,}/.test(r[1])) return;
        cur.rows.push({ id: r[1], requirement: r[2], satisfiedBy: r[3] });
        if (cur.firstRowIdx === -1) cur.firstRowIdx = i;
        cur.lastRowIdx = i;
      }
    });
    return { path: path, fm: fmObject(parseFmPairs(s.fmText)), fmBlock: fmBlock, lines: lines, sections: sections };
  }

  function applyMoscowRows(mosc, newSections) {
    var lines = mosc.lines.slice();
    for (var s = mosc.sections.length - 1; s >= 0; s--) {
      var sec = mosc.sections[s];
      var upd = newSections[s];
      if (!upd || sec.firstRowIdx === -1) continue;
      var newRows = upd.rows.map(function (r) {
        return '| ' + r.id + ' | ' + r.requirement + ' | ' + r.satisfiedBy + ' |';
      });
      var removed = sec.lastRowIdx - sec.firstRowIdx + 1;
      lines.splice.apply(lines, [sec.firstRowIdx, removed].concat(newRows));
    }
    return mosc.fmBlock + lines.join('\n');
  }

  function auditMoscow(mosc) {
    var findings = [];
    var seen = {};
    var seenText = {};
    mosc.sections.forEach(function (sec) {
      var prefix = null;
      if (/must/i.test(sec.name)) prefix = 'M-';
      else if (/should/i.test(sec.name)) prefix = 'S-';
      else if (/could/i.test(sec.name)) prefix = 'C-';
      else if (/won/i.test(sec.name)) prefix = 'W-';
      sec.rows.forEach(function (row) {
        if (prefix && row.id.indexOf(prefix) !== 0) {
          findings.push({ severity: 'WARN', finding: 'id-prefix-mismatch',
            detail: row.id + ' sits under "' + sec.name + '" but does not use the ' + prefix + ' prefix' });
        }
        if (seen[row.id]) findings.push({ severity: 'ERROR', finding: 'duplicate-requirement-id', detail: row.id + ' appears more than once (' + seen[row.id] + ' and ' + sec.name + ')' });
        else seen[row.id] = sec.name;
        if (!row.requirement || row.requirement.trim() === '') findings.push({ severity: 'ERROR', finding: 'empty-requirement', detail: row.id + ' has no requirement text' });
        var key = (row.requirement || '').toLowerCase();
        if (seenText[key]) findings.push({ severity: 'WARN', finding: 'duplicate-requirement-statement', detail: '"' + row.requirement + '" appears as both ' + seenText[key] + ' and ' + row.id });
        else seenText[key] = row.id;
      });
    });
    return findings;
  }

  // ---------- Rego metadoc ----------
  function parseMetadoc(path, content) {
    var m = /__rego__metadoc__\s*:=\s*\{([\s\S]*?)\n\}/.exec(content);
    if (!m) return null;
    var block = m[1];
    function getStr(key) {
      var r = new RegExp('"' + key + '"\\s*:\\s*"([^"]*)"').exec(block);
      return r ? r[1] : '';
    }
    function getList(key) {
      var r = new RegExp('"' + key + '"\\s*:\\s*\\[([^\\]]*)\\]').exec(block);
      if (!r) return [];
      return r[1].split(',').map(function (x) { return x.trim().replace(/^"|"$/g, ''); }).filter(Boolean);
    }
    return {
      path: path, blockText: m[0],
      id: getStr('id'), title: getStr('title'),
      related_adr: getList('related_adr'), related_requirements: getList('related_requirements')
    };
  }

  function serializeMetadoc(md) {
    return '__rego__metadoc__ := {\n' +
      '\t"id": "' + md.id + '",\n' +
      '\t"title": "' + md.title + '",\n' +
      '\t"related_adr": [' + md.related_adr.map(function (x) { return '"' + x + '"'; }).join(', ') + '],\n' +
      '\t"related_requirements": [' + md.related_requirements.map(function (x) { return '"' + x + '"'; }).join(', ') + '],\n' +
      '}';
  }

  // ---------- Catalog chains (display level; validation authority stays with CI via WASM, #63) ----------
  function effectiveDecisions(adrs) {
    var eff = {};
    adrs.forEach(function (a) {
      var current = a.id, hops = 0, cyclic = false;
      var seen = {}; seen[a.id] = true;
      while (true) {
        var next = null;
        for (var i = 0; i < adrs.length; i++) {
          if ((adrs[i].supersedes || []).indexOf(current) >= 0) { next = adrs[i].id; break; }
        }
        if (!next) break;
        if (seen[next] || hops >= 8) { cyclic = true; break; }
        seen[next] = true; current = next; hops++;
      }
      eff[a.id] = cyclic ? { effective: null, cyclic: true, hops: hops } : { effective: current, cyclic: false, hops: hops };
    });
    return eff;
  }

  // ---------- Model ----------
  function classify(path) {
    var p = path.toLowerCase();
    if (p.indexOf('/adrs/') >= 0 && p.slice(-3) === '.md') return 'adr';
    if (p.indexOf('/requirements/') >= 0 && p.slice(-3) === '.md') return 'requirements';
    if (p.slice(-5) === '.rego') return 'rego';
    if (p.indexOf('catalog.json') >= 0) return 'catalog';
    return 'other';
  }

  function loadModel(files) {
    var m = {
      files: new Map(), adrs: [], metadocs: [], catalog: null, requirements: null,
      requirementRows: [], root: null, nextAdrNumber: 1, adrDir: 'docs/adrs'
    };
    files.forEach(function (f) {
      var kind = classify(f.path);
      m.files.set(f.path, { original: f.content, current: f.content, kind: kind });
      if (kind === 'adr') m.adrs.push(parseA(f.path, f.content));
      else if (kind === 'requirements') m.requirements = parseMoscow(f.path, f.content);
      else if (kind === 'rego') {
        var md = parseMetadoc(f.path, f.content);
        if (md) m.metadocs.push(md);
      } else if (kind === 'catalog') {
        try { m.catalog = JSON.parse(f.content); } catch (e) { /* malformed catalog: viewer reports */ }
      }
    });
    m.adrs.sort(function (a, b) { return adrNumber(a.id) - adrNumber(b.id); });
    if (m.adrs.length) {
      var max = 0;
      m.adrs.forEach(function (a) { max = Math.max(max, adrNumber(a.id)); });
      m.nextAdrNumber = max + 1;
      var dir = m.adrs[0].path.split('/');
      dir.pop();
      m.adrDir = dir.join('/');
    }
    if (m.requirements) {
      m.requirements.sections.forEach(function (sec) {
        sec.rows.forEach(function (row) { m.requirementRows.push({ id: row.id, requirement: row.requirement, satisfiedBy: row.satisfiedBy, section: sec.name }); });
      });
    }
    return m;
  }

  window.TDS = window.TDS || {};
  window.TDS.repo = {
    FM_ORDER: FM_ORDER,
    splitFrontMatter: splitFrontMatter, parseFmPairs: parseFmPairs, fmObject: fmObject,
    fmtValue: fmtValue, serializeFmPairs: serializeFmPairs,
    parseA: parseA, adrNumber: adrNumber,
    parseMoscow: parseMoscow, applyMoscowRows: applyMoscowRows, auditMoscow: auditMoscow,
    parseMetadoc: parseMetadoc, serializeMetadoc: serializeMetadoc,
    effectiveDecisions: effectiveDecisions,
    classify: classify, loadModel: loadModel
  };
})();
