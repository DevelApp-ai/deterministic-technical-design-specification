# TDS Authoring Studio

Browser-only authoring companion for the **human-written** parts of a TDS
(deterministic technical design specification) repository: ADR front-matter
and bodies, MoSCoW requirement files, policy metadocs, and catalog
declarations. The published artifacts stay pipeline-generated; this app is a
structured editor and pre-flight linter for the declaration layer only.

Tracking issue: #56 (requirements review decision log: 2026-11-28).

## How to run

Open `index.html` in any modern browser, or use the GitHub Pages deployment,
or run the desktop release (below). There is no install, no build, no
sign-in, no server, and **zero network requests after load**: everything the
app needs ships with it.

## Folder workflows (R2 + R6): three tiers, one codebase

| | Tier N (desktop) | Tier A (Chromium: Chrome, Edge, Opera) | Tier B (Firefox, Safari) |
|---|---|---|---|
| Load a repository | **Open repository folder** (native dialog) | **Open repository folder** (File System Access API) | **Load repository folder** (`<input webkitdirectory>`) |
| Editing | All seven panes, identical functionality | All seven panes, identical functionality | All seven panes, identical functionality |
| Write back | In place, via the audited bridge | In place, via the File System Access API | **Download changed files**: exactly the changed files, one download each |
| Where | Windows, Linux, macOS (Electron release) | Any Chromium-family browser | Any modern browser |

Tier detection is automatic: the app uses the desktop bridge when present.
All tiers share the same localStorage session store (auto-reload on return)
and the global **Save session / Load session** JSON round-trip.

The changed-files tracker is always visible in the header; write-back is
never silent, and the app never writes a *published* artifact — only source
declarations (issue #56, acceptance criterion 8).

## Desktop release (Tier N, R6 — sub-issue #66)

The Electron wrapper lives in [`desktop/`](../desktop/README.md) and packages
this same bundle for **Windows, Linux, and macOS** with native in-place file
access:

    cd desktop
    npm install
    npm start          # run with the native tier
    npm run dist       # build installers (NSIS, AppImage, deb, dmg/zip)

CI builds all three platforms and attaches the installers to a GitHub Release
on `studio-v*` tags. Builds are unsigned initially; Gatekeeper/SmartScreen
caveats and the signing follow-up are documented in the desktop README.
Security posture: `contextIsolation: true`, `nodeIntegration: false`,
`sandbox: true`, a five-operation preload bridge, a path-traversal guard, and
a CSP that forbids remote origins — the desktop renderer makes zero network
requests, same as the browser.

## Panes and implementation status

| Pane | Requirement | Status | Sub-issue |
|---|---|---|---|
| ADR workbench | R3.1 | Implemented (create + front-matter edit, body preserved verbatim) | #59 |
| MoSCoW editor | R3.2 | Implemented (row CRUD + priority audit) | #60 |
| Policy metadoc editor | R3.3 | Implemented (clipboard + in-place on Tier N/A) | #61 |
| Catalog viewer | R3.4 | Implemented (read-only chains + dangling refs) | #62 |
| Traceability preview | R3.6 | Textual preview; Mermaid graph pending | #62 |
| Validation panel | R3.5, R4 | Harness + pre-flight badge; awaits the pipeline `policy.wasm` (opa-wasm route) | #63 |
| Citation helper | R3.7 | Implemented (gate.rego matching semantics) | #63 |
| Desktop release | R6 | Implemented (wrapper + packaging + release CI); E2E-in-Electron pending | #66 |

## Validation authority

The app deliberately shows **no hand-mirrored findings**. Per the amended R4
(issue #56), validation parity comes from running the pipeline-compiled
`policy.wasm` (`opa build -t wasm`, pinned OPA 0.69.0, entrypoints
`data.architecture.validate.report` and `data.architecture.gate.report`) in
the browser via the vendored `@open-policy-agent/opa-wasm` SDK (bundled to a
single ESM file by esbuild, because the SDK's `src/` is CommonJS). Until
sub-issue #63 lands that bundle and runner, the badge reads: *pre-flight
only — the merge gate re-checks on the pipeline.*

## Development

- Plain HTML/CSS/vanilla JS, no build step (FOCUS-Toolkit core pattern,
  MIT-relicensed for this repository per the authorization in issue #56).
- Playwright E2E suite (Chromium + Firefox lanes) lands with #64, along with
  the fixture repository under `e2e/fixtures/`.
- Reused FOCUS-Toolkit code is authorized and relicensed; the corpus
  `flows/*.ts` in that repository are Presenter capture scripts and are out
  of scope.

## License

MIT, same as this repository. The reused FOCUS-Toolkit code is relicensed
under this repository's MIT license by authorization of the owner of both
Agile Enterprise Media ApS and DevelApp.ai ApS (recorded in issue #56).
