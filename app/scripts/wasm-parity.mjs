// Parity gate for the Authoring Studio WASM lane (sub-issue #63).
//
// Evaluates the compiled policy.wasm (entrypoint 0: data.architecture.validate.report)
// over the generated catalog and compares it to the JSON produced by
// "opa eval --format json". The app trusts the WASM bundle only if it is
// indistinguishable from the pipeline validator.
//
// Usage: node app/scripts/wasm-parity.mjs <catalog.json> <opa-eval-report.json>
import { readFileSync } from 'node:fs';

const { loadPolicy } = await import('../vendor/opa-wasm/opa-wasm.mjs');

const catalog = JSON.parse(readFileSync(process.argv[2], 'utf8'));
const expected = JSON.parse(readFileSync(process.argv[3], 'utf8'));

const wasmBytes = readFileSync(new URL('../policies/policy.wasm', import.meta.url));
const policy = await loadPolicy(new Uint8Array(wasmBytes));
policy.setData({});
const rs = policy.evaluate(catalog, 0); // entrypoint 0: data.architecture.validate.report
const got = rs && rs[0] && rs[0].result;
const want = expected.result[0].expressions[0].value;

// Key order is not part of the report's semantics (the pane reads fields
// by name), so both sides are canonicalized before comparing.
const canon = (v) => JSON.stringify(v, (_k, val) => {
  if (val && typeof val === 'object' && !Array.isArray(val)) {
    return Object.keys(val).sort().reduce((acc, key) => {
      acc[key] = val[key];
      return acc;
    }, {});
  }
  return val;
});

if (canon(got) !== canon(want)) {
  console.error('parity: FAILED');
  console.error('opa eval : ' + JSON.stringify(want));
  console.error('wasm     : ' + JSON.stringify(got));
  process.exit(1);
}
console.log('parity: OK - wasm and opa eval agree (' + (want.finding_count ?? '?') + ' findings, valid=' + want.valid + ')');
