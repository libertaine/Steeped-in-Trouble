# Steeped in Trouble v0.29.0 — Save-Data Compatibility & Persistence Review (DECK-R0)

**Baseline audited:** Steeped in Trouble `v0.28.0` (`ee1393dc59eeb588cf40135a31523aa018ebb487`), Checkpoint Schema `8` (`POT_SCHEMA_VERSION = 8`), Mode Records Schema `1`.

---

## 1. Complete Persistent Data Inventory (`v0.28.0`)

An exhaustive search of `src/` (`localStorage`, `sessionStorage`, `indexedDB`, cookies, caches) confirms **all persistent state resides in exactly 7 `localStorage` keys** (zero IndexedDB, zero cookies, zero Cache Storage):

| # | `localStorage` Key | Owner Module | Format / Schema | Contents & Lifetime |
|---|---|---|---|---|
| 1 | `steeped-in-trouble:pot-save` | `src/storage/localProgress.js:5`, `src/core/checkpoint.js:42` | JSON object (`schemaVersion: 8`) | Full resumable pot checkpoint saved at every settled normal-round reading (`phase === 'reading'`) and upon Tea Cash supply purchase during a reading. Cleared on `gameover` or explicit New Pot / Clear Pot. |
| 2 | `steeped-in-trouble:mode-records` | `src/storage/localProgress.js:4` | JSON object (`schemaVersion: 1`) | Per-mode high scores and lifetime counts for `chill` and `arcade`: `{ plays, bestScore, bestRound, cups, lastPlayed }`. Persists across pots and survives pot deletion/replacement. |
| 3 | `steeped-in-trouble:controls` | `src/input/settings.js:15` | JSON object | `{ touch: 'easy' \| 'classic', autoSteam: boolean }` (normalized so Easy Touch always forces `autoSteam: true`). |
| 4 | `steeped-in-trouble:onscreen-controls` | `src/input/settings.js:30` | Scalar string | `'auto' \| 'show' \| 'hide'`. |
| 5 | `steeped-in-trouble:sound` | `src/input/settings.js:102` | Scalar string | `'on' \| 'off'` (defaults to `'off'` if absent or unrecognized). |
| 6 | `steeped-in-trouble:mode` | `src/input/settings.js:118` | Scalar string | `'chill' \| 'arcade'` (last selected gameplay mode). |
| 7 | `steeped-in-trouble:graphics` | `src/main.js:36` | Scalar string | `'high' \| 'low'` (defaults to `'high'`). |

*Note on unlocks & achievements:* Steeped in Trouble does not store separate global achievement or cross-pot unlock keys; chapter progression, discovered combos (`discovered`), spoon upgrades (`spoon`), tea serving history (`teaServed`), porcelain fractures/seams (`porcelain`), and four-boss rematch history (`bossBook`) are all per-pot state inside `steeped-in-trouble:pot-save`. Cross-pot achievements/records are represented by `steeped-in-trouble:mode-records`.

---

## 2. Schema 8 Checkpoint Format & Migration Behavior Audit

Audited in `src/core/checkpoint.js` (385 lines) and `src/storage/localProgress.js` (98 lines):

### Structural Contract (`POT_SCHEMA_VERSION = 8`)
- **Top-level keys (strict exact-key check):** `schemaVersion` (`8`), `state`, `random`, `pinnedTea` (`null` or known tea ID).
- **Seven deterministic PRNG streams (`RANDOM_STREAMS`):** `normal`, `chocolate`, `boss`, `tea`, `goldenLeaf`, `manager`, `bosses` — each validated for exact `{ seed, state }` 32-bit unsigned integers.
- **Settled-reading boundary invariant:** Checkpoints are **only** valid when `state.phase === 'reading'` and all transient active combat fields (`enemies`, `shots`, `clouds`, `spores`, `chocolate`, `grind`, `manager`, `boss`, `shortage`, `tray`, etc.) are empty/`null`. Closing mid-cup safely resumes at the latest completed normal round.
- **Rich v0.28.0 state preserved:** `mode`, `round`, `heat`, `dayPending`, `score`, `lives`, `porcelain` (exact crack/gold-seam angles and serials), `progress` (chapter & starts), `spoon` (upgrade levels), `goldenSpoon`, `offer`, `fortune`/`nextFortune`, `tea`/`teaAge`/`teaServed`, `mushroomCups`/`strangeFirst`, `teaCash`, `milkLeft`/`sugarLeft`/`strainerLeft`/`extraSugar`, `discovered`, `secrets`, `residue`, `roundStats`, boss milestone timers, `bossBook` (per-boss wins/escapes/appearances/last/lastBoss across Grind, Manager, Kettleby, Steepini), and `bossDue` (`null` or `{ boss, rung, debut }`).

### Migration Chain & Fail-Closed Safety
- **Forward migration (`migrateCheckpoint()`):** Sequentially steps valid historical checkpoints through `fromVersion1` (`v0.16.0`) → `fromVersion2` (`v0.17.0`) → `fromVersion3` → `fromVersion4` → `fromVersion5` (`v0.19.0–0.22.0`) → `fromVersion6` (`v0.23.0`) → `fromVersion7` (`v0.26.0–0.27.1`) → **Schema 8 (`v0.28.0`)**.
- **Non-destructive in-memory migration:** `createLocalProgress()` migrates older schemas **in memory only** — the stored `steeped-in-trouble:pot-save` stays untouched until the player saves the next checkpoint!
- **Unsupported / future / corrupt versions:**
  - Any `schemaVersion < 1`, `schemaVersion > 8` (e.g., future Schema 9 save opened in an older build), malformed JSON, prototype-polluted object, or field-invariant violation returns `null` from `migrateCheckpoint()`.
  - `localProgress.js` fails closed cleanly without crashing or erasing `mode-records`, surfacing `"The saved pot could not be resumed. You can brew a new pot."` in `#potNotice`!
  - **Downgrade note (inherited from `v0.28.0`):** Once a Schema 8 checkpoint is written, `v0.27.1` cannot resume it.
- **No schema change needed for `v0.29.0`:** Controller support and standalone packaging do **not** require changing `POT_SCHEMA_VERSION` (remains `8`) or `MODE_RECORD_SCHEMA_VERSION` (remains `1`). Even if DECK-R1 adds an optional controller preference key (e.g., multishot binding choice `r1` vs. `x`), storing it in its own dedicated scalar key (like `steeped-in-trouble:onscreen-controls`) keeps Schema 8 checkpoints 100% untouched!

---

## 3. Recommended Standalone Persistence Architecture

| Requirement | Recommended Standalone Design | Verification Mechanism |
|---|---|---|
| **Storage engine & origin** | Chromium's native `localStorage` under custom privileged origin `app://steeped-in-trouble`, stored in Electron's isolated `userData` directory. Zero simulation code changes required! | Verified in DECK-R0 Electron `v45.6.1` probe (`relaunch_save_and_schema_migration: PASS`). |
| **Independent Linux save directory** | **`~/.config/steeped-in-trouble`** (`$XDG_CONFIG_HOME/steeped-in-trouble`, set via `app.setName('steeped-in-trouble')`), strictly outside `~/Applications/SteepedInTrouble`. | Matches Mini Drifters DECK-R3A convention (`~/.config/mini-drifters`). |
| **Browser save isolation** | Browser saves live in Chrome/Firefox profile (`https://libertaine.github.io`); standalone saves live in `~/.config/steeped-in-trouble` (`app://steeped-in-trouble`). Installing, running, or uninstalling the standalone edition **never reads or modifies** browser profiles. | Structural OS-path isolation. |
| **Upgrade preservation** | `./install.sh` atomically replaces only `~/Applications/SteepedInTrouble` and never touches `~/.config/steeped-in-trouble`. Because `APP_ORIGIN` (`app://steeped-in-trouble`) and `app.setName('steeped-in-trouble')` remain constant across versions, upgrades preserve every checkpoint, high score, and setting with zero migration. | Verified in Mini Drifters DECK-R3A (`install.sh` + DECK-R2 → v0.12.0 live test); replicate in Steeped DECK-R2. |
| **Normal uninstallation preserves saves** | `./uninstall.sh` removes `~/Applications/SteepedInTrouble`, `.desktop` entry, and hicolor icons while **leaving `~/.config/steeped-in-trouble` untouched** (including path guards refusing removal if save dir resides inside target dir). | Pattern proven in Mini Drifters `desktop/linux/uninstall.sh`. |
| **Explicit destructive save deletion** | Separate explicit CLI flag `./uninstall.sh --purge-saves` (or manual `rm -rf ~/.config/steeped-in-trouble`) required to erase saved pots, high scores, and preferences. | Pattern proven in Mini Drifters `desktop/linux/uninstall.sh`. |
| **Clean shutdown & SteamOS sleep flush** | `before-quit`, `SIGTERM`, `SIGINT` (Steam Gaming Mode "Exit Game"), and `powerMonitor` `suspend` call `session.defaultSession.flushStorageData()` before exiting or sleeping so newly written checkpoints and mode records are never lost. | Implemented in `main-prototype.cjs` and proven in Mini Drifters DECK-R3A. |
| **Unsupported checkpoint versions** | Unmodified `src/core/checkpoint.js` + `src/storage/localProgress.js` automatically fail closed on unknown/future/corrupt versions without crashing or wiping high scores. | Already covered by `tests/unit/potCheckpoint.test.js` & `tests/unit/bossExpansion.test.js`. |

---

## 4. Future Save Export / Import Consideration (DECK-R2 / R3A)

Because Steeped in Trouble players may have multi-chapter pots and high scores in their browser edition that they want to bring to Steam Deck (or back up before switching devices), adopting Mini Drifters' CLI transfer pattern is straightforward and low-risk:

- **Bundle format:** `steeped-in-trouble-saves-v1` JSON (`{ format, gameVersion, origin, exportedAt, keyCount, keys }`).
- **Allowlist:** Exact 7 keys listed in Section 1 (already prototyped and unit-tested in `research/v0.29.0-deck-r0/feasibility/policy-prototype.cjs` + `policy-prototype.test.mjs`!).
- **Strict validation on `--import-saves`:**
  - Reject disallowed or prototype-pollution keys (`__proto__`, `constructor`, `prototype`), non-string values, and payloads above `4 MiB` total / `1 MiB` per key.
  - Validate scalar enum keys (`onscreen-controls`, `sound`, `mode`, `graphics`) strictly against allowed values.
  - Validate JSON object syntax for `controls`, `mode-records`, and `pot-save` — and in DECK-R2/R3A, optionally run `validateModeRecords()` and `migrateCheckpoint()` (or reject unsupported `pot-save` schemas explicitly with a clear error message) before writing!
  - **Conflict safety:** Refuse to overwrite differing existing keys (`exit 2`) unless `--overwrite` is passed explicitly.
- **Browser-to-Standalone migration:** A documented read-only DevTools Console snippet on `https://libertaine.github.io/Steeped-in-Trouble/` exports all `steeped-in-trouble:*` keys into a `steeped-in-trouble-saves-v1` JSON file that imports directly via `~/Applications/SteepedInTrouble/steeped-in-trouble --import-saves=<file>`.
- **Empirical DECK-R0 proof:** Our Electron `v45.6.1` feasibility probe loaded an authentic `v0.27.1` Schema 7 checkpoint (`tests/fixtures/pot-0.27.1.json`, `early`), `mode-records`, and user preferences into an isolated `userData` directory, closed Electron cleanly, relaunched it, and verified live Schema 7 → 8 migration and full state restoration!
