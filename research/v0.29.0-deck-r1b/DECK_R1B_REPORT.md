# Steeped in Trouble v0.29.0 — DECK-R1B Report
## Independent Presentation Review and Production Integration

- **Verdict:** **`PASS`** (pending owner confirmation on the short physical Steam Deck acceptance check and final call on provisional `Multishot` / `X` defaults).
- **DECK-R2 Recommendation:** **Recommend authorizing DECK-R2** once the owner signs off on [HUMAN_ACCEPTANCE.md](HUMAN_ACCEPTANCE.md). All automated, visual, architectural, controller-UX, performance, determinism, and release qualification gates are satisfied with zero blocking issues and zero regressions.
- **Branch & worktree:** `feature/v0.29.0-deck-r1b` at `D:\Projects\Steeped-in-Trouble\tmp\v0.29.0-deck-r1b`.
- **Integrated playable candidate commit:** `df34d09` (`df34d091aa8a840b9031de7ea894899b682ca84d`); build at branch `HEAD` is verified byte-identical to the frozen candidate manifest (`tmp/deck-r1b-evidence/candidate/dist.sha256`).
- **Temporary Steam Deck LAN URL:** **`http://192.168.4.40:4081`** → **`https://192.168.4.40:4444/Steeped-in-Trouble/`**.

---

## 1. Owner Acceptance & Scope Baseline

DECK-R1A (`c9df264` on `research/v0.29.0-deck-r1a`) was accepted by the owner following physical Steam Deck evaluation:

- **Treatment C (*Immersive Tabletop*)** was preferred by a substantial margin.
- No noticeable performance degradation occurred on the physical Steam Deck.
- The A/B/C competition was closed and not reopened; no alternative visual makeover was proposed.

Both accepted baselines (`feature/v0.29.0-deck-r1` at `fc9aa79` and `research/v0.29.0-deck-r1a` at `271b00f`) remain untouched in their own branches and worktrees.

---

## 2. Independent Review Findings & Production Dispositions

Before writing production code, an independent presentation review evaluated Treatment C's source implementation and multi-viewport captures across all twelve required criteria ([DECK_R1B_INDEPENDENT_REVIEW.md](DECK_R1B_INDEPENDENT_REVIEW.md)). It returned **GO** with **0 blocking defects**, **7 material improvements (`M1–M7`)**, **4 minor polish items (`P1–P4`)**, and **3 deferred future enhancements (`F1–F3`)**. Every material improvement and minor polish item was resolved cleanly in `df34d09`:

| ID | Class | Summary | Production Resolution (`df34d09`) |
| --- | --- | --- | --- |
| **M1** | Material | Full-playfield `#r1aCorners` container caused `src/ui/ambient.js` to mask 100% of the stage, disabling ambient ants during play; floating `header` was unexcluded and `corners` was untracked in `BODY_KEYS`. | Added `'corners'` to `BODY_KEYS` and updated `collect()` in `src/ui/ambient.js` to skip the `#tabletopCorners` wrapper while excluding individual visible `.tabletop-card`, `.tabletop-dock`, `.tabletop-steam`, and `header` boxes. Verified in `tests/browser/ambient.spec.js` (Chromium + Firefox). |
| **M2** | Material | DECK-R1A's `(min-aspect-ratio: 3/2)` gate enabled corner cards on tight 3:2 viewports (`900×600`, `1080×720`, `1200×800`) where `150 px` cards overlapped the Precision Streak badge and boss SCALDS plaque. | Replaced aspect ratio with explicit side-gutter calculation in `src/ui/layout.js`: `cornersEligible({ width, height, onScreenControls })` requires landscape, `height >= 560`, `(width - height * 920/790) / 2 >= 164 px`, and no touch rail. Preserves C at `1280×800` (`174.2 px` gutter) and wider; routes `1200×800` (`134.2 px`) cleanly to B fallback. |
| **M3** | Material | Treatment B fallback clipped `"3 spills to brea"` and hid `<progress>` at `1024×768` (`40 px` rigid tray), truncated `Multishot`, wrapped `1/2` at `800×600`, and overflowed horizontally at `610×600`. | Raised compact tray height to `46 px` (`min-width: 1000px and min-height: 561px`), stacked `.resource-condition > div`, ellipsized `#resourceProgressLabel` on a single line, sized `.resource-cubes` automatically with `1.18fr` track + `white-space: nowrap` counts, gated tray keycaps to `min-width: 1000px`, and gated hidden-touch header folding to `min-width: 800px` (`min-width: 600px` with touch rail). Zero overflow across all 306 captures. |
| **M4** | Material | Cup completion triggered two layout shifts: corner cards snapped back to the tray at `t = 0.0 s` while `#readingPresentation` was still hidden for 3.3 s, then shifted again when the card opened. | Kept Treatment C corners active and camera zoom locked at `1.16` during the settling ceremony (`phase === 'reading' && readingReady !== 'true'` in `src/ui/layout.js` and `readingTime < readingReadyAt(state)` in `src/rendering/renderer.js`), hiding `.tabletop-dock` and `.tabletop-steam` until `#readingPresentation` opens. Collapses cup completion to a single purposeful transition (`0.0 px` jump into settling). |
| **M5** | Material | Bottom-right chip stayed `R2 Steam` during Hot Chocolate Havoc (`Hold R2: flames`); Steepini's Buzzsaw lacked amber warning highlight/cue; boss status wrapped orphan `· 34s`; boss intro duplicated subtitle in TL and TR cards. | Toggled `.steam-action` / `.flame-action` via `body[data-scene-phase="chocolate"]`; wired Steepini saw warning into `alert = true` + `'Sidestep the saw'` in `src/ui/resources.js`; suppressed duplicate `v.title` in `#resourceGuidance`; formatted boss status without orphan wrap. |
| **M6** | Material | Controller UX still used `Sugar` and keyboard-centric Tea Break prose; research A/B/C switches (`#titleLayoutBtn`, `#layoutSelect`, `?compare`, `?layout=`, `r1a-layout`) remained wired. | Removed all research A/B/C selectors, storage keys, analytics params, and `window.__TEACUP__.layout`. Completed controller-first audit with provisional **`Multishot`** (`X`) across HUD, Training, Field Guide, Tea Break, and README while preserving keyboard/touch copy and all internal identifiers. |
| **M7** | Material | Avoidable rendering overhead in `tea.js` (duplicate full-resolution Gaussian blur pass, floating-point `scale` OffscreenCanvas churn across cups, per-strand ripple radius math, per-frame meniscus arrays) and `renderer.js` (uncached static `drawGuides()`, per-leaf `LinearGradient` allocations) + `hud.js` (`JSON.stringify(state.spoon)`). | Added single-pass cached `bloomLayer` blur, quantized persistent offscreen canvases, pre-computed ripple tables, reused meniscus buffers, offscreen-baked static guides, cached unit `leafGradients`, and primitive spoon-kit key. Pixel-identical output; +15–22% FPS at `1280×800` and +16–43% FPS at `1920×1080` in desktop software proxy. |
| **P1** | Minor polish | Canvas skip/back lines (`10` logical px) and restock `<kbd>` (`10 px`) were slightly small on handhelds. | Raised canvas skip/back prompts (`bosses.js`, `grind.js`, `mycelium.js`, `renderer.js`) to `12` logical px and landscape restock `<kbd>` to `12 px`. |
| **P2** | Minor polish | `#hudAuto` (`AUTO STEAM`) rendered as plain unstyled text in the top-left corner card. | Styled `#hudAuto` as a compact sage badge matching `#hudMode`. |
| **P3** | Minor polish | `#menuBtn` lacked `white-space: nowrap`, risking wrap into the top-right card on tall screens. | Added `white-space: nowrap` to `#menuBtn` and set TR card `top: max(64px, calc(env(safe-area-inset-top) + 1.6vh + 48px))`. |
| **P4** | Minor polish | Research-named identifiers (`deck-r1a.css`, `#r1aCorners`, `.r1a-*`) remained in markup/CSS. | Renamed cleanly to production identifiers (`styles/tabletop-hud.css`, `#tabletopCorners`, `.tabletop-*`). |
| **F1** | Future (deferred) | Diegetic tension between `Multishot` HUD label and sugar-cube icon / `Sugar Scoop` upgrades / boss tips. | Documented transparently in [CONTROLLER_UX_FINAL_AUDIT.md](CONTROLLER_UX_FINAL_AUDIT.md) §3 for owner decision before v0.29.0 release. |
| **F2** | Future (deferred) | Kettleby/Steepini sunlit tabletop tint and dual Scalds display (canvas + TR card). | Intentionally preserved to avoid departing from accepted Treatment C. |
| **F3** | Future (deferred) | Paused encounter tint reset and pre-existing mobile Field Guide mixed keyboard/touch table. | Outside DECK-R1B scope; preserved untouched. |

---

## 3. Departures from Frozen DECK-R1A Candidate (`c9df264`)

Every departure from `c9df264` Treatment C is strictly justified by the independent review or production cleanup requirements; **none alter gameplay rules or shrink the Steam Deck's `641.4 px` (+25.4%) cup**:

1. **Research A/B/C UI removed:** No `#titleLayoutBtn`, `#layoutSelect`, `?layout=`, `?compare`, `steeped-in-trouble:r1a-layout` storage, or `window.__TEACUP__.layout`. No permanent layout setting was added (zero usability/compatibility defect justifies maintaining a multi-layout setting).
2. **Tight 3:2 viewports (`1200×800` and narrower) route to Treatment B fallback (`M2`):** Prevents corner-card overlap on Precision Streak and SCALDS badges; `1280×800` (`174.2 px` gutter) and all 16:10 / 16:9 screens (`1280×720`, `1440×900`, `1920×1080`, `2560×1440`) keep Treatment C at exact `0.0%` diameter delta vs `c9df264`.
3. **Treatment B fallback tray raised from `40 px` to `46 px` (`M3`):** Fixes clipped cup-condition text and hidden `<progress>` bar at `1024×768` (`540.4 px` vs `545.2 px`, `−0.9%`, still `+11.2%` over Treatment A).
4. **Leaf-settling ceremony keeps Treatment C steady (`M4`):** Eliminates the double layout jump at cup completion (`641.4 px` held until `#readingPresentation` opens).
5. **Provisional `Multishot` (`X`) controller copy (`M6`):** Controller-active surfaces now display `Multishot` instead of DECK-R1A's `Sugar`, while keyboard and touch retain `Sugar` and internal identifiers remain untouched. Full assessment of whether to retain `Multishot` vs revert to `Sugar` (and `X` vs `R1`) is detailed in [CONTROLLER_UX_FINAL_AUDIT.md](CONTROLLER_UX_FINAL_AUDIT.md) §3.
6. **Ambient ant visibility restored (`M1`) & visual polish (`M5`, `P1–P3`):** Ants again wander safe gutters outside the corner cards; Steepini buzzsaw warning highlights in amber; Havoc chip reads `Flames`; Auto Steam shows a sage badge.

---

## 4. Protected Behavior & Qualification Summary

Full results are documented in [DECK_R1B_TEST_RESULTS.md](DECK_R1B_TEST_RESULTS.md) and [PRESENTATION_RESPONSIVE_MATRIX.md](PRESENTATION_RESPONSIVE_MATRIX.md):

- **Zero gameplay / simulation changes:** `src/core/`, `src/gameplay/`, `src/input/`, and `src/audio/` have **zero diff** against accepted DECK-R1 (`fc9aa79`). Determinism probe matched 24/24 runs across Chromium, Firefox, Treatment C, and Treatment B fallback — and matched DECK-R1A Treatment A **bit-for-bit** at segment 200.
- **Full qualification gate:** Lint **PASS** · Unit gate **1,286/1,286 PASS** · Production build **PASS (byte-identical)** · Browser matrix **798/798 first-attempt PASS** (`retries = 0`: Chromium 303, Firefox 303, Mobile Chromium 192) · Captures **306/306 PASS** (`0` overflow, `0` obstructions) · Network audit **0 external requests**.
- **Performance:** Narrowly scoped rendering optimizations cut CPU/JS frame cost by **16–31%** and raised desktop software-rendered FPS by **+15–22%** at `1280×800` (`46.8 → 55.6` dense, `51.2 → 59.0` boss in Chromium; `42.8 → 52.3` dense, `48.7 → 57.9` boss in Firefox) and **+16–43%** at `1920×1080`, with zero visual compromise. Software-rendering numbers are comparative desktop proxies only, not physical Steam Deck GPU measurements.

---

## 5. Stop Conditions Compliance

| Stop Condition | Status |
| --- | --- |
| Stop at DECK-R1B final owner acceptance checkpoint | **Honored** |
| Do not begin Electron packaging | **Honored** (none started) |
| Do not modify Mini Drifters | **Honored** (untouched) |
| Do not merge into `main` | **Honored** (isolated on `feature/v0.29.0-deck-r1b`) |
| Do not bump production version | **Honored** (`package.json` remains `0.28.0`) |
| Do not deploy GitHub Pages, create release tags, or publish a GitHub Release | **Honored** (none created/pushed) |
| Preserve tracked `docs/images/` screenshots | **Honored** (`git diff docs/images/` empty) |

---

## 6. Deliverable Index

- [DECK_R1B_INDEPENDENT_REVIEW.md](DECK_R1B_INDEPENDENT_REVIEW.md) — Independent Neon review & classified finding register
- [DECK_R1B_REPORT.md](DECK_R1B_REPORT.md) — This integration & verdict report
- [DECK_R1B_TEST_RESULTS.md](DECK_R1B_TEST_RESULTS.md) — Full qualification, determinism, performance & network evidence
- [PRESENTATION_RESPONSIVE_MATRIX.md](PRESENTATION_RESPONSIVE_MATRIX.md) — Quantified cup geometry & responsive matrix across 12 viewports (306 captures)
- [CONTROLLER_UX_FINAL_AUDIT.md](CONTROLLER_UX_FINAL_AUDIT.md) — Complete 10-surface controller-first audit & `Multishot` / `X` assessment
- [HUMAN_ACCEPTANCE.md](HUMAN_ACCEPTANCE.md) — Physical Steam Deck LAN launch instructions, shutdown steps & short owner checklist
- Retained evidence archive: `tmp/deck-r1b-evidence/` (`candidate/`, `captures/`, `input-probe.json`, `perf-probe.json`, `release-gate/`, `browser-results/`, `regenerated-docs-images/`).
