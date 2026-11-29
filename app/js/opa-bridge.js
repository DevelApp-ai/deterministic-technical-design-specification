// ES-module bridge to the vendored @open-policy-agent/opa-wasm SDK.
// The vendored files under ../vendor/opa-wasm/ are generated-then-committed
// by .github/workflows/app-ci.yml (pinned @open-policy-agent/opa-wasm).
// The bridge is a plain type=module script tag so the app keeps its
// no-build posture. If the vendored SDK is absent, window.TDSOpa stays
// undefined and the validation pane shows a notice instead.
import { loadPolicy } from '../vendor/opa-wasm/opa-wasm.mjs';

window.TDSOpa = { loadPolicy: loadPolicy };
