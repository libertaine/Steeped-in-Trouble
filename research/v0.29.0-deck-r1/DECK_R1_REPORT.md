# Steeped in Trouble DECK-R1 integration report

**PASS WITH DOCUMENTED LIMITATIONS. Ready for the physical Steam Deck owner playtest.**

| Identity | Value |
| --- | --- |
| Approved production baseline | v0.28.0 Trouble Brewing at `ee1393dc59eeb588cf40135a31523aa018ebb487` |
| Accepted research parent | `research/v0.29.0-deck-r0` at `dd49067b85bef02597c6ea18ec9160d54abb9c5b` |
| Exact playable candidate | `fc9aa797c7a4e6cac496455df9e886a9ed9faa39` |
| Isolated branch and worktree | `feature/v0.29.0-deck-r1` in `D:\Projects\Steeped-in-Trouble\tmp\v0.29.0-deck-r1` |
| Owner build | [Single-file browser playtest](../../tmp/deck-r1-evidence/portable/Steeped-in-Trouble-DECK-R1-fc9aa797c7a4.html) |
| Owner build SHA-256 | `c0d788a9d99e170528ad55a5b6fae5ae7f9438499e0d8a593fc190b0c2452664` |

DECK-R1 connects standard gamepads to the existing cup and menu paths. It supports binary steering, analog trigger hysteresis with manual Steam hold and release, and one-shot Milk and Multishot. X is the provisional default, and `?multishot=r1` enables the comparison for one visit. Controller ownership keeps movement and manual fire on a single source. Hot connection, disconnect, focus/visibility loss, a frame gap and explicit host power signals all feed the neutral gate. Losing the active controller during play pauses the cup or encounter. A neutral controller can deliberately resume. [Mapping and thresholds](CONTROLLER_MAPPING.md)

Controller focus traverses native buttons, selects and details. A and B drive the title, guide, training, settings, choices, battle transitions, confirmation and restart. Tea Break scrolls to the focused control and the Guide restores focus on return. Return to Title preserves access to the in-memory pot. Only deliberate input activity switches prompts. The existing Chill/Arcade modes provide pre-cup difficulty selection. Touch capability and primary presentation are independent of which input source last acted. Saved preferences and checkpoint Auto Steam survive the controller transition. [Navigation matrix](CONTROLLER_NAVIGATION_MATRIX.md)

## Changes from v0.28.0

- Production input and app wiring live under `src/input/` and `src/main.js`. The timing loop passes its existing animation timestamp to the input lifecycle. Native controller input dispatches the established v0.28.0 actions and uses that baseline's movement, weapons, scoring, resources, RNG, bosses and Schema 8 checkpoints.
- Production presentation changes include modal focus and scrolling, a controller mode picker in fresh onboarding, a Tea Break return-to-title action, and source-specific prompts in the HUD, training, guide and settings. `index.html`, `styles/main.css` and the associated `src/ui/` modules contain these changes. Title artwork, colors, renderer and production version retain the v0.28.0 assets and identity.
- Production audio changes retain the existing Web Audio buses and voices. Native pads can request audio start, wake or mute, and an autoplay-blocked context no longer schedules silent notes while suspended. The browser still controls activation. The production analytics policy excludes R1 evaluation URLs, and the local file skips the analytics import.
- `tests/unit/gamepad.test.js`, `tests/browser/controller*`, the focused boss and tabletop additions, and the release inventory update are retained qualification code. The production build remains under `dist/`. `research/v0.29.0-deck-r1/`, the single-file packager, the probe, and the generated playtest and evidence in `tmp/deck-r1-evidence/` are research deliverables. The accepted R0 files, diagnostic code, feasibility prototypes and original 11 raw evidence files remain in the R0 worktree.

Review inputs were all eight R0 documents, the raw diagnostic and live-engine sandbox, the adapter and research checks, the Electron and policy feasibility code, and the retained JSON and presentation captures. The R0 observations about touchscreen defaults, manual Steam, below-fold settings and secure-context Gamepad access were carried forward. The R3B independent findings revise the earlier installer reuse recommendation. [Accepted R0 report](../v0.29.0-deck-r0/DECK_R0_REPORT.md) · [Packaging risk ledger](OFFLINE_PACKAGING_RISK_LEDGER.md)

## Owner checkpoint

Lint and the production build passed. All 1,276 release unit tests and all 786 browser cases passed on the candidate. The browser run recorded 297 Chromium, 297 Firefox and 192 mobile Chromium first-attempt passes. The local browser checks use injected standard gamepad samples. The portable file booted offline in both desktop browsers. Default Chromium and Firefox required one trusted gesture before Web Audio started. Permissive Chromium started music and effects with controller input alone. [Test results](DECK_R1_TEST_RESULTS.md)

Transfer the one HTML file, open it directly in a Deck browser and use a native gamepad Steam Input layout. Physical enumeration, feel, device sleep/wake, audio, readability and enjoyment are pending the owner form. [Steam Deck test guide](STEAM_DECK_TEST_GUIDE.md) · [Unfilled acceptance form](HUMAN_ACCEPTANCE.md)

After owner acceptance and separate authorization, build an Electron feasibility candidate with a stable game origin and controller-only Web Audio. Use the explicit host suspend/wake interface and prove real SteamOS controller and audio recovery. Qualify installation, rollback, save transfer, runtime network behavior and staging against the ledger before calling an installer ready. DECK-R1 ends at the owner checkpoint on its isolated local branch.
