# TDS Authoring Studio — desktop release (Tier N)

Electron wrapper around the same static bundle in `../app`. It exists so that
**in-place file access is native on every desktop platform**: Windows, Linux,
and macOS all get read/write access to a checked-out TDS repository through a
native folder dialog, independent of any browser's File System Access API
support. Tracked in issue #56 (R6) and sub-issue #66.

## Security posture

- `contextIsolation: true`, `nodeIntegration: false`, `sandbox: true`.
- The renderer sees exactly one bridge object, `window.tdsDesktop`, with five
  operations: `pickFolder`, `readTree`, `writeFile`, `exists`, `platform`.
- The main process refuses to write outside the folder the user picked
  (path-traversal guard).
- The renderer is served from a privileged local `tds://` scheme that maps
  to the `app/` files — never the network — because Chromium blocks ES
  modules and `fetch` on `file://` origins. The CSP's `'self'` still means
  "this app, offline".
- Zero network by construction: no requests from the main process; the
  renderer's CSP forbids remote origins. No auto-update feed, no crash
  reporting, no telemetry.

## Development

    cd desktop
    npm install
    npm start          # runs the studio with the native tier

The desktop tier is detected automatically: when `window.tdsDesktop` is
present, "Open repository folder" uses the native dialog and "Write back
changed files" writes in place. The browser tiers (A: Chromium in-place,
B: Firefox/Safari load + changed-files download) behave exactly as before.

Commit `desktop/package-lock.json` after the first `npm install` so the CI
build and its caches are deterministic.

## Building installers

    npm run dist:win      # NSIS installer (signed)
    npm run dist:linux    # AppImage + deb
    npm run dist:mac      # dmg + zip, x64 and arm64 (signed + notarized)

`npm run dist` stages `../app` into `desktop/app` first (via
`copy-app.js`), so the wrapper never duplicates app logic. CI builds all
three platforms (see `.github/workflows/app-release.yml`) and attaches the
installers plus a `SHA256SUMS.txt` to a GitHub Release when a
`studio-v*` tag is pushed.

## Code signing (the org's existing Electron pattern)

Signing follows the existing intime-desktop pattern (OpsScripts /
Electron / intune-desktop / `.github/workflows/build.yml`). Configure these
secrets in this repository:

| Secret | Used for |
|---|---|
| `WINDOWS_CERTIFICATE` + `WINDOWS_CERTIFICATE_PWD` | Windows NSIS signing (`CSC_LINK` / `CSC_KEY_PASSWORD`) |
| `MACOS_CERTIFICATE` + `MACOS_CERTIFICATE_PWD` | macOS keychain import (`apple-actions/import-codesign-certs`); Developer ID Application certificate |
| `APPLE_ID` + `APPLE_ID_PASS` + `APPLE_TEAM_ID` | macOS notarization (`APPLE_ID_PASS` is mapped to `APPLE_APP_SPECIFIC_PASSWORD`) |

- **Windows:** sha256 signing with RFC 3161 timestamping (DigiCert), per the
  intime security requirements.
- **macOS:** hardened runtime, Developer ID signing, notarization via the
  Apple credentials above.
- **Linux:** AppImage/deb remain unsigned (standard for the platform); every
  release publishes `SHA256SUMS.txt` instead.

**Graceful degradation:** if the secrets are not configured, the release
workflow still builds, uploads, and attaches the installers, with a warning
annotation — the artifacts are simply unsigned (Gatekeeper on macOS and
SmartScreen on Windows will show their first-run warnings). Configure the
secrets and re-tag to get signed builds.

A Trivy vulnerability scan runs on every release and uploads SARIF to the
repository Security tab.
