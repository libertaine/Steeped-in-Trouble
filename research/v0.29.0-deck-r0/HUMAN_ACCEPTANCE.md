# Steeped in Trouble v0.29.0 — DECK-R0 Physical Steam Deck Human Acceptance Procedure

> **Instructions for owner review:** This form is intentionally **unpopulated**. Do not accept physical Steam Deck compatibility based on Windows/Playwright automated tests. Complete these checks on physical Steam Deck hardware and record your observations and disposition below to guide DECK-R1 authorization.

---

## 1. Access & Launch Instructions on Physical Steam Deck

### Option A — Zero-Server Standalone Controller Diagnostic (Recommended First Step)

No build step, no local server, and no internet connection required on the Steam Deck:

1. Transfer the single file below from the Windows research worktree to `~/Downloads/deck-input.html` on the Steam Deck (USB drive, KDE Connect, SCP, or local copy):
   ```text
   D:\Projects\Steeped-in-Trouble\tmp\v0.29.0-deck-r0\research\v0.29.0-deck-r0\diagnostic\deck-input.html
   ```
2. Verify Chrome Flatpak controller discovery is enabled (if using **Google Chrome** from Discover; skip if using **Firefox 158+ Flatpak**):
   ```bash
   flatpak --user override --show com.google.Chrome
   ```
   Confirm `/run/udev:ro` is listed (if not, run `flatpak --user override --filesystem=/run/udev:ro com.google.Chrome` and quit all Chrome windows).
3. In Steam **Gaming Mode** (or Desktop Mode with a Non-Steam Chrome shortcut), set Chrome's Steam Input layout to **`Gamepad with Joystick Trackpad`**.
4. Open Chrome and navigate to:
   ```text
   file:///home/deck/Downloads/deck-input.html
   ```
5. Focus the page, press **A**, and release all sticks/triggers to neutral until **`GATE: ARMED`** and **`SOURCE: GAMEPAD #0`** appear.
6. Test every control, compare **R1** vs. **X** using the top `Multishot (Sugar)` selector, play in the **Interactive Teacup Feel Sandbox** on the right, and click **Save JSON report** (`steeped-in-trouble-deck-input.json`) when finished.

### Option B — Live Unmodified `v0.28.0` Engine Controller Sandbox (Optional Deep Feel Check)

Runs the **real** Steeped in Trouble `v0.28.0` simulation, renderer, Precision Streaks, Saucer Carom, and procedural Web Audio with the DECK-R0 Gamepad adapter (zero saves modified):

1. On the Windows dev machine, start the local diagnostic server:
   ```powershell
   $env:PATH = "D:\Projects\_tools\node-v24.22.1-win-x64;$env:PATH"
   Set-Location D:\Projects\Steeped-in-Trouble\tmp\v0.29.0-deck-r0
   node research/v0.29.0-deck-r0/diagnostic/launch-diagnostic.mjs
   ```
2. Because Chromium requires a Secure Context (`http://127.0.0.1` or `https://`) for `navigator.getGamepads()`, forward port `4189` from Steam Deck Konsole over SSH to the Windows host (replace `<user>@<windows-ip>`):
   ```bash
   ssh -L 4189:127.0.0.1:4189 <user>@<windows-ip>
   ```
   *(Or copy the worktree / run `launch-diagnostic.mjs` directly on the Deck if Node 22+ is present.)*
3. On the Steam Deck (with `Gamepad with Joystick Trackpad` layout), open:
   ```text
   http://127.0.0.1:4189/research/v0.29.0-deck-r0/diagnostic/live-game-sandbox.html
   ```
4. Press **A** to start Cup 1, steer with Left Stick or D-pad, tap & hold **R2** for Manual Steam, pull **L2** for Milk, press **R1** and **X** for Sugar, press **Menu** to pause/resume, and press **View** (or click `Sound`) to test procedural audio.

### Option C — Published `v0.28.0` Presentation & Fullscreen Check
1. Open `https://libertaine.github.io/Steeped-in-Trouble/` in Chrome on Steam Deck (Gaming Mode or Desktop Mode fullscreen `F11`).
2. Inspect visual readability at native `1280 × 800` on Title Screen, Before You Brew overlay, active Cup 1, and Tea Break modal. *(Reminder: `v0.28.0` itself does not yet have native Gamepad API support; this check is for display/presentation/audio baseline confirmation.)*

---

## 2. Physical Steam Deck Acceptance Checklist (Owner to Complete)

**Test Date:** `_____________________`
**SteamOS Version:** `_____________________`
**Browser & Version:** `_____________________`
**Steam Input Layout Used:** `_____________________`
**Mode Tested:** `[ ] Gaming Mode`  `[ ] Desktop Mode`  `[ ] Docked / External Display`
**Tests Run:** `[ ] deck-input.html`  `[ ] live-game-sandbox.html`  `[ ] Published v0.28.0 presentation`

| # | Checkpoint | What to Verify on Physical Steam Deck | Result | Owner Notes |
|---|---|---|---|---|
| 1 | **Controller detected** | `deck-input.html` shows `1 gamepad(s) detected`, `mapping=standard`, `SOURCE: GAMEPAD #0`, no `MIXED KB+PAD!` warning, and `GATE: ARMED`. | `[ ] PASS` `[ ] FAIL` `[ ] N/A` | |
| 2 | **Left / right movement** | Left Analog Stick (`axes[0]`) and D-pad Left/Right (`B14`/`B15`) smoothly rotate the spoon with no stick-drift jitter at rest. | `[ ] PASS` `[ ] FAIL` `[ ] N/A` | |
| 3 | **Manual Steam firing (R2)** | Pulling **R2** (`B7`) fires cleanly past `0.22` on quick taps and repeats smoothly when held; light resting finger does not accidentally fire; release stops immediately without stray extra shot. | `[ ] PASS` `[ ] FAIL` `[ ] N/A` | |
| 4 | **Milk activation (L2)** | Pulling **L2** (`B6`) past `0.40` triggers exactly one Milk pour per pull; resting left index finger does not trigger accidentally. | `[ ] PASS` `[ ] FAIL` `[ ] N/A` | |
| 5 | **Multishot / Sugar activation (R1 vs. X)** | Both **R1** (`B5`) and **X** (`B2`) fire one 7-lane Sugar burst cleanly. Record ergonomic preference below. | `[ ] PASS` `[ ] FAIL` `[ ] N/A` | Preferred default: `[ ] X` `[ ] R1` `[ ] Both` |
| 6 | **Simultaneous movement & firing** | All simultaneous combos capture cleanly (`Move Left + R2`, `Move Right + R2`, `Move + R2 + L2`, `Move + R2 + R1`, `Move + R2 + X`, `L2 + R2`) with no dropped inputs. | `[ ] PASS` `[ ] FAIL` `[ ] N/A` | |
| 7 | **Precision Streak feedback** | Deliberate single-tap R2 shots onto leaves in sandbox/live game cleanly build Precision Streaks (and missed shots reset cleanly) without unwanted double-firing on release. | `[ ] PASS` `[ ] FAIL` `[ ] N/A` | |
| 8 | **Menu navigation (A / B / D-pad)** | `A` (`B0`), `B` (`B1`), and D-pad register cleanly; confirm proposed menu/Tea Break navigation plan matches expectations. | `[ ] PASS` `[ ] FAIL` `[ ] N/A` | |
| 9 | **Pause and resume (Menu)** | Pressing **Menu (`≡`, `B9`)** pauses and resumes cleanly without bouncing; confirm preference for Menu opening Tea Break vs. in-place pause. | `[ ] PASS` `[ ] FAIL` `[ ] N/A` | Menu button opens: `[ ] Tea Break (Recommended)` `[ ] In-place pause` |
| 10 | **Fullscreen presentation (`1280 × 800`)** | Title screen, Field Guide, teacup arena, HUD strip, leaves/hazards, and Tea Break are crisp, legible, and comfortably scaled on the 7-inch Deck display. | `[ ] PASS` `[ ] FAIL` `[ ] N/A` | |
| 11 | **Audio** | Procedural Web Audio SFX/music sound clean on Steam Deck speakers/headphones; note whether browser autoplay required a click/tap before audio played. | `[ ] PASS` `[ ] FAIL` `[ ] N/A` | |
| 12 | **Overall controller comfort** | Extended holding/tapping of R2 + steering + L2 + R1/X feels like a native handheld arcade game with low hand/trigger fatigue. | `[ ] PASS` `[ ] FAIL` `[ ] N/A` | |

---

## 3. Owner Decisions & Phase Authorization

- **Multishot (Sugar) button choice for DECK-R1:** `[ ] X (Recommended)`  `[ ] R1`  `[ ] Both R1 and X`
- **R2 Steam threshold (`0.22` / `0.12`) & L2 Milk threshold (`0.40` / `0.18`) feel:** `[ ] Good as proposed`  `[ ] Needs adjustment (specify): ________________`
- **Standalone offline Electron edition (`~/Applications/SteepedInTrouble`):** `[ ] Proceed as planned (DECK-R2)`  `[ ] Defer / Browser-only for now`
- **Exported JSON diagnostic report attached / saved:** `[ ] Yes`  `[ ] No`

### Owner DECK-R0 Disposition
- `[ ] APPROVE DECK-R0 & AUTHORIZE DECK-R1 (Controller Integration & Navigation)`
- `[ ] APPROVE WITH ADJUSTMENTS (see notes above)`
- `[ ] HOLD (additional diagnostic investigation required)`

**Owner Signature / Notes:**
```text

```
