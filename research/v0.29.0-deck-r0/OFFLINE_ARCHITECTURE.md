# Steeped in Trouble v0.29.0 — Installable Offline Architecture & Dependency Audit (DECK-R0)

**Baseline audited:** Steeped in Trouble `v0.28.0` (`ee1393dc59eeb588cf40135a31523aa018ebb487`).
**Reference architecture:** Mini Drifters `v0.12.0` DECK-R2 / DECK-R3A hardened portable Linux x86-64 Electron distribution (`Electron v45.6.1`, `Chromium 156.0.8078.129`, `Node 24.23.0`).

---

## 1. Runtime Network & Asset Dependency Audit (`v0.28.0`)

A full static and build-output audit of `index.html`, `src/`, `styles/`, `public/`, `vite.config.js`, and the compiled `dist/` bundle confirms Steeped in Trouble is **remarkably self-contained**:

| Asset / Service Category | Status in `v0.28.0` | Details & Offline Impact |
|---|---|---|
| **Built production payload (`dist/`)** | **6 files, `557,473 B` (`544.4 KiB`) total** | `index.html` (`23,746 B`), `favicon.svg` (`434 B`), `title-hero.svg` (`10,951 B`), `assets/index-Dpvrt5Mm.js` (`460,629 B`), `assets/index-DyqiBcpE.css` (`59,071 B`), `assets/tracker-BfWdC59s.js` (`2,642 B`). |
| **External fonts** | **None (`0`)** | System stacks only (`ui-sans-serif, system-ui`, `Georgia, 'Palatino Linotype', serif`, `ui-monospace`). Zero `@font-face` or remote font requests. |
| **Audio assets** | **None (`0` external/binary audio files)** | **100% procedural Web Audio synthesis** (`src/audio/audio.js`, `music.js`, `bosses.js`, `precision.js`). Zero `.wav`/`.mp3`/`.ogg` files; no FFmpeg codec dependency! |
| **Images** | **2 local SVGs only** | `public/favicon.svg` and `public/title-hero.svg` bundled directly into `dist/`. All arena, spoon, leaf, cup, and boss art is drawn procedurally on HTML5 Canvas / inline SVG. |
| **Runtime JS libraries** | **None (`0` runtime npm deps)** | `package.json` has zero `dependencies` (only build/lint/test `devDependencies`: Vite, Vitest, ESLint, Playwright). |
| **Service workers / Cache API** | **None (`0`)** | Zero service worker registrations or Cache Storage calls. |
| **External links / remote config** | **None (`0`)** | Zero outbound `<a>` links or remote JSON/config fetches in `index.html` or `src/`. |
| **Umami analytics** | **1 optional external service (`https://cloud.umami.is/script.js` → `gateway.umami.is`)** | Dynamically imported from local chunk `assets/tracker-*.js` in `src/main.js:73–84`. `analyticsAllowed()` (`src/analytics/tracker.js:20–29`) activates **strictly** when `production === true`, `hostname === 'libertaine.github.io'`, `pathname` is `/Steeped-in-Trouble/` or `/Steeped-in-Trouble/index.html`, `?analytics=off` is absent, no `SCENARIO_PARAMS` are present, `navigator.webdriver` is falsy, and Do Not Track is not enabled. |

### Offline Analytics Policy Recommendation
- **Browser edition (GitHub Pages):** Preserve existing approved Umami behavior unmodified (`https://libertaine.github.io/Steeped-in-Trouble/`).
- **Standalone offline edition:** Keep Umami **completely disabled** with zero offline telemetry queues and zero delayed uploads:
  1. **Natural origin gate (Layer 1):** Under `app://steeped-in-trouble/Steeped-in-Trouble/index.html`, `window.location.hostname` is `'steeped-in-trouble'` (`!== 'libertaine.github.io'`), so `startAnalytics()` returns `null` immediately, discards the transient 64-item boot queue, and never creates a `<script>` tag.
  2. **Content Security Policy (Layer 2):** `default-src 'none'; script-src 'self'; connect-src 'self'` blocks any external script or fetch before it leaves the renderer.
  3. **Main-process firewall (Layer 3):** `session.defaultSession.webRequest.onBeforeRequest` cancels every request outside `app://steeped-in-trouble`.
  4. **Verified empirically:** Our DECK-R0 Electron `v45.6.1` probe confirmed `hasUmamiScript: false`, `umamiBlocked: true`, `externalBlocked: true`, clean startup, clean procedural Web Audio unlock (`AudioContext.state === 'running'`), and intact Schema 8 save persistence under total network denial.
  - *Minor UX polish note for DECK-R2:* In `#teaBreak` (`index.html:316`), `#analyticsNotice` currently states `"This game uses cookie-free Umami analytics..."`. In DECK-R2, either hide/swap that disclosure paragraph when running on `app://steeped-in-trouble` (or clarify `"Browser edition only; disabled in the offline standalone edition"`) so offline users are not misled into thinking telemetry is active!

---

## 2. Recommended Standalone Architecture: Portable Linux x86-64 Electron (`.tar.gz`)

Following Mini Drifters' proven DECK-R2 / DECK-R3A architecture — which already passed **12/12 preliminary physical Steam Deck acceptance** (including Airplane Mode, Gaming Mode launch, native built-in controller without Flatpak overrides, controller-only audio, and save persistence) — **Portable Linux x86-64 Electron (`.tar.gz`)** is the strongly preferred starting architecture for Steeped in Trouble.

### Why No Alternative Packaging Needs Re-Investigation
Mini Drifters DECK-R2A already evaluated and documented primary-source evidence for all five candidate architectures on SteamOS 3.x:
- **PWA (Rejected):** Still inherits Chrome Flatpak `/run/udev:ro` controller block, lacks `home/.local/share/applications:create` in Chrome Flatpak, requires online first install, and suffers cache eviction.
- **Tauri / Wails / Neutralinojs / WebKitGTK (Rejected):** Stock immutable SteamOS lacks `webkit2gtk` and `libmanette`; WebKitGTK Gamepad API is unreliable without custom native bindings and has zero parity with Steeped in Trouble's Chromium/Firefox test suite.
- **AppImage (Rejected in favor of `.tar.gz`):** SteamOS 3.6/3.7 favors `fuse3` and frequently lacks `libfuse2`, breaking standard AppImages unless `APPIMAGE_EXTRACT_AND_RUN=1` is used.
- **Dedicated Standalone Flatpak with `zypak` (Retained strictly as escalation path):** Only warranted if physical Steam Deck testing uncovers a host sandbox or shared-library regression (already disproven for Electron `v45.6.1` on stock SteamOS in Mini Drifters DECK-R2!).

### Key Architectural Adaptation: Serving Vite `dist/` Verbatim

Unlike Mini Drifters (81 raw ES modules at `/`), Steeped in Trouble builds via **Vite 8.3.5** with `base: '/Steeped-in-Trouble/'` (`vite.config.js:9`), emitting asset paths like `/Steeped-in-Trouble/assets/index-*.js` and `/Steeped-in-Trouble/title-hero.svg`.

**Recommended solution (proven in our DECK-R0 Electron feasibility prototype):**
- Serve the **exact verbatim 6-file `dist/` directory** over custom scheme **`app://steeped-in-trouble/Steeped-in-Trouble/index.html`**.
- `policy.cjs` maps `/Steeped-in-Trouble/<relPath>` onto `resources/app/game/<relPath>` against a SHA-256 `manifest.json` allowlist, adding `svg: 'image/svg+xml'` to `MIME_TYPES`.
- **Huge advantage:** The GitHub Pages `dist/` build and the standalone Linux `.tar.gz` payload remain **100% byte-for-byte identical by SHA-256** — zero secondary Vite config, zero asset rewriting, zero divergence between web and standalone builds!

### Target Linux Paths & Identity

| Item | Steeped in Trouble Standalone Path / Value |
|---|---|
| **Default installation directory** | `~/Applications/SteepedInTrouble` *(stable version-independent path so upgrades preserve Steam shortcut, Steam Input layout, and Steam library artwork)* |
| **Executable launcher** | `~/Applications/SteepedInTrouble/steeped-in-trouble` *(unsets `ELECTRON_RUN_AS_NODE`, passes `--class=steeped-in-trouble`, never passes `--no-sandbox`)* |
| **Electron binary** | `~/Applications/SteepedInTrouble/steeped-in-trouble-bin` |
| **Independent save & config directory** | `~/.config/steeped-in-trouble` (`$XDG_CONFIG_HOME/steeped-in-trouble` via `app.setName('steeped-in-trouble')`) |
| **Desktop entry** | `~/.local/share/applications/steeped-in-trouble.desktop` (`StartupWMClass=steeped-in-trouble`, `Categories=Game;ArcadeGame;`) |
| **Desktop icons** | `~/.local/share/icons/hicolor/{256x256,512x512}/apps/steeped-in-trouble.png` |
| **Steam Library artwork bundle** | `~/Applications/SteepedInTrouble/artwork/` (`256×256`, `600×900`, `920×430`, `3840×1240`, `1280×720` generated deterministically from `public/title-hero.svg` + Canvas cup art & tea-tin palette) |
| **Install / upgrade script** | `./install.sh` (atomic sibling staging + rollback, guards running binary, preserves saves) |
| **Uninstall script** | `./uninstall.sh` (removes app files + `.desktop` + icons; **preserves `~/.config/steeped-in-trouble`** by default; explicit `--purge-saves` required for save deletion) |

---

## 3. Hardened Electron Configuration Review

Every security control from Mini Drifters' `desktop/main.cjs` and `desktop/policy.cjs` adapts directly to Steeped in Trouble with zero weakening:

| Security / UX Control | Adaptation for Steeped in Trouble |
|---|---|
| **Chromium Renderer Sandbox** | `app.enableSandbox()` + `sandbox: true`; zero `--no-sandbox` flags anywhere. |
| **Node.js & Preload Isolation** | `contextIsolation: true`, `nodeIntegration: false`, `nodeIntegrationInWorker: false`, `nodeIntegrationInSubFrames: false`, zero preload script, zero IPC channels. |
| **Privileged Offline Protocol** | `protocol.registerSchemesAsPrivileged` for `app://` (`standard`, `secure`, `supportFetchAPI`, `corsEnabled`) so `localStorage`, ES modules, Web Audio, and secure-context `navigator.getGamepads()` work identically offline. |
| **Traversal & Symlink Defense** | Exact 6-file `manifest.json` allowlist, `GET`/`HEAD` only, `%2e`/`%2f`/`%5c`/`%00`/`..`/`\` rejection, canonical `resolveSafeFilePath` prefix check, and `lstat` non-symlink check. |
| **Default-Deny Firewall & Permissions** | `webRequest.onBeforeRequest` cancels every non-`app://steeped-in-trouble` URL; `setPermissionRequestHandler` / `setPermissionCheckHandler` return `false` (W3C Gamepad API requires no permission prompt). |
| **Navigation, Redirect & Popup Locks** | `app.on('web-contents-created')` denies `window.open`, blocks `<webview>`, and locks `will-navigate`/`will-redirect` to `app://steeped-in-trouble/Steeped-in-Trouble/index.html`. |
| **Controller-Only Audio Unlock** | `app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required')` + `webPreferences.autoplayPolicy: 'no-user-gesture-required'`. |
| **Browser Interference Suppression** | Frameless fullscreen by default (`--windowed` opt-in), `Menu.setApplicationMenu(null)`, visual zoom locked `1:1`, right-click context menu suppressed, `F5`/`Ctrl+R`/`Ctrl+W`/`Ctrl+T`/`Ctrl+±`/`Alt+Left`/`F12` blocked; `F11`/`Alt+Enter` fullscreen toggle and `Alt+F4`/`Ctrl+Q` clean quit preserved. |
| **Exit & Steam Deck Sleep Safety** | `SIGTERM`/`SIGINT`/`before-quit` flush `session.defaultSession.flushStorageData()` cleanly (handling Gaming Mode "Exit Game"); `powerMonitor` `suspend` flushes storage and dispatches `blur` to pause play & silence procedural Web Audio, and `resume` restores focus paused with neutral gate re-armed. |

---

## 4. Pinned Runtime, Licensing, Size & Linux Compatibility

- **Pinned Electron Runtime (verified in Mini Drifters DECK-R3A on Dec 6, 2026):**
  - **Electron `v45.6.1`** (MIT License, released `2026-12-03`, branch `45-x-y`, estimated EOL April 2027)
  - **Bundled Chromium `156.0.8078.129`** (BSD-3-Clause & component licenses; matches Playwright Chromium 156 family)
  - **Bundled Node.js `24.23.0`** (MIT License)
  - Official upstream `linux-x64` zip SHA-256: `c0970f342bf3d1483195437015f1bb0d319478f6c3d210d538ed21e4222f6a3c`
- **Licensing & Redistribution (Simpler than Mini Drifters!):**
  - Steeped in Trouble code, SVG artwork, and procedural audio are **100% MIT Licensed** (`LICENSE`), with **zero third-party audio recordings** and zero restricted-license assets.
  - Redistributing the Electron runtime requires shipping Electron's `LICENSE` and `LICENSES.chromium.html` unmodified at the archive root alongside Steeped in Trouble's `LICENSE` and a `THIRD-PARTY-LICENSES.md` notice.
- **Estimated Package Size:**
  - Because Steeped in Trouble's compiled `dist/` is only **`544.4 KiB`** (vs. Mini Drifters' `4.00 MiB` audio/code), the Linux x86-64 `.tar.gz` will be approximately **`~118–120 MiB` compressed / `~275 MiB` unpacked** (dominated by Electron/Chromium).
- **Linux Runtime Compatibility:**
  - Same shared-library footprint as Mini Drifters (`libudev.so.1`, `libgtk-3`, `libnss3`, `libasound`, `libcups`, `libdrm`, `libgbm`, `libxkbcommon`, `libX11`, `libwayland-client`) — already proven compatible on stock SteamOS 3.x without root or `pacman` changes in Mini Drifters DECK-R2, while still requiring dedicated physical Steam Deck verification for Steeped in Trouble's own build in DECK-R2/R3B.
- **Ongoing Maintenance Obligation:**
  - Bundling Electron commits the project to tracking Electron major-branch EOL (`45-x-y` → April 2027) and triaging relevant Chromium/Electron security advisories, exactly as documented in Mini Drifters' `docs/PACKAGING.md`.

---

## 5. Isolated DECK-R0 Electron Feasibility Probe Results

To eliminate technical uncertainty around Vite's `base: '/Steeped-in-Trouble/'`, SVG rendering, procedural Web Audio, Umami isolation, and Schema 8 saves under Electron, we executed an isolated Windows Electron `v45.6.1` probe (`research/v0.29.0-deck-r0/feasibility/electron-probe.mjs`) against Steeped in Trouble's **exact verbatim `dist/`**:

| Feasibility Check | Result (Windows Electron `v45.6.1`) | Evidence |
|---|---|---|
| Verbatim 6-file `dist/` boot (`app://steeped-in-trouble/Steeped-in-Trouble/index.html`) | **PASS** | Cold boot `1,797 ms`; `title-hero.svg` loaded & decoded (`naturalWidth: 163`); `VERSION 0.28.0`; `isSecureContext: true`; `navigator.getGamepads` exposed. |
| Renderer sandbox & Node isolation | **PASS** | `window.require`, `window.process`, `window.Buffer` all `undefined`. |
| Umami inactive & default-deny firewall | **PASS** | `hasUmamiScript: false`; fetches to `https://cloud.umami.is/script.js` and `https://example.com/` blocked; traversal `%2e%2e/package.json` & outside-base `/package.json` returned `404`; `window.open` returned `null`. |
| Procedural Web Audio unlock (`autoplay-policy`) | **PASS** | `AudioContext` resumed cleanly to `'running'` without mouse/keyboard gesture under total network denial. |
| Schema 7 → 8 migration & relaunch save persistence | **PASS** | Seeded authentic v0.27.1 Schema 7 checkpoint (`tests/fixtures/pot-0.27.1.json`, `early` Arcade Cup 3) + mode records + settings, closed Electron, relaunched same `userData`: migrated cleanly (`CONTINUE YOUR POT (ENTER)`, `Saved pot (Arcade): Day 1 · round 3 completed.`, `Arcade best: 1280 pts · Cup 05`, `sound=on`, `graphics=low`). |
| Zero uncaught runtime errors | **PASS** | `0` page errors, `0` unexpected console errors. |

*(Environment boundary: Executed on Windows 11 x64 Electron `v45.6.1` to resolve packaging feasibility; physical SteamOS execution, sandbox behavior, PipeWire audio, and Steam Deck controller discovery require physical Steam Deck testing in DECK-R2.)*
