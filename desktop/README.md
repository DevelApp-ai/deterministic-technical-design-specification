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

## Building installers

    npm run dist:win      # NSIS installer
    npm run dist:linux    # AppImage + deb
    npm run dist:mac      # dmg + zip, x64 and arm64

`npm run dist` stages `../app` into `desktop/app` first (via
`copy-app.js`), so the wrapper never duplicates app logic. CI builds all
three platforms (see `.github/workflows/app-release.yml`) and attaches the
installers to a GitHub Release when a `studio-v* tag` is pushed.

**Note:** commit `package-lock.json` after the first `npm install` so the
CI build is deterministic (the workflow currently runs `npm install` until a
lockfile lands).

## Unsigned-build caveats (initial release)

The installers are **not code-signed** yet:

- **macOS:** Gatekeeper blocks unsigned apps on first launch. Either
  right-click the app and choose "Open", or clear the quarantine attribute:
  `xattr -cr /Applications/TDS\ Authoring\ Studio.app`.
- **Windows:** SmartScreen may show an "unknown publisher" warning; choose
  "More info" → "Run anyway".

Signing and notarization (Apple Developer ID certificate, Windows
certificate) is a documented follow-up decision in #66; it requires secrets in
the repository and does not change the app code.
