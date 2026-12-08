# DECK-R1A controller UX audit

**Candidate:** `c9df264` on `research/v0.29.0-deck-r1a`, built on the accepted DECK-R1 candidate `fc9aa79`.
**Owner feedback addressed:** controller instructions should come first when a controller is in use.

## How prompts choose an input

The game already tracks the input in use in `body[data-input-source]`: `keyboard`, `gamepad` or `touch`.

- A pad edge sets it to `gamepad`.
- A key press, primary click or touch contact takes it back.
- Pointer movement and stick drift below the threshold leave it alone.

DECK-R1 used this attribute for the Field Guide, Tea Break key rows, captions, choice keycaps and Training copy. DECK-R1A carries it to every remaining player-facing prompt through one module, [inputPrompts.js](../../src/ui/inputPrompts.js):

- **Keyboard** is the default and keeps the v0.28.0 wording. Anything that does not know the source keeps saying what it always said.
- **Controller** names the button that does the job: A, B, Menu, View, R2, L2 or X (R1 with `?multishot=r1`).
- **Touch** names the on-screen control, or nothing, and drops keyboard suffixes.

Each prompt shows the controls for one input at a time. The only deliberate exception is the title caption, which appears before the player has pressed anything.

## Surface audit

Before is the DECK-R1 candidate `fc9aa79` as measured in `tmp/deck-r1a-evidence/baseline-probe`, with a controller in use. After is `c9df264`.

| Surface | DECK-R1 with a controller | DECK-R1A, controller | Keyboard | Touch |
| --- | --- | --- | --- | --- |
| Title caption, before any input | "Enter or tap to continue · …" | Before any input: "Enter, tap or controller A to continue · Controls before the first cup". Once the pad is used: "D-pad to choose · A to confirm · View for sound" (R1). | Same pre-input text, now also naming controller A. | Same pre-input text. |
| Title buttons, including Layout in comparison builds | Focus ring, no key text | Unchanged | Unchanged | Unchanged |
| Field Guide controls table | Left stick / D-pad, R2, L2, X, Menu / View | Left stick / D-pad, **R2 (hold or tap)**, L2, X, Menu · View. The footer reads "A confirms · B goes back · Right stick scrolls" and the primary button "PRESS A TO START" (R1). | Keys, unchanged | Unchanged |
| Training panel | Instructions name R2 / L2 / X (R1) | Adds **"D-pad Up / Down reaches these buttons · B returns to the cup"** above the Training actions. | Hint hidden | Hint hidden |
| Ready screen, canvas line | "Click "Brew" or press Enter" | **"Press A on "Brew" to start"** | Unchanged | **"Tap "Brew the first cup""** |
| Paused, canvas line | "Press P to continue" | **"Press Menu to continue"** | Unchanged | **"Tap "Resume cup" to continue"** |
| Game over, canvas line | "Press Enter for a new pot" | **"Press A for a new pot"** | Unchanged | **"Tap "Start a fresh pot""** |
| Boss, Grind, Manager and Havoc entrances and results, canvas | "ENTER — SKIP", "ENTER — BACK TO THE TEA" | **"A — SKIP"**, **"A — BACK TO THE TEA"** | Unchanged | **"TAP THE BUTTON TO SKIP"**, **"… FOR THE TEA"** |
| Main action button suffixes | "Pause / resume (P)", "Choose a spoon upgrade (1 / 2)", "Buy or skip (1 / 3)", "Choose tomorrow (1 / 2)" | **"(Menu)"** and **"(A)"** | Unchanged | Suffix removed |
| Header menu button | "Pause / Menu · Menu" | **"Pause (Menu)"** in a cup, **"Tea Break (Menu)"** between cups | "Pause / Menu", "Tea Break" | As keyboard |
| Header controller guide (A only) | "R2 Steam · L2 Milk · X Multishot" | "R2 Steam · L2 Milk · X **Sugar**" | Hidden | Hidden |
| Power-up indicators (Milk, Sugar) | A: tray cells without glyphs | B and C: a keycap on each cell, **L2** and **X** (or R1). C adds an **R2 Steam** chip. A is unchanged. | B and C: **Q** and **E**, plus a **Space Steam** chip in C | No keycaps; touch has its own buttons |
| Hot Chocolate Havoc flame cue | "Space / hold cup: flames" | **"Hold R2: flames"** | Unchanged | **"Hold the cup: flames"** |
| Boss instructions (tray guidance) | Input-neutral text, such as "Count-in: leave the wedge" or "Follow Gerald" | Unchanged text. In B and C, attack warnings (Grind attack, Manager meeting, Kettleby count-in) get an amber highlight. | Same | Same |
| Precision Streak badge | Canvas, input-neutral | Unchanged | Unchanged | Unchanged |
| Tea Break key rows and sound button title | Controller rows: "Menu / A", "View", "D-pad · A to buy" (R1) | Unchanged | Keys | Unchanged |
| Tea Break "Active controls" sentence | "… R2 fires Steam. L2 pours Milk. X fires Multishot. Menu opens Tea Break. A confirms and B goes back." | "… **Hold or tap R2** for Steam. L2 pours Milk. X fires a **Sugar burst**. Menu **pauses and** opens Tea Break. A confirms, B goes back **and View mutes**." | Keyboard sentence, unchanged | Touch sentence, unchanged |
| Tea Break Settings, Easy Touch paragraph | Shown to everyone | **Hidden while a controller is in use.** It describes touch only and returns on the next key or touch. | Shown | Shown |
| Tea Break Settings, on-screen controls help | "… then need a keyboard." | "… then need a keyboard **or controller**." | Same | Same |
| Reading, upgrade, Day and Shortage choices | Keycaps become **A** (R1) | Unchanged | Keys | Unchanged |
| Game over and restart button | "Start a fresh pot →" | Unchanged. The canvas line above names A. | Unchanged | Unchanged |
| README controls | Keyboard and Touch columns | **Controller column added**, with a note on menus and source-following prompts | | |
| Steam Deck documents | R1 single-file guide (USB copy) | R1 guide retained. R1A adds a LAN guide: no USB, file copy, SSH or developer tools. | | |

Bold marks DECK-R1A changes. Evidence:

- `tmp/deck-r1a-evidence/captures/<engine>/deck/` holds controller screenshots, `…/deck-keyboard/` keyboard screenshots, and `…/phone*/` touch screenshots.
- [r1aPresentation.test.js](../../tests/unit/r1aPresentation.test.js) asserts that controller and touch copy never contains a keyboard name.

## Remaining mixed or keyboard-only text

| Text | Where | Why it stays |
| --- | --- | --- |
| Title caption names Enter, tap and A | Title, before input | The game cannot know the input before the first press. Naming A tells a Deck player that the controller works. It becomes controller-only after the first pad press. |
| `title` tooltips ("Unmute audio (M)") | Pointer hover only | Tooltips follow the source (R1): they read View with a controller. A Deck player never hovers. |
| "ARCADE MODE", "DEFEND THE RIM" and status text | HUD | Input-neutral |
| Field Guide on a touch device: keyboard keycap table, a Classic or Easy Touch note, and "PRESS ENTER OR CLICK TO START" | Phones (`tmp/deck-r1a-evidence/captures/chromium/phone/a-guide.png`) | Unchanged from v0.28.0. It mixes keyboard and touch, not controller, so it is outside the controller-first scope. Suggested follow-up for mobile: a touch-only table and "Tap to start". |

## Naming decision for the owner

The X action appears as **Multishot** in the accepted DECK-R1 mapping documents and as **Sugar** everywhere in the game: HUD cell, Field Guide "Fire sugar", README.

DECK-R1A uses **Sugar** in player-facing copy (the header guide and the C card) and leaves the R1 mapping documents unchanged. The input mapping itself is unchanged.

- **Owner decision:** keep "Sugar" in player-facing copy, or return to "Multishot".
- **Owner decision:** keep X, or adopt R1. R1 is still available for evaluation with `?multishot=r1`, and its prompts and keycaps follow it.
