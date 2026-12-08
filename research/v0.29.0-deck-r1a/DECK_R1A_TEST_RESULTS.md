# DECK-R1A qualification evidence

- **Game build:** `c9df264`, frozen in `tmp/deck-r1a-evidence/candidate-c9df264/` with `dist.sha256`. Later commits add only the release-inventory count and documents.
- **Host:** Windows x64, Node `24.22.1`, Playwright Chromium `156.0.8078.4` and Firefox `157.0`.
- **Input:** a simulated W3C standard gamepad, the same mock as the DECK-R1 suites, plus real keyboard events and Playwright touch emulation.

## Results

The release gate ran at the branch head `83b6910`. Its build is byte-identical to the frozen `c9df264` dist: all six SHA-256 sums match `candidate-c9df264/dist.sha256`. Evidence is in `tmp/deck-r1a-evidence/83b6910-release-01/`.

| Check | Result | Evidence |
| --- | --- | --- |
| ESLint | Pass, exit 0 | `lint.log` |
| Release unit gate | 1284/1284, zero skips or todos | `unit.log`, `unit.json` |
| Production build | Pass, six files identical to the frozen candidate | `build.log`, `dist-sha256.csv` |
| Release browser matrix | 798/798 first-attempt passes in 40.4 min, with retries off and flaky tests treated as failures: Chromium 303/303, Firefox 303/303, mobile Chromium 192/192. Includes the six new presentation tests. | `browser.log`, `html/` |
| Captures, 7 viewports × A/B/C | 405 controller and touch captures plus 144 keyboard captures; 0 failures, 0 page errors | `captures/` |
| Determinism and input accuracy | 42 runs: identical hashes across treatments, viewports and engines; 0 cup misses and 0 control failures in 27 hit tests | Below |
| Controller-only switching | Title **Layout** button and Tea Break **Presentation**: reached and changed with the D-pad and the left stick on a simulated pad at 1280 × 800; 0 page errors. The press counts are in the [LAN guide](STEAM_DECK_LAN_GUIDE.md#switch-between-a-b-and-c). | `controller-switch-probe/` |
| LAN secure context | Plain HTTP over the LAN: `isSecureContext` false in Chromium 156 and Firefox 157. Self-signed HTTPS: true in both. | `lan-context.json` |
| Frame cost | Recorded for A/B/C at 1280 × 800 and 1920 × 1080 in both engines; see the [comparison](HANDHELD_PRESENTATION_COMPARISON.md#performance) | `perf-probe.json` |
| Physical Steam Deck | **Pending: owner evaluation** | [HUMAN_ACCEPTANCE.md](HUMAN_ACCEPTANCE.md) |

As before, the browser matrix rewrote 30 tracked reference images under `docs/images/` (days, reading and Tea Break, Training Cup). Copies are kept in `83b6910-release-01/regenerated-docs-images/`. The tracked originals were restored.

## Determinism and input accuracy

Generated from `tmp/deck-r1a-evidence/input-probe-chromium.json` and `input-probe-firefox.json` ([input-probe.mjs](input-probe.mjs)).

- **Reference.** Treatment A at 1280 × 800 with the same input.
- **Viewports.** Chromium: 1280 × 800, 1280 × 720, 1024 × 768 (C falls back to B), 1440 × 900 and 1920 × 1080. Firefox: 1280 × 800 and 1920 × 1080.
- **Hit tests.** They add a Pixel 7 in portrait and landscape with touch.

### Determinism and input accuracy (chromium)

200 segments × 10 frames = 33.3 s of game time per run. Runs: 30; mismatches against A at 1280×800: 0. Hit tests: 21; cup misses: 0; control failures: 0; runs with page errors: 0.

| Input | Runs | Views × treatments | Final state hash | Event-stream hash | Events | End state | All match |
| --- | --- | --- | --- | --- | --- | --- | --- |
| keyboard | 15 | 5 × 3 | f3b7ae1e53d749ae | 8797f059ac69c8a7 | 161 | playing, cup 2, score 255, lives 3 | yes |
| pad | 15 | 5 × 3 | 05d80074380d3c03 | 90a919dd27ff2f35 | 111 | playing, cup 2, score 160, lives 3 | yes |

Cup points sampled: 2289; control centres tapped: 72.

### Determinism and input accuracy (firefox)

200 segments × 10 frames = 33.3 s of game time per run. Runs: 12; mismatches against A at 1280×800: 0. Hit tests: 6; cup misses: 0; control failures: 0; runs with page errors: 0.

| Input | Runs | Views × treatments | Final state hash | Event-stream hash | Events | End state | All match |
| --- | --- | --- | --- | --- | --- | --- | --- |
| keyboard | 6 | 2 × 3 | f3b7ae1e53d749ae | 8797f059ac69c8a7 | 161 | playing, cup 2, score 255, lives 3 | yes |
| pad | 6 | 2 × 3 | 05d80074380d3c03 | 90a919dd27ff2f35 | 111 | playing, cup 2, score 160, lives 3 | yes |

Cup points sampled: 654; control centres tapped: 12.

- **Same hashes in both engines.** Chromium and Firefox produced identical hashes for the same input: the scripted game is engine-independent as well as layout-independent.
- **Pre-freeze run.** An earlier run of 120 segments without aiming, on the pre-freeze build, matched in all 30 Chromium runs through a game over and a fresh pot: `tmp/deck-r1a-evidence/probe-smoke/input-probe.json`.

## Interpretation

- **Determinism.**
  - Each probe run plays one seeded game through the page's real input listeners and frame loop. Playwright's fake clock delivers identical 16 ms frames.
  - The script steers toward the outermost leaf, fires, and pours Milk and Sugar on a schedule. It confirms readings, choices and game over, and releases everything regularly, as a player does.
  - Its decisions read only the game state at segment boundaries, so identical states imply identical inputs.
  - A treatment or viewport that changed anything the simulation sees would change the final state or event hash. None did.
- **Input accuracy.**
  - Gestures and taps are read on the canvas element. Every sampled point of the cup disc (centre, 35%, 70% and 98% of the rim radius, every 10°) must hit the canvas.
  - Every visible on-screen control, header button and dock button must receive its own centre tap.
  - This covers C's corner cards. They have `pointer-events: none` except for the dock.
- **Presentation measurements.**
  - Measured in the page from the canvas rectangle and the renderer's logical geometry: arena height 790, rim 273, porcelain 307, spoon envelope about 321, play camera 1.16.
  - Chromium and Firefox agree to 0.1 px.
- **What is not covered here.** The physical Steam Deck, its browser and GPU, Steam Input, a TV, and human judgement of readability, comfort and fun. These are the [owner evaluation](HUMAN_ACCEPTANCE.md).

## Failed attempts and corrections

| Evidence | Observation and disposition |
| --- | --- |
| Lint, first run | The new research scripts used Node globals without the repository's `node:` imports. They were fixed as in DECK-R1. |
| Capture iteration 1 | C's Sugar value wrapped ("1/ 2"). B's L2 keycap sat beside the Sugar icon. B's tray grew in boss phases, shrinking the cup mid-session. C's keycap did not scale at 1080p. All four were corrected; B's tray height is now fixed. |
| Capture iteration 2 (`tmp/deck-r1a-evidence/iter-02`) | The minimum-text audit found 12 px labels in B and C and 11.9 px in C at 1280 × 800. B's boss warning was not highlighted, because the selector expected the cue inside the tray while it sits in the next row. Both were fixed. |
| Input probe, first attempt | Wrapping `drainEvents` on the debug game recursed: the session Proxy delegates at call time. Events are now recorded at `effects.handle`. |
| Input probe, pad runs stayed at Ready | The script never returned the stick to neutral, so the controller stayed disarmed after its first action, as designed. The script now releases everything regularly and starts the cup with a clean A press. |
| Superseded freeze `5b8ab38` (`superseded-5b8ab38/`) | Its captures showed B's menu button still at 12 px: the base `#menuBtn` rule outranked the tray rule. `c9df264` fixes the specificity. All captures and probes were rerun on `c9df264`. Its JavaScript bundle is byte-identical to `5b8ab38`'s. |
| Screenshot-writing browser suites | The days, reading and Tea Break, and Training Cup suites rewrite tracked images under `docs/images/` when run: five in a targeted run, 30 in the full matrix. The images were restored before each commit and are not part of this work. |

## Reproduction

From the worktree `D:\Projects\Steeped-in-Trouble\tmp\v0.29.0-deck-r1a`, at `c9df264` or later:

```powershell
$env:PATH = "D:\Projects\_tools\node-v24.22.1-win-x64;$env:PATH"
npm.cmd ci
npm.cmd run lint
npm.cmd run test:unit:release
npm.cmd run build
# in a second terminal: serve the build (or a frozen copy) for the research harnesses
node node_modules/vite/bin/vite.js preview --host 127.0.0.1 --port 4411 --strictPort
$base = 'http://127.0.0.1:4411/Steeped-in-Trouble/'
node research/v0.29.0-deck-r1a/capture.mjs --base $base --out tmp/r1a-repro/captures
node research/v0.29.0-deck-r1a/capture.mjs --base $base --out tmp/r1a-repro/captures --input keyboard --views deck,fhd
node research/v0.29.0-deck-r1a/input-probe.mjs --base $base --engines chromium --segments 200 --out tmp/r1a-repro/input-probe-chromium.json
node research/v0.29.0-deck-r1a/input-probe.mjs --base $base --engines firefox --segments 200 --out tmp/r1a-repro/input-probe-firefox.json
node research/v0.29.0-deck-r1a/perf-probe.mjs --base $base --engines chromium,firefox --out tmp/r1a-repro/perf-probe.json
node research/v0.29.0-deck-r1a/summarize.mjs --evidence tmp/r1a-repro
$env:PLAYWRIGHT_PORT = '4198'
$env:PSExecutionPolicyPreference = 'RemoteSigned'
npm.cmd run test:browser:release -- --output tmp/r1a-repro/results
```
