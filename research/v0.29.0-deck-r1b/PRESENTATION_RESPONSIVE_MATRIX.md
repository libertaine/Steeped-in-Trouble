# DECK-R1B Responsive Presentation Matrix

**Branch:** `feature/v0.29.0-deck-r1b`  
**Selected presentation direction:** Treatment C (*Immersive Tabletop*) with space-based fallback to Treatment B (*Expanded Cup*) and standard portrait/narrow layout.  
**Comparison baselines:** DECK-R1A Treatment A (v0.28.0 / DECK-R1 `fc9aa79`), Treatment B, and accepted frozen research candidate Treatment C (`c9df264`).  
**Measurement harness:** [capture.mjs](capture.mjs) driving the production build (`670be16`) across 14 viewports × 17 gameplay scenarios (357 total captures: 238 Chromium pad/touch, 68 Firefox pad, 51 Chromium keyboard), including the physical Steam Deck's empirically measured `1024 × 640` (`DPR = 1.25`) fullscreen CSS viewport.

---

## 1. Space-Based Responsive Rules (No Device Detection)

Presentation selection is computed strictly from live available presentation space and on-screen control visibility (`src/ui/layout.js` and `styles/tabletop-hud.css`). User-agent strings, platform identifiers, and Steam Deck detection are never used, and no permanent layout selector or research A/B/C switch is shipped.

### Eligibility formula

```js
// src/ui/layout.js
export const MIN_CORNER_HEIGHT = 560;
export const MIN_CORNER_GUTTER = 124; // 112 px compact card + 8 px inset + 4 px clearance
export const MIN_CORNER_GUTTER_RATIO = 0.19; // scale-invariant: admits 16:10 (0.218) & 16:9 (0.307), excludes 3:2 (0.168) & 4:3 (0.084)
export const ARENA_ASPECT = 920 / 790;

export function cornersEligible({ width, height, onScreenControls = false }) {
  if (onScreenControls || width <= height || height < MIN_CORNER_HEIGHT) return false;
  const gutter = (width - height * ARENA_ASPECT) / 2;
  return gutter >= MIN_CORNER_GUTTER && gutter / height >= MIN_CORNER_GUTTER_RATIO;
}
```

### Three-tier presentation cascade

| Tier | Trigger (purely space & control state) | Active-play presentation | Between-cups presentation (`ready`, revealed `reading`, `gameover`, `training`) |
| --- | --- | --- | --- |
| **1. Immersive Tabletop (Treatment C)** | Landscape (`W > H`), `H ≥ 560 px`, side gutter `G = (W − H × 920/790) / 2 ≥ 124 px`, scale-invariant ratio `G / H ≥ 0.19`, and `onscreenControls !== 'shown'` | Four dark botanical-green corner cards over edge-to-edge sunlit linen tabletop (`canvas` fills 100% viewport height; `rim = 80.2%` of height). Below `1180 px` width or `700 px` height (e.g. physical Steam Deck `1024 × 640` at `1.25×` DPR), CSS card width and typography scale proportionally so physical dimensions match `1280 × 800` at `1.0×` while clearing the canvas and badges. Kept steady across active cups, boss bouts, Hot Chocolate Havoc, Pause/Tea Break, and the 3.3 s leaf-settling ceremony. | Re-parents the same authoritative HUD nodes back into the compact Treatment B top tray (`46 px` strip + status bar) so `#readingPresentation`, `#upgradeOffer`, `#dayOffer`, `#errandOffer`, and Training have full stage space. |
| **2. Expanded Cup Fallback (Treatment B)** | Landscape with folded header (`W ≥ 800 px` when touch buttons are hidden, or `W ≥ 600 px` when touch rail is shown), where `cornersEligible()` is `false` (tight 3:2, 4:3, short windows, or touch rail shown) | Single-row compact tray (`46 px` height at `W ≥ 1000 px, H ≥ 561 px`; wrapping compact tray below `1000 px` or `561 px`) with folded `header` action buttons (`Sound` + `Pause/Menu`) in the upper-right corner. | Same compact tray; zero layout jump between cups. |
| **3. Standard Responsive Portrait / Narrow Window** | Portrait viewports (`412 × 839`) or narrow desktop windows without touch rail (`W < 800 px`, e.g., `610 × 600`) | Preserves the established non-folded header and responsive tray so narrow split-screen windows and portrait phones never clip or overflow horizontally. | Same layout. |

### Why proportional gutter ratio + minimum gutter replaced both `3:2` and fixed `164 px` (Finding M2 + Physical HOLD Fix)

1. **Why `3:2` was too permissive (Finding M2):** DECK-R1A gated corner cards on `(min-aspect-ratio: 3/2)` and `(min-height: 560px)`. On exact `3:2` displays (`900 × 600`, `1080 × 720`, `1200 × 800`), `gutter / height = 0.168`, allowing `150 px` corner cards to crowd or overlap the Precision Streak badge and boss SCALDS plaque.
2. **Why a fixed `164 px` CSS floor broke the physical Steam Deck (`df34d09` HOLD):** Physical Steam Deck telemetry (`/deck-check`, `Chrome/158.0.0.0` on SteamOS) measured a fullscreen CSS viewport of **`1024 × 640`** at **`devicePixelRatio = 1.25`** (`aspect = 1.600`, `gutter = 139.3 CSS px` = `174.2` physical pixels). Candidate `df34d09`'s fixed `164 CSS px` floor assumed `DPR = 1.0`, rejecting `139.3 CSS px` and forcing the physical Steam Deck into the horizontal top tray.
3. **Final scale-invariant rule (`670be16`):** Requiring `gutter >= 124 px` **and** `gutter / height >= 0.19` keeps Treatment C active across `16:10` (`G/H = 0.218`) and `16:9` (`G/H = 0.307`) at **100%–133% display scaling** (`1280 × 800`, `1164 × 727`, **`1024 × 640`**, `960 × 600`, `1280 × 720`, `1440 × 900`, `1920 × 1080`, `2560 × 1440`) while keeping tight `3:2` (`1200 × 800`, `G/H = 0.168 < 0.19`) and `4:3` (`1024 × 768`, `G/H = 0.084 < 0.19`) cleanly in Treatment B fallback.

---

## 2. Quantified Cup Dimensions Across All 14 Evaluated Viewports

Measured in Chromium on `ordinary` active play (`camera = 1.16`, logical rim diameter `546`, porcelain `614`, spoon envelope `642`), compared against DECK-R1A Treatment A, Treatment B, and frozen Treatment C (`c9df264`).

| View ID | Viewport (CSS px / DPR) | Input | Side gutter (`G/H`) | Active presentation | Canvas (CSS px) | Rendered rim ⌀ (CSS / physical) | Porcelain ⌀ | Rim % height | Cup area % viewport | R1A A rim ⌀ | R1A C (`c9df264`) rim ⌀ | R1B vs R1A A (⌀ / area) | R1B vs R1A C (`c9df264`) |
| --- | --- | --- | ---: | --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | --- | --- |
| `deck` | **1280 × 800** (`1.0×`) | Pad | `174.2 px` (`0.218`) | **C (corners)** | `931.6 × 800.0` | **641.4 px** | 721.2 px | **80.2%** | 31.6% | 511.5 px | 641.4 px | **+25.4% / +57.2%** | **0.0%** |
| `deck-125` | **1024 × 640** (`1.25×` physical Deck) | Pad | `139.3 px` (`0.218`) | **C (corners)** | `745.3 × 640.0` | **513.1 px** (`641.4` phys) | 577.0 px | **80.2%** | 31.5% | — | — | **+25.4% phys** | **0.0% phys** |
| `deck-133` | **960 × 600** (`1.33×`) | Pad | `130.6 px` (`0.218`) | **C (corners)** | `698.7 × 600.0` | **481.0 px** (`641.3` phys) | 540.9 px | **80.2%** | 31.6% | — | — | **+25.4% phys** | **0.0% phys** |
| `hd` | **1280 × 720** (`1.0×`) | Pad | `220.8 px` (`0.307`) | **C (corners)** | `838.5 × 720.0` | **577.2 px** | 649.1 px | **80.2%** | 28.4% | 447.3 px | 577.2 px | **+29.0% / +66.5%** | **0.0%** |
| `wxga` | **1440 × 900** (`1.0×`) | Pad | `195.9 px` (`0.218`) | **C (corners)** | `1048.1 × 900.0` | **721.5 px** | 811.4 px | **80.2%** | 31.6% | 591.7 px | 721.5 px | **+21.9% / +48.7%** | **0.0%** |
| `fhd` | **1920 × 1080** (`1.0×`) | Pad | `331.1 px` (`0.307`) | **C (corners)** | `1257.7 × 1080.0` | **865.8 px** | 973.7 px | **80.2%** | 28.4% | 736.0 px | 865.8 px | **+17.6% / +38.4%** | **0.0%** |
| `qhd` | **2560 × 1440** (`1.0×`) | Pad | `441.5 px` (`0.307`) | **C (corners)** | `1677.0 × 1440.0` | **1154.5 px** | 1298.2 px | **80.2%** | 28.4% | — | — | — | — |
| `w1200` | **1200 × 800** (3:2) | Pad | `134.2 px` (`0.168`) | **B fallback** | `822.3 × 706.1` | **566.1 px** | 636.6 px | 70.8% | 26.2% | — | — | — | Intentional B fallback (M2) |
| `xga` | **1024 × 768** (4:3) | Pad | `64.8 px` (`0.084`) | **B fallback** | `785.0 × 674.1` | **540.4 px** | 607.7 px | 70.4% | 29.2% | 485.8 px | 545.2 px | **+11.2% / +23.7%** | **−0.9%** (M3 tray fix¹) |
| `zoom200` | **960 × 540** (short) | Pad | `165.6 px` (`0.307`) | **B fallback** | `538.0 × 462.0` | **370.4 px** | 416.5 px | 68.6% | 20.8% | — | — | — | `H < 560` |
| `svga` | **800 × 600** (small) | Pad | `50.6 px` (`0.084`) | **B fallback** | `570.3 × 489.7` | **392.6 px** | 441.5 px | 65.4% | 25.2% | — | — | — | — |
| `narrow` | **610 × 600** (narrow) | Pad | `−44.4 px` | **Standard** | `538.5 × 462.4` | **370.7 px** | 416.9 px | 61.8% | 29.5% | — | — | — | Intentional non-folded (M3) |
| `phone` | **412 × 839** (Pixel 7) | Touch | `−282.5 px` | **Standard** | `388.0 × 333.2` | **267.1 px** | 300.4 px | 31.8% | 16.2% | 267.1 px | 267.1 px | **0.0% / 0.0%** | **0.0%** |
| `phone-land` | **863 × 360** (Pixel 7) | Touch | `221.9 px` | **B fallback** | `328.4 × 282.0` | **226.1 px** | 254.2 px | 62.8% | 12.9% | 185.2 px | 223.7 px | **+22.1% / +49.0%** | **+1.1%** |

¹ At `1024 × 768`, increasing `.resource-strip` height from `40 px` to `46 px` resolved the DECK-R1A text clipping (`"3 spills to brea"` and off-box `<progress>` bar, Finding M3) at a cost of `4.8 px` (`−0.9%`) on rim diameter while still gaining `+11.2%` diameter / `+23.7%` area over Treatment A.

### Exact `1280 × 800` Steam Deck geometry parity

- **Canvas:** `931.6 × 800.0 px` centered at `x = 174.2 px, y = 0 px` (gutters `174.2 px` left / `174.2 px` right / `0 px` top / `0 px` bottom).
- **Rendered cup:** rim diameter **`641.4 px`** (`80.2%` of display height; `+25.4%` diameter / `+57.2%` area over Treatment A; exact `0.0 px` delta vs frozen DECK-R1A `c9df264`). Porcelain diameter `721.2 px`; spoon envelope `754.1 px`.
- **Typography:** Card labels and values range from `13.2 px` to `20.5 px` (`--u: clamp(13px, 1.65vh, 20px)` = `13.2 px` at `800 px` height), and the bottom-right `.tabletop-steam` badge renders at `12.54 px` (`0.95 × --u`, ~9.0 px cap height). All active-play HUD text stays at or above Valve's 9 px Steam Deck readability guideline (Treatment A fell to `10 px`).
- **Clearance:** Closest visible HUD element to the cup rim during active play is `197.3 px` outside the rim (`guidance` during boss warnings); `0` elements enter the spoon envelope.

---

## 3. Gameplay State & Cup-Transition Stability (`1280 × 800`)

Measured across all 17 scenarios in Chromium at `1280 × 800` with controller active:

| Scenario | `phase` | `scenePhase` | `corners` | Camera zoom | Canvas (CSS px) | Rim ⌀ | Smallest HUD font | Closest HUD to rim | Obstructions |
| --- | --- | --- | --- | ---: | --- | ---: | --- | --- | ---: |
| `title` | `ready` | `ready` | `off` | `1.00` | `665.3 × 571.3` | 394.8 px | 11.5 px (`potActions`) | 84.6 px (`dock`) | 0 |
| `guide` | `ready` | `ready` | `off` | `1.00` | `665.3 × 571.3` | 394.8 px | 11.5 px (`potActions`) | 84.6 px (`dock`) | 0 |
| `ready` | `ready` | `ready` | `off` | `1.00` | `665.3 × 571.3` | 394.8 px | 11.5 px (`potActions`) | 84.6 px (`dock`) | 0 |
| `ordinary` | `playing` | `playing` | **`on`** | `1.16` | `931.6 × 800.0` | **641.4 px** | 12.54 px (`steamChip`) | 228.2 px (`third`) | 0 |
| `dense` | `playing` | `playing` | **`on`** | `1.16` | `931.6 × 800.0` | **641.4 px** | 12.54 px (`steamChip`) | 228.2 px (`third`) | 0 |
| `precision` | `playing` | `playing` | **`on`** | `1.16` | `931.6 × 800.0` | **641.4 px** | 12.54 px (`steamChip`) | 228.2 px (`third`) | 0 |
| `powerups` | `playing` | `playing` | **`on`** | `1.16` | `931.6 × 800.0` | **641.4 px** | 12.54 px (`steamChip`) | 228.2 px (`third`) | 0 |
| `havoc` | `chocolate` | `chocolate` | **`on`** | `1.16` | `931.6 × 800.0` | **641.4 px** | 12.54 px (`steamChip`) | 208.0 px (`guidance`) | 0 |
| `boss-intro` | `boss` | `boss` | **`on`** | `1.16` | `931.6 × 800.0` | **641.4 px** | 12.54 px (`steamChip`) | 205.9 px (`dock`) | 0 |
| `boss-fight` | `boss` | `boss` | **`on`** | `1.16` | `931.6 × 800.0` | **641.4 px** | 12.54 px (`steamChip`) | 197.8 px (`guidance`) | 0 |
| `boss-warning` | `boss` | `boss` | **`on`** | `1.16` | `931.6 × 800.0` | **641.4 px** | 12.54 px (`steamChip`) | 197.3 px (`guidance`) | 0 |
| `steepini-saw` | `boss` | `boss` | **`on`** | `1.16` | `931.6 × 800.0` | **641.4 px** | 12.54 px (`steamChip`) | 197.3 px (`guidance`) | 0 |
| `paused` | `paused` | `playing` | **`on`** | `1.16` | `931.6 × 800.0` | **641.4 px** | 12.54 px (`steamChip`) | 205.9 px (`dock`) | 0 |
| `tea-break` | `paused` | `playing` | **`on`** | `1.16` | `931.6 × 800.0` | **641.4 px** | 12.54 px (`steamChip`) | 205.9 px (`dock`) | 0 |
| **`settling`** | `reading` | `reading` | **`on`** | **`1.16`** | **`931.6 × 800.0`** | **641.4 px** | 13.0 px (`header`) | 211.6 px (`status`) | 0 |
| `reading` | `reading` | `reading` | `off` | `1.00` | `634.0 × 544.4` | 376.3 px | 11.0 px (`reading`) | 134.0 px (`dock`) | 0 |
| `gameover` | `gameover` | `gameover` | `off` | `1.00` | `689.5 × 592.1` | 409.2 px | 11.5 px (`hudTop`) | 87.7 px (`dock`) | 0 |

### Between-cup transition improvement (Finding M4)

- **Before (DECK-R1A `c9df264`):** Finishing the final leaf caused **two separate layout shifts** — an immediate jump at `t = 0.0 s` (`641.4 px → 570.9 px` as corners unparked into the top tray while `#readingPresentation` was still hidden), followed 3.3 s later by a second jump (`570.9 px → 376.3 px`) when the parchment reading card opened.
- **After (DECK-R1B):** Both `src/ui/layout.js` (`phase === 'reading' && readingReady !== 'true'`) and `src/rendering/renderer.js` (`readingTime < readingReadyAt(state)`) keep the tabletop corners mounted and camera locked at `1.16` (`641.4 px`, **0.0 px jump**) while the defeated leaves glide into their fortune constellation. During `settling`, `.tabletop-dock` and `.tabletop-steam` hide cleanly so the table breathes. Only a single, purposeful transition occurs when `#readingPresentation` opens (`641.4 px → 376.3 px`).
- **Active-play stability:** Starting a boss intro, fighting, taking a warning, pausing, or opening Tea Break never changes the canvas size (`641.4 px` locked across all 11 active/paused/settling states).

---

## 4. Cross-Engine, Multi-Input & Safety Verification

| Check | Scope | Result |
| --- | --- | --- |
| **Total retained captures** | 14 Chromium views × 17 scenarios (pad/touch) + 4 Firefox views (`deck`, `deck-125`, `fhd`, `xga`) × 17 (pad) + 3 Chromium keyboard views (`deck`, `xga`, `fhd`) × 17 | **357 / 357 PASS** (`0` failures) |
| **Page / console runtime errors** | All 357 captures | **0** |
| **Horizontal viewport overflow** | All 357 captures | **0** (`horizontalOverflow === 0`) |
| **Canvas bottom overflow** | All 357 captures | **0** (`canvasBottomOverflow === 0`) |
| **Spoon-envelope HUD obstructions** | All 357 captures (active and between-cup) | **0** (`obstructions.length === 0`) |
| **Firefox vs Chromium parity** | 68 matched captures (`deck`, `deck-125`, `fhd`, `xga`) | Max rim-diameter delta: **`0.1 px`** (`deck` `641.4 px`, `deck-125` `513.1 px` exact `0.0 px`, `fhd` `865.9 vs 865.8 px`, `xga` `540.4 px`) |
| **Input-aware HUD labels** | Pad vs Keyboard vs Phone touch | Pad: `Multishot` (normal) / `Toasted` (Havoc); Keyboard: `Sugar` / `Toasted`; Phone touch: `Sugar` / `Toasted` |
| **Post-capture CSS visual polish** | Visual review of `xga`, `svga`, `zoom200` caught `Multishot` ellipsizing (`Multi…`) at `1024 × 768` and wrapped `1/2` count at `800 × 600` | Fixed in `styles/tabletop-hud.css` (`.resource-cubes { width: auto; }`, `1.18fr` sugar column, `min-width: 1000px` gate on fallback tray keycaps, `white-space: nowrap` on counts). Polished PNGs for `xga`, `svga`, and `zoom200` were recaptured, visually inspected, and merged into `tmp/deck-r1b-evidence/captures/chromium/`. Canvas/rim/overflow geometry is identical to `measurements.json`. |

---

## 5. Retained Screenshot Archive

All 357 comparable screenshots and measurement logs are retained under `tmp/deck-r1b-evidence/captures/`:

- **Controller & Touch (`306` PNGs + `measurements.json`):**
  - `chromium/{deck,deck-125,deck-133,hd,wxga,fhd,qhd,w1200,xga,zoom200,svga,narrow,phone,phone-land}/<scenario>.png`
  - `firefox/{deck,deck-125,fhd,xga}/<scenario>.png`
- **Keyboard (`51` PNGs + `measurements-keyboard.json`):**
  - `chromium/{deck-keyboard,xga-keyboard,fhd-keyboard}/<scenario>.png`
- **17 scenarios per view:** `title`, `guide`, `ready`, `ordinary`, `dense`, `precision`, `powerups`, `havoc`, `boss-intro`, `boss-fight`, `boss-warning`, `steepini-saw`, `paused`, `tea-break`, `settling`, `reading`, `gameover`.
- Tracked documentation screenshots under `docs/images/` were preserved untouched.
