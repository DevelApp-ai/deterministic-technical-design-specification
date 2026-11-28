# Authoring Studio

The **TDS Authoring Studio** is the browser-based companion for the
*human-written* declaration layer of this repository: ADR front-matter,
MoSCoW requirement tables, policy metadocs, and the catalog declarations
that the pipeline consumes.

!!! note "Pre-flight only"

    The studio never validates authoritatively and never publishes
    anything. It runs the pipeline-compiled validator policies
    (WebAssembly) as a pre-flight check over your loaded files; the merge
    gate always re-checks on CI.

## Open it

[:fontawesome-solid-arrow-up-right-from-square: Open the Authoring Studio](../app/){ .md-button .md-button--primary }

The studio is served beside this documentation site at `/app/` — no
install, no build, no sign-in, no network after load. It also ships as a
desktop release (Windows, Linux, macOS) in this repository's GitHub
Releases.

## What your browser gets

| Tier | Browsers | Write-back |
|---|---|---|
| A | Chromium (Chrome, Edge, Brave) | In-place, via the File System Access API |
| B | Firefox, Safari | Load the folder, then download exactly the changed files |
| N | Desktop release | Native in-place read/write on all three OSes |

Every pane works in every tier; only the write-back mechanism differs.
The tier in use is always shown in the header, and the changed-files
tracker makes every write visible before it happens.

## The panes

- **ADR Workbench** — create ADRs and edit front-matter with the body
  preserved verbatim
- **MoSCoW Editor** — table CRUD plus an id/statement/prefix audit
- **Policy Metadoc Editor** — edit `__rego__metadoc__` relations
- **Catalog Viewer** — read-only supersede chains and dangling references
- **Validation Panel** — pre-flight WASM evaluation of the compiled policies
- **Traceability Preview** — requirement → ADR → policy links
- **Citation Helper** — which ADR to cite for a changed path
  (gate.rego semantics)

See also the [ADR traceability kit](traceability/index.md) the studio
mirrors, and the [architecture catalog](generated/architecture-catalog.json)
it renders.
