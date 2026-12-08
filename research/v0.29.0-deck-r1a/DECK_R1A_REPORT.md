# DECK-R1A: Handheld presentation and controller UX research

**Status:** research complete. Stopped at the owner evaluation checkpoint. No treatment is selected.

**Candidate:** game build `c9df264` on `research/v0.29.0-deck-r1a`, built on the accepted DECK-R1 candidate `fc9aa79`. Later commits change only the release test inventory and documents; the build at the branch head is byte-identical. An earlier freeze, `5b8ab38`, was superseded because B's menu button stayed at 12 px; its JavaScript bundle is byte-identical to this one.

**Physical evaluation:** `http://192.168.4.40:4080` from the Steam Deck. See the [LAN guide](STEAM_DECK_LAN_GUIDE.md) and the [owner form](HUMAN_ACCEPTANCE.md).

## Summary

The owner accepted DECK-R1 on a physical Steam Deck and asked for three things:

- controller directions first;
- a substantially larger cup;
- a look at moving the upper text into the play field.

DECK-R1A answers all three without touching the simulation.

**1. Prompts follow the input in use.**

- Every remaining keyboard-only prompt now names the controller button while a pad is in use, and the on-screen control on touch.
- Keyboard copy is unchanged. Keyboard and controller instructions appear together only on the title, before any input.
- See the [controller UX audit](CONTROLLER_UX_AUDIT.md).

**2. Three playable treatments share one HUD implementation.**

At 1280 × 800 with a cup in play, the rim measures:

| Treatment | What changes | Rim diameter | Share of screen height | Change from A | Play area |
| --- | --- | --- | --- | --- | --- |
| A · Current | Accepted DECK-R1 layout | 511.5 px | 63.9% | — | — |
| B · Expanded cup | Header folded into a compact tray | 570.9 px | 71.4% | +11.6% | +24.6% |
| C · Immersive tabletop | Score, progress and power-ups move into the table's corners during play | 641.4 px | 80.2% | +25.4% | +57.2% |

- **Legibility.** B and C raise the smallest HUD text at 1280 × 800 from 10 px to 13 px. Valve asks that the smallest character be at least 9 px tall at 1280 × 800. A's 10–11 px labels set capitals of roughly 7–8 px.
- **Obstruction.** No HUD element enters the spoon's envelope in any treatment or captured scene.

**3. The simulation is untouched.**

- The same scripted game, driven through real keyboard and Gamepad API input, ends in the same state and event stream in every treatment and viewport.
- Every sampled point of the cup still reaches the canvas.
- Every visible control still receives its tap.

**Recommendation (subject to the owner's physical Deck evaluation).**

- Adopt C's rule as a compact-responsive default:
  - corner cards during play when the screen is landscape, at least 3:2 and at least 560 px tall, and no on-screen touch rail is shown;
  - B's compact tray elsewhere in landscape;
  - the existing portrait layout on phones.
- Use no device detection. Retire A's tall header in landscape.
- If the Deck evaluation finds C's change between cups distracting, B is the conservative choice. It keeps one stable layout and still gives a 12% larger cup.
- **Smoothness.** C draws 57% more canvas pixels than A. In software-rasterised headless Chromium at 1280 × 800, a dense cup fell from 58.4 fps in A to 50.4 fps in C. Check it on the Deck's GPU. If C is visibly less smooth, capping the canvas backing store is a presentation-only fix.

[Measured comparison](HANDHELD_PRESENTATION_COMPARISON.md) · [Test results](DECK_R1A_TEST_RESULTS.md)

## Scope and stop conditions

| Condition | Status |
| --- | --- |
| Preserve the accepted DECK-R1 candidate and its evidence | `fc9aa79` and the R1 worktree `tmp/v0.29.0-deck-r1` were not modified. R1A works in its own worktree `tmp/v0.29.0-deck-r1a`. |
| No merge, version bump, release or Pages deployment | None. The branch is local, with commits only on `research/v0.29.0-deck-r1a`. The app still reports v0.28.0. |
| No production offline packaging | None. The Deck comparison is served over the LAN from a frozen `dist`, read-only. |
| No final treatment before owner evaluation | A remains the default everywhere. B and C appear only with `?layout=` or `?compare`, which are evaluation parameters excluded from analytics. |
| Gameplay unchanged | No changes to logical dimensions, collision, spoon speed, enemies, hazards, weapons, Precision Streak, Saucer Carom, bosses, scoring, checkpoint schema, audio or controller mappings. See [Gameplay preservation](#gameplay-preservation). |

## 1. Controller-first instructions

The game already records the active input in `body[data-input-source]`. DECK-R1 used it for the Field Guide, Tea Break key rows, captions, choice keycaps and Training copy.

DECK-R1A routes every remaining prompt through one module, [inputPrompts.js](../../src/ui/inputPrompts.js):

- the canvas Ready, Paused and game-over lines;
- the skip and back lines for bosses, The Daily Grind, the Mycelium Manager and Hot Chocolate Havoc;
- the main-button suffixes "(P)", "(1 / 2)" and "(1 / 3)";
- the Havoc flame hint;
- the menu button.

It also:

- adds a Training hint for D-pad access;
- hides the touch-only Easy Touch paragraph while a pad is in use;
- puts keycap glyphs on the Milk and Sugar indicators in B and C;
- adds the Controller column to the README.

The [audit](CONTROLLER_UX_AUDIT.md) lists every surface, with before and after text for each input.

Two naming points are left to the owner:

- The X action is **Sugar** in all player-facing copy, matching the HUD and Field Guide. The R1 mapping documents call it **Multishot**.
- X or R1 remains the open R1 question.

## 2. Gameplay space at 1280 × 800 (treatment A)

| Measure | Value |
| --- | --- |
| Viewport | 1280 × 800, DPR 1 |
| Header: brand, controller guide, sound, menu | 57 px |
| Resource tray and status line | 85 px at y = 65 |
| Play field | From y = 150 to the bottom edge. The canvas is 743 × 638 at x = 268.5, y = 150. |
| Rendered cup | Rim 511.5 px (63.9% of the height). Porcelain 575 px. The spoon envelope (the spoon's outermost travel) is about 601 px. |
| Unused space | 268 px gutters on each side of the canvas, beside a cup that is bounded by height, not width |
| HUD text | 10–11 px, which gives capitals of about 7–8 px. That is below Valve's 9 px guidance for 1280 × 800. |
| Obstruction | None. The HUD sits above the canvas. |
| Away from play | Ready, reading and game over draw the cup unzoomed (camera 1.0): rim 347.7–372.7 px. Paused, Tea Break and boss entrances keep the play zoom, but the action dock below the canvas shrinks it: rim 466.6 px. |

The cup is limited by height. The header and tray take 150 px, almost a fifth of the screen. Meanwhile 536 px of width sits empty beside the cup.

Enlarging the cup without changing the simulation therefore means giving it vertical space. The options are:

1. Fold the header into the tray (B).
2. Move the tray's information into the empty side gutters, beside or over the table's corners (C).

The renderer scales the canvas with CSS (`min(100cqw, 100cqh·920/790)`). The camera zoom, logical arena and collision geometry are unchanged.

## 3. The treatments

All three use the same DOM, HUD code and update path. A treatment is a `body[data-layout]` attribute plus [deck-r1a.css](../../styles/deck-r1a.css).

- **A · Current.** The DECK-R1 candidate, untouched by the new stylesheet.
- **B · Expanded cup.** Landscape only; portrait phones are unchanged.
  - The header is reduced to sound and menu buttons in the tray's top-right.
  - The brand and the redundant header controller guide are hidden.
  - The tray becomes one 40 px row with 13 px labels, 17 px values and a 15 px score.
  - Milk and Sugar carry keycaps for the input in use: L2 and X (or R1), or Q and E.
  - The tray height is fixed, so the cup does not resize when a boss replaces the normal cells.
  - Boss attack warnings get an amber highlight in the status line.
- **C · Immersive tabletop.** While a cup is in play on a landscape screen of at least 3:2 and 560 px height, with no touch rail, [layout.js](../../src/ui/layout.js) moves the existing HUD nodes into four corner cards over the table:
  - **top left:** cup condition, score and mode;
  - **top right:** cup or boss progress, boss scalds, boss status and the warning cue;
  - **bottom left:** Milk;
  - **bottom right:** Sugar, the main button when it is needed, and an **R2 / Space Steam** chip.

  The canvas then fills the height. Card text scales with the viewport (13–20 px). "DEFEND THE RIM", which merely repeats the play state, is hidden while it is the status. The Precision badge and boss health bars are already drawn on the canvas beside the cup, so they need no move.

  Between cups (ready, reading, game over), in Training, on narrower screens and when the touch rail is shown, the nodes return to their original places and C uses B's tray. A visually hidden copy keeps the live-region announcements throughout.

The comparison switch is the title's **Layout** button and Tea Break's **Presentation** setting. It appears only with `?compare` or `?layout=` and is remembered per origin. The published site cannot show it.

## 4. Responsive strategy

| Context | Typical CSS viewport | C's rule gives | Notes |
| --- | --- | --- | --- |
| Steam Deck, handheld | 1280 × 800 (16:10) | Corners, rim 641 px (+25%) | The target |
| Steam Deck docked to a TV | 1280 × 720 or 1920 × 1080 | Corners, rim 577 px or 866 px | Cards scale with height and read well from a sofa (screenshots) |
| Desktop browser | 1440 × 900, 1920 × 1080 | Corners (+22%, +18%) | Same rule |
| Other 16:9 / 16:10 handhelds (Windows or Android) | 1280 × 720 to 1707 × 1067 | Corners | No detection needed |
| 4:3 or 5:4 windows and tablets | 1024 × 768 | B tray, rim 546 px (+12%) | At 4:3 the top-left card would cover the Precision badge |
| Small or short windows | under 841 × 561 | B's folded header | The compact tray sizing waits for room |
| Phone, landscape | 863 × 360 class | B's folded header, rim 224 px (+21%) | Corners stay off: too short, and the touch rail is shown |
| Phone, portrait | 412 × 839 class | Unchanged | Landscape-only rules |

The options considered:

| Option | For | Against |
| --- | --- | --- |
| Universal: one presentation everywhere | Simplest to test | Must use B everywhere, because C needs room. That leaves the Deck's extra 12% cup diameter (25% area) unused. |
| **Compact-responsive: presentation follows the space available** | The largest cup wherever it fits and one code path. Already implemented as C with B's fallback. Uses CSS media queries and the existing on-screen controls state, never the user agent. | The HUD re-arranges between cups. The owner's Deck evaluation should judge whether that is acceptable. |
| Selectable: a player setting | Personal choice | A permanent three-way test matrix and a setting most players never find. Justified only if the evaluation splits, for example as an "Auto / Classic" accessibility choice. |

**Recommendation.** Compact-responsive with C's rules, pending the owner's evaluation. It is not one implementation per device: it is the existing HUD, re-parented when CSS says the space exists. Steam Deck user-agent detection is neither needed nor used; the same screen size, aspect and input state decide everywhere. Retain `?layout=` for evaluation until the decision is made.

## Gameplay preservation

- **Sources.** The diff from `fc9aa79` touches the following, and nothing under `src/core`, `src/gameplay` or `src/input`:
  - `src/ui/*`: prompt text, layout and resource attributes;
  - `src/rendering/*`: prompt strings only;
  - `index.html`;
  - one new stylesheet;
  - `src/main.js`: wiring;
  - `src/analytics/tracker.js`: the two evaluation parameters are excluded.
- **Viewport reads.** The only viewport read near input is the cosmetic touch ring. Easy Touch gestures use relative CSS-pixel distances on the canvas, so a larger canvas cannot change their meaning.
- **Determinism.** A scripted, aimed game is played through real keyboard events, and separately through a Gamepad API pad, on Playwright's fake clock. It covers 33 s of game time per run: the whole first cup (16 leaves), its reading, and into the second cup. An earlier unaimed run on the pre-freeze build (`tmp/deck-r1a-evidence/probe-smoke/`) also matched in all 30 Chromium runs through a game over and a fresh pot.
  - It ends in identical state and event-stream hashes in every treatment and viewport (Chromium: 5 viewports × 3 treatments × 2 inputs; Firefox: 2 × 3 × 2).
  - C's DOM move does not alter controller focus or input timing.
- **Input accuracy.** In every treatment and viewport, including touch phones:
  - every sampled point of the cup disc hits the canvas;
  - every visible on-screen control, header button and dock button receives a tap at its centre.
- **Mappings and audio.** Controller thresholds and mappings are unchanged, as are audio and the checkpoint schema. The full release gate passes: lint, 1284/1284 unit tests, and 798/798 first-attempt browser tests in Chromium, Firefox and mobile Chromium. See the [test results](DECK_R1A_TEST_RESULTS.md).

## Performance

The canvas backing store follows its CSS size, so larger cups cost more pixels. At 1280 × 800, A uses 743 × 638 px (474k), B 829 × 712 px (590k) and C 932 × 800 px (746k).

The [frame-cost probe](HANDHELD_PRESENTATION_COMPARISON.md#performance) results are in the comparison document. They show the following.

- **JavaScript time.** It barely changes between treatments (Chromium 11–13 ms per frame at 1280 × 800).
- **Rasterisation.** The extra pixels cost frame rate. In a dense cup, Chromium ran A at 58.4 fps, B at 53.2 fps and C at 50.4 fps; Firefox ran 44.6, 42.8 and 40.9 fps.
- **At 1920 × 1080.** C costs 18–26% compared with A.
- **Gameplay.** A lower frame rate makes play less smooth, but it does not change the rules.
- **The proxy.** Software-rasterised headless browsers are a pessimistic proxy. The Deck's GPU-composited browser should be judged in the physical evaluation.
- **If smoothness suffers.** Capping the backing store, for example at A's pixel count, keeps C's larger cup at lower cost. The existing **Graphics: low** setting is a second lever.

## Physical Deck evaluation

- **Host.** A temporary HTTPS host on the PC serves the frozen build read-only to the Deck's browser. The Gamepad API needs a secure context. Plain LAN HTTP is not one: measured in Chromium 156 and Firefox 157, `isSecureContext` is false over plain HTTP and true over the self-signed HTTPS address.
- **Addresses.** The plain address `http://192.168.4.40:4080` forwards to `https://192.168.4.40:4443/Steeped-in-Trouble/?compare`. The certificate is accepted once.
- **Screenshot viewer.** `https://192.168.4.40:4443/r1a-gallery/` shows every compared scene at the Deck's exact pixel size, including Kettleby and Steepini, which take long to reach in play.
- **What the Deck needs.** Nothing beyond the browser: no USB, file copy, SSH or developer tools.
- **Owner form.** [HUMAN_ACCEPTANCE.md](HUMAN_ACCEPTANCE.md) scores A, B and C on:
  - cup size;
  - visibility;
  - HUD readability;
  - controller instruction clarity;
  - boss warning readability;
  - clutter;
  - comfort;
  - smoothness;
  - entertainment.

## Risks and limitations

- **Hardware.** The research ran on Windows in Chromium 156 and Firefox 157, with a simulated standard gamepad. The physical Deck, its browser, the TV and the GPU are the owner's evaluation.
- **C's between-cup change.** When a cup ends, the information moves from the corners to the tray and back when the next cup begins. It is deliberate, because the reading and game-over panels need the corners, but it is a judgment the Deck evaluation should make.
- **Scalds counter.** The canvas draws its own Scalds tally at the bottom-left during boss fights in every treatment. C also shows Scalds in the top-right card. This duplicate already exists in A, which shows Scalds in the tray.
- **Test-generated images.** The full release browser matrix regenerates 30 tracked reference images under `docs/images/`. They were archived with the gate evidence, restored, and are not part of the commits.
- **Certificate.** Delete `tmp/deck-r1a-evidence/lan-cert/` after the evaluation.

## Evidence

The evidence is in `tmp/deck-r1a-evidence/`:

- `candidate-c9df264/`: the frozen dist and SHA-256 list;
- `superseded-5b8ab38/`: the earlier freeze, its captures and its stopped probe logs;
- `captures/`: screenshots and `measurements.json`, for controller, keyboard and touch;
- `input-probe-*.json`;
- `perf-probe.json`;
- `baseline-probe/`: the R1 build;
- `lan-context.json`;
- `gallery/`;
- the LAN request log.

Harnesses are in this folder:

- [capture.mjs](capture.mjs)
- [input-probe.mjs](input-probe.mjs)
- [perf-probe.mjs](perf-probe.mjs)
- [check-lan-context.mjs](check-lan-context.mjs)
- [lan-server.mjs](lan-server.mjs)
- [build-gallery.mjs](build-gallery.mjs)
- [summarize.mjs](summarize.mjs)
