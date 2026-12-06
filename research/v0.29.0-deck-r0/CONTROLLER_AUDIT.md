# Steeped in Trouble v0.29.0 — Controller & Complete Handheld Navigation Audit (DECK-R0)

**Baseline audited:** Steeped in Trouble `v0.28.0 — Trouble Brewing` (`ee1393dc59eeb588cf40135a31523aa018ebb487`).
**Scope:** Complete source-level audit of existing input handling, root-cause determination of preliminary physical Steam Deck observations, ergonomic and mechanical evaluation of the candidate Steam Deck controller layout, and screen-by-screen controller-only navigation review.

---

## 1. Root-Cause Diagnosis: Preliminary Physical Steam Deck Test

During preliminary testing of `v0.28.0` on a physical Steam Deck, the owner observed:
- The application ran successfully and display presentation looked good.
- Left/right movement worked.
- Milk worked.
- Multishot (Sugar) worked.
- **No working manual Steam button was identified.**

### Definitive Diagnosis Across the Five Hypotheses

| # | Hypothesis | Status | Evidence from `v0.28.0` Source & Steam Deck Behavior |
|---|---|---|---|
| 1 | **Missing application mappings** | **PRIMARY ROOT CAUSE (CONFIRMED)** | Exhaustive audit of `src/` confirms **zero Gamepad API code exists** anywhere in Steeped in Trouble `v0.28.0`. Neither `navigator.getGamepads()`, `gamepadconnected`, nor `gamepaddisconnected` appears anywhere in the codebase. `src/input/controls.js` (296 lines) listens strictly to `keydown`/`keyup`, pointer events, and Easy Touch cup gestures (`src/input/gestures.js`). Native W3C gamepad signals (`R2`, `L2`, `R1`, `A/B/X/Y`, analog sticks, D-pad, `Menu`) are completely unread. |
| 2 | **Steam Input configuration (Keyboard emulation)** | **EXPLAINS WHY MOVEMENT, MILK & SUGAR WORKED** | Because `v0.28.0` has no Gamepad API support, the **only** path by which Left/Right movement, Milk, and Multishot worked on the Deck was **Steam Input keyboard emulation** (Steam's default **Web Browser** or **Desktop** layout). Those layouts bind the Left Stick / D-pad to keyboard **Arrow keys (`←`, `→`, `↑`, `↓`)**. In `src/input/controls.js` (lines 19–34), `ArrowLeft`/`ArrowRight` steer the spoon, **`ArrowUp` pours Milk (`MILK_KEYS`)**, and **`ArrowDown` fires Sugar (`SUGAR_KEYS`)**! Meanwhile, manual Steam is bound exclusively to **`Space`** (`KEY_BINDINGS.Space = 'fire'`), which default Steam Web Browser / Desktop layouts do **not** bind to `R2` (which emits Left Mouse Click) or `A` (which emits `Enter`). Clicking the canvas with `R2` does not fire Steam. |
| 3 | **Browser / Flatpak controller-access limitations** | **SECONDARY PREREQUISITE (NOT YET TRIGGERED IN v0.28.0, BLOCKS BROWSER GAMEPAD API)** | As established in Mini Drifters DECK-R0/R2 against live Flathub manifests, `com.google.Chrome`, `com.microsoft.Edge`, `com.brave.Browser`, and `org.chromium.Chromium` Flatpaks omit `--filesystem=/run/udev:ro`, causing `navigator.getGamepads()` to expose zero pads until overridden. However, **even with `/run/udev:ro` applied and Steam Input set to `Gamepad with Joystick Trackpad`, `v0.28.0` still cannot read any controller button** because Hypothesis 1 (no Gamepad API implementation) is primary. Once native Gamepad support is tested (via our DECK-R0 diagnostic or DECK-R1), `/run/udev:ro` becomes required for Chrome Flatpak (not required for Firefox 158+ Flatpak or standalone Electron). |
| 4 | **Trigger-axis vs. digital-button interpretation** | **NOT ACTIVE IN v0.28.0; DESIGN REQUIREMENT FOR DECK-R1** | Because no Gamepad API code exists in `v0.28.0`, trigger parsing did not cause the missing Steam button. In DECK-R1, Steam Deck controllers exposed through Chromium's W3C `standard` mapping deliver `L2` on `buttons[6].value` (`0.0–1.0`) and `R2` on `buttons[7].value` (`0.0–1.0`), requiring analog press/release thresholds with hysteresis rather than raw `.pressed` polling alone. |
| 5 | **Insufficiently documented existing functionality** | **CONTRIBUTING FACTOR (PLUS HYBRID TOUCH HAZARD)** | The Field Guide (`index.html:268–291`) and Controls & Settings panel document keyboard and touch controls only—never mentioning Steam Deck or controller layouts. Additionally, a subtle **hybrid touchscreen default hazard** exists in `src/main.js:95,117` and `src/input/settings.js:18–26`: `isTouchDevice(window)` checks `maxTouchPoints > 0 || (any-pointer: coarse)`, which evaluates to **`true`** on a Steam Deck's touchscreen! On a fresh browser profile this defaults the game to **`mode: 'chill'`, `touch: 'easy'`, `autoSteam: true`**, while `src/ui/onScreenControls.js` uses `hasPrimaryTouch(window)` (which may hide on-screen buttons if trackpad reports `pointer: fine`). Even if shown, `.easy-steam` is hidden by CSS in Chill Mode (`styles/main.css:500`). Switching to Arcade Mode turns Auto Steam off, leaving `Space` as the sole non-button Steam input. |

**Conclusion:** Application-level native Gamepad API support **is genuinely required** (DECK-R1). A Steam Input configuration alone cannot give Steeped in Trouble native handheld feel, analog trigger hysteresis, controller-specific prompts, or complete controller-only menus without brittle keyboard-emulation compromises.

---

## 2. Comprehensive Audit of Existing `v0.28.0` Input Architecture

### 2.1 Complete Keyboard Mappings (`src/input/controls.js`, `src/ui/*.js`)

| Input Key(s) | Scope / Module | Behavior | Hold vs. Edge |
|---|---|---|---|
| `ArrowLeft`, `KeyA` | `src/input/controls.js:19–25` | Rotate spoon counterclockwise (`held.left`) | Continuous hold; opposite holds cancel (`src/gameplay/player.js:16`) |
| `ArrowRight`, `KeyD` | `src/input/controls.js:19–25` | Rotate spoon clockwise (`held.right`) | Continuous hold; opposite holds cancel |
| `Space` | `src/input/controls.js:24,137–141` | Fire manual Steam (`held.fire` + immediate `commands.fire()`) or Hot Chocolate flame | Press edge + continuous hold (`0.19s` cooldown, `0.1235s` under Golden Spoon); blocked from dismissing Title/Instructions unless focused on secondary button |
| `KeyQ`, `ArrowUp` | `src/input/controls.js:33,145` | Pour Milk (`commands.milk()`) | Fresh press edge (`!e.repeat`) |
| `KeyE`, `KeyS`, `ArrowDown` | `src/input/controls.js:34,146` | Fire Sugar 7-lane multishot burst (`commands.sugar()`) | Fresh press edge (`!e.repeat`) |
| `KeyB` / `KeyN` | `src/input/controls.js:147–148` | Buy +1 Milk (10 Cash) / +1 Sugar (25 Cash) at a ready reading | Fresh press edge (`!e.repeat`), gated by `restockOpen(state)` |
| `Enter`, `NumpadEnter` | `controls.js:149`, `titleScreen.js:38`, `instructionOverlay.js:168` | Confirm / start cup / advance reading (no offer) / skip boss intro / leave outro / activate focused title or overlay button | Fresh press edge; blocked during active play/boss fight/upgrade offer |
| `KeyP` | `src/input/controls.js:150` | Pause / resume in-place (`game.togglePause()`, does **not** open `#teaBreak`) | Fresh press edge |
| `KeyM` | `src/ui/soundToggle.js:23–27,73–77` | Toggle audio mute/unmute globally (capture listener) | Fresh unmodified press edge (`!e.repeat`) |
| `KeyR` | `src/input/controls.js:151` | Restart match from `gameover` | Fresh press edge |
| `Digit1`/`Numpad1`, `Digit2`/`Numpad2`, `Digit3`/`Numpad3` | `src/input/controls.js:28,152` | Pick Upgrade (`1`/`2`), Day choice (`1` Fresh / `2` Keep), or Tea Shortage (`1` Buy / `3` Skip) | Fresh press edge |
| `Escape` | `instructionOverlay.js:177`, `presentation.js:51`, `pot.js:28`, `training.js:53` | Close Tea Break / Confirmation / Field Guide (from Tea Break) / exit Training Cup; nudges primary button on initial Field Guide | Fresh press edge |
| `Tab` / `Shift+Tab` | `titleScreen.js:55`, `instructionOverlay.js:87,191` | Cycle focus inside Title Screen and Instruction Overlay | Press |

### 2.2 Pointer, Touch & Gesture Architecture
- **Classic Touch (`index.html:140–146`):** `[data-hold="left"]`, `[data-hold="fire"]`, `[data-hold="right"]` use `pointerdown`/`pointerup`/`pointercancel`/`lostpointercapture` with `setPointerCapture()`; `#milkBtn` and `#sugarBtn` use `click`.
- **Easy Touch (`index.html:147–152`, `src/input/gestures.js`):** Large steering pads + cup canvas `[data-gestures]` recognizing double-tap (`Milk`) and long-press (`Sugar`, or continuous flame in Hot Chocolate Havoc). Always forces `autoSteam: true` in Chill Mode (`src/input/settings.js:59–62`); shows `.easy-steam` only in Arcade Mode (`styles/main.css:500`).
- **Auto Steam (`src/gameplay/autoSteam.js`):** Pure state-derived automatic Steam targeting for Chill Mode only (`CONFIG.modes.arcade.autoSteamAllowed = false`). Fires down the spoon's current lane when an uncovered leaf, cube, boss valve/bean/memo/root/note/card/cup is aligned. **Intentionally disables Precision Streaks** (`src/gameplay/tabletop.js:30`: `if (state.phase === PHASE.PLAYING && !state.autoSteam)`).

### 2.3 Focus, Visibility, Transitions & Audio Unlock
- **Stale-key protection (`src/input/controls.js:57,111–116,280–283`):** Tracks physically held keys in `down` and marks keys held across modal transitions in `stale` until released. `controls.reset()` runs automatically on every `RESETS` simulation event (`src/main.js:339–350`).
- **Blur & hidden handling (`src/input/controls.js:167–174`, `src/ui/presentation.js:49–50`):** `window.blur` and `visibilitychange === 'hidden'` immediately drop all holds, call `game.pause()`, and prevent Tea Break from auto-resuming when closed.
- **Audio initialization (`src/audio/audio.js:188–220,366–371`, `src/ui/soundToggle.js:19,65–71`):**
  - Sound defaults to **OFF** on first launch (`initialSound` returns `false` unless `steeped-in-trouble:sound === 'on'`).
  - Even when saved as `'on'`, `AudioContext` is created only after a DOM user-gesture event in `GESTURES = ['keydown', 'pointerdown', 'pointerup', 'click', 'touchend']`.
  - **Controller-only gap:** Gamepad API presses do **not** fire any event in `GESTURES`, AND browsers do not count `navigator.getGamepads()` polls as user activation for Web Audio autoplay! Therefore:
    1. In **DECK-R1**, first gamepad button activity must invoke `audio.unlock()`, and the sound toggle must be reachable via controller (Title screen speaker, Tea Break speaker/Settings, and optional `View` shortcut).
    2. In the **standalone Electron edition (DECK-R2)**, Chromium's `autoplay-policy=no-user-gesture-required` removes the browser gesture gate completely so controller-only audio starts reliably with zero mouse/touch interaction (verified empirically in our DECK-R0 Electron feasibility probe!).

---

## 3. Evaluation of the Candidate Steam Deck Controller Layout

### 3.1 Gameplay Mechanics Constraints Checked Before Assignment

Before evaluating bindings, every `v0.28.0` combat and precision mechanic was audited in `src/gameplay/`:

1. **Rim Movement (`src/gameplay/player.js`, `src/config.js:77,85`):** 16 discrete lanes (`22.5°` / `0.3927 rad` per lane), base `turnSpeed = 2.8 rad/s` (~7.13 lanes/sec), scaled by Quick Stir. Opposite holds cancel. `updateStir()` tracks sustained directional turning for **The Silver Tornado** combo.
   - **Recommendation:** Keep movement speed **identical to keyboard (`-1 / 0 / +1` at `turnSpeed(state)`)** past a clean horizontal dead zone (`press: 0.28`, `release: 0.18`). Do **not** scale turn speed proportionally by stick magnitude: proportional slow-turning would break deterministic parity with keyboard/touch, alter Silver Tornado timing, and risk sluggish lane snaps on Maestro Kettleby's 124 BPM beats. Fine single-lane nudges remain effortless via D-pad taps or brief stick flicks.
2. **Manual Steam Firing (`src/gameplay/weapons.js:54–65`, `src/config.js:105`):** `0.19s` cooldown (`0.1235s` with Golden Spoon). Fires immediately on press edge (`commands.fire()`) and repeats while held (`input.fire`).
   - **Precision Streaks (`src/gameplay/tabletop.js:29–71`):** Tracks every manual Steam volley (`!state.autoSteam`) in firing order (`Single` → `Duet` at 6 → `Trio` at 11 → `Cadence` at 16). **A single missed volley resets the streak to 0.**
   - **Saucer Carom (`src/gameplay/tabletop.js:112–134`):** Linked leaf pair (3 lanes apart, 3.2s window); requires an accurate manual Steam dart down the lead leaf's lane.
   - **The Daily Grind Rematches (`src/gameplay/grindPlus.js`):** Gold-diamond beans (**Return to Sender**, 4 dmg + cough) require **manual Steam** (Sugar only crunches them without returning). `backPressure` penalizes mindless trigger-holding by filling a spit dial on clanks; `decoy` jams the real valve if shot!
   - **The Mycelium Manager Rematches (`src/gameplay/managerPlus.js`):** **Reply All** gold envelopes require deliberate Steam (6 dmg + Wave 1 cancel); `satellite` offices require single targeted darts.
   - **Maestro Kettleby (`src/gameplay/kettle.js`):** 100–124 BPM waltz notes (`4x = 2×`, `8x = 3×`, wasted shots halve the chain!) + timed **Cork** counter on open spout (8 dmg). Demands **crisp, low-travel trigger actuation and instant release**.
   - **The Great Steepini (`src/gameplay/magician.js`):** **Heckling** punishes accidental stray Steam darts during cup shuffles (adds a swap and withholds marked cards!). **Pick a Card (Return to Sender)** requires deliberate Steam on the gold-backed card; **Choose!** treats the first dart to hit a cup as the guess.
   - **Hot Chocolate Havoc (`src/core/game.js:396–411`):** Continuous hold of `fire` emits flame to toast marshmallows, with clean release needed to avoid burning.

### 3.2 Candidate Mapping Evaluation & Recommended Thresholds

| Steam Deck Control | W3C Standard Index | Recommended Action | Threshold / Trigger Behavior | Mechanical & Ergonomic Assessment |
|---|---|---|---|---|
| **Left Analog Stick (X)** | `axes[0]` | Spoon movement (CCW / CW) | Press `|x| >= 0.28`, Release `|x| < 0.18` (hysteresis) | Primary steering; prevents minor stick drift from moving the spoon during Steepini guesses or Kettleby rests. Binary `turnSpeed(state)` preserves 100% v0.28.0 balance & determinism. |
| **D-pad Left / Right** | `buttons[14]` / `buttons[15]` | Alternative spoon movement + menu navigation | Digital (`pressed \|\| value >= 0.5`) | Essential for crisp 1-lane Precision Streak & Saucer Carom micro-adjustments and comfortable menu navigation. Opposite stick + D-pad cancel cleanly just like opposite keyboard keys. |
| **D-pad Up / Down** | `buttons[12]` / `buttons[13]` | Menu / dialog focus navigation & accordion scrolling | Digital (`pressed \|\| value >= 0.5`), press edge (+ optional menu repeat) | Strictly menu-only during gameplay; never mapped to Milk/Sugar so menu habits cannot misfire consumables. |
| **R2 (Right Trigger)** | `buttons[7]` | **Manual Steam firing** (tap or hold) | Analog press `>= 0.22`, release `< 0.12` (hysteresis) | **Excellent primary fire.** Right index finger stays dedicated to R2 while left thumb steers freely. `0.22` actuation fires crisply on short taps for Precision Streaks, Saucer Carom, Kettleby 124 BPM waltz notes, and Return to Sender without full-bottoming fatigue, while ignoring `< 0.22` light finger resting (preventing Steepini heckling). Release at `< 0.12` prevents bounce-double-shots when letting go. Holding R2 while steering works smoothly for continuous sweeps and Hot Chocolate Havoc flames. |
| **L2 (Left Trigger)** | `buttons[6]` | **Milk** (wedge washback + cup pulse) | Analog press edge `>= 0.40`, release `< 0.18` (one-shot per pull) | **Natural defensive trigger.** Deeper `0.40` press threshold prevents accidental Milk waste when resting the left index finger during intense steering. One-shot edge guarantees holding L2 never drains 2–3 Milk charges. Fully simultaneous with steering + R2 Steam! |
| **R1 (Right Bumper) — Primary** *(and **X** — Optional Secondary/Test Candidate)* | `buttons[5]` (`R1`) / `buttons[2]` (`X`) | **Multishot (Sugar 7-lane burst)** | Digital press edge (`pressed \|\| value >= 0.5`, one-shot) | **See detailed R1 vs. X analysis below.** Both work cleanly in isolation; **X (`buttons[2]`) is slightly safer against accidental activation and simultaneous R2+Sugar conflict on Steam Deck**, while **R1 (`buttons[5]`) keeps the right thumb free** if the player prefers index-finger R1 + middle-finger R2. **DECK-R0 diagnostic lets the owner compare R1 vs. X side-by-side on physical Steam Deck before locking DECK-R1!** |
| **A** | `buttons[0]` | **Confirm / Select** (menus, overlays, reading advance, upgrade/day/shortage cards, boss intro skip / outro continue) | Digital press edge (`!repeat`) | Matches universal handheld/console convention and Mini Drifters. Completely inert during active cup & boss combat (`game.confirm()` returns `false`), so accidental presses mid-fight have zero penalty. |
| **B** | `buttons[1]` | **Back / Cancel** (close Tea Break & resume, cancel confirmation modal, return from Field Guide to Tea Break, exit Training Cup) | Digital press edge (`!repeat`) | Matches universal handheld/console convention and Mini Drifters. Inert during active play so accidental presses never disrupt combat. |
| **Menu (`≡`)** | `buttons[9]` | **Pause / Resume** (opens `#teaBreak` pause menu during play; closes & resumes when `#teaBreak` is open; toggles pause in-place if already paused without modal) | Digital press edge (`!repeat`) | **Recommended over raw `game.togglePause()`:** Opening `#teaBreak` gives controller-only players direct access to Resume, Sound, Mode, Auto Steam, Graphics, High Scores (`#modeRecord`), Tea & Fortunes, Spoon inventory, Field Guide, and Training Cup from a single familiar pause button! |
| **View (`⧉`)** | `buttons[8]` | **Quick Mute / Unmute Audio** *(justified candidate)* | Digital press edge (`!repeat`) | Mirrors `M` on keyboard without colliding with gameplay triggers or face buttons; solves controller-only audio toggling from any screen (Title, Gameplay, Reading, Bosses). |
| **Y, L1, L3, R3, Right Stick** | `buttons[3,4,10,11]`, `axes[2..3]` | **Unassigned** *(reserved / not justified)* | Ignored | Avoids clutter and accidental inputs. (Right stick Y could optionally scroll long reading/Tea Break text in DECK-R1 if needed, though `scrollIntoView()` on D-pad focus already handles scrolling cleanly.) |

### 3.3 Ergonomic Deep Dive: **R1 vs. X** for Multishot (Sugar)

Sugar bursts are **scarce, high-impact consumables** (starting at 1 charge, max 2 base, zero passive per-cup refill, 25 Tea Cash to restock). Accidental activation is costly.

| Criterion | **R1 (`buttons[5]`)** | **X (`buttons[2]`)** |
|---|---|---|
| **Simultaneous with R2 Steam** | Requires either shifting right index finger off R2 (brief fire gap) or claw-grip (index on R1, middle finger on R2). | **100% simultaneous** with normal 1-finger trigger grip (right index holds R2, right thumb taps X). |
| **Accidental activation risk** | Moderate on Steam Deck: Steam Deck's R1 bumper sits directly above R2; players gripping tightly during boss pressure can brush R1 while reaching for R2. | **Low:** X sits on the left of the face diamond, away from A (bottom) and resting thumb travel; requires deliberate thumb tap. |
| **Extended-session comfort** | Natural if player rests middle finger on R2; tiring if shifting index finger between R1 and R2 repeatedly. | **Very comfortable** on Steam Deck's wide upper-right face-button layout; zero grip shift needed. |
| **Familiarity / discoverability** | Mirrors shoulder-ability twin-trigger layout (`L2` Milk / `R1` Sugar / `R2` Steam). | Mirrors classic arcade smart-bomb / special-weapon face button (`X`). |

**DECK-R0 Recommendation:** Keep **X as the recommended default candidate** and **R1 as a strong alternative (or allow both X and R1)** — and explicitly ask the owner to test **both** in `deck-input.html` / `live-game-sandbox.html` on their physical Steam Deck (which includes a live `R1 or X` / `R1 only` / `X only` selector!) before freezing the DECK-R1 binding.

### 3.4 Trigger Fatigue, Simultaneous Input & Neutral-Gate Safety
- **Extended-session fatigue:** Because `steamPressThreshold = 0.22` (only ~22% trigger pull), players do not need to bottom out Steam Deck's spring-loaded R2 trigger repeatedly during 20–40 minute pots or Kettleby waltz streaks. Players who still prefer reduced trigger strain can enable **Auto Steam** in **Chill Mode** via Tea Break → Controls & Settings.
- **Simultaneous inputs:** All four gameplay channels (Steering + R2 Steam + L2 Milk + R1/X Sugar) are read independently in the same frame snapshot (`gamepad-adapter.mjs`), verified by unit tests and Chromium/Firefox browser checks.
- **Neutral re-arming gate & disconnect safety:** Directly adopting Mini Drifters' proven safety invariant:
  - On pad connection, window blur/focus, modal open/close, or phase transition (`RESETS`), the gamepad adapter re-arms only once sticks, triggers, and primary buttons return to neutral.
  - Disconnecting the **active** controller immediately pauses gameplay (`game.pause()`) and clears holds; reconnecting never auto-resumes.
  - Disconnecting an **unused** secondary pad leaves play uninterrupted.

---

## 4. Complete Controller-Only Operation Audit (All Screens & Flows)

Can Steeped in Trouble `v0.28.0` be operated without a touchscreen, mouse, or keyboard? **Currently NO** (0% native gamepad support). Below is the complete screen-by-screen inventory of every interaction that DECK-R1 must wire for 100% controller-only operation:

| # | Screen / Phase / Modal | Current `v0.28.0` DOM Elements | Current Keyboard Support | Controller-Only Gaps to Close in DECK-R1 |
|---|---|---|---|---|
| 1 | **Title Screen** (`#arcadeSplash`) | `#titleContinueBtn`, `#titleInstructionsBtn`, `#titleTrainingBtn`, `#titleGraphicsBtn`, `#titleSoundBtn` | `Tab` cycle, `Enter` activate, `M` mute | Add D-pad/stick focus cycling (wrapping across all 5 buttons), `A` activate, `View` mute, controller status indicator, and dynamic gamepad hint (`Press A to continue`). |
| 2 | **Instruction Overlay / Field Guide** (`#instructionOverlay`) | `#overlayPrimaryBtn`, `#overlayNewPotBtn` (if saved pot), `#overlayTrainingBtn`, controls table | `Tab` trap, `Enter` activate, `Escape` (from Tea Break only) | Add D-pad/stick focus navigation, `A` activate, `B` back (when opened from Tea Break; nudge primary on initial screen), and dynamic **Gamepad Controls table** when gamepad is active! |
| 3 | **Ready / Pre-Cup Hub** (`phase === 'ready'`) | `#mainBtn` (Start/Continue), `#chillModeBtn`, `#arcadeModeBtn`, `#trainingBtn`, `#newPotBtn`, `#menuBtn`, `#headerSoundBtn` | `Enter` starts/continues; mode buttons require mouse or `Tab` | Add focusable controller navigation bar over `#mainBtn`, `#chillModeBtn`, `#arcadeModeBtn`, `#trainingBtn`, `#newPotBtn`, `#menuBtn` with D-pad + `A`, plus `Menu` opening Tea Break. |
| 4 | **Replace / Clear Saved Pot Dialog** (`#potConfirmation`) | Mode picker (`Chill Mode` / `Arcade Mode`), `#cancelPotBtn`, `#confirmPotBtn` | `Tab`, `Enter`, `Escape` | Add D-pad focus across mode picker + Keep/Replace buttons, `A` select/confirm, `B` cancel. |
| 5 | **Active Gameplay** (`playing`, `chocolate`) | Canvas arena + HUD + header `#menuBtn` / `#headerSoundBtn` | Arrows/WASD, `Space`, `Q`/`↑`, `E`/`S`/`↓`, `P`, `M` | Left stick / D-pad L/R steer; `R2` Steam/flame; `L2` Milk; `R1`/`X` Sugar; `Menu` opens Tea Break pause; `View` mute; `A` skips Havoc intro / exits Havoc outro. |
| 6 | **Boss Encounters** (`grind`, `manager`, `boss`: Kettleby & Steepini) | Canvas arena + boss HUD cues + intro/outro transitions | Same as gameplay + `Enter` intro skip / outro continue | Same combat controls + `A` skips boss intro and continues from boss outro after `outroMin`. Zero accidental `A` disruption during fight. |
| 7 | **Paused & Tea Break Modal** (`#teaBreak`) | `#closeBreak`, `#breakSoundBtn`, `#breakTrainingBtn`, 4 `<details>` accordions (`Current Pot` incl. `#modeRecord` + `#clearPotBtn`, `Tea & Fortunes`, `The Spoon`, `Controls & Settings` incl. `#breakControlsBtn`, `#onScreenControls` `<select>`, `#modeBtn`, `#touchBtn`, `#autoSteamBtn`, `#soundBtn`, `#graphicsBtn`) | `Tab`, `Enter`/`Space`, `Escape` | **Critical viewport finding from DECK-R0 audit:** `Controls & Settings` sits below the fold (`y = 1138..1315`) when `Current Pot` is open! DECK-R1 must support D-pad Up/Down focus traversal across all visible buttons, `<summary>` toggles, and `<select>` cycling (`auto`/`show`/`hide` via D-pad L/R or `A`), **with automatic `scrollIntoView({ block: 'nearest' })`**, plus `B` or `Menu` to close & resume! |
| 8 | **Reading Screen** (`phase === 'reading'`) | `.reading-copy` (scrollable), `#restockOffer` (`+Milk` / `+Sugar`), `#upgradeOffer` (2 cards), `#mainBtn` (when no offer) | `B`/`N` restock, `1`/`2` upgrade, `Enter` continue | Once `readingReadyAt(state)` passes: auto-focus first upgrade card (or `#mainBtn` if no offer); D-pad moves smoothly between `#restockOffer` buttons and `#upgradeOffer` cards; `A` buys/selects/continues! Avoids mapping `B` to buy Milk (which would collide with Back!). |
| 9 | **Day-End Choice** (`phase === 'day'`, Chill Mode) | `#dayOffer`: `FRESH BREW` (`data-day="fresh"`), `KEEP THE KETTLE ON` (`data-day="keep"`) | `1`/`2` or click | Auto-focus first card; D-pad L/R toggles between cards; `A` confirms. |
| 10 | **Tea Shortage** (`phase === 'shortage'`) | `#errandOffer`: `Buy tea` (disabled if cash < 20), `Skip` | `1`/`3` or click | Auto-focus first enabled card; D-pad L/R switches; `A` confirms. |
| 11 | **Training Cup** (`sessions.training`) | Canvas + `#trainingPanel` (`RETRY`, `FIELD GUIDE`, `START PLAYING`, `PRACTICE AGAIN`, `BACK TO GAME MENU`) | Gameplay keys + `Escape` exit | Update `controls.released` to include gamepad neutral check! Show controller-specific instructions (`R2`, `L2`, `R1`/`X`, `L-Stick`); allow `B` to exit/menu and D-pad + `A` on panel actions (especially `START PLAYING` / `PRACTICE AGAIN` upon completion). |
| 12 | **Game Over Screen** (`phase === 'gameover'`) | `#mainBtn` (`Start a fresh pot →`), `#chillModeBtn`, `#arcadeModeBtn`, `#trainingBtn`, `#menuBtn` (Tea Break / High Scores) | `Enter` / `R` restarts; mode switch needs mouse/`Tab` | Auto-focus `#mainBtn`; D-pad navigates `#mainBtn`, Mode selector, Training Cup, and Tea Break (High Scores); `A` activates. |
| 13 | **High Scores (`#modeRecord`) & Title Return** | `#modeRecord` lives inside Tea Break → `Current Pot`. Note: `v0.28.0` has no "Return to Title Screen" button after dismissing the one-time `#arcadeSplash` loading dialog; restarting or switching modes happens on Ready / Game Over / Tea Break. | Reachable via Tea Break | Reachable via `Menu` → Tea Break → `Current Pot` (`#modeRecord`). No new "Return to Title" navigation flow is needed unless desired, though documenting this existing architecture avoids confusion. |

### 4.1 Dynamic Input-Source Button Prompts (Protecting Desktop Usability)
- Track an explicit `activeInputSource` (`'keyboard' | 'gamepad' | 'touch'`), defaulting to `'keyboard'` (or `'touch'` on primary-touch phones/tablets) so **desktop browser users see zero visual change unless a gamepad actually sends input**!
- Switching rules (matching Mini Drifters' clean arbitration):
  - Any eligible gamepad press/deflection sets `activeInputSource = 'gamepad'` → updates Field Guide (`#instructionOverlay`), Training Cup instructions (`trainingInstruction()`), Title/Overlay action hints, `<kbd>` badges on upgrade/day/shortage/restock cards, and Tea Break Controls summary to show Steam Deck / Standard Gamepad labels (`L-Stick / D-pad`, `R2`, `L2`, `X / R1`, `A`, `B`, `Menu`, `View`).
  - Any genuine keyboard `keydown` reverts `activeInputSource = 'keyboard'` immediately → restores all original `v0.28.0` keyboard prompts (`← →`, `SPACE`, `Q`, `E`, `B`/`N`, `1`/`2`, `P`, `M`, `Enter`).
  - **Hybrid Steam Deck touchscreen fix (DECK-R1):** Update `src/main.js` initial mode/touch detection (or suppress auto-Easy-Touch override when `hasPrimaryTouch(window)` is `false` or a gamepad is connected) so Steam Deck users do not silently land in Easy Touch / hidden-Steam Chill Mode purely because the Deck has a secondary touchscreen, while keeping genuine phone/tablet touch detection (`tests/unit/touchCapabilities.test.js` & mobile Playwright suites) 100% intact!
