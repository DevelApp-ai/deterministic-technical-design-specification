import { expect, type Page, type TestInfo } from '@playwright/test';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));

export const FIXTURES = path.resolve(here, '..', 'fixtures');
export const ARTIFACTS = path.resolve(here, '..', 'artifacts');

// Tool metadata: used for pane navigation, title assertions, and the
// per-tool docs manifests (sub-issue #64).
export const TOOLS: Record<string, { title: string; ref: string; desc: string }> = {
  adr: { title: 'ADR Workbench', ref: 'R3.1 · sub-issue #59', desc: 'Create ADRs and edit front-matter (status, related_requirements, supersedes, governs) with the body preserved verbatim.' },
  moscow: { title: 'MoSCoW Editor', ref: 'R3.2 · sub-issue #60', desc: 'Row-level CRUD over the MoSCoW tables with an id/statement/prefix audit, applied in place.' },
  metadoc: { title: 'Policy Metadoc Editor', ref: 'R3.3 · sub-issue #61', desc: 'Edit __rego__metadoc__ blocks: id, title, related_adr, related_requirements.' },
  catalog: { title: 'Catalog Viewer', ref: 'R3.4 · sub-issue #62', desc: 'Read-only view over the generated architecture catalog: supersede chains, effective decisions, dangling references.' },
  validation: { title: 'Validation Panel', ref: 'R3.5 + R4 · sub-issue #63', desc: 'Pre-flight WASM evaluation of the pipeline-compiled policy bundle over the loaded catalog; CI keeps validation authority.' },
  trace: { title: 'Traceability Preview', ref: 'R3.6 · sub-issue #62', desc: 'Requirement-to-ADR-to-policy traceability over the loaded model.' },
  citation: { title: 'Citation Helper', ref: 'R3.7 · sub-issue #63', desc: 'Resolves changed paths to governing Accepted ADRs with gate.rego matching semantics.' }
};

// The shell re-renders on hashchange without a reload (app/js/core.js), so
// switching panes via location.hash keeps the in-memory folder session.
export async function openPane(page: Page, id: string) {
  await page.evaluate((paneId) => { location.hash = '#' + paneId; }, id);
  const tool = TOOLS[id];
  if (tool) await expect(page.locator('#pane-title')).toHaveText(tool.title);
}

// Tier B load: the input has webkitdirectory, so Playwright accepts a
// directory path and the app receives real relative paths (root folder
// name stripped by app/js/folder.js).
export async function loadFixtureRepo(page: Page, dir: string) {
  await page.setInputFiles('#dir-input', dir);
  await expect(page.locator('#tier-indicator')).toContainText('Tier B');
  await expect(page.locator('#error-banner')).toBeHidden();
}

// Screenshot + manifest for the per-tool docs (gen-docs.mjs consumes these).
export async function recordPane(page: Page, testInfo: TestInfo, id: string) {
  const tool = TOOLS[id];
  const shotDir = path.join(ARTIFACTS, 'screenshots', testInfo.project.name);
  fs.mkdirSync(shotDir, { recursive: true });
  await page.screenshot({ path: path.join(shotDir, id + '.png'), fullPage: true });
  const manifestDir = path.join(ARTIFACTS, 'manifests');
  fs.mkdirSync(manifestDir, { recursive: true });
  fs.writeFileSync(path.join(manifestDir, testInfo.project.name + '-' + id + '.json'),
    JSON.stringify({
      id: id, title: tool.title, ref: tool.ref, desc: tool.desc,
      project: testInfo.project.name,
      screenshot: 'screenshots/' + testInfo.project.name + '/' + id + '.png'
    }, null, 2));
}
