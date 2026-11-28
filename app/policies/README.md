# app/policies/

This directory holds the compiled validator bundle used by the Authoring
Studio validation pane.

- `policy.wasm` is **generated-then-committed**: it is compiled by
  `.github/workflows/app-ci.yml` with the pinned OPA version (`opa build
  -t wasm` over `example/policies/architecture/`) and committed to the
  repository by CI.
- Entrypoint ids inside the bundle follow the `-e` order of the build:
  **0** = `data.architecture.validate.report`, **1** =
  `data.architecture.chain.effective`, **2** = `data.architecture.gate.report`.
- A parity gate in the same workflow evaluates the WASM over the generated
  catalog and requires it to be byte-equivalent to `opa eval` output before
  anything is committed, so the app's pre-flight view can never drift from
  the pipeline validator.
- Do not edit anything here by hand; change the Rego policies under
  `example/policies/architecture/` and let CI regenerate the bundle.
