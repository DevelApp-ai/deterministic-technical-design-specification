import { test, expect } from '@playwright/test';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { fileURLToPath } from 'node:url';
import { TOOLS, openPane, loadFixtureRepo, recordPane, ARTIFACTS, FIXTURES } from './helpers';

const here = path.dirname(fileURLToPath(import.meta.url));
const REPO_FIXTURE = path.join(FIXTURES, 'repo');
const DEFECTS_FIXTURE = path.join(FIXTURES, 'defects', 'repo');
const APP_ROOT = path.resolve(here, '..', '..');

// The WASM lane activates once the pipeline-compiled bundle and the vendored
// SDK exist (sub-issue #63, the app-ci lane). The SDK is committed as a
// single esbuild bundle (vendor/opa-wasm/opa-wasm.mjs), not the npm src/
// tree. Until both exist the suite asserts the pane's graceful absence
// notice instead.
const HAS_WASM =
  fs.existsSync(path.join(APP_ROOT, 'policies', 'policy.wasm')) &&
  fs.existsSync(path.join(APP_ROOT, 'vendor', 'opa-wasm', 'opa-wasm.mjs'));

test.describe('boot', () => {
  test('starts with no folder session, defaults to the ADR workbench, banner hidden', async ({ page }) => {
    await page.goto('/');
    await expect(page.locator('#pane-title')).toHaveText('ADR Workbench');
    await expect(page.locator('#tier-indicator')).toHaveText('no folder session');
    await expect(page.locator('#changed-indicator')).toHaveText('');
    await expect(page.locator('#error-banner')).toBeHidden();
    await expect(page.locator('#btn-write-back')).toBeDisabled();
    await expect(page.locator('#btn-download')).toBeDisabled();
    await expect(page.locator('footer')).toContainText('pre-flight');
    await expect(page.locator('.sidebar-item')).toHaveCount(7);
  });
});

test.describe('panes over a loaded fixture repository', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/');
    await loadFixtureRepo(page, REPO_FIXTURE);
  });

  test('ADR Workbench: edit select, next ADR number, banner clean', async ({ page }, testInfo) => {
    await openPane(page, 'adr');
    await expect(page.locator('select').first()).toBeVisible();
    await expect(page.locator('#pane-host')).toContainText('Next ADR number (auto)');
    await expect(page.locator('#pane-host')).toContainText('ADR-0003');
    await expect(page.locator('#error-banner')).toBeHidden();
    await recordPane(page, testInfo, 'adr');
  });

  test('MoSCoW Editor: table, first row, audit control', async ({ page }, testInfo) => {
    await openPane(page, 'moscow');
    await expect(page.locator('table.grid').first()).toBeVisible();
    // Row data lives in inputs (value=), not text nodes, so assert the value.
    await expect(page.locator('table.grid input').first()).toHaveValue('M-001');
    await expect(page.getByRole('button', { name: 'Run priority audit' })).toBeVisible();
    await expect(page.locator('#error-banner')).toBeHidden();
    await recordPane(page, testInfo, 'moscow');
  });

  test('Policy Metadoc Editor: fixture metadoc loads', async ({ page }, testInfo) => {
    await openPane(page, 'metadoc');
    await expect(page.locator('#pane-host')).toContainText('ARCH-001 (validate.rego)');
    await expect(page.locator('#error-banner')).toBeHidden();
    await recordPane(page, testInfo, 'metadoc');
  });

  test('Catalog Viewer: chains render, no dangling refs', async ({ page }, testInfo) => {
    await openPane(page, 'catalog');
    await expect(page.locator('#pane-host')).toContainText('ADR chains (effective decisions)');
    await expect(page.locator('#pane-host')).toContainText('ADR-0001');
    await expect(page.locator('#pane-host')).toContainText('No dangling requirement references in the catalog.');
    await expect(page.locator('#error-banner')).toBeHidden();
    await recordPane(page, testInfo, 'catalog');
  });

  test('Validation Panel: pre-flight badge and honest absence behavior', async ({ page }, testInfo) => {
    await openPane(page, 'validation');
    await expect(page.locator('#pane-host')).toContainText('pre-flight only');
    if (!HAS_WASM) {
      // Pre-bundle the pane shows either the SDK-missing notice or the
      // policy.wasm fetch notice; both name the generated-then-committed
      // mechanism, so assert that instead of one notice's exact wording.
      await expect(page.locator('#pane-host')).toContainText('generated-then-committed');
    } else {
      await expect(page.locator('#pane-host')).toContainText('WASM evaluation complete');
    }
    await expect(page.locator('#error-banner')).toBeHidden();
    await recordPane(page, testInfo, 'validation');
  });

  test('Traceability Preview: requirement rows link to ADRs', async ({ page }, testInfo) => {
    await openPane(page, 'trace');
    await expect(page.locator('#pane-host')).toContainText('M-001');
    await expect(page.locator('#pane-host')).toContainText('ADRs: ADR-0001');
    await expect(page.locator('#error-banner')).toBeHidden();
    await recordPane(page, testInfo, 'trace');
  });

  test('Citation Helper: governed path resolves to the Accepted ADR', async ({ page }, testInfo) => {
    await openPane(page, 'citation');
    await page.locator('textarea').first().fill('policies/architecture/validate.rego');
    await page.getByRole('button', { name: 'Resolve citations' }).click();
    await expect(page.locator('#pane-host')).toContainText('cite: ADR-0001');
    await expect(page.locator('#error-banner')).toBeHidden();
    await recordPane(page, testInfo, 'citation');
  });
});

test('Tier B round-trip: directory load, front-matter edit, changed-files download', async ({ page }) => {
  await page.goto('/');
  await loadFixtureRepo(page, REPO_FIXTURE);
  await expect(page.locator('#btn-download')).toBeDisabled();

  await openPane(page, 'adr');
  await page.locator('select').first().selectOption({ index: 1 });
  await page.locator('select').nth(1).selectOption('Rejected');
  await page.getByRole('button', { name: 'Apply front-matter changes' }).click();

  await expect(page.locator('#changed-indicator')).toHaveText('1 changed file');
  await expect(page.locator('#btn-download')).toBeEnabled();
  await expect(page.locator('#btn-write-back')).toBeDisabled();

  const downloadPromise = page.waitForEvent('download');
  await page.locator('#btn-download').click();
  const download = await downloadPromise;
  await expect(download.suggestedFilename()).toBe('0001-use-opa-for-validation.md');
  const out = path.join(ARTIFACTS, 'downloads', '0001-use-opa-for-validation.md');
  fs.mkdirSync(path.dirname(out), { recursive: true });
  await download.saveAs(out);
  const content = fs.readFileSync(out, 'utf8');
  expect(content).toContain('status: Rejected');
  expect(content).toContain('ADR-0001');
});

test('Tier A round-trip: mocked File System Access, in-place write-back', async ({ page }) => {
  const fixtureFiles: Record<string, string> = {};
  const walk = (dir: string, prefix: string) => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const rel = prefix ? prefix + '/' + entry.name : entry.name;
      if (entry.isDirectory()) walk(path.join(dir, entry.name), rel);
      else fixtureFiles[rel] = fs.readFileSync(path.join(dir, entry.name), 'utf8');
    }
  };
  walk(REPO_FIXTURE, '');

  // In-memory mock of the File System Access API: a real picker needs a
  // user gesture no headless lane can provide, so the whole app read/write
  // path runs against mock handles instead (writes land in __fsWrites).
  await page.addInitScript((files: Record<string, string>) => {
    const writes: Record<string, string> = {};
    (window as any).__fsWrites = writes;

    function makeFileNode(name: string, content: string, fullPath: string) {
      return {
        kind: 'file', name: name,
        getFile: function () {
          return Promise.resolve({
            text: function () { return Promise.resolve(writes[fullPath] !== undefined ? writes[fullPath] : content); }
          });
        },
        createWritable: function () {
          let buf = '';
          return Promise.resolve({
            write: function (chunk: any) { buf += chunk; },
            close: function () { writes[fullPath] = buf; return Promise.resolve(); }
          });
        }
      };
    }
    function makeDirNode(name: string) {
      const children: Record<string, any> = {};
      return {
        kind: 'directory', name: name, __children: children,
        entries: function () {
          const pairs = Object.keys(children).map(function (k) { return [k, children[k]]; });
          return {
            [Symbol.asyncIterator]: function () {
              let i = 0;
              return {
                next: function () {
                  return Promise.resolve(i < pairs.length ? { value: pairs[i++], done: false } : { value: undefined as any, done: true });
                }
              };
            }
          };
        },
        getDirectoryHandle: function (n: string, opts: any) {
          const c = children[n];
          if (c && c.kind === 'directory') return Promise.resolve(c);
          if (opts && opts.create) { children[n] = makeDirNode(n); return Promise.resolve(children[n]); }
          return Promise.reject(new Error('NotFound: ' + n));
        },
        getFileHandle: function (n: string, opts: any) {
          const c = children[n];
          if (c && c.kind === 'file') return Promise.resolve(c);
          if (opts && opts.create) { children[n] = makeFileNode(n, '', ''); return Promise.resolve(children[n]); }
          return Promise.reject(new Error('Not a file: ' + n));
        }
      };
    }

    const root = makeDirNode('repo');
    for (const rel of Object.keys(files)) {
      const parts = rel.split('/');
      let dir = root;
      for (let i = 0; i < parts.length - 1; i++) {
        if (!dir.__children[parts[i]] || dir.__children[parts[i]].kind !== 'directory') {
          dir.__children[parts[i]] = makeDirNode(parts[i]);
        }
        dir = dir.__children[parts[i]];
      }
      dir.__children[parts[parts.length - 1]] = makeFileNode(parts[parts.length - 1], files[rel], rel);
    }
    (window as any).showDirectoryPicker = function () { return Promise.resolve(root); };
  }, fixtureFiles);

  await page.goto('/');
  await page.locator('#btn-open-folder').click();
  await expect(page.locator('#tier-indicator')).toContainText('Tier A');

  await openPane(page, 'adr');
  await page.locator('select').first().selectOption({ index: 1 });
  await page.locator('select').nth(1).selectOption('Rejected');
  await page.getByRole('button', { name: 'Apply front-matter changes' }).click();
  await expect(page.locator('#changed-indicator')).toHaveText('1 changed file');
  await expect(page.locator('#btn-write-back')).toBeEnabled();

  await page.locator('#btn-write-back').click();
  await expect(page.locator('#changed-indicator')).toHaveText('');
  const writes = await page.evaluate(() => (window as any).__fsWrites);
  const key = 'docs/adrs/0001-use-opa-for-validation.md';
  expect(Object.keys(writes)).toContain(key);
  expect(writes[key]).toContain('status: Rejected');
  await expect(page.locator('#error-banner')).toBeHidden();
});

test('zero-network: every request during a full pane sweep stays on the app origin', async ({ page }) => {
  const urls: string[] = [];
  page.on('request', (r) => urls.push(r.url()));
  await page.goto('/');
  await loadFixtureRepo(page, REPO_FIXTURE);
  for (const id of Object.keys(TOOLS)) {
    await openPane(page, id);
    await expect(page.locator('#pane-title')).toHaveText(TOOLS[id].title);
  }
  const offOrigin = urls.filter((u) => !u.startsWith('http://127.0.0.1:8123'));
  expect(offOrigin).toEqual([]);
});

test('session save/load round-trip (JSON)', async ({ page, context }) => {
  await page.goto('/');
  await loadFixtureRepo(page, REPO_FIXTURE);

  const dl = page.waitForEvent('download');
  await page.locator('#btn-save-session').click();
  const download = await dl;
  await expect(download.suggestedFilename()).toBe('tds-studio-session.json');
  const out = path.join(ARTIFACTS, 'downloads', 'tds-studio-session.json');
  fs.mkdirSync(path.dirname(out), { recursive: true });
  await download.saveAs(out);

  const data = JSON.parse(fs.readFileSync(out, 'utf8'));
  expect(data.app).toBe('tds-authoring-studio');
  expect(Object.keys(data.files)).toContain('docs/requirements/moscow.md');

  const page2 = await context.newPage();
  await page2.goto('/');
  await page2.setInputFiles('#session-input', out);
  await expect(page2.locator('#tier-indicator')).toContainText('Tier B');
  await openPane(page2, 'adr');
  await expect(page2.locator('#pane-host')).toContainText('ADR-0003');
  await expect(page2.locator('#error-banner')).toBeHidden();
});

test.describe('WASM validation lane (seeded-defects corpus, sub-issue #63/#64)', () => {
  test('clean fixture catalog evaluates valid=true with zero findings', async ({ page }) => {
    test.skip(!HAS_WASM, 'activates once policy.wasm + the vendored opa-wasm SDK are committed by app-ci (#63)');
    await page.goto('/');
    await loadFixtureRepo(page, REPO_FIXTURE);
    await openPane(page, 'validation');
    await expect(page.locator('#pane-host')).toContainText('0 findings, valid=true');
  });

  test('seeded-defects catalog: every seeded rule is found, valid=false', async ({ page }) => {
    test.skip(!HAS_WASM, 'activates once policy.wasm + the vendored opa-wasm SDK are committed by app-ci (#63)');
    await page.goto('/');
    await loadFixtureRepo(page, DEFECTS_FIXTURE);
    await openPane(page, 'validation');
    await expect(page.locator('#pane-host')).toContainText('valid=false');
    const expected = [
      'catalog/duplicate-adr-id',
      'catalog/unknown-supersedes-ref',
      'catalog/supersede-cycle',
      'catalog/status-superseded-unmatched',
      'catalog/superseded-but-accepted',
      'catalog/adr-without-requirements',
      'catalog/adr-without-governs',
      'catalog/dangling-requirement-ref',
      'catalog/duplicate-policy-id',
      'catalog/policy-unknown-adr',
      'catalog/policy-unknown-requirement',
      'catalog/policy-without-adr'
    ];
    const host = page.locator('#pane-host');
    for (const rule of expected) {
      await expect(host).toContainText(rule);
    }
  });
});
