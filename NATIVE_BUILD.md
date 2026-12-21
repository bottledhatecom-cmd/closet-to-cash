# Native builds

Hanger Hustle (Closet to Cash) is one local-first web app. Item data stays in IndexedDB on the device. These packages wrap that same app.

## Web

```bash
npm ci
npm test
npm run build:web
```

`dist/` is the production site (HTML, icons, service worker, and the small `lib/` scripts). Zip that folder to publish. GitHub Pages still serves the repository root.

## Desktop (Tauri 2)

Identifier `com.hangerhustle.app`. The window is allowed only `core:default` (no filesystem, shell, or HTTP plugin). The web view may call the same HTTPS endpoints the site already uses: Google sign-in, the optional AI draft server, and the Tester Lab desk.

Linux packages depend on `libwebkit2gtk-4.1-0` and `libgtk-3-0`. Tauri repeats those names; `scripts/make-release.sh` writes each package once. The app category is Productivity, which the `.desktop` file records as `Office`.

```bash
npm run build:web
npm run tauri -- build --bundles deb,appimage   # Linux
npm run tauri -- build --bundles msi,nsis       # Windows
npm run tauri -- build --bundles dmg,app        # macOS
```

Outputs land in `src-tauri/target/release/bundle/`. After a Linux deb build, dedupe Depends if a packager repeated a package:

```bash
python3 scripts/dedupe-deb-depends.py path/to/control
```

`scripts/make-release.sh` rebuilds the deb from an unpacked control file so the shipped `.deb` has unique Depends, then writes the release folder.

Signing uses environment variables only. Leave them unset for an unsigned local build.

- `TAURI_SIGNING_PRIVATE_KEY`
- `TAURI_SIGNING_PRIVATE_KEY_PASSWORD`
- `APPLE_CERTIFICATE`
- `APPLE_CERTIFICATE_PASSWORD`
- `APPLE_SIGNING_IDENTITY`
- `APPLE_ID`
- `APPLE_PASSWORD`
- `APPLE_TEAM_ID`

## Phone shell

`capacitor.config.json` points Capacitor at `dist/` with id `com.hangerhustle.app` and HTTPS schemes. Add a platform when the Android or iOS SDK is installed:

```bash
npm run build:web
npx cap add android
npx cap add ios
npx cap copy
```

Tauri mobile uses the same `src-tauri` project (`#[cfg_attr(mobile, tauri::mobile_entry_point)]`). Desktop is the verified path in this repo; phone binaries are produced on a machine with the mobile SDKs.

## Checks

```bash
npm test
npm run test:e2e
cargo check --manifest-path src-tauri/Cargo.toml
cargo test --manifest-path src-tauri/Cargo.toml
```

Playwright covers 1280×800, 768×1024, 390×844, and 375×667, including Extra Large text. Automated runs never POST to `members.mudmodecrew.com`.
