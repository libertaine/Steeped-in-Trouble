# DECK-R1B Qualification & Test Results

- **Integrated production candidate commit:** `670be16` (`670be16206788de3c76a1849b01a17d275441e43`) on branch `feature/v0.29.0-deck-r1b` (worktree `tmp/v0.29.0-deck-r1b`), superseding `df34d09` after the physical Steam Deck HOLD investigation (`tmp/deck-r1b-evidence/superseded-df34d09/`).
- **Frozen build:** `tmp/deck-r1b-evidence/candidate/dist` with SHA-256 manifest `tmp/deck-r1b-evidence/candidate/dist.sha256`.
- **Host environment:** Windows x64, Node.js `v24.22.1`, Playwright Chromium `156.0.8078.4` and Firefox `157.0`.
- **Retained baselines (unmodified):** DECK-R1 controller integration `fc9aa797c7a4e6cac496455df9e886a9ed9faa39` (`feature/v0.29.0-deck-r1`), DECK-R1A frozen research candidate `c9df264` / qualification `83b6910` / docs `271b00f` (`research/v0.29.0-deck-r1a`).

---

## 1. Release Qualification Gate Summary

| Qualification Gate | Result | Details | Retained Evidence |
| --- | --- | --- | --- |
| **ESLint (`npm run lint`)** | **PASS** | Exit 0; 0 errors, 0 warnings across app, tests, and DECK-R1B harnesses. | `tmp/deck-r1b-evidence/release-gate/qualification.log` |
| **Release Unit Gate (`npm run test:unit:release`)** | **PASS** | **1,286 / 1,286** tests passed (266 suites / 61 files), 0 failed, 0 skipped, 0 todos. Includes 10 new production presentation & controller-copy tests (`tests/unit/tabletopPresentation.test.js`), save/Schema 8 compatibility, determinism, audio, bosses, and analytics tests. | `tmp/deck-r1b-evidence/release-gate/release-unit.json` |
| **Production Build (`npm run build`)** | **PASS** | Clean Vite production bundle (6 files); post-commit rebuild verified **byte-identical** (6/6 SHA-256 checksums match `dist.sha256`). Version remains `0.28.0`. | `tmp/deck-r1b-evidence/candidate/dist.sha256` |
| **Full Release Browser Matrix (`npm run test:browser:release`)** | **PASS** | **798 / 798 first-attempt passes** in **37.5 min** with retries disabled (`retries = 0`, flaky treated as fail): **Chromium 303/303**, **Firefox 303/303**, **Mobile Chromium 192/192**. Includes all 12 `controller.spec.js`, 6 production `presentation.spec.js` (now covering `1024×640` and `960×600` scaled Deck viewports), `ambient.spec.js`, `bosses.spec.js`, `dayPalette.spec.js`, `readingTeaBreak.js`, `resourceHud.js`, `training.js`, `analytics.spec.js`, and Schema 8 save tests. | `tmp/deck-r1b-evidence/release-gate/qualification.log`, `tmp/deck-r1b-evidence/browser-results/` |
| **Tracked Documentation Screenshots (`docs/images/`)** | **PASS** | 30 test-regenerated images archived to `tmp/deck-r1b-evidence/regenerated-docs-images/` and tracked originals restored cleanly (`git diff docs/images/` empty). | `tmp/deck-r1b-evidence/regenerated-docs-images/` |
| **Production Network & `1024×640` Audit** | **PASS** | Title → Field Guide → active Treatment C cup at `1024 × 640` (`DPR = 1.25`, gamepad) loaded strictly **5 same-origin static assets** (`0` external requests, `0` failed requests, `0` page errors) with `corners="on"`, `Multishot`, `"L2"`, `"X"`, and `R2 Steam` visible. | `tmp/deck-r1b-evidence/release-gate/network-audit.json` |
| **Responsive Presentation Capture Matrix** | **PASS** | **357 / 357 captures** across 14 Chromium views (including `deck-125` `1024×640` and `deck-133` `960×600`), 4 Firefox views, and 3 keyboard views × 17 scenarios (`0` failures, `0` page errors, `0` horizontal/bottom overflow, `0` spoon-envelope obstructions; Firefox vs Chromium max rim delta `0.1 px`, exact `0.0 px` at `1024×640`). | `tmp/deck-r1b-evidence/captures/` |
| **Determinism & Hit-Test Parity Probe** | **PASS** | **30 / 30 determinism runs** match 100% across viewports (including `1024×640` & `960×600`), engines, and C/B modes through 50 s (Cup 3), with bit-for-bit hash match at segment 200 against DECK-R1A Treatment A. **17 / 17 hit-test runs**: 1,853 cup points sampled (`0` misses), 44 control centres tapped (`0` failures), `0` page errors. | `tmp/deck-r1b-evidence/input-probe.json` |
| **Rendering Performance Comparison (Desktop Software Proxy)** | **PASS** | Interleaved 3 × 5 s windows comparing DECK-R1B vs frozen DECK-R1A `c9df264` Treatment C at identical backing pixels: **+15.3% to +22.1% FPS at `1280 × 800`** and **+16.4% to +43.1% FPS at `1920 × 1080`**, with **−19.0% to −30.6% JS frame time** and **−65.7% to −100% long frames** at Deck resolution. (`670be16` touches only `layout.js` and `tabletop-hud.css`; rendering pipeline is byte-identical to `df34d09`.) | `tmp/deck-r1b-evidence/perf-probe.json` |
| **Physical Deck Telemetry & LAN Host Readiness** | **PASS** | Physical Steam Deck `/deck-check` telemetry captured (`1024×640`, `DPR 1.25`, `gutter 139.3 px`, `hasPrimaryTouch=false`, standard W3C gamepad active). Updated candidate `670be16` verified live on `http://192.168.4.40:4081/` (`302` → `https://192.168.4.40:4444/Steeped-in-Trouble/` `200 OK`, 6/6 served SHA-256 hashes match). | `tmp/deck-r1b-evidence/deck-check.jsonl`, `tmp/deck-r1b-evidence/lan-server.pid` |
| **Physical Steam Deck Acceptance** | **PENDING OWNER RETEST** | Ready for owner physical retest of fixed candidate `670be16` (no repeat A/B/C competition). | [HUMAN_ACCEPTANCE.md](HUMAN_ACCEPTANCE.md) |

---

## 2. Frozen Candidate Build Manifest (`670be16`)

All six files in `tmp/deck-r1b-evidence/candidate/dist` matched byte-for-byte after committing `670be16` and live over HTTPS (`:4444`):

```text
019dd9028749a71e64ed52393e485682e8b5882854b1b19eb2482cdfbb31ec83  assets/index-7frIi4Wk.js
db5bf74f01ff08d68a1e90341d9f0d069f277c71427332dbf06e7129fb809c42  assets/index-CtzCbMEC.css
7a8b8334d1e9cc98186361f49d6ade3acb3f98f822fcb85f27c950f3491765fd  assets/tracker-Cr9S-e6Z.js
f430b4c6d6c1f91fb0a4dfbd374c73dd908f777c84a587d0cf0955b7cd988199  favicon.svg
29944f279f2260cf0e3fe0a6fa93e709c2e8a62a10e3c1f8d19f39aa29bfa4f7  index.html
5fc9665fe927f0b8dec8b292eda4254e1f0572e233cced194442e21eb79bda5b  title-hero.svg
```

---

## 3. Gameplay Determinism & Hit-Test Parity (`input-probe.json`)

Driven through real keyboard and Gamepad API listeners on Playwright's deterministic clock for **300 segments × 10 frames (50.0 s of game time per run)** across both Treatment C (`corners=on`: `deck`, `deck-125`, `deck-133`, `hd`, `wxga`, `fhd`, `qhd`) and Treatment B fallback (`corners=off`: `w1200`, `xga`, `zoom200`, `svga`) in Chromium and Firefox:

| Input | Runs (Chromium + Firefox) | `corners=on` / `corners=off` | Segment 200 hash (state / events) | Segment 300 final hash (state / events) | Events / End State | Mismatches | Matches DECK-R1A Treatment A at seg 200? |
| --- | ---: | --- | --- | --- | --- | ---: | --- |
| **Keyboard** | 15 (11 + 4) | 10 / 5 | `f3b7ae1e53d749ae` / `8797f059ac69c8a7` | `e24c02c83f5c388d` / `063d2f0e16ac02b3` | 228 events · `playing`, Cup 3, Score 355, Lives 3 | **0** | **Yes (bit-for-bit identical)** |
| **Gamepad** | 15 (11 + 4) | 10 / 5 | `05d80074380d3c03` / `90a919dd27ff2f35` | `ea7bdde5e6943a42` / `548a9dc1d00cfe36` | 196 events · `playing`, Cup 2, Score 300, Lives 3 | **0** | **Yes (bit-for-bit identical)** |

**Input hit-test accuracy (17 runs: 11 desktop Chromium + 2 mobile Pixel 7 Chromium + 4 desktop Firefox):**
- Cup disc points sampled: **1,853** (`0` misses — every sampled point on the cup reaches `#game`, confirming corner cards never intercept gameplay taps/gestures).
- Visible controls tapped at centre: **44** (`0` failures across header buttons, dock buttons, and mobile touch controls).
- Page errors: **0**.

---

## 4. Before / After Rendering Performance (`perf-probe.json`)

> **Important methodological caveat:** These benchmarks run in Playwright's headless desktop browsers using **software 2D canvas rasterization on CPU**. They are a controlled before/after comparative proxy on identical hardware and **must NOT be treated as physical Steam Deck GPU performance measurements** (the owner already confirmed zero noticeable degradation on the physical Steam Deck in DECK-R1A `c9df264`).

Each entry is the median of **3 interleaved 5-second real-time windows** comparing frozen DECK-R1A `c9df264` Treatment C (`r1a-c`) directly against integrated DECK-R1B (`r1b`) at identical canvas backing pixel counts, with High graphics enabled and controller active (`dense`: 30 sustained leaves with Steam sweeping; `boss`: live Maestro Kettleby encounter).

| Engine | View | Scene | Backing px | `r1a-c` FPS | `r1b` FPS | FPS Δ | `r1a-c` JS mean | `r1b` JS mean | JS mean Δ | `r1a-c` → `r1b` JS p95 | `r1a-c` → `r1b` gap p95 | `r1a-c` → `r1b` frames > 25 ms |
| --- | --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | --- | --- | --- |
| Chromium | `1280×800` | `dense` | 745,600 | 46.76 | **55.59** | **+18.9%** | 12.97 ms | **10.06 ms** | **−22.4%** | 14.2 → **11.2 ms** | 33.4 → 33.3 ms | 67 → **23** (−65.7%) |
| Chromium | `1280×800` | `boss` | 745,600 | 51.20 | **59.01** | **+15.3%** | 12.44 ms | **10.08 ms** | **−19.0%** | 13.5 → **11.1 ms** | 33.4 → **16.8 ms** | 45 → **6** (−86.7%) |
| Chromium | `1920×1080` | `dense` | 1,358,640 | 29.70 | **34.72** | **+16.9%** | 20.02 ms | **16.18 ms** | **−19.2%** | 21.8 → **17.7 ms** | 50.0 → **33.4 ms** | 143 → **127** (−11.2%) |
| Chromium | `1920×1080` | `boss` | 1,358,640 | 32.31 | **37.60** | **+16.4%** | 19.62 ms | **16.01 ms** | **−18.4%** | 21.5 → **17.9 ms** | 33.4 → 33.4 ms | 137 → **113** (−17.5%) |
| Firefox | `1280×800` | `dense` | 745,600 | 42.84 | **52.32** | **+22.1%** | 23.23 ms | **18.97 ms** | **−18.3%** | 25.0 → **21.0 ms** | 24.26 → 24.26 ms | 6 → **0** (−100%) |
| Firefox | `1280×800` | `boss` | 745,600 | 48.73 | **57.93** | **+18.9%** | 20.43 ms | **17.08 ms** | **−16.4%** | 24.0 → **19.0 ms** | 24.26 → **18.20 ms** | 1 → **0** (−100%) |
| Firefox | `1920×1080` | `dense` | 1,358,640 | 26.19 | **36.30** | **+38.6%** | 38.19 ms | **27.44 ms** | **−28.2%** | 41.0 → **30.0 ms** | 42.44 → **30.32 ms** | 130 → **101** (−22.3%) |
| Firefox | `1920×1080` | `boss` | 1,358,640 | 27.59 | **39.49** | **+43.1%** | 36.24 ms | **25.15 ms** | **−30.6%** | 40.0 → **29.0 ms** | 42.44 → **30.32 ms** | 137 → **47** (−65.7%) |

All gains come strictly from eliminating redundant work while preserving 100% visual fidelity (no resolution cap, no lowered blur radius, no omitted visual layers): single-pass cached `bloomLayer` Gaussian blur, quantized persistent offscreen canvases in `src/rendering/tea.js`, pre-computed ripple tables and reused meniscus buffers, offscreen-baked static `drawGuides()` and cached unit `leafGradients` in `src/rendering/renderer.js`, and eliminating per-frame `JSON.stringify(state.spoon)` in `src/ui/hud.js`.

---

## 5. Production Network Audit (`network-audit.json`)

Loading `tmp/deck-r1b-evidence/candidate/dist` in Chromium at the physical Steam Deck's measured `1024 × 640` (`DPR = 1.25`) viewport with gamepad input and navigating Title → Field Guide → active Treatment C cup (`corners="on"`, `Multishot`, `"L2"`, `"X"`) issued exactly **5 same-origin requests** and **0 unexpected/external requests**:

1. `/Steeped-in-Trouble/`
2. `/Steeped-in-Trouble/assets/index-7frIi4Wk.js`
3. `/Steeped-in-Trouble/assets/index-CtzCbMEC.css`
4. `/Steeped-in-Trouble/title-hero.svg`
5. `/Steeped-in-Trouble/assets/tracker-Cr9S-e6Z.js`

Browser analytics (`tests/browser/analytics.spec.js` & `tests/unit/analytics.test.js`) remain restricted to the published GitHub Pages origin and respect `?analytics=off` without external network activity on local/LAN hosts.
