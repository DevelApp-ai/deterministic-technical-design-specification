# app/vendor/opa-wasm/

Vendored copy of the `@open-policy-agent/opa-wasm` runtime SDK (Apache-2.0,
see `LICENSE`), pinned to the version declared in
`.github/workflows/app-ci.yml`.

**Generated-then-committed:** `app-ci.yml` installs the pinned package,
copies `src/`, `package.json`, and `LICENSE` here, and commits the result.
Vendoring (instead of a CDN) keeps the app's no-network posture: the studio
loads its Rego runtime from its own origin, never from the network.

Do not edit these files by hand; the staleness gate in `app-ci.yml` treats
any local change as an error. Bump the pinned version in the workflow and let
CI re-vendor.
