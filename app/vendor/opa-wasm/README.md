# app/vendor/opa-wasm/

Vendored copy of the `@open-policy-agent/opa-wasm` runtime SDK (Apache-2.0,
see `LICENSE`), pinned to the version declared in
`.github/workflows/app-ci.yml`.

**Generated-then-committed:** `app-ci.yml` installs the pinned package and
bundles it with a pinned esbuild into a single ESM file, `opa-wasm.mjs`,
which is what the app imports. The SDK's `src/` is CommonJS and pulls the
runtime deps `yaml` and `sprintf-js`, so a plain copy of `src/` cannot load
from a browser `<script type="module">`; the committed bundle inlines
everything, and esbuild output is deterministic for a pinned version.

Vendoring (instead of a CDN) keeps the app's no-network posture: the studio
loads its Rego runtime from its own origin, never from the network.

Do not edit these files by hand; the staleness gate in `app-ci.yml` treats
any local change as an error. Bump the pinned versions in the workflow and
let CI re-vendor.
