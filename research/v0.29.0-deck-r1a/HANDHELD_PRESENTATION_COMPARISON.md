# DECK-R1A handheld presentation comparison

Treatments A (current), B (expanded cup) and C (immersive tabletop), measured on game build `c9df264`.

**Method.**

- [capture.mjs](capture.mjs) loads the frozen production build at each viewport. It builds each scene from the real simulation, stepping it by hand at 1/60 s, and freezes it.
- A simulated standard pad makes the controller the input source, as on a Steam Deck. Phones use touch, and a separate pass uses the keyboard.
- The harness then screenshots the page and measures it in the browser:
  - the canvas, and the rim, porcelain and spoon-envelope diameters (from the renderer's logical geometry and camera zoom);
  - every HUD box, with its smallest visible text;
  - each box's distance from the rim.
- [summarize.mjs](summarize.mjs) turns the raw `measurements.json` into the tables below.

## Measurements

Generated from `tmp/deck-r1a-evidence/captures/measurements.json` and `measurements-keyboard.json` on `c9df264`.

- "Between cups" scenes draw the cup unzoomed (camera 1.0).
- In A and B, the paused, Tea Break and boss-entrance scenes keep the play zoom, but the canvas shrinks to make room for the action dock below it (A 466.6 px, B 526 px).
- In C those scenes keep the full 641.4 px cup, because the dock moves into the bottom-right corner card while the cup is in progress.
- The keyboard captures report input source `pointer` for Tea Break, where the harness opens it with a click; pointer users see keyboard copy.

Captures: 405 (0 failures, 0 with page errors).

### Cup size in play (ordinary cup, Chromium)

| Viewport | A rim | B rim | C rim | A % height | B % height | C % height | B vs A | C vs A | C area vs A | C corners |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| deck (1280×800) | 511.5 px | 570.9 px | 641.4 px | 63.9% | 71.4% | 80.2% | +11.6% | +25.4% | +57.2% | on |
| hd (1280×720) | 447.3 px | 506.8 px | 577.2 px | 62.1% | 70.4% | 80.2% | +13.3% | +29.0% | +66.5% | on |
| wxga (1440×900) | 591.7 px | 651.1 px | 721.5 px | 65.7% | 72.3% | 80.2% | +10.0% | +21.9% | +48.7% | on |
| fhd (1920×1080) | 736 px | 795.4 px | 865.8 px | 68.1% | 73.6% | 80.2% | +8.1% | +17.6% | +38.4% | on |
| xga (1024×768) | 485.8 px | 545.2 px | 545.2 px | 63.3% | 71% | 71% | +12.2% | +12.2% | +26.0% | off (B tray) |
| phone (412×839) | 267.1 px | 267.1 px | 267.1 px | 31.8% | 31.8% | 31.8% | +0.0% | +0.0% | +0.0% | off (B tray) |
| phone-land (863×360) | 185.2 px | 223.7 px | 223.7 px | 51.4% | 62.1% | 62.1% | +20.8% | +20.8% | +45.9% | off (B tray) |

### 1280×800 geometry per treatment (ordinary cup, Chromium)

| Treatment | Canvas (x, y, w × h) | Rim ⌀ | Porcelain ⌀ | Spoon envelope ⌀ | Rim % of height | Cup area % of screen | Gutters L / R / T / B |
| --- | --- | --- | --- | --- | --- | --- | --- |
| A | 268.5, 150, 743 × 638 | 511.5 px | 575.2 px | 601.4 px | 63.9% | 20.1% | 258.5 / 258.5 / 150 / 12 |
| B | 225.4, 81.9, 829.3 × 712.1 | 570.9 px | 642 px | 671.3 px | 71.4% | 25% | 221.4 / 221.4 / 81.9 / 6 |
| C | 174.2, 0, 931.6 × 800 | 641.4 px | 721.2 px | 754.1 px | 80.2% | 31.6% | 174.2 / 174.2 / 0 / 0 |

### Smallest HUD text and obstruction, 1280×800, every play scene (Chromium)

| Treatment | Smallest visible HUD text | Where | HUD boxes inside the spoon envelope | Closest HUD box to the rim |
| --- | --- | --- | --- | --- |
| A | 10 px | mode (ordinary) | 0 | dock: 54 px outside the rim (paused) |
| B | 13 px | condition (ordinary) | 0 | dock: 60.9 px outside the rim (paused) |
| C | 13 px | mode (ordinary) | 0 | guidance: 197.3 px outside the rim (boss-warning) |

### Every capture, cup diameter by scene, 1280×800 (Chromium)

| Scene | A | B | C |
| --- | --- | --- | --- |
| title | 347.7 px (between cups) | 399 px (between cups) | 399 px (between cups) |
| guide | 347.7 px (between cups) | 399 px (between cups) | 399 px (between cups) |
| ready | 347.7 px (between cups) | 399 px (between cups) | 399 px (between cups) |
| ordinary | 511.5 px | 570.9 px | 641.4 px |
| dense | 511.5 px | 570.9 px | 641.4 px |
| precision | 511.5 px | 570.9 px | 641.4 px |
| powerups | 511.5 px | 570.9 px | 641.4 px |
| boss-intro | 466.6 px | 526 px | 641.4 px |
| boss-fight | 511.5 px | 570.9 px | 641.4 px |
| boss-warning | 511.5 px | 570.9 px | 641.4 px |
| steepini | 511.5 px | 570.9 px | 641.4 px |
| paused | 466.6 px | 526 px | 641.4 px |
| tea-break | 466.6 px | 526 px | 641.4 px |
| reading | 372.7 px (between cups) | 376.3 px (between cups) | 376.3 px (between cups) |
| gameover | 354.4 px (between cups) | 413.4 px (between cups) | 413.4 px (between cups) |

### Firefox agreement

Firefox captures: 90. Largest rim-diameter difference from Chromium for the same view, treatment and scene: 0.1 px.

Keyboard captures: 144 (0 failures), input source keyboard, pointer.

## Readability, clutter and warnings

| Aspect | A · Current | B · Expanded cup | C · Immersive tabletop |
| --- | --- | --- | --- |
| HUD text at 1280 × 800 | 10–11 px labels; capitals about 7–8 px, below Valve's 9 px guidance | 13 px labels, 17 px values, 15 px score; one line per cell | 13–20 px, scaling with height (16 px at 1080p), on dark cards over the cream table |
| Persistent chrome | Brand header, controller guide, two-row tray and status line: 150 px | One 40 px tray and a status line, plus two buttons: 80 px | Four corner cards over otherwise empty table. The play field runs edge to edge. |
| Where the eye travels | Up to the tray, 120–250 px above the rim | The same, but the tray is closer to the cup | Score and mode top left; progress and boss state top right; Milk bottom left, Sugar bottom right |
| Controller glyphs on power-ups | Header guide only (R2 · L2 · X) | L2 and X keycaps on the Milk and Sugar cells | L2 on the Milk card (left, beside the left trigger); X and an R2 Steam chip on the right |
| Boss warnings | Canvas warnings (hatched wedge, triangles, count) and a plain-text cue in the status line | The same canvas warnings at 12% larger scale, plus an amber cue in the status line | The same canvas warnings at 25% larger scale, plus an amber cue in the top-right card beside the rim |
| Precision Streak | Canvas badge beside the cup | Same, larger | Same, larger, still clear of the top-left card at 3:2 and wider |
| Between cups | Unchanged | Unchanged | B's tray: the cards return to the tray for the reading, game over and Training |

## Trade-offs

- **Cup size.** C gives the largest cup wherever it applies: +25% diameter and +57% area on the Deck. B gives +12% and +25% and keeps one stable layout everywhere.
- **Readability.** Both B and C meet the 9 px character guidance. A does not.
- **Clutter.** C removes the most persistent text. B's tray is compact but stays a band across the top.
- **Warning visibility.**
  - The cup's own warnings scale with the cup, so they are largest in C.
  - B and C add an amber text cue; A has none.
  - In C the cue sits beside the cup's upper right. In B it sits at the top of the screen.
- **Stability.** C re-arranges the HUD when a cup starts and ends. Whether that reads as a deliberate "table cleared for play" or as a jump is the main open question for the physical Deck evaluation.
- **Performance.** Larger canvases cost more pixels. See [Performance](#performance).
- **Canvas prompt lines keep their size.** Lines such as "A — SKIP" are drawn at 10 logical px. On a Boss entrance at 1280 × 800 that is about 8.5 px in A, 9.6 px in B and 11.7 px in C. The main button repeats the action in larger type ("Skip the entrance →"). Enlarging canvas copy would be a visual makeover, which is outside this pass.

## Performance

Medians of three interleaved 5-second windows per treatment, in real time, with the controller as the input source. The dense cup keeps 30 leaves topped up with Steam held while the spoon sweeps; the boss scene is a live Maestro Kettleby fight. Generated from `tmp/deck-r1a-evidence/perf-probe.json`.

### Frame cost (5 s windows, 3 interleaved repetitions, medians)

| Engine | View | Scene | Treatment | Canvas backing px | Frame JS mean | Frame JS p95 | FPS | Interval p95 | Frames > 25 ms |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| chromium | deck | dense | A | 474,034 | 11.07 ms | 11.9 ms | 58.4 | 16.8 ms | 9 |
| chromium | deck | dense | B | 590,248 | 11.72 ms | 13.1 ms | 53.18 | 33.3 ms | 35 |
| chromium | deck | dense | C | 745,600 | 11.64 ms | 12.7 ms | 50.4 | 33.4 ms | 49 |
| chromium | deck | boss | A | 474,034 | 12.9 ms | 15.7 ms | 54.8 | 33.3 ms | 27 |
| chromium | deck | boss | B | 590,248 | 12.06 ms | 13.7 ms | 55.2 | 33.3 ms | 25 |
| chromium | deck | boss | C | 745,600 | 12.31 ms | 13.5 ms | 52 | 33.3 ms | 41 |
| chromium | fhd | dense | A | 981,342 | 15.16 ms | 16.1 ms | 39.6 | 33.4 ms | 103 |
| chromium | fhd | dense | B | 1,145,760 | 18.44 ms | 19.3 ms | 33.69 | 33.4 ms | 133 |
| chromium | fhd | dense | C | 1,358,640 | 19.9 ms | 21.4 ms | 30.3 | 33.4 ms | 146 |
| chromium | fhd | boss | A | 981,342 | 14.38 ms | 15.6 ms | 44.2 | 33.4 ms | 80 |
| chromium | fhd | boss | B | 1,145,760 | 18.09 ms | 19.1 ms | 36.2 | 33.4 ms | 120 |
| chromium | fhd | boss | C | 1,358,640 | 19.91 ms | 21.2 ms | 32.2 | 33.4 ms | 139 |
| firefox | deck | dense | A | 474,034 | 22.31 ms | 24 ms | 44.55 | 24.26 ms | 1 |
| firefox | deck | dense | B | 590,248 | 23.29 ms | 25 ms | 42.79 | 24.26 ms | 6 |
| firefox | deck | dense | C | 745,600 | 24.36 ms | 26 ms | 40.89 | 30.3 ms | 18 |
| firefox | deck | boss | A | 474,034 | 20.34 ms | 22 ms | 49.07 | 24.26 ms | 0 |
| firefox | deck | boss | B | 590,248 | 21.32 ms | 23 ms | 46.59 | 24.26 ms | 0 |
| firefox | deck | boss | C | 745,600 | 22.42 ms | 24 ms | 44.34 | 24.26 ms | 3 |
| firefox | fhd | dense | A | 981,342 | 26.75 ms | 29 ms | 37.28 | 30.32 ms | 81 |
| firefox | fhd | dense | B | 1,145,760 | 30.77 ms | 33 ms | 32.43 | 36.38 ms | 158 |
| firefox | fhd | dense | C | 1,358,640 | 34.92 ms | 37 ms | 28.63 | 36.38 ms | 142 |
| firefox | fhd | boss | A | 981,342 | 24.28 ms | 26 ms | 41.24 | 30.3 ms | 17 |
| firefox | fhd | boss | B | 1,145,760 | 27.95 ms | 31 ms | 35.68 | 30.32 ms | 112 |
| firefox | fhd | boss | C | 1,358,640 | 32.49 ms | 35 ms | 30.74 | 36.38 ms | 152 |

**How to read this.** Playwright's headless browsers here rasterise the canvas in software, on a desktop CPU shared with nothing else. The absolute numbers are therefore not Steam Deck numbers. The comparison between treatments on the same machine is the result.

- **Pixels drive the cost.** The canvas backing store follows its CSS size (`src/rendering/canvas.js`), so C draws 57% more pixels than A at 1280 × 800.
- **1280 × 800.** Chromium's JavaScript time per frame barely moves (11–13 ms), but its frame rate falls as rasterisation grows: dense cup 58.4 → 53.2 → 50.4 fps for A → B → C. Firefox rasterises inside the frame: 22.3 → 23.3 → 24.4 ms and 44.6 → 42.8 → 40.9 fps.
- **1920 × 1080.** Every treatment is already below 60 fps in this software setup (A 37–44 fps). C costs a further 18–26%.
- **Gameplay at lower frame rates.** The simulation steps by the measured frame interval, clamped as today. A lower frame rate reduces smoothness, as on any slower device, but does not change the rules. The determinism probe shows that the treatments themselves change nothing at the same frame rate.
- **What the Deck evaluation should check.** The Deck's browser composites with its GPU, so whether C is visibly less smooth than A there is a physical-evaluation question.
- **Mitigation if it is.** Cap the canvas backing store, for example at A's pixel count or 1280 × 800 equivalent, and let CSS scale the image. This is presentation-only and was not done in this research. The existing **Graphics: low** setting is a second lever.

## Screenshots

The screenshots are in `tmp/deck-r1a-evidence/captures/`:

- **Path pattern:** `<engine>/<viewport>/<treatment>-<scene>.png`.
- **Scenes:**
  - `title`, `guide`, `ready`
  - `ordinary`, `dense`, `precision`, `powerups`
  - `boss-intro`, `boss-fight`, `boss-warning`, `steepini`
  - `paused`, `tea-break`, `reading`, `gameover`
- **Viewports:** `deck` (1280 × 800), `hd` (1280 × 720), `wxga` (1440 × 900), `fhd` (1920 × 1080), `xga` (1024 × 768), `phone` (Pixel 7) and `phone-land`.
- **Engines:** Chromium covers every viewport; Firefox covers `deck` and `fhd`.
- **Keyboard captures** are in `<engine>/deck-keyboard/` and `<engine>/fhd-keyboard/`.

The [gallery](STEAM_DECK_LAN_GUIDE.md#scenes-that-take-long-to-reach) shows the 1280 × 800 set on the Deck at native size.
