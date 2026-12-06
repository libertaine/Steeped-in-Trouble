# Steeped in Trouble v0.29.0 — DECK-R0 Research Report
## Steam Deck Integration and Installable Offline Edition Research

> **DECK-R0 Final Verdict:** **`PASS WITH DOCUMENTED LIMITATIONS`**
>
> **Stop Checkpoint Reached:** All research, root-cause diagnostics, isolated controller tooling, presentation audits, and Windows Electron packaging feasibility checks are complete on isolated branch `research/v0.29.0-deck-r0` in worktree `D:\Projects\Steeped-in-Trouble\tmp\v0.29.0-deck-r0`. No production files were modified, nothing was merged into `main`, no version was bumped, no tags/releases/Pages deployments were created, and Mini Drifters was not modified. Physical Steam Deck hardware acceptance remains pending owner evaluation via [`HUMAN_ACCEPTANCE.md`](HUMAN_ACCEPTANCE.md).

---

## 1. Executive Summary

1. **Root cause of the missing Manual Steam button is conclusively established:**
   - **Primary cause:** Steeped in Trouble `v0.28.0` has **zero native Gamepad API support** (`navigator.getGamepads()` does not exist anywhere in `src/`).
   - **Why movement, Milk, and Multishot worked during preliminary Deck testing:** Steam Deck's default Web Browser / Desktop Steam Input layout emulates **Arrow keys (`←`, `→`, `↑`, `↓`)** on the Left Stick / D-pad. `src/input/controls.js` maps `ArrowLeft`/`ArrowRight` to spoon movement, **`ArrowUp` to Milk**, and **`ArrowDown` to Sugar (Multishot)** — while Manual Steam is bound exclusively to **`Space`**, which default Steam browser layouts do not bind to `R2` (Left Mouse Click) or `A` (`Enter`).
   - **Contributing hybrid-touch hazard:** `src/main.js` passes `isTouchDevice(window)` (which evaluates `true` on Steam Deck's capacitive touchscreen!) into `initialMode()` and `initialSettings()`, silently defaulting fresh Steam Deck sessions to `Chill Mode` + `Easy Touch` + `Auto Steam: on`, where `.easy-steam` is hidden by CSS.
   - **Secondary browser prerequisite:** Chrome Flatpak (`com.google.Chrome`) omits `/run/udev:ro`, which blocks `navigator.getGamepads()` until overridden — a limitation that affects browser native Gamepad API testing (and is bypassed completely by Firefox 158+ Flatpak or the standalone Electron edition).
2. **Recommended Steam Deck Controller Layout:**
   - **Left Stick (X)** + **D-pad Left/Right** → Spoon movement (binary `turnSpeed(state)` past `0.28`/`0.18` dead-zone hysteresis, preserving 100% `v0.28.0` balance, Silver Tornado, and deterministic parity).
   - **R2 (`buttons[7]`)** → Manual Steam firing (`>= 0.22` press, `< 0.12` release hysteresis — crisp for Precision Streaks, Saucer Carom, 124 BPM Maestro Kettleby waltz notes, Return to Sender counters, and Hot Chocolate Havoc flames while ignoring accidental brushes that would heckle Steepini).
   - **L2 (`buttons[6]`)** → Milk one-shot (`>= 0.40` press edge, `< 0.18` release — protects against resting-finger waste).
   - **X (`buttons[2]`) or R1 (`buttons[5]`)** → Multishot / Sugar one-shot (**X recommended default** for zero-grip-shift simultaneous firing with R2 and lower accidental activation risk; **R1** retained as an owner-tested alternative in the DECK-R0 diagnostic).
   - **A (`buttons[0]`)** → Confirm / Select; **B (`buttons[1]`)** → Back / Cancel; **Menu (`buttons[9]`)** → Pause / Tea Break / Resume; **View (`buttons[8]`)** → Quick Mute / Unmute Audio.
   - **Full controller-only UI plan:** Closes navigation gaps across all 13 screens/modals (including `scrollIntoView()` inside `#teaBreak` where `Controls & Settings` sits below the fold at `1280×800`) and dynamically switches button prompts between Gamepad and Keyboard without disturbing desktop browser UX.
3. **Preferred Installable Offline Architecture:**
   - **Portable Linux x86-64 Electron `v45.6.1` (`.tar.gz`)** adapted directly from Mini Drifters' owner-accepted DECK-R2 / hardened DECK-R3A `desktop/` architecture (`Chromium 156.0.8078.129`, `Node 24.23.0`).
   - Serves Steeped in Trouble's **exact verbatim 6-file Vite `dist/` (`557,473 B` / `544.4 KiB`)** over hardened `app://steeped-in-trouble/Steeped-in-Trouble/index.html` (100% SHA-256 parity with GitHub Pages; zero runtime network assets; 100% procedural Web Audio; Umami naturally `null` plus CSP & firewall defense-in-depth).
   - **Verified empirically in DECK-R0** via an isolated Windows Electron `v45.6.1` probe: clean boot (`1,797 ms`), `title-hero.svg` decoded, sandbox intact, default-deny firewall & CSP active, autoplay Web Audio unlocked (`running`), and live `v0.27.1` Schema 7 → Schema 8 save migration + persistence verified across exit and relaunch!
   - Target install path: **`~/Applications/SteepedInTrouble`**; independent Linux save path: **`~/.config/steeped-in-trouble`** (preserved across upgrades and default uninstall; explicit `--purge-saves` for destructive wipe).

---

## 2. Baseline & Research Isolation Provenance

| Item | Verified Value |
|---|---|
| **Primary Repository** | `D:\Projects\Steeped-in-Trouble` (`https://github.com/libertaine/Steeped-in-Trouble`) |
| **Approved Baseline Release** | `v0.28.0 — Trouble Brewing` (`ee1393dc59eeb588cf40135a31523aa018ebb487`, tag `v0.28.0`, `origin/main`) |
| **Isolated Research Worktree** | `D:\Projects\Steeped-in-Trouble\tmp\v0.29.0-deck-r0` |
| **Research Branch** | `research/v0.29.0-deck-r0` (branched directly from `ee1393d`) |
| **Reference Repository (Read-Only)** | `D:\Projects\mini-drifters` (`v0.11.0` `b543e7a`) + DECK-R0 (`6a82cb4`), DECK-R2 (`62bafb9`, `12/12 PASS` on physical Steam Deck), DECK-R3A (`7db2bc7`) — completely untouched |
| **Production Files Modified** | **None (`0`)** — all research artifacts live strictly under `research/v0.29.0-deck-r0/` |

---

## 3. Presentation & Handheld Usability Findings (Section 10)

Automated Playwright measurements across **4 resolutions** (`1280×800`, `1280×720`, `1920×1080`, `1440×900`) × **2 engines** (Chromium `156`, Firefox `157`) = **40 screen states**, plus visual inspection of captured `1280×800` screenshots, confirmed:

| Resolution | Active Play Canvas (`920:790`) | Document Overflow | Title / Field Guide / Play / Training Fit | Observations |
|---|---|---|---|---|
| **`1280 × 800` (Steam Deck native 16:10)** | **`743 × 638` px** (`top: 150, bottom: 788`) | None (`0 px`) | **100% fits viewport**, 0 clipped buttons | Teacup, spoon, HUD strip (`85 px`), Milk jug, Sugar cubes, Leaf catches, and Title tea-tin card frame beautifully with zero makeover needed! |
| **`1280 × 720` (720p / docked HD)** | **`650 × 558` px** (`top: 150, bottom: 708`) | None (`0 px`) | **100% fits viewport**, 0 clipped buttons | Clean 16:9 fit; Title dialog scrolls cleanly if needed, all 5 buttons remain inside viewport. |
| **`1920 × 1080` (1080p desktop / TV)** | **`1069 × 918` px** (`top: 150, bottom: 1068`) | None (`0 px`) | **100% fits viewport**, 0 clipped buttons | Crisp vector canvas scaling (`devicePixelRatio` capped at 2). |
| **`1440 × 900` (16:10 desktop)** | **`859 × 738` px** (`top: 150, bottom: 888`) | None (`0 px`) | **100% fits viewport**, 0 clipped buttons | Existing desktop browser presentation preserved identically. |

### Targeted Handheld Usability Enhancements Proposed (Preserving `v0.28.0` Visual Identity)
No visual makeover is needed or recommended. Only **three small, targeted handheld improvements** are justified for DECK-R1:
1. **`#teaBreak` controller focus auto-scrolling:** At all four resolutions (including `1280×800`), opening `#teaBreak` expands `Current Pot` and places `Controls & Settings` buttons below the scroll fold (`y = 1138..1315`). Controller focus transitions in `#teaBreak` must call `scrollIntoView({ block: 'nearest' })` so every setting is smoothly revealed without a mouse wheel.
2. **Dynamic controller prompts & crisp focus visibility:** Swap keyboard `<kbd>` badges and Field Guide / Training Cup text to gamepad labels (`R2`, `L2`, `X`/`R1`, `A`, `B`, `Menu`, `L-Stick / D-pad`) while a gamepad is active, reverting immediately on keyboard input, and ensure high-contrast `:focus-visible` outlines appear on every controller-focused card/button.
3. **Owner physical check on `11 px` HUD labels:** `#hudLives` and `.resource-secondary` compute to `11 px` CSS font size (`1280×800`). Verify legibility at arm's length on the 7-inch Steam Deck screen before considering any slight font-size bump (`11px → 12px`).

---

## 4. Retained DECK-R0 Deliverables Index

All deliverables live under `research/v0.29.0-deck-r0/`:

| Deliverable | Path | Purpose |
|---|---|---|
| **Master Report** | [`DECK_R0_REPORT.md`](DECK_R0_REPORT.md) | Executive findings, layout decision, architecture, roadmap, verdict |
| **Controller Audit** | [`CONTROLLER_AUDIT.md`](CONTROLLER_AUDIT.md) | Input audit, 5-cause diagnosis, mechanics analysis, all-screens nav plan |
| **Steam Deck Browser Guide** | [`STEAM_DECK_CONFIGURATION.md`](STEAM_DECK_CONFIGURATION.md) | Steam Input layout, `/run/udev:ro` scope, mapping table, troubleshooting |
| **Offline Architecture** | [`OFFLINE_ARCHITECTURE.md`](OFFLINE_ARCHITECTURE.md) | Asset/network audit, Electron `v45.6.1` architecture, Vite `dist/` strategy, probe results |
| **Save Persistence Review** | [`SAVE_PERSISTENCE_REVIEW.md`](SAVE_PERSISTENCE_REVIEW.md) | 7-key inventory, Schema 8 & migration safety, `~/.config/steeped-in-trouble`, export/import |
| **Mini Drifters Reuse Matrix** | [`MINI_DRIFTERS_REUSE_MATRIX.md`](MINI_DRIFTERS_REUSE_MATRIX.md) | Component-by-component Reuse / Adapt / Unsuitable matrix |
| **Test & Audit Results** | [`DECK_R0_TEST_RESULTS.md`](DECK_R0_TEST_RESULTS.md) | Baseline v0.28.0 + diagnostic + presentation + Electron feasibility evidence |
| **Human Acceptance Form** | [`HUMAN_ACCEPTANCE.md`](HUMAN_ACCEPTANCE.md) | Steam Deck launch steps + unpopulated 12-item owner acceptance checklist |
| **Zero-Server Diagnostic** | [`diagnostic/deck-input.html`](diagnostic/deck-input.html) | Single-file `file://` Steam Deck controller tester + 16-lane teacup feel sandbox |
| **Live Engine Sandbox** | [`diagnostic/live-game-sandbox.html`](diagnostic/live-game-sandbox.html) + [`live-game-sandbox.mjs`](diagnostic/live-game-sandbox.mjs) | Isolated playable diagnostic running unmodified `v0.28.0` `src/` + `gamepad-adapter.mjs` |
| **Diagnostic Launcher** | [`diagnostic/launch-diagnostic.mjs`](diagnostic/launch-diagnostic.mjs) | One-command Vite dev launcher with Secure Context guidance |
| **Feasibility Prototype** | [`feasibility/policy-prototype.cjs`](feasibility/policy-prototype.cjs), [`main-prototype.cjs`](feasibility/main-prototype.cjs), [`electron-probe.mjs`](feasibility/electron-probe.mjs) | Isolated hardened Electron `v45.6.1` wrapper & automated probe |
| **Automated Checks** | [`diagnostic/diagnostic.test.mjs`](diagnostic/diagnostic.test.mjs), [`feasibility/policy-prototype.test.mjs`](feasibility/policy-prototype.test.mjs), [`checks/diagnostic-browser-check.mjs`](checks/diagnostic-browser-check.mjs), [`checks/presentation-audit.mjs`](checks/presentation-audit.mjs) | Unit, dual-engine Playwright, and Electron verification runners |

---

## 5. Recommended Subsequent Phases (Refined Roadmap — Section 14)

Because Mini Drifters DECK-R2 and DECK-R3A already validated Electron `v45.6.1` on physical Steam Deck hardware (`12/12 PASS`) and produced hardened, directly reusable `desktop/` packaging scripts, **DECK-R2 and DECK-R3A can be streamlined significantly** while keeping **DECK-R1** focused and crisp:

| Phase | Recommended Scope | Streamlining / Combination Opportunity | Primary Test Environment |
|---|---|---|---|
| **DECK-R1** — Controller Integration & Complete Controller-Only Navigation *(Recommended Next Phase)* | Implement native W3C Gamepad API module (`src/input/gamepad.js`), integrate into `controls.js` / `main.js`, wire complete controller-only navigation across all 13 screens/modals (with `#teaBreak` `scrollIntoView`), add dynamic Gamepad/Keyboard prompt switching, resolve hybrid Deck `isTouchDevice` auto-Chill hazard, wire controller `audio.unlock()`, and add full unit + Playwright mocked-gamepad regression tests. | **Keep standalone as its own focused phase.** Controller integration touches gameplay input and every UI dialog, so qualifying it cleanly on browser first protects `v0.28.0` regressions before packaging. | Windows / Ubuntu CI (unit + Chromium/Firefox/mobile Playwright) + **Physical Steam Deck** (ergonomics, R1/X lock-in, Precision Streaks, Kettleby 124 BPM timing, Steepini heckling check, controller-only menu completion). |
| **DECK-R2 + DECK-R3A (Combined Candidate)** — Installable Offline Edition, Installer/Upgrade & Steam Artwork | Adapt Mini Drifters' proven `desktop/` Electron `v45.6.1` architecture (`main.cjs`, `policy.cjs`, `install.sh`, `uninstall.sh`, `install-desktop-entry.sh`, `build-linux-x64.mjs`, `verify-linux-package.sh`, `--export-saves`/`--import-saves`, `THIRD-PARTY-LICENSES.md`, `.github/workflows/standalone-linux.yml`) + generate Steeped in Trouble Steam Library artwork from `title-hero.svg` / Canvas art; build `steeped-in-trouble-v0.29.0-linux-x64.tar.gz` targeting `~/Applications/SteepedInTrouble` and `~/.config/steeped-in-trouble`. | **RECOMMEND COMBINING DECK-R2 AND DECK-R3A** into a single production-packaging phase! Mini Drifters already proved Electron `v45.6.1` feasibility on physical Steam Deck (`12/12 PASS`), and our DECK-R0 feasibility probe already validated Steeped in Trouble's verbatim Vite `dist/`, SVG, CSP, firewall, audio, and Schema 8 persistence in Electron `v45.6.1`. Building an intermediate disposable prototype only to rebuild it into `desktop/` adds unnecessary churn. | Windows (Electron `v45.6.1` E2E qualification), WSL2 Ubuntu 24.04 (tar security, spaces-in-path, install/upgrade/uninstall lifecycle), Hosted Ubuntu CI (native Linux ELF `--version`/`--verify-assets`), + **Physical Steam Deck** (first Gaming Mode launch, sandbox check, native controller without `/run/udev:ro`, Airplane Mode, PipeWire audio wake after sleep/resume, artwork assignment). |
| **DECK-R3B** — Independent Qualification | Independent audit of DECK-R1 + combined DECK-R2/R3A candidate: full release unit suite, full 749+ cross-browser matrix (Chromium, Firefox, mobile-chromium) with zero retries/flakes, Electron E2E suite, Linux package verification, and owner physical Steam Deck final acceptance. | Keep independent qualification gate intact (matching Steeped's BOSS-R3 rigor). | Hosted Ubuntu & Windows CI + Windows Electron + **Physical Steam Deck** final owner acceptance. |
| **DECK-R4** — Release Preparation & Publication | Version bump to `v0.29.0`, `CHANGELOG.md`, `README.md`, `docs/STEAM_DECK.md`, `docs/PACKAGING.md`, PR merge to `main`, GitHub Pages deployment verification, and manual draft-to-publish GitHub Release containing `steeped-in-trouble-v0.29.0-linux-x64.tar.gz` + `.sha256` + `.manifest.json`. | Keep dedicated publication gate so nothing deploys before owner sign-off. | Hosted CI + GitHub Pages live byte parity check + GitHub Release checksum verification. |

### Physical Steam Deck vs. Automated / Hosted Verification Split

| Must Be Tested on Physical Steam Deck (Cannot Be Emulated) | Can Be Completed on Windows / Ubuntu / WSL2 / Hosted Linux CI |
|---|---|
| Real Steam Input `Gamepad with Joystick Trackpad` device ID, mapping, trigger travel curve, and dead-zone feel | All unit tests (1,272 baseline + Gamepad adapter hysteresis/neutral-gate/disconnect tests + `policy.cjs` tests) |
| Physical ergonomics & fatigue (R2 tap vs. hold, **R1 vs. X** preference, simultaneous stick + R2 + L2 + Sugar) | Full cross-browser regression (`Chromium`, `Firefox`, `mobile-chromium`, mocked W3C Gamepad API) |
| Precision Streak, Saucer Carom, Kettleby 124 BPM rhythm, and Steepini anti-heckling feel on real triggers | 4-resolution presentation geometry & overflow audits (`1280×800`, `1280×720`, `1920×1080`, `1440×900`) |
| 7-inch display text legibility (`11 px` HUD labels) & SteamOS Gamescope frame pacing | Windows Electron `v45.6.1` E2E qualification (verbatim `dist/`, firewall, CSP, audio unlock, Schema 8 relaunch persistence, save export/import) |
| Stock SteamOS user-namespace Chromium sandbox, host shared libraries, PipeWire audio wake after sleep/resume | WSL2 & Ubuntu CI Linux `.tar.gz` build, SHA-256 checksum, tar security audit, spaces-in-path `install.sh` / upgrade / `uninstall.sh` / `--purge-saves` |
| Steam Deck Gaming Mode Non-Steam shortcut launch, Airplane Mode, Steam Exit save flush, and Steam Library artwork slots | Hosted `ubuntu-latest` native Linux ELF binary startup checks (`--version`, `--verify-assets`, `ldd`) |

---

## 6. Outstanding Limitations & Stop Conditions

- **Physical Steam Deck testing not yet performed** for `deck-input.html`, `live-game-sandbox.html`, or Steeped in Trouble's Electron wrapper — all DECK-R0 test passes are from local Windows 11 x64 (`Node v24.22.1`, Playwright Chromium `156` & Firefox `157`, Electron `v45.6.1`).
- **`v0.28.0` itself still has zero native Gamepad API code** until DECK-R1 is authorized and implemented.
- **Native Linux ELF binary execution** of a Steeped in Trouble `.tar.gz` build awaits DECK-R2/R3A on hosted `ubuntu-latest` CI and physical Steam Deck (noting local WSL2 minimal Ubuntu lacked `libnss3`/`libasound2` during Mini Drifters DECK-R3A).
- **Verdict:** **`PASS WITH DOCUMENTED LIMITATIONS`** — ready for owner review of [`HUMAN_ACCEPTANCE.md`](HUMAN_ACCEPTANCE.md) and explicit authorization to proceed to **DECK-R1**.
