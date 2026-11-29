# Authoring Studio E2E (sub-issue #64)

Dual-lane Playwright suite: the **same test code** runs on Chromium and
Firefox, because Tier B (Firefox/Safari) is a co-equal target (R2), not an
afterthought.

```bash
cd app/e2e
npm install
npx playwright install chromium firefox
npx playwright test
node gen-docs.mjs     # per-tool docs from the screenshots
```

- `fixtures/repo/` — a miniature, well-formed TDS repository (two ADRs,
  MoSCoW tables, a metadoc policy, a clean generated catalog). Every format
  matches what `app/js/repo.js` parses from the real repository.
- `fixtures/defects/repo/` — the same repository, but the catalog is
  **seeded with one defect per validation rule** (all 12 catalog rules from
  `example/policies/architecture/validate.rego`). The WASM lane asserts
  the in-browser evaluation finds every seeded rule.
- Tier A (File System Access) is exercised with an in-memory mock of
  `showDirectoryPicker`: a real picker needs a user gesture no headless
  lane can provide, but the app's whole read/write path (traversal,
  changed-files tracking, write-back) runs against the mock handles.
- The WASM validation tests activate automatically once
  `app/policies/policy.wasm` and the vendored opa-wasm SDK exist
  (sub-issue #63 / the app-ci lane) and skip with a reason until then.
- Run artefacts (screenshots, traces, per-tool docs) land under
  `artifacts/` and are uploaded as a workflow artefact — never committed.
