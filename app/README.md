# TDS Authoring Studio

Browser-only authoring companion for the **human-written** parts of a TDS
(deterministic technical design specification) repository: ADR front-matter
and bodies, MoSCoW requirement files, policy metadocs, and catalog
declarations. The published artifacts stay pipeline-generated; this app is a
structured editor and pre-flight linter for the declaration layer only.

Tracking issue: #56 (requirements review decision log: 2026-11-28).

## How to run

Open `index.html` in any modern browser, or use the GitHub Pages deployment.
There is no install, no build, no sign-in, no server, and **zero network
requests after load**: everything the app needs ships with it.

## Browser workflows (R2)

| | Tier A (Chromium: Chrome, Edge, Opera) | Tier B (Firefox, Safari) |
|---|---|---|
| Load a repository | **Open repository folder** (File System Access API, read/write) | **Load repository folder** (`<input webkitdirectory>`, full tree) |
| Editing | All seven panes, identical functionality | All seven panes, identical functionality |
| Write back | **Write back changed files**: in-place write with explicit action + diff preview | **Download changed files**: exactly the changed files, one download each |
| Why | Chromium-family browsers allow in-place writes | Firefox and Safari ship only OPFS; no browser outside the Chromium family permits in-place writes |

Both tiers share the same localStorage session store (auto-reload on return)
and the global **Save session / Load session** JSON round-trip.

The changed-files tracker is always visible in the header; write-back is
never silent, and the app never writes a *published* artifact — only source
declarations (issue #56, acceptance criterion 8).

## Panes and implementation status

| Pane | Requirement | Status | Sub-issue |
|---|---|---|---|
| ADR workbench | R3.1 | Implemented (create + front-matter edit, body preserved verbatim) | #59 |
| MoSCoW editor | R3.2 | Implemented (row CRUD + priority audit) | #60 |
| Policy metadoc editor | R3.3 | Implemented (clipboard + Tier A in-place) | #61 |
| Catalog viewer | R3.4 | Implemented (read-only chains + dangling refs) | #62 |
| Traceability preview | R3.6 | Textual preview; Mermaid graph pending | #62 |
| Validation panel | R3.5, R4 | Harness + pre-flight badge; awaits the pipeline `policy.wasm` (opa-wasm route) | #63 |
| Citation helper | R3.7 | Implemented (gate.rego matching semantics) | #63 |

## Validation authority

The app deliberately shows **no hand-mirrored findings**. Per the amended R4
(issue #56), validation parity comes from running the pipeline-compiled
`policy.wasm` (`opa build -t wasm`, pinned OPA 0.69.0, entrypoints
`data.architecture.validate.report`, `data.architecture.chain.effective`,
`data.architecture.gate.report`) in the browser via the vendored
`@open-policy-agent/opa-wasm` SDK. Until sub-issue #63 lands that bundle and
runner, the badge reads: *pre-flight only — the merge gate re-checks on the
pipeline.*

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
