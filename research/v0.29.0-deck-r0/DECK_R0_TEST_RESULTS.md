# Steeped in Trouble v0.29.0 — DECK-R0 Test, Audit & Feasibility Results

> **Environment & Hardware Boundary Disclosure:** All automated checks below executed on a local **Windows 11 x86-64** host (`Node v24.22.1`, `npm 11.19.1`, Playwright `1.64.1` Chromium `156` & Firefox `157`, Electron `v45.6.1`). Mocked W3C Gamepad API tests and desktop Electron feasibility checks are **strictly distinct from physical Steam Deck (SteamOS) hardware verification**. Physical Steam Deck acceptance remains pending owner execution via [`HUMAN_ACCEPTANCE.md`](HUMAN_ACCEPTANCE.md).

---

## 1. Summary Qualification Ledger

| Track | Environment | Command / Scope | Result |
|---|---|---|---|
| **Baseline ESLint (incl. DECK-R0 research files)** | Windows 11 x64 (`Node v24.22.1`) | `npm run lint` (`eslint .`) | **PASS** (`0` errors, `0` warnings) |
| **Baseline `v0.28.0` Unit Suite** | Windows 11 x64 (`Node v24.22.1`, Vitest `5.0.5`) | `npm test` (59 files) | **PASS** (`1,272 / 1,272` passed in `19.21 s`) |
| **Baseline `v0.28.0` Production Build** | Windows 11 x64 (`Vite 8.3.5`) | `npm run build` | **PASS** (`88` modules, `6` files, `557,473 B` / `544.4 KiB` in `170 ms`) |
| **Baseline `v0.28.0` Browser Smoke Suite** | Windows 11 x64 (Playwright Chromium + Mobile Chromium) | `npm run test:browser:smoke -- --workers=2` (`50` `@smoke` executions) | **PASS (`50 / 50` in `4.1 m`)** *(note: an earlier 12-worker run executed concurrently with Electron timed out on one timing-sensitive double-tap gesture test `mobile-easy.spec.js:91`; clean 2-worker run matching `playwright.release.config.js` passed `50/50`)* |
| **DECK-R0 Research Unit Tests (Gamepad Adapter + Electron Policy)** | Windows 11 x64 (`Node v24.22.1` `node:test`) | `node --test research/v0.29.0-deck-r0/diagnostic/diagnostic.test.mjs research/v0.29.0-deck-r0/feasibility/policy-prototype.test.mjs` | **PASS** (`11 / 11` passed: `7/7` gamepad adapter + real `createGame()` Precision Streak/Milk/Sugar/Pause + `4/4` Electron policy) |
| **DECK-R0 Controller Diagnostic Browser Verification** | Windows 11 x64 (Playwright Chromium `156` + Firefox `157`, mocked W3C standard pad) | `node research/v0.29.0-deck-r0/checks/diagnostic-browser-check.mjs` | **PASS (Chromium + Firefox)**: `deck-input.html` (`file://` secure context, `8/8` actions, `8/8` simultaneous combos) & `live-game-sandbox.html` (real `createGame()` steering, R2 Steam, L2 Milk, R1 Sugar, disconnect auto-pause) |
| **DECK-R0 4-Resolution Presentation Audit** | Windows 11 x64 (Playwright Chromium `156` + Firefox `157` against built `dist/`) | `node research/v0.29.0-deck-r0/checks/presentation-audit.mjs` (`1280×800`, `1280×720`, `1920×1080`, `1440×900` × 5 screens × 2 engines = `40` screens) | **PASS (`40 / 40` screens, `0` page errors)**; identified `#teaBreak` below-fold scrolling requirement for controller nav |
| **DECK-R0 Isolated Electron Feasibility Probe** | Windows 11 x64 (Electron `v45.6.1` / Chromium `156.0.8078.129`) | `node research/v0.29.0-deck-r0/feasibility/electron-probe.mjs` | **PASS (`5 / 5` checks)**: verbatim `dist/` boot (`1,797 ms`), `title-hero.svg` decoded, sandbox intact, CSP & default-deny firewall active, Umami inactive, autoplay Web Audio `running`, live `v0.27.1` Schema 7 → 8 migration & relaunch persistence |
| **Physical Steam Deck Hardware Acceptance** | Physical Steam Deck (SteamOS) | [`HUMAN_ACCEPTANCE.md`](HUMAN_ACCEPTANCE.md) | **PENDING OWNER TESTING** |

---

## 2. Baseline `v0.28.0` Production Build Inventory (`dist/`)

Verified directly from `ee1393dc59eeb588cf40135a31523aa018ebb487` via `npm run build`:

| File (`dist/`) | Bytes | SHA-256 |
|---|---:|---|
| `favicon.svg` | `434` | `f430b4c6d6c1f91fb0a4dfbd374c73dd908f777c84a587d0cf0955b7cd988199` |
| `index.html` | `23,746` | `1d5068f9959afeefba1c9ab4d48603e01505c5b84fdf534d78565b8ad68162f3` |
| `title-hero.svg` | `10,951` | `5fc9665fe927f0b8dec8b292eda4254e1f0572e233cced194442e21eb79bda5b` |
| `assets/index-Dpvrt5Mm.js` | `460,629` | `0557c0e54f061a46c09bc4f4e18e02cbf2a02423066c1298500106441ab7682a` |
| `assets/index-DyqiBcpE.css` | `59,071` | `ad6556e221246824e597c9aedcc54b5221744950e7ac89ef731cb4d8b19a3e8f` |
| `assets/tracker-BfWdC59s.js` | `2,642` | `6ac9825e25f08f46e5830595c08d69adf348678e6c1d1d90c6ef30d28bface6` |
| **Total (6 files)** | **`557,473` (`544.4 KiB`)** | — |

---

## 3. Detailed Research Verification Highlights

### 3.1 Gamepad Adapter & Live Simulation Verification (`diagnostic.test.mjs`)
- **7 / 7 PASS**, including:
  - Standard mapping eligibility check (rejects empty mapping, short button arrays, disconnected pads).
  - Neutral re-arming gate on initial connect, after `settle()`, and across active-pad disconnect fallback.
  - Analog trigger hysteresis (`R2`: press `0.22` / release `0.12`; `L2`: press `0.40` / release `0.18`), verifying light resting brushes do not fire and band dips do not double-trigger.
  - Stick dead-zone hysteresis (`0.28` / `0.18`) + D-pad combination and safe opposite-direction cancellation.
  - Simultaneous movement + Steam (`R2`) + Milk (`L2`) + Multishot (`R1` and `X` mode toggle).
  - Active slot-0 lock, unused pad disconnect resilience, and active pad disconnect flagging.
  - End-to-end integration against unmodified `v0.28.0` `createGame()` + `tabletop()`: `A` starts Cup 1, single `R2` tap builds `streak === 1` without stray follow-up shots, simultaneous stick + `L2` + `R1` moves spoon & spends Milk + Sugar on the same frame, and `Menu` pauses/resumes cleanly.

### 3.2 Dual-Engine Diagnostic Verification (`diagnostic-browser-check.mjs`)
- **Chromium `156` & Firefox `157` BOTH PASS:**
  - `deck-input.html` opened directly via **`file://`** confirmed `isSecureContext: true`, captured all `8/8` action tiles (`moveLeft`, `moveRight`, `steam`, `milk`, `multishot`, `confirm`, `back`, `pause`), and captured all `8/8` simultaneous input combinations.
  - `live-game-sandbox.html` verified `A` confirm → `playing`, simultaneous steering (`motionTime > 0`) + `R2` manual Steam (`shotsFired >= 1`) + `L2` Milk (`milkUses === 1`) + `R1` Sugar (`sugarUses === 1`), and active-pad disconnect auto-pause (`phase === 'paused'`).

### 3.3 Presentation Audit (`presentation-audit.mjs` — 40 Screens)
- **Chromium & Firefox identical geometry across all 4 viewports (`0` page errors, `0` document horizontal/vertical overflow):**
  - `1280 × 800`: Active canvas `743 × 638` (`fitsViewport: true`), header `57 px`, HUD `85 px`, `0` clipped buttons on Title (`5`), Field Guide (`2`), Playing (`2`), and Training (`5`).
  - `1280 × 720`: Active canvas `650 × 558` (`fitsViewport: true`), `0` clipped buttons on Title, Field Guide, Playing, Training.
  - `1920 × 1080`: Active canvas `1069 × 918` (`fitsViewport: true`).
  - `1440 × 900`: Active canvas `859 × 738` (`fitsViewport: true`).
  - **Actionable finding:** In `#teaBreak` (`dialogScrollable: true`), `touchBtn`, `soundBtn`, `graphicsBtn`, and `breakControlsBtn` inside `Controls & Settings` start below the viewport fold (`y = 1138..1315`) because `Current Pot` opens expanded by default. DECK-R1 controller navigation must call `scrollIntoView({ block: 'nearest' })` on focus moves inside `#teaBreak`.

### 3.4 Isolated Electron `v45.6.1` Feasibility Probe (`electron-probe.mjs`)
- **5 / 5 PASS (`coldBootMs: 1797 ms`):**
  - Verbatim `dist/` loaded at `app://steeped-in-trouble/Steeped-in-Trouble/index.html` (`isSecureContext: true`, `hasGetGamepads: true`, `heroComplete: true`, `heroNaturalWidth: 163`, `VERSION 0.28.0`).
  - `window.require`, `window.process`, `window.Buffer` all `undefined`.
  - `hasUmamiScript: false`; external fetches to `https://cloud.umami.is/script.js` and `https://example.com/` blocked by CSP + firewall; traversal `%2e%2e/package.json` and `/package.json` returned `404`; `window.open` returned `null`.
  - `AudioContext` resumed cleanly to `'running'` with zero mouse/keyboard gesture.
  - Full exit & relaunch against isolated `userData` migrated authentic `v0.27.1` Schema 7 fixture (`tests/fixtures/pot-0.27.1.json`, `early` Arcade Cup 3) to Schema 8 and preserved `mode-records` (`Arcade best: 1280 pts · Cup 05`), `sound=on`, and `graphics=low`.

---

## 4. Exact Reproduction Commands

Run from `D:\Projects\Steeped-in-Trouble\tmp\v0.29.0-deck-r0`:

```powershell
$env:PATH = "D:\Projects\_tools\node-v24.22.1-win-x64;$env:PATH"
Set-Location D:\Projects\Steeped-in-Trouble\tmp\v0.29.0-deck-r0

# 1. Baseline lint, unit tests, production build, and browser smoke
npm.cmd run lint
npm.cmd test
npm.cmd run build
npm.cmd run test:browser:smoke -- --workers=2

# 2. DECK-R0 isolated research unit tests (Gamepad adapter + Electron policy)
node --test research/v0.29.0-deck-r0/diagnostic/diagnostic.test.mjs research/v0.29.0-deck-r0/feasibility/policy-prototype.test.mjs

# 3. DECK-R0 Chromium + Firefox diagnostic & 4-resolution presentation checks
node research/v0.29.0-deck-r0/checks/diagnostic-browser-check.mjs
node research/v0.29.0-deck-r0/checks/presentation-audit.mjs

# 4. DECK-R0 isolated Windows Electron v45.6.1 feasibility probe
node research/v0.29.0-deck-r0/feasibility/electron-probe.mjs

# 5. Launch local interactive diagnostic server for Steam Deck / desktop testing
node research/v0.29.0-deck-r0/diagnostic/launch-diagnostic.mjs
```

Local run logs, JSON reports, and captured `1280 × 800` screenshots are retained under gitignored `tmp/deck-r0-evidence/` inside the worktree.
