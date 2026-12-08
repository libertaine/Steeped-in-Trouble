# DECK-R1B Independent Presentation Review — Treatment C (Immersive Tabletop)

**Reviewer:** Independent Neon presentation review (DECK-R1B)  
**Subject:** Treatment C (*Immersive Tabletop*) and Treatment B (*Expanded Cup*) fallback in frozen research candidate `c9df264` (`research/v0.29.0-deck-r1a`, qualified at `83b6910`, documented at `271b00f`), built on accepted DECK-R1 controller integration `fc9aa79`.  
**Inputs inspected:** Source code (`index.html`, `styles/main.css`, `styles/deck-r1a.css`, `src/ui/layout.js`, `src/ui/hud.js`, `src/ui/resources.js`, `src/ui/inputPrompts.js`, `src/ui/controllerPrompts.js`, `src/ui/presentation.js`, `src/ui/ambient.js`, `src/ui/training.js`, `src/ui/instructionOverlay.js`, `src/rendering/renderer.js`, `src/rendering/tea.js`, `src/rendering/porcelain.js`, `src/rendering/tabletop.js`, `src/rendering/bosses.js`, `src/rendering/grind.js`, `src/rendering/mycelium.js`, `src/rendering/canvas.js`), DECK-R1A reports and measurements (`tmp/deck-r1a-evidence/`), and rendered PNG captures across `1280×800`, `1280×720`, `1440×900`, `1920×1080`, `1024×768`, `412×839`, and `863×360` in controller, keyboard, and touch modes.

---

## Executive Verdict

**GO — Proceed directly with production integration.**

**Blocking defects found:** **0.**  
Treatment C's core architecture — re-parenting the single authoritative set of HUD nodes into four tabletop corner cards during active play and falling back to Treatment B's compact tray when screen space or on-screen touch controls make corner cards impractical — is sound, preserves simulation/collision/input parity, and delivers a substantial visual and playability upgrade at the Steam Deck's `1280×800` display (+25.4% rim diameter, +57.2% playable area).

However, inspecting the actual code and multi-viewport captures uncovered **7 material defects/improvements** (several of which were invisible during a single-device Steam Deck playtest because they occur on 3:2/4:3/narrow desktop viewports, inside the ambient ant subsystem, during Hot Chocolate Havoc / Steepini saw attacks, or in between-cup transitions), **4 minor polish items**, and **3 optional future enhancements**. All 7 material improvements and 4 minor polish items can be resolved cleanly inside DECK-R1B without departing from Treatment C or altering gameplay rules.

---

## 1. Evaluation Across the Twelve Criteria

### 1.1 Visual composition and cup prominence
- **Strengths:** At `1280×800`, Treatment C enlarges the cup rim from `511.5 px` (63.9% height) to `641.4 px` (80.2% height) — a +25.4% diameter / +57.2% liquid-area gain. The scalloped bone-china saucer and handle sit centered on an edge-to-edge sunlit linen tabletop framed by a fine antique-brass border. On `1280×800`, `1280×720`, `1440×900`, `1920×1080`, and `2560×1440`, all four corner cards sit strictly outside the canvas bounds with clean gutters.
- **Defect found (Material — M2):** DECK-R1A gates corner cards on `(orientation: landscape) and (min-height: 560px) and (min-aspect-ratio: 3/2)`. On exact 3:2 viewports near the lower height range (`900×600`, `1080×720`, `1200×800`), the side gutter outside the `920×790` canvas is only `100.6–134.2 px`, while corner cards clamp to `min-width: 150 px` (+ `10 px` inset = `160 px` right edge). As a result, at `900×600` the top-left card overlaps the canvas Precision Streak badge (`x = 142.4 px`) and Time Rewind indicator (`x = 121.9 px`), and the bottom-left Milk card overlaps the boss SCALDS plaque (`x = 120.4 px`; only `0.5 px` clearance at `1200×800`).

### 1.2 HUD placement and information hierarchy
- **Strengths:** Spatial grouping mirrors physical controller ergonomics: Cup Condition / Score / Mode / Tea in top-left; Progress / Leaf Catches / Boss Guidance in top-right (under Sound + Pause/Menu); Milk (`L2`) in bottom-left; Multishot (`X`) + Steam (`R2`) + contextual dock (`Skip` / `Resume` / `Back to tea`) in bottom-right.
- **Defects found (Material — M5):**
  1. In boss fights (`c-boss-fight.png`, `c-boss-warning.png`), `#hudStatus` wraps `MAESTRO KETTLEBY · 34s` onto two lines with a leading orphan dot (`· 34s`) on line 2, while the top-left card already identifies `Boss: Maestro Kettleby · Corked` and the canvas draws a third `MAESTRO KETTLEBY` label above the center health bar.
  2. During boss intros (`c-boss-intro.png`), the exact same subtitle (`Places, everyone… · Corked`) renders simultaneously in both the top-left card and the top-right card.
  3. During **Hot Chocolate Havoc**, the bottom-right `.r1a-steam` chip still reads **`R2 Steam`** (or **`Space Steam`**) while `#resourceGuidance` in the top-right reads **`Hold R2: flames`** — a direct label contradiction during the bonus encounter.

### 1.3 Integration of text into the tabletop
- **Strengths:** The dark botanical-green corner cards (`#1d382e` → `#13261f`), antique-brass hairline borders (`#b5914a`), and warm cream typography (`#f4ebd4`) maintain >10:1 foreground contrast over the sunlit linen tabletop without feeling like floating generic overlays. Mode and encounter atmospheres (`chill`, `grind`, `manager`, `chocolate`) carry smoothly into the corner card palette.
- **Polish found (Minor — P2):** When **Auto Steam** is active in Chill Mode, `#hudAuto` (`AUTO STEAM`) renders as plain body text beneath the tea name instead of a compact status chip aligned with the mode badge hierarchy.

### 1.4 Readability on a physical handheld-sized display
- **Strengths:** Minimum HUD font size at `1280×800` is `13.2 px` (`--u: clamp(13px, 1.65vh, 20px)`), yielding ~9.5 px cap height — comfortably above Valve's 9 px Deck Verified guideline (Treatment A fell below it at `10–11 px`). Score (`~20 px`) and resource values (`~20.5 px`) read clearly at arm's length and docked on a television.
- **Polish found (Minor — P1, P3):**
  - Canvas-drawn entrance/outro prompt lines (`A — SKIP`, `A — BACK TO THE TEA` in `bosses.js`, `grind.js`, `mycelium.js`, `renderer.js`) are drawn at `10` logical px (`~9.6 px` CSS in B fallback at `1280×800`). Raising them modestly to `12` logical px improves handheld readability without crowding the cards.
  - `#menuBtn` lacks `white-space: nowrap`, risking a two-line wrap that could touch `.r1a-corner[data-corner="tr"]` (`top: 64px`) at large heights (`2560×1440`) or with enlarged text.

### 1.5 Controller button indicators
- **Strengths:** High-contrast ivory keycap chips (`L2`, `X`, `R2 Steam`, `Pause (Menu)`) are crisp, unmistakably distinct from prose, and dynamically reflect the active input (`Q` / `E` / `Space` on keyboard; hidden on touch where dedicated touch buttons exist).
- **Defect found (Material — M6):**
  - DECK-R1A kept **`Sugar`** across the HUD, Field Guide, Training, Tea Break, and README; DECK-R1B requires **`Multishot`** as the provisional player-facing controller terminology with **`X`** as default.
  - Tea Break prose paragraphs (`index.html` lines 242–245) still describe `"Hold STEAM"` / `"sugar"` without prioritizing controller button phrasing when a pad is active.
  - Research-only A/B/C selectors (`#titleLayoutBtn`, `#layoutSelect`, `?compare`, `?layout=`, `steeped-in-trouble:r1a-layout`) remain wired into `index.html`, `src/ui/layout.js`, `src/main.js`, and `src/analytics/tracker.js` and must be removed for production.

### 1.6 Boss attack warnings
- **Strengths:** Canvas hatched danger wedges, rim warning triangles/calendars, and Kettleby's 3-2-1 count-in all scale +25.4% larger in Treatment C. The amber highlight (`#ffcf73` / `#2b1205`) in the top-right corner card sits right beside the cup's upper-right edge and respects `prefers-reduced-motion`.
- **Defect found (Material — M5):** In `src/ui/resources.js`, `alert = true` is wired for **The Daily Grind** (`g.attack?.stage === 'warn'`), **The Mycelium Manager** (`m.meeting?.stage === 'warn'`), and **Maestro Kettleby** (`b.whistle?.stage === 'count'`), but **omitted for The Great Steepini's Buzzsaw attack** (`b.trick.saw?.at <= 0 && b.trick.saw?.stage === 'warn'`). Adding Steepini's saw warning to `alert` and the guidance cue (`Sidestep the saw`) brings all four bosses to full warning parity.

### 1.7 Precision Streak feedback
- **Strengths:** At `1280×800` (`c-precision.png`) and `1280×720` (`hd/c-precision.png`), the canvas Precision Streak badge (`Duet · 6` with tier pips and progress line) sits cleanly inside the upper-left canvas margin with `64 px` (`1280×800`) to `105 px` (`1280×720`) horizontal clearance from the top-left corner card.
- **Dependency:** Fixing **M2** (gutter-width gate instead of `3:2` aspect ratio) ensures this clearance holds across all viewports so the badge can never collide with the top-left card.

### 1.8 Dense gameplay visibility
- **Strengths:** In `c-dense.png` (30 simultaneous leaves at `1280×800`), leaf silhouettes, urgent orange rim-proximity rings, aim beam, and spoon are dramatically clearer than in Treatment A, with zero HUD intrusion into the spoon envelope. No defects found.

### 1.9 Transitions between cups and gameplay states
- **Strengths:** Pausing (`c-paused.png`), opening Tea Break (`c-tea-break.png`), and transitioning through boss intro → fight → outro (`c-boss-intro.png`) keep corners active so the cup stays locked at `641.4 px` with zero jump.
- **Defects found (Material — M1, M4):**
  1. **Ambient ants wiped out during active play (M1):** `#r1aCorners` is a full-playfield overlay (`position: absolute; inset: 0`) that is a direct child of `.playfield`. `src/ui/ambient.js`'s `collect()` treats `#r1aCorners` as a single opaque exclusion covering 100% of the stage, dropping safe gutter area to `0` and silently disabling all ambient ant life during play (and breaking existing `tests/browser/ambient.spec.js`). In addition, `ambient.js` does not exclude the floating `header` buttons in B/C or track `body.dataset.corners` in `BODY_KEYS`.
  2. **Double layout shift at cup completion (M4):** When the final leaf of a cup is cleared (`phase === 'reading'`), `layout.js` immediately unparks the corners back into the top tray at `t = 0.0 s` — shrinking the canvas `800 → 712 px` and shifting it downward — even though `#readingPresentation` stays hidden for ~3.3 s while leaves glide into the fortune constellation. Then at `t ≈ 3.3 s` (`readingReady === 'true'`), the stage shifts a *second* time to split 50/50 for the parchment reading card. Keeping Treatment C's corner cards active during the leaf-settling ceremony (`phase === 'reading' && readingReady !== 'true'`) eliminates the premature jump and collapses cup completion to a single, purposeful transition when the reading card opens.

### 1.10 Responsive behavior across display sizes
- **Defects found (Material — M2, M3):**
  1. **3:2 tight-gutter card overlap (M2):** Detailed in §1.1.
  2. **Treatment B fallback tray clipping at `1024×768` (M3):** Visual inspection of `xga/c-ordinary.png` and `xga/c-boss-warning.png` exposed:
     - `"CUP STABLE 3 spills to brea"` clips the final character `"k"`;
     - `"Boss: Maestro Kettleby · "` truncates mid-string;
     - `"Maestro's composure 64/64"` wraps to two lines inside the rigid `height: 40px` `.resource-strip`, pushing the `<progress>` bar completely out of the visible box;
     - Milk/Sugar cells stack tightly against the 40 px borders, and `"Leaf catches 0/1 exhausted"` (`c-gameover.png`) touches the bottom edge.
  3. **Narrow landscape desktop overflow (`610×600`–`780×600`, M3):** With `onscreenControls="hidden"`, folding `header` into `.hud-top` (`padding-right: 222px`) leaves only `380–550 px` for `.resource-strip`, whose `minmax(...)` grid tracks require `532–641 px`, causing horizontal overflow and collision behind `#headerSoundBtn` / `#menuBtn` (affecting narrow split-screen windows and `onScreenControls.spec.js` at `610×600`).

### 1.11 Rendering efficiency
- **Findings (Material — M7):** Inspecting the rendering hot path revealed concrete, avoidable per-frame overhead magnified by Treatment C's +57% canvas pixel count (and 1080p/1440p backing stores):
  1. **`src/rendering/tea.js` double Gaussian blur pass (lines 1620–1623):** Every frame in High quality, `tea.js` draws `glowLayer.canvas` onto `soft` **twice** with `ctx.filter = blur(8 * resolution)`. Each `drawImage` executes an independent full-resolution 2D Gaussian blur (`558×558` at Deck, `752×752` at 1080p, `1003×1003` at 1440p/HiDPI) of the exact same bitmap. Blurring once into a reusable offscreen `bloomLayer` and compositing it twice (no filter) cuts Gaussian blur rasterization in half with **100% pixel-identical output**.
  2. **`src/rendering/tea.js` per-cup OffscreenCanvas thrashing (line 1577):** `prepare()` compares unquantized floating-point `scale` (`canvas.width / 920`). At `1280×800` in Treatment C, `scale` toggles between `1.013` (playing) and `1.0` (clamped reading), discarding and reallocating `soft` and `glowLayer` OffscreenCanvases on every single cup start and end. Quantizing and retaining the highest needed resolution (matching `porcelain.js`) eliminates this churn.
  3. **`src/rendering/tea.js` redundant inner-loop ripple math & meniscus allocations:** `displace()` recomputes ripple radii inside a `24 × 32` per-strand loop (up to ~30,000 times/frame during dense ripple activity), and `drawMeniscus()` allocates 9 temporary arrays every frame.
  4. **`src/rendering/renderer.js` uncached static `drawGuides()` (lines 247–269):** Every frame redraws 4 rings, 32 radial lane lines/ticks (64 `polar()` allocations + 38 `save`/`restore` pairs), the compass hub, and a circularly clipped `glare` fillRect — all 100% static geometry that can be baked once per scale onto an offscreen canvas, exactly like `porcelain.js`.
  5. **`src/rendering/renderer.js` per-leaf `LinearGradient` allocation (line 212):** `leafShape()` creates a brand-new `CanvasGradient` on every leaf draw (up to 46+/frame ≈ 2,760 allocations/sec in dense cups); caching unit-size gradients by leaf color removes this allocation churn with zero visual change.

### 1.12 Consistency with the Heirloom Parlor visual identity
- **Assessment:** Strong. Treatment C elevates the Heirloom Parlor identity by removing the persistent chrome header during play, letting the woven sunlit linen, bone-china porcelain, brass framing, and decorative gutter ants frame the cup directly while matching the engraved green-and-brass palette in the corner cards. No stylistic makeover is proposed or warranted.

---

## 2. Classified Finding Register & Dispositions

| ID | Severity | Area | Finding | Disposition in DECK-R1B |
| --- | --- | --- | --- | --- |
| **M1** | Material improvement | Ambient / Transitions | Full-playfield `#r1aCorners` overlay acts as a 100% stage exclusion in `ambient.js`, disabling ambient ants during active play; floating `header` is unexcluded and `corners` is missing from `BODY_KEYS`. | **Fix:** Exclude individual visible corner cards, dock, steam chip, and `header` in `ambient.js`; observe `corners` in `BODY_KEYS` and verify zero overlap in `ambient.spec.js`. |
| **M2** | Material improvement | Responsive / Composition | `(min-aspect-ratio: 3/2)` enables corner cards on tight 3:2 viewports (`900×600`, `1080×720`, `1200×800`) where `150 px` cards overlap Precision Streak badge, Time Rewind mark, and boss SCALDS plaque. | **Fix:** Compute corner eligibility from actual available side gutter width (`(W - H * 920/790) / 2 >= 164 px` and `H >= 560 px`, landscape, no touch rail), preserving C at `1280×800` (`174.2 px` gutter) and wider while cleanly falling back to B on 3:2 / 4:3. |
| **M3** | Material improvement | Responsive / Treatment B fallback | At `1024×768` (`xga`), fixed `height: 40px` `.resource-strip` clips `"3 spills to break"`, boss titles, and pushes `<progress>` out of view; below `800 px` width with hidden touch controls (`610×600`), folded `header` causes horizontal overflow. | **Fix:** Use flexible `min-height: 44px` + single-line `text-overflow: ellipsis` on `#resourceProgressLabel`, rebalance grid minimums for `841–1160 px`, and gate hidden-control header folding to `min-width: 800px` (`min-width: 600px` when on-screen controls are shown). |
| **M4** | Material improvement | Transitions | Cup completion causes two layout shifts: corner cards snap back to top tray immediately at `reading` start, then split 50/50 3.3 s later when `#readingPresentation` opens. | **Fix:** Keep Treatment C corner cards mounted during the leaf-settling ceremony (`phase === 'reading' && readingReady !== 'true'`), collapsing between-cup transition to one purposeful shift when the reading card opens. |
| **M5** | Material improvement | HUD / Boss warnings / Havoc | Bottom-right chip shows `R2 Steam` during Hot Chocolate Havoc (where R2 fires flames); Steepini's Buzzsaw attack omits amber warning highlight and guidance cue; boss status wraps with orphan `· 34s`; boss intro duplicates subtitle in TL and TR cards. | **Fix:** Switch chip copy to `Flames` during Havoc; wire Steepini saw warning into `alert` and cue (`Sidestep the saw`); format boss status without orphan dot wrap and suppress duplicate intro text in TR card. |
| **M6** | Material improvement | Controller-first UX / Prod cleanup | Player-facing controller terminology still says `Sugar` instead of provisional `Multishot` (`X`); Tea Break prose retains keyboard-centric phrasing; research A/B/C comparison UI (`?compare`, `?layout=`, `#titleLayoutBtn`, `#layoutSelect`, `r1a-layout`) still present. | **Fix:** Remove all research A/B/C selectors and comparison storage/params; implement provisional `Multishot` + `X` terminology on controller-active surfaces, update Tea Break / Training / Field Guide / HUD / README / Steam Deck docs, preserve keyboard & touch copy, and document `Multishot` vs `Sugar` trade-off for owner decision. |
| **M7** | Material improvement | Performance / Rendering | `tea.js` runs two identical full-res Gaussian blur passes per frame, reallocates OffscreenCanvases across cup transitions, recomputes ripple radii per strand vertex, and allocates meniscus arrays per frame; `renderer.js` redraws static `drawGuides()` every frame and allocates a `LinearGradient` per leaf. | **Fix:** Single-pass cached `bloomLayer` blur (pixel-identical), quantized persistent offscreen buffers in `tea.js`, pre-computed ripple radii & reused meniscus buckets, offscreen-cached `drawGuides()`, and cached unit leaf gradients. Measure before/after with `perf-probe`. |
| **P1** | Minor polish | Handheld readability | Canvas `A — SKIP` / `A — BACK TO THE TEA` lines drawn at `10` logical px (`~9.6 px` CSS in B fallback at 1280×800); restock `<kbd>` badges at `10 px`. | **Fix:** Raise canvas skip/back prompt lines to `12` logical px and landscape restock `<kbd>` to `12 px`. |
| **P2** | Minor polish | Tabletop text integration | `#hudAuto` (`AUTO STEAM`) in top-left corner card renders as plain text with no visual distinction. | **Fix:** Style `#hudAuto` as a subtle sage badge matching `#hudMode`. |
| **P3** | Minor polish | Ultra-wide / 1440p safety | `#menuBtn` can wrap if text enlarges and collide with TR corner card at `top: 64px`. | **Fix:** Add `white-space: nowrap` to `#menuBtn` and compute TR card `top: max(64px, calc(env(safe-area-inset-top) + 1.6vh + 48px))`. |
| **P4** | Minor polish | Production hygiene | Research naming (`deck-r1a.css`, `r1aCorners`, `r1a-*`) remains in production markup and stylesheet. | **Fix:** Rename cleanly to production identifiers (`styles/tabletop-hud.css`, `#tabletopCorners`, `.tabletop-*`) with zero research hooks. |
| **F1** | Optional future enhancement | Terminology | Split vocabulary between `Multishot` (controller label) and sugar-cube icon / `+Sugar` shop / `Sugar Scoop` upgrade. | **Defer to owner checkpoint:** Flagged in `CONTROLLER_UX_FINAL_AUDIT.md` for final owner confirmation before v0.29.0 release. |
| **F2** | Optional future enhancement | Boss presentation | Kettleby and Steepini (`data-phase="boss"`) share the sunlit linen tabletop rather than a dark atmosphere, and boss fights draw both the canvas SCALDS plaque and the TR card Scalds text. | **Defer:** Preserves accepted Treatment C fidelity; no unrequested visual makeover. |
| **F3** | Optional future enhancement | Pause & Mobile Guide | Paused encounter reverts tabletop tint until resumed; mobile phone Field Guide still mixes keyboard keycaps with touch summary. | **Defer:** Pre-existing v0.28.0 behavior outside DECK-R1B scope. |

---

## 3. Go / No-Go Decision

Zero blocking defects exist. All 7 material findings and 4 minor polish items strengthen Treatment C and its Treatment B fallback while preserving the owner-accepted visual direction, +25.4% cup diameter at `1280×800`, and 100% simulation/input parity. **Proceed with DECK-R1B production integration.**
