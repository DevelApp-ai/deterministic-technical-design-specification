# app/policies/

This directory holds the compiled validator bundle used by the Authoring
Studio validation pane.

- `policy.wasm` is **generated-then-committed**: it is compiled by
  `.github/workflows/app-ci.yml` with the pinned OPA version (`opa build
  -t wasm` over `example/policies/architecture/`) and committed to the
  repository by CI.
- Entrypoint ids inside the bundle follow the `-e` order of the build:
  **0** = `data.architecture.validate.report`, **1** =
  `data.architecture.gate.report`. `chain.effective` is deliberately not
  compiled in: the wasm planner cannot plan a partial-object entrypoint whose
  package also declares functions (`opa build` aborts with
  `rego_type_error: undefined ref data.architecture.chain.successor` on OPA
  0.69.0), and the studio already reads effective chains from the generated
  catalog.
- A parity gate in the same workflow evaluates the WASM over the generated
  catalog and requires it to match `opa eval` (compared field-by-field,
  key order excluded) before anything is committed, so the app's pre-flight
  view can never drift from the pipeline validator.
- Do not edit anything here by hand; change the Rego policies under
  `example/policies/architecture/` and let CI regenerate the bundle.
