# Steeped in Trouble v0.29.0 — Steam Deck Browser Configuration Guide (DECK-R0)

**Purpose:** Document the recommended Steam Input configuration, browser Flatpak controller access behavior, verification workflow, and troubleshooting steps for running Steeped in Trouble and the DECK-R0 diagnostics in a browser on Steam Deck (SteamOS 3.x).

> **Important `v0.28.0` vs. Diagnostic / `v0.29.0` distinction:**
> - **Published `v0.28.0` (browser edition)** has **no native Gamepad API support yet** (see [`CONTROLLER_AUDIT.md`](CONTROLLER_AUDIT.md)). Under a native Gamepad Steam Input layout, `v0.28.0` will ignore controller inputs until DECK-R1 adds Gamepad API support.
> - **The DECK-R0 controller diagnostics** (`deck-input.html` and `live-game-sandbox.html`) and **planned `v0.29.0` (DECK-R1+)** use the native **W3C Standard Gamepad API** under Steam Input's **`Gamepad with Joystick Trackpad`** layout.
> - The future **installable offline Electron edition (DECK-R2+)** eliminates all Chrome Flatpak permissions and browser-specific launch flags entirely.

---

## 1. Recommended Steam Input Layout

### Target Layout (DECK-R0 Diagnostic, Future `v0.29.0` Browser Edition, & Standalone Edition)

- **Recommended template:** **`Gamepad with Joystick Trackpad`** *(owner-verified on physical Steam Deck during Mini Drifters DECK-R0 and DECK-R2)*.
- **Alternative template:** **`Gamepad`** (pure gamepad without trackpad mouse fallback).
- **Avoid:** **Web Browser**, **Desktop Layout**, or **Keyboard (WASD) and Mouse** templates when testing native Gamepad API support — those emit keyboard/mouse events (or mixed keyboard + gamepad events) rather than clean W3C standard gamepad state.

### How to Configure in Steam Deck Gaming Mode

1. In Steam Deck **Desktop Mode**, add your browser (e.g., **Google Chrome**) or standalone app via **Steam → Games → Add a Non-Steam Game to My Library...** (keep **Force the use of a specific Steam Play compatibility tool / Proton** **UNCHECKED**).
2. *(Optional for a dedicated browser shortcut)* Right-click the shortcut → **Properties... → Shortcut → Launch Options** and append:
   ```text
   --kiosk --autoplay-policy=no-user-gesture-required https://libertaine.github.io/Steeped-in-Trouble/
   ```
3. Return to **Gaming Mode**, open **Library → Non-Steam**, and select the shortcut.
4. Click the **Controller** icon on the right before pressing Play.
5. Select **Current Button Layout → Templates → `Gamepad with Joystick Trackpad`**, then press **X (Apply Layout)**.

### Temporary Keyboard-Emulation Workaround for Published `v0.28.0` Only
If testing the **unmodified published `v0.28.0`** browser build *before* DECK-R1 adds native Gamepad API support, only a keyboard-emulating layout can operate it:
- D-pad / Left Stick → `ArrowLeft`, `ArrowRight` (move spoon), `ArrowUp` (Milk), `ArrowDown` (Sugar)
- `R2` → `Space` (Manual Steam — *this is the binding missing from Steam's default Web Browser/Desktop layout!*)
- `A` → `Enter` (Confirm / Start), `B` → `Escape`, `Menu` → `KeyP` (Pause), `View` → `KeyM` (Mute)

*Do **not** use that keyboard workaround when running the DECK-R0 diagnostic (`deck-input.html` / `live-game-sandbox.html`); use **`Gamepad with Joystick Trackpad`** for native Gamepad API verification.*

---

## 2. Chrome Flatpak Controller Access (`/run/udev:ro`)

### Verified Root Cause (Retained from Mini Drifters DECK-R0 / DECK-R2)
Direct inspection of Flathub manifests (`github.com/flathub/*`) confirmed that **all four major Chromium-based Flathub browsers omit read access to `/run/udev`**:
- `com.google.Chrome`
- `com.microsoft.Edge`
- `com.brave.Browser`
- `org.chromium.Chromium`

Chromium's Linux Gamepad backend (`device/gamepad/gamepad_platform_data_fetcher_linux.cc`) enumerates controllers through `libudev` (reading `/run/udev/data/*`) before opening `/dev/input/js*` and `/dev/input/event*`. Inside Flatpak's `bubblewrap` sandbox, `--device=all` exposes `/dev/input/*`, but without `/run/udev:ro`, `libudev` sees zero devices and `navigator.getGamepads()` stays empty.

### When the Override Is vs. Is Not Required

| Runtime on Steam Deck | `/run/udev:ro` Override Needed? | Notes |
|---|---|---|
| **Google Chrome Flatpak (`com.google.Chrome`)** | **Yes** | Apply once via Konsole or Flatseal below. |
| **Edge / Brave / Chromium Flatpaks** | **Yes** | Same Flathub manifest omission. |
| **Firefox Flatpak (`org.mozilla.firefox` ≥ 158)** | **No** | Mozilla fixed Steam Deck gamepad discovery in Firefox 158 (Mozilla Bug 1784381). |
| **Standalone Offline Electron Edition (DECK-R2+)** | **No** | Native host Linux binary (non-Flatpak) reads host `/run/udev` directly; verified on physical Steam Deck in Mini Drifters DECK-R2 (`12/12 PASS`). |

### Applying & Reverting the Chrome Flatpak Override (No Root Required)

In Steam Deck **Desktop Mode → Konsole**:
```bash
# Grant narrow, user-scoped, read-only udev discovery to Google Chrome Flatpak
flatpak --user override --filesystem=/run/udev:ro com.google.Chrome
```
*(GUI alternative: open **Flatseal** → **Google Chrome** → **Filesystem** → **Other files** → add `/run/udev:ro`.)*

**Important:** Completely quit all running Chrome windows after applying the override so the updated Flatpak sandbox takes effect.

To revert at any time:
```bash
flatpak --user override --nofilesystem=/run/udev:ro com.google.Chrome
```

---

## 3. Expected W3C Standard Gamepad Mappings

Under **`Gamepad with Joystick Trackpad`** with controller enumeration working, Chromium and Firefox expose the Steam Deck as a W3C `standard`-mapped controller (`mapping: "standard"`, 17 buttons, 4 axes):

| Physical Steam Deck Control | W3C Standard Slot | Value Range | Candidate Steeped in Trouble Action |
|---|---|---|---|
| **Left Analog Stick (X)** | `axes[0]` | `-1.0` (left) to `+1.0` (right) | Spoon movement (dead zone `0.28` / release `0.18`) |
| **Left Analog Stick (Y)** | `axes[1]` | `-1.0` (up) to `+1.0` (down) | Menu navigation only |
| **D-pad Left / Right** | `buttons[14]` / `buttons[15]` | `0` or `1` | Alternative spoon movement & menu navigation |
| **D-pad Up / Down** | `buttons[12]` / `buttons[13]` | `0` or `1` | Menu navigation |
| **R2 (Right Trigger)** | `buttons[7]` | Analog `0.000–1.000` | **Manual Steam** (press `>= 0.22`, release `< 0.12`) |
| **L2 (Left Trigger)** | `buttons[6]` | Analog `0.000–1.000` | **Milk** (press edge `>= 0.40`, release `< 0.18`) |
| **R1 / X** | `buttons[5]` / `buttons[2]` | `0` or `1` | **Multishot / Sugar** (compare R1 vs. X in diagnostic) |
| **A** | `buttons[0]` | `0` or `1` | **Confirm / Select** |
| **B** | `buttons[1]` | `0` or `1` | **Back / Cancel** |
| **Menu (`≡`)** | `buttons[9]` | `0` or `1` | **Pause / Tea Break / Resume** |
| **View (`⧉`)** | `buttons[8]` | `0` or `1` | **Mute / Unmute Audio** (candidate) |

---

## 4. Verifying Controller Detection

1. Copy the self-contained diagnostic file `research/v0.29.0-deck-r0/diagnostic/deck-input.html` to `~/Downloads/deck-input.html` on the Steam Deck.
2. Open `file:///home/deck/Downloads/deck-input.html` in Chrome (or Firefox). Note: `file://` is a Chromium/Firefox **Secure Context**, so `navigator.getGamepads()` is allowed with zero local server required.
3. Focus the page and press **A** (or pull **R2**), then release all controls to neutral.
4. Confirm:
   - Status reads **`1 gamepad(s) detected.`**
   - Active metadata shows `mapping=standard`, `17 buttons`, `4 axes`.
   - Pills read **`SOURCE: GAMEPAD #0`** (no `MIXED KB+PAD!` warning) and **`GATE: ARMED`**.
   - Pull **R2** gradually: `R2 · Steam (B7)` meter smoothly rises `0.000 → 1.000` and lights up the **Manual Steam** tile past `0.22`.
   - Pull **L2**, tap **R1** and **X**, deflect **Left Stick** and **D-pad**, and test simultaneous **Move + R2 + L2 / R1 / X**.

---

## 5. Troubleshooting & Separating Browser Limits from Application Defects

| Observed Symptom in Diagnostic / Game | Cause Category | Resolution / Verification |
|---|---|---|
| `deck-input.html` shows `No gamepad exposed` in Chrome Flatpak after pressing buttons | **Browser Flatpak sandbox** | Verify `flatpak --user override --show com.google.Chrome` contains `filesystems=/run/udev:ro`, fully quit Chrome, and verify Steam Input layout is `Gamepad with Joystick Trackpad`. |
| `deck-input.html` shows `SOURCE: KEYBOARD` with `ArrowLeft`/`ArrowRight`/`ArrowUp`/`ArrowDown` events and 0 gamepads | **Steam Input layout** | Shortcut is using **Web Browser** or **Desktop** layout instead of **`Gamepad with Joystick Trackpad`**. Switch template in Steam Controller settings. |
| `deck-input.html` shows **`MIXED KB+PAD!`** warning | **Mixed Steam Input layout** | One or more buttons are still emitting keyboard keys alongside gamepad signals. Re-apply stock **`Gamepad with Joystick Trackpad`** template. |
| `deck-input.html` shows `Gamepad API unavailable` | **Insecure HTTP origin** | Accessed over plain LAN IP (`http://192.168.x.x:...`), which Chromium treats as an insecure context. Open via `file://`, `https://`, or `http://127.0.0.1` (SSH tunnel). |
| `deck-input.html` shows `mapping=(empty)` or fewer than 16 buttons | **Non-standard controller mapping** | Check Steam Input is enabled for the shortcut and controller firmware/SteamOS is current; export JSON report via **Save JSON report** for inspection. |
| `deck-input.html` detects all buttons + R2 cleanly, **but published `v0.28.0` ignores R2 / pad** | **Expected `v0.28.0` application gap** | `v0.28.0` has no Gamepad API implementation yet; resolved in DECK-R1. Test live engine feel using `live-game-sandbox.html`. |
| `live-game-sandbox.html` drops simultaneous inputs even though `deck-input.html` saw them | **Application / adapter defect** | Export `steeped-in-trouble-deck-input.json` and log exact simultaneous actions for DECK-R1 fix. |
| Audio stays silent after controller-only startup in browser | **Browser autoplay policy** | Pass `--autoplay-policy=no-user-gesture-required` in Chrome Launch Options, or tap speaker icon once (`M` / `View` in DECK-R1). Eliminated automatically in standalone Electron edition. |
