// Generated, minimal per-tool docs from the E2E manifests (the FOCUS
// gen-docs pattern, sub-issue #64). The pane tests write one manifest per
// pane to artifacts/manifests/; this script renders one markdown page per
// tool, with the E2E screenshots, under artifacts/docs/tools/.
import { readFileSync, readdirSync, mkdirSync, writeFileSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const manifestsDir = join(root, 'artifacts', 'manifests');
const outDir = join(root, 'artifacts', 'docs', 'tools');

if (!existsSync(manifestsDir)) {
  console.log('gen-docs: no manifests found (run the E2E suite first) - nothing to do.');
  process.exit(0);
}
mkdirSync(outDir, { recursive: true });

const byTool = {};
for (const f of readdirSync(manifestsDir)) {
  if (!f.endsWith('.json')) continue;
  const m = JSON.parse(readFileSync(join(manifestsDir, f), 'utf8'));
  byTool[m.id] = byTool[m.id] || { title: m.title, ref: m.ref, desc: m.desc, shots: [] };
  byTool[m.id].shots.push({ project: m.project, shot: '../../screenshots/' + m.project + '/' + m.id + '.png' });
}

let n = 0;
for (const id of Object.keys(byTool).sort()) {
  const t = byTool[id];
  let md = '# ' + t.title + '\n\n' + t.ref + ' \u2014 ' + t.desc + '\n\n## Screenshots (E2E, generated)\n\n';
  for (const s of t.shots) {
    md += '- ' + s.project + ': ![' + t.title + ' on ' + s.project + '](' + s.shot + ')\n';
  }
  writeFileSync(join(outDir, id + '.md'), md);
  n++;
}
console.log('gen-docs: wrote ' + n + ' per-tool docs under app/e2e/artifacts/docs/tools/');
