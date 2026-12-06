# BOSS-R3 Independent Qualification Report

**Verdict:** Local and hosted qualification **PASSED**. Hosted Windows and Ubuntu completed attempt one on `2541cd692fab20b14bfae203ea23fd00f9a95cb7`. Local independent qualification recorded zero production defects, zero failures, zero retries, zero flakes, and byte-for-byte identical production assets to the owner-accepted BOSS-R2 build. [Full hosted regression](https://github.com/libertaine/Steeped-in-Trouble/actions/runs/47600946719)

## 1. Scope and Provenance

| Artifact | Revision / Location |
| --- | --- |
| Repository | `libertaine/Steeped-in-Trouble` |
| Released baseline (`main`, v0.27.1) | `12ba28e598cafcc0fa817a05172ca9d6cd80b22a` |
| Accepted BOSS-R0 research | `098ccc393a556d2bba2c1cb5cf533d48f2ae208a` |
| Accepted BOSS-R1 research | `8eac59415592a503d2cfedd1205bad8e9b44a764` |
| Accepted BOSS-R2 production integration | `1c75ddcdba642c285d2dc62bb0f84c79849862ef` (`feature/v0.28.0-boss-r2`) |
| Qualification branch & isolated worktree | `feature/v0.28.0-boss-r3` at `D:\Projects\Steeped-in-Trouble\tmp\v0.28.0-boss-r3` |
| Accepted BOSS-R2 worktree status | Untouched (`1c75ddcdba642c285d2dc62bb0f84c79849862ef`, clean) |
| Local evidence directory | `../boss-r3-evidence-20261205/` |
| Exact final candidate SHA | `2541cd692fab20b14bfae203ea23fd00f9a95cb7` |
| PR and hosted workflows | [PR #59](https://github.com/libertaine/Steeped-in-Trouble/pull/59) · [PR CI](https://github.com/libertaine/Steeped-in-Trouble/actions/runs/47600946521) · [Full regression](https://github.com/libertaine/Steeped-in-Trouble/actions/runs/47600946719) |

## 2. Human Acceptance Carry-Forward

Owner BOSS-R2 acceptance recorded verbatim and carried forward intact (alongside all accepted BOSS-R0 and BOSS-R1 results):

- All four bosses retain their accepted gameplay and personalities: **PASS**.
- Boss visuals, warnings and audio remain clear: **PASS**.
- Controls, counterattacks and power-ups behave correctly: **PASS**.
- Boss transitions, rotation and rewards feel appropriate: **PASS**.
- Ordinary tabletop gameplay remains unchanged: **PASS**.
- No noticeable performance degradation or unexpected defects: **PASS**.
- Difficulty progression: **Accept 45/70**.
- Steepini first Arcade rematch distribution: **Explicitly accepted** at `3/30` Rung 2 and `27/30` Rung 3 in the 30-seed sensitivity simulation.
- Comments: None.

No accepted boss designs, balance decisions, 45/70 thresholds, M4 scheduling rules, or production source files were altered during BOSS-R3.

## 3. Findings Classified by Severity and Disposition

| ID | Severity | Area | Finding | Disposition |
| --- | --- | --- | --- | --- |
| R3-01 | Low (Test-only coverage gap) | Permanent unit coverage vs. 16 BOSS-R1 checks | Inside `tests/unit/bossExpansion.test.js`, two Rung 3 rematch mechanics (Grind ricochet bean bounce and Manager circular 3-memo burst) were exercised only by the external trace study rather than direct unit assertions; Kettleby/Steepini victory settlement used `finishBoss()` directly and did not explicitly cover Perfect Brew cup restoration (`lives < maxLives`), non-perfect victories (`scalds > 0`), 3-scald escapes, repeated `primaryAction()`/`confirm()` idempotency on outro, Shortage -> Boss -> Day ordering, or several malformed Schema 8 boss-ledger edge cases. | **Resolved (test-only).** Added targeted permanent unit assertions in `tests/unit/bossExpansion.test.js` (+3 test cases, 1,269 -> 1,272 unit tests). Zero production source files changed; all 6 built production asset SHA-256 hashes remain byte-for-byte identical to `1c75ddc`. |
| R3-02 | Informational | Direct Rung 1 -> Rung 3 progression instructions | When advancing directly from Rung 1 debut to Rung 3: Kettleby and Steepini's HUD fight tips (`src/ui/hud.js`) explicitly document their Rung 2 counter mechanics (Cork spout / gold-backed marked card), canvas `rungCard` announces the Rung 3 additions (`Allegro` / `Sawn in Half`), `index.html` summarizes all four bosses' rematch counters, and canvas/audio telegraphs clearly mark every hazard and counter target. For Grind and Manager on a migrated late-game Cup 45+ save jumping R1 -> R3, the fight HUD pairs `LADDERS[boss][3].adds` with the base fight tip without repeating `LADDERS[boss][2].adds` verbatim, relying on canvas telegraphs (gold-diamond bean frame, `PSI` dial, gold line-manager tie, gold Reply All envelope) and the Field Guide (`index.html`). | **Documented, no production change.** Human visual, warning, and control clarity was accepted PASS in BOSS-R2; altering HUD copy would modify the accepted production bundle without a confirmed defect. |

**Confirmed Critical, High, or Medium production defects:** **None (0).**

## 4. Independent Save Migration and Reward Settlement Verification

### 4.1 Save Migration (Schema 8)

Independently inspected `src/core/checkpoint.js`, `src/gameplay/bosses.js`, `src/core/state.js`, and `src/core/game.js`, and executed independent cross-version checks (`../boss-r3-evidence-20261205/independent-checks.mjs`, `independent-checks.log`, and `study-1.json`) against the live released `main` (`12ba28e`) engine and `tests/fixtures/pot-0.27.1.json`:

- **Early, middle, and late Schema 7 saves:** All 4 released fixtures (`pot-0.27.1.json`: Arcade Cup 3, Chill Cup 8, Arcade Cup 41 pending Grind rematch, Arcade Cup 65) and 12 live-emitted v0.27.1 campaign snapshots migrate cleanly to Schema 8 with 100% of pre-existing state, all 6 original RNG cursors, and `pinnedTea` preserved verbatim; `random.bosses` is salted deterministically via `toSeed(normal.seed) ^ BOSS_SALT`.
- **Previously supported legacy migrations (Schemas 1–6):** Verified via `cupCheckpoint.test.js` (Schema 1), `mushroomCheckpoint.test.js` (Schema 2), `teaTray.test.js` (Schema 3), `mycelium.test.js` (Schema 4), `migration022.test.js` and `modesAndEconomy.test.js` (Schema 5), and `potCheckpoint.test.js` (Schema 6). All migrate deterministically through to Schema 8.
- **Completed milestones & escaped milestones:** Verified that completed Grind/Manager milestones keep `grindAfter: null` / `managerAfter: null`, never re-award debut Tea Cash (15) or chapter transitions, and start Kettleby/Steepini unmet (`appearances: 0`). Independently generated a genuine v0.27.1 save after escaping the Cup 5 Grind milestone (`grindAfter: 7, lastGrind: 5, chapter: 1`), migrated to Schema 8, and verified Grind retried at Cup 7 as Rung 1 milestone (`debut: true`), paid 15 Tea Cash on victory, and advanced to Chapter 2 with `managerAfter: 12`.
- **Pending encounters, escaped debuts & rotation history:** Pending Schema 7 rematches map to `bossDue` with the exact 45/70 Hybrid Ladder rung (`debut: false`; Cup 41 Arcade Grind rematch maps to Rung 2 and pays 10 Tea Cash). Escaped Kettleby/Steepini debuts preserve `wins: 0, escapes: 1`, repeat at Rung 1 (`debut: true`), pay 15 Tea Cash and +1 Milk only on first victory, and enter standard M4 rotation afterward. Late Cup 65 saves introduce Kettleby/Steepini at Rung 1 and apply jump protection (`min(wins + 2, floor)`) so first late rematches enter Rung 3 before Rung 4.
- **Checkpoint round trips & interruption boundaries:** Active encounters (`PHASE.GRIND`, `PHASE.MANAGER`, `PHASE.BOSS`, including outro) return `null` from `exportCheckpoint()`. Reloading after an interrupted fight or outro restores the pre-encounter reading with temporary encounter gains rolled back. Once the next normal-cup reading lands, the settled `bossBook`, supplies, and Tea Cash persist together and cannot re-award.
- **Invalid/incomplete Schema 8 state:** Independently verified 23 malformed cases fail closed (`validateCheckpoint() === false`, `migrateCheckpoint() === null`), including missing `bossBook`/`bossDue`/`boss`/`random.bosses`, missing/extra roster entries, negative counts, `wins + escapes > appearances`, `last > round`, `lastBoss > round`, non-null active `boss`, unknown boss IDs, extra `bossDue` keys, rung mismatch, `bossDue` stacked with `havocDue`, `debut: false` on unbeaten new boss, `debut: true` on beaten new boss, missing `bossDue` on pending legacy rematch, and invalid/future schema versions (`0`, `9`, non-integer).
- **Downgrade behavior:** Independently passed live Schema 8 checkpoints into released v0.27.1 (`12ba28e`) `validateCheckpoint()` / `migrateCheckpoint()` / `createGame()`. v0.27.1 cleanly fails closed (`false` / `null` / `TypeError`) without crashing. Untouched Schema 7 copies are never mutated in memory by v0.28.0 migration and remain loadable in v0.27.1.

### 4.2 Reward Settlement

Independently verified across all four bosses (`grind`, `manager`, `kettle`, `magician`) and all four rungs via real combat kills (`independent-checks.mjs` and permanent unit tests in `bossExpansion.test.js`):

- **Exact Tea Cash awards:** Debut/milestone = **15**, Rung 2 = **10**, Rung 3 = **12**, Rung 4 = **15**.
- **Supplies & Golden Spoon:** Victory grants `+1 Sugar` (capped at `sugarCapacity`), `+1 Milk` **only** on debut/milestone (capped at `milkCapacity`), and `goldenSpoon = Math.max(state.goldenSpoon, 10)` (never shortening a longer active Golden Spoon).
- **Perfect Brew & non-perfect victories:** Zero-scald victories restore 1 cup (`lives < maxLives`) with base 350 points, or pay `350 + 150 = 500` points when at `maxLives`. Victories with 1+ scald pay base 350 points only and do not restore a cup.
- **Escapes (timeout and 3 scalds):** Verified for all four bosses that both timeout and 3-scald escapes pay 0 Tea Cash, 0 bonus points, 0 supplies, 0 Golden Spoon, consume **0 cups**, record `escapes++`, and advance cleanly to the next cup.
- **Repeated primary actions:** Verified `finish()` / `finishBoss()` idempotency and verified repeated `primaryAction()` and `confirm()` calls before `outroMin` are no-ops, and after `outroMin` transition once without double settlement.
- **Interaction ordering:** Verified Shortage (20 Tea Cash purchase -> `+1 extraSugar`) precedes a pending boss, Tea Tray treats (`trayGolden` suppressed when any boss is due; chosen `tray` treat waits across the boss fight), optional bosses yield to Hot Chocolate Havoc while chapter milestones defer Havoc, and pending bosses resolve before Day transitions (Cup 10/20/30/...).

## 5. Existing Test Modification Audit (vs. v0.27.1 `12ba28e`)

Every modified test and helper file between `12ba28e` and `1c75ddc` was diffed line-by-line:

- **`tests/support/legacyPlay.js`:** Added `V8_KEYS` and `historicalReadings()`. Tightly scoped: pre-Chapter 2 readings compare every field and legacy RNG stream verbatim; from Chapter 2 onward, only `grindDue` and `random.boss.state` (replaced by `random.bosses` under M4) are relaxed, and post-divergence score/lives compare exact per-cup deltas on every boss-free cup. No weakened ordinary-cup assertions.
- **`cupCheckpoint.test.js`, `mushroomCheckpoint.test.js`, `memory.test.js`, `migration022.test.js`, `modesAndEconomy.test.js`, `teaTray.test.js`:** Legitimate Schema 8 field/stream accounting (`V8_KEYS`, `random.bosses`, `seedBossBook` verification) and `historicalReadings()` pairing. All ordinary-cup, porcelain, inventory, mode, and RNG assertions remain intact.
- **`potCheckpoint.test.js`:** Added Cup 29 to the `it.each` matrix to assert the natural production pending Manager Rung 2 rematch while asserting Cup 19 Kettleby rotation history; retained full round trips through Cup 40 and Schema 6 migration checks.
- **`grind.test.js`:** Expects intentional `bossRung` event before `grindStart`.
- **`mycelium.test.js`:** Checks fixed health/timer across all 4 production rungs; isolates legacy `reorg`/`backToBack`/`synergy` unit checks with explicit twist fixtures; retains 2-memo Sugar Synergy cap and burst independence.
- **`progress.test.js` & `shortage.test.js`:** Adjusted Cup horizon (`40 -> 60`) for M4 shared-pool cadence and placed an explicit valid pending Grind rematch after Shortage to preserve the 20 Tea Cash cross-boss restock assertion.
- **`progressionCloseout.test.js`:** Pure addition covering `prepareManager(game, visit)` rung alignment in Arcade/Chill and record-eligibility isolation.
- **`tests/unit/helpers.js`:** Added `finishChapter3Boss()` for long non-boss campaign helpers; dedicated unit and browser tests exercise real combat and public controls.
- **`cupPorcelain.spec.js`, `mushroom.spec.js`, `fixtures.js`, `manager.spec.js`, `browser-reporter.js`:** Updated expected saved schema version (`7 -> 8`), added `teaCash` to `gameState()`, upgraded `manager.spec.js` to assert the real Rung 4 six-twist set in Low graphics and reduced motion, and updated exact expected release browser counts (`279 / 279 / 191 = 749`).
- **Ordinary tabletop protection (`tabletop.test.js`, `tabletop.spec.js`):** Zero modifications from v0.27.1; all 5 Precision Streaks & Saucer Carom browser cases execute across all 3 projects (15 executions).
- **All 16 BOSS-R1 research checks:** All 16 passed directly on `8eac594` (`boss-r1-checks.log`) and all 16 have meaningful permanent production coverage (with R3-01 closing the remaining direct unit assertion gaps).

## 6. Research-to-Production Equivalence and Campaign Verification

Independently reproduced via `tests/qualification/boss-r2-study.mjs` against fresh builds of `12ba28e` (release), `8eac594` (BOSS-R1 research), and `v0.28.0-boss-r3` (`study-1.json`, exit code `0`):

| Verification | Result |
| --- | --- |
| Research-to-production combat traces (4 bosses × 4 rungs × 2 modes × 2 strategies) | **64 / 64 matched** |
| Deterministic production trace repeats | **64 / 64 matched** |
| Ordinary-cup traces vs. v0.27.1 (3 seeds × 2 modes through Cup 4) | **6 / 6 matched** |
| Same-floor (35/60) campaigns matching accepted BOSS-R1 (6 seeds × 2 modes) | **12 / 12 matched** |
| Accepted BOSS-R1 research checks (`checks.test.mjs` at `8eac594`) | **16 / 16 passed** |
| 30-seed Steepini first Arcade rematch sensitivity (45/70) | **3/30 Rung 2, 27/30 Rung 3** (35/60: 0/30 R2, 30/30 R3) |
| Primary 6-seed Arcade campaigns (600 cups) | 0 game overs, 103 encounters (93 wins), 84/84 Shortages at 20 Tea Cash, max gap 9 |
| Primary 6-seed Chill campaigns (600 cups) | 0 game overs, 99 encounters (90 wins), 84/84 Shortages at 20 Tea Cash, max gap 9 |

## 7. Production Asset and Bundle Verification

Confirmed `GRIND_RIM` export restoration in `1c75ddc` (`src/gameplay/grindPlus.js`) and independently reproduced all 6 production files across standalone builds (`build-1`, `build-final`) and the Playwright release preview (`dist/`):

| File | Bytes (Raw) | Gzip | SHA-256 | Matches `1c75ddc` |
| --- | ---: | ---: | --- | --- |
| `assets/index-Dpvrt5Mm.js` | 460,629 | 162,546 | `0557C0E54F061A46C09BC4F4E18E02CBF2A02423066C1298500106441AB7682A` | Exact match |
| `assets/index-DyqiBcpE.css` | 59,071 | 12,592 | `AD6556E221246824E597C9AEDCC54B5221744950E7AC89EF731CB4D8B19A3E8F` | Exact match (same as v0.27.1) |
| `assets/tracker-BfWdC59s.js` | 2,642 | 1,389 | `6AC9825E25F08F46E5830595C08D69ADF5348678E6C1D1D90C6EF30D28BFACE6` | Exact match |
| `index.html` | 23,746 | — | `1D5068F9959AFEEFBA1C9AB4D48603E01505C5B84FDF534D78565B8AD68162F3` | Exact match |
| `title-hero.svg` | 10,951 | — | `5FC9665FE927F0B8DEC8B292EDA4254E1F0572E233CCED194442E21EB79BDA5B` | Exact match |
| `favicon.svg` | 434 | — | `F430B4C6D6C1F91FB0A4DFBD374C73DD908F777C84A587D0CF0955B7CD988199` | Exact match |

- Main JS delta vs. freshly built v0.27.1 (`378,953 B` raw / `134,655 B` gzip): `+81,676 B` (`+21.6%` raw) / `+27,891 B` (`+20.7%` gzip); CSS unchanged (`0 B`); tracker `+7 B` raw. Zero leaked research markers (`0` leaks across all assets).
- Audio lifecycle (`src/audio/audio.js`, `src/audio/bosses.js`): verified warning-priority ducking (`1/3` gain on musical feedback, warnings never ducked), Kettleby background silence, and cleanup on mute, `visibilitychange`, and `dispose()`.

## 8. Local and Hosted Qualification Inventories

### Local Qualification (Windows, Node v24.22.1)

| Gate | Baseline (v0.27.1) | BOSS-R2 | BOSS-R3 Final Candidate | Evidence |
| --- | ---: | ---: | ---: | --- |
| ESLint (`npm run lint`) | Pass | Pass | **Pass (0 errors/warnings)** | `lint-final.log` |
| Release unit suite (`npm run test:unit:release`) | 1,248 | 1,269 | **1,272 / 1,272 in 59 files (0 skips, 0 todos)** | `unit-final.log`, `unit-final.json` |
| Independent migration/settlement script | — | — | **9 / 9 passed** | `independent-checks.log` |
| BOSS-R1 research checks | 16 | 16 | **16 / 16 passed** | `boss-r1-checks.log` |
| Research-to-production combat traces | — | 64 | **64 / 64 matched + 64 / 64 deterministic** | `study-1.json` |
| Production build & served assets | 80 modules | 88 modules | **88 modules, 6 / 6 SHA-256 exact match** | `build-final-sha256.txt`, `served-dist-sha256.txt` |
| Release browser — `chromium` | 271 | 279 | **279 / 279 first-attempt passes** | `full-1.log`, `full-1-html/` |
| Release browser — `firefox` | 271 | 279 | **279 / 279 first-attempt passes** | `full-1.log`, `full-1-html/` |
| Release browser — `mobile-chromium` | 189 | 191 | **191 / 191 first-attempt passes** | `full-1.log`, `full-1-html/` |
| Total release browser cases | 731 | 749 | **749 / 749 first-attempt passes (44.5m, 0 retries/flakes)** | `full-1.log` |
| Preview network diagnostics (`127.0.0.1:4467`) | Required | 79 samples, 0 errors | **86 entries (85 samples), 0 diagnostic errors, 0 Event 4231** | `full-1-preview.jsonl` |
| Documentation images integrity | 300 files | 300/300 match | **300 / 300 SHA-256 match** (30 generated copies archived) | `post-full-doc-images-sha256.txt` |

### Hosted Qualification (GitHub Actions)

Both hosted operating systems passed 1,272 unit tests in 59 files and 749 browser cases (279 Chromium, 279 Firefox and 191 mobile Chromium) on attempt one, with zero retries, flakes or unexpected skips. The dispatch used the workflow from `main` and explicitly checked out and confirmed the candidate SHA on both runners. Retained local evidence includes `../boss-r3-evidence-20261205/hosted-qualification.md`, both matrix logs and the confirmation log. [Hosted PR CI](https://github.com/libertaine/Steeped-in-Trouble/actions/runs/47600946521) · [Hosted full regression](https://github.com/libertaine/Steeped-in-Trouble/actions/runs/47600946719)

Explicit IPv4 preview binding (`127.0.0.1`), `--strictPort`, preview network diagnostics (`preview-diagnostics.js`), and tag-gated release deployment protections (`.github/workflows/deploy.yml`) are retained unmodified.

## 9. Remaining Limitations

- **Windows preview networking (Issue #54):** Remains mitigated with residual risk (explicit IPv4 loopback, strict port selection, and `preview-network.jsonl` diagnostics retained; 0 errors and 0 Event 4231 observations locally).
- **Browser / device matrix:** Automated qualification covers Chromium, Firefox, and Pixel 7 touch emulation on Windows and Ubuntu; Safari and physical mobile devices remain outside automated CI.
- **Direct R1 -> R3 HUD copy for Grind/Manager (R3-02):** Late migrated Cup 45+ saves jumping Grind/Manager from R1 to R3 rely on canvas telegraphs and the Field Guide for Rung 2 counter descriptions rather than repeating Rung 2 HUD lines verbatim.
- **Downgrade incompatibility (by design):** Once a migrated Schema 7 pot saves a new Schema 8 checkpoint in v0.28.0, v0.27.1 cleanly rejects the Schema 8 file rather than attempting to downgrade it.

## 10. Recommendation

Both hosted runners passed attempt one on the exact committed candidate. [Qualification confirmation](https://github.com/libertaine/Steeped-in-Trouble/actions/runs/47600946719/job/145948026311)

**PASS — BOSS-R4 publication recommended.**
