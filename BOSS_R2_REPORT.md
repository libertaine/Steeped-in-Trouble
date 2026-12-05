# BOSS-R2 production integration report

**PASS WITH DOCUMENTED LIMITATIONS — Owner decision required.** Local qualification passed. The 45/70 thresholds move Steepini's first Arcade rematch to Rung 2 in 3 of 30 sampled seeds. Rung 3 remains the common first rematch.

| Candidate | Revision |
| --- | --- |
| Repository | `libertaine/Steeped-in-Trouble` |
| Released baseline | `12ba28e598cafcc0fa817a05172ca9d6cd80b22a` |
| Accepted BOSS-R1 specification | `8eac59415592a503d2cfedd1205bad8e9b44a764` |
| Local production candidate | `feature/v0.28.0-boss-r2`, version `0.28.0` |
| Evidence directory | `../boss-r2-evidence-20261205/` |

The final Git revision and the rebuilt production asset hashes are recorded together. [Local commit evidence](../boss-r2-evidence-20261205/candidate-commit.txt)

## Production inventory

| Area | Integrated behavior |
| --- | --- |
| Encounter roster | The Daily Grind adds Return Service, Crema Shield and Double Shot. The Mycelium Manager adds Org Chart and Reply All, The Agenda and Circulars, then Hostile Takeover. The Arcade Agenda keeps Wave 2 after Reply All. Chill cancels both. |
| Chapter 3 | Maestro Kettleby uses notes, Cork, sweeps and pincers. The Great Steepini uses the cup guess, bow, marked cards, saw and double swaps. Both are optional encounters and have four implemented rungs. |
| Scheduling | Legacy milestone timing and retries precede M4. Optional encounters yield to Hot Chocolate Havoc. The M4 rematch roll rises from 15% to 100% over gaps of four to eight cups and rotates among the least-recently-seen eligible bosses. The existing Shortage choice precedes a pending encounter. The encounter resolves before a pending Day transition. |
| Progression and awards | Arcade uses the 45/70 floors and the one-rung lead over win progression. Chill uses win progression with a Rung 3 cap. Unbeaten new bosses retry their Rung 1 introductory encounter. Victory pays 15/10/12/15 Tea Cash by rung, with the accepted supply, points, Golden Spoon and Perfect Brew rules. Escape has zero payout and no cup loss. |
| Save and lifecycle | `src/core/checkpoint.js` migrates all supported earlier schemas. `src/core/game.js` routes encounters through the reading, refreshes controls and settles each outcome before the next normal cup. |
| Presentation | Boss introductions, countdowns, warning cues, effects, resources, music and sound are wired through production UI and audio. The existing controls, pause menu, reduced-motion setting and ordinary-cup mechanics carry through. |
| Documentation and metadata | The field guide, README, game design, changelog and local package version reflect the expanded candidate. The release inventory is updated in the existing reporter. |

## Reconciliation of existing tests

| File | Change and retained assertion |
| --- | --- |
| `helpers.js` | Resolve the new boss phase in long test campaigns. The helper advances intro, escape or victory, and outro. Dedicated checks exercise real counters and public controls. |
| `legacyPlay.js` | Retain original fixtures. Ordinary-cup fields, chapter boundaries, applicable original stream seeds and all ordinary RNG cursors still match. Chapter 2 onward uses a dedicated M4 rematch cursor. After a different Grind schedule first affects settlement, compare score and life deltas on cups with a common boss-free path. |
| `cupCheckpoint.test.js` | Keep Schema 1 state, porcelain, modifier and original RNG checks. Verify the salted boss stream and ledger defaults. Use the paired historical continuation for rematch differences. |
| `mushroomCheckpoint.test.js` | Preserve Schema 2 inventory, pinned tea, porcelain, original cursors, deterministic migration, tray comparison and the Manager's Cup 10 boundary. Account for the new stream and Grind rematch cadence. |
| `memory.test.js` | Check each recorded ordinary reading and keep the independent check that presenting a reading leaves game state and RNG untouched. |
| `migration022.test.js` | Preserve every pre-existing state field and retained stream from the authentic Schema 5 saves, and check the historical continuation and stored mode. Account for the three Schema 8 fields and new RNG. |
| `modesAndEconomy.test.js` | Strip Schema 8 fields when constructing a Schema 5 fixture. Keep mode inference and economy assertions. |
| `potCheckpoint.test.js` | Replace the released Cup 19 Manager-rematch expectation with the exact new Cup 19 boss history and the production Cup 29 pending Manager rematch. The migration suite checks the separate pending rematch from a real released Cup 41 checkpoint. Existing full-state and RNG round trips continue across both Day options through Cup 40. |
| `teaTray.test.js` | Restore the original Schema 3 key layout, then verify identical upgrades, tray state, and derived RNG streams after migration. |
| `grind.test.js` | Assert the added `bossRung` event before the existing entrance event. Keep ground combat and settlement assertions. |
| `progress.test.js` | Observe two ordinary Grind rematches through Cup 60 under the less frequent shared schedule. Preserve the chapter-gate checks. |
| `shortage.test.js` | Place a valid pending Grind rematch after the Shortage to verify that a 20 Tea Cash purchase still carries through to the next cup even when the seeded schedule changes. |
| `mycelium.test.js` | Check the fixed health and timer against the four production rungs. Use isolated fixtures for legacy Reorg, Back-to-Back and Synergy, including the two-memo Sugar cap and burst independence. Preserve the appearance-to-twist helper checks and add production Agenda coverage. |
| `manager.spec.js` | Exercise the real Rung 4 rematch with all six active twists in Low graphics and reduced motion. Keep the previous visual, pause, input and milestone tests. |
| `cupPorcelain.spec.js`, `mushroom.spec.js`, `fixtures.js` | Keep existing save, damage, tea and RNG assertions while expecting Schema 8 writes. Include Tea Cash in the browser state snapshot for exact payout assertions. |
| `progressionCloseout.test.js` | Check the existing development visit shortcut in both modes, including the Chill cap and record isolation. This code is removed from the production bundle. |

The inherited test edits broadly omitted score, lives and both boss streams in historical comparisons. A strict restoration reproduced seven failures tied to the M0-to-M4 scheduling difference. The paired checks above retain milestone agreements, unaffected RNG and fields, and ordinary-cup score and life changes whenever both runs leave a reading without a divergent Grind settlement. The exact pre-boss release comparison provides independent current coverage.

## Qualification inventory

| Gate | Released inventory | BOSS-R2 result |
| --- | ---: | --- |
| ESLint | Required | Passed |
| Unit suite | 1,248 | 1,269 passed in 59 files, zero skips or todos |
| BOSS-R1 research checks | 16 | 16 passed at the accepted revision |
| Production builds | 80 modules | 88 modules, independently built and verified against the served files, 6/6 SHA-256s match |
| Focused permanent boss browser cases | 0 | 18 passed with zero retries |
| Desktop Chromium release project | 271 | 279/279 first-attempt passes |
| Desktop Firefox release project | 271 | 279/279 first-attempt passes |
| Chromium touch-emulation release project | 189 | 191/191 first-attempt passes |
| Total release browser cases | 731 | 749/749 first-attempt passes in 40.8 minutes |

The 18 additions comprise eight cases in each desktop project and two in the Chromium touch project. Desktop coverage exercises timing and counters for both new bosses, Grind's Return to Sender and Rung 3 payout, Manager's distinct Arcade and Chill Agenda behavior, M4 selection and the Cup 45 floor, authentic save continuation, and reduced-motion rendering. The touch cases use real touch events for Tea Break pause/resume and Steam firing. Existing audio and asset checks remain active, including the 15 ordinary tabletop browser executions. The release reporter requires the exact counts, zero retries, first-attempt passes and zero unexpected skips. IPv4 loopback, strict ports, preview diagnostics and asset-error assertions carry forward.

The inherited browser run had eight failures across the desktop engines. Two assertions read an absent Tea Cash field, one save fixture used the wrong storage key, and the Chill scenario reused an Arcade save. A subsequent attempt exposed a nondeterministic Kettleby note fixture and a sandbox Firefox crash reproduced on a blank page. A focused command then stopped before discovery because its JSON import lacked an attribute. The corrected focused and full runs passed in normal local browser permissions. All attempts and inherited traces are retained. The full run sampled the IPv4 listener with zero diagnostic errors or event 4231 observations. Its generated screenshots were archived and all 300 documentation images match their pre-run SHA-256 hashes.

[Full browser log](../boss-r2-evidence-20261205/full-1.log) · [HTML report](../boss-r2-evidence-20261205/full-1-html/index.html) · [Preview diagnostics](../boss-r2-evidence-20261205/full-1-preview.jsonl) · [Final unit results](../boss-r2-evidence-20261205/unit-exact-candidate.json) · [Candidate file inventory](../boss-r2-evidence-20261205/candidate-inventory.txt)

## Research equivalence and campaign

The study uses the unchanged release and accepted research worktrees and the same overlaid BOSS-R1 pilot across all engines. It compares ordered gameplay event types and frame-by-frame outcomes, health, scalds, score, supplies and tallies. It exercises two fixed input strategies across four bosses, four rungs and both modes. All 64 research-to-production traces matched, and all 64 production traces reproduced on a second run. Forced Chill Rung 4 probes cover implemented mechanics beyond the campaign's Rung 3 cap. The six ordinary-cup traces matched v0.27.1 for frame state and complete event data from three seeds in both modes through Cup 4. Release browser tabletop checks separately cover H1 Cadence, warning precedence, ordinary Steam, and Saucer Carom and combined rewards.

The 36 primary campaigns used seeds 1001–1006 in both modes through Cup 100, including Cup 100's post-reading choices. They used the competent counter pilot, bought Shortages when affordable and carried Heat forward. Simulating the production host at 35/60 reproduced all 12 accepted-research campaign records exactly, including economy and encounter order. The 45/70 change can change later schedules through different fight results and durations. Legacy rematches are grouped with Rung 2 solely for the table.

| Engine and mode | Encounters / 10 cups | Wins / encounters | R1/R2/R3/R4 | Repeats | Max gap | Mean boss cash | Mean earned / end cash |
| --- | ---: | ---: | --- | ---: | ---: | ---: | ---: |
| v0.27.1 Arcade | 2.43 | 133/146 | 13/133/0/0 | 42 | 14 | 231.7 | 731.7 / 451.7 |
| BOSS-R1 Arcade 35/60 | 1.73 | 98/104 | 25/16/26/37 | 2 | 9 | 220.8 | 720.8 / 440.8 |
| BOSS-R2 Arcade 45/70 | 1.72 | 93/103 | 25/21/25/32 | 2 | 9 | 204.7 | 704.7 / 424.7 |
| v0.27.1 Chill | 2.35 | 127/141 | 13/128/0/0 | 43 | 16 | 221.7 | 721.7 / 441.7 |
| BOSS-R1 Chill | 1.65 | 90/99 | 25/26/48/0 | 2 | 9 | 184.0 | 684.0 / 404.0 |
| BOSS-R2 Chill | 1.65 | 90/99 | 25/26/48/0 | 2 | 9 | 184.0 | 684.0 / 404.0 |

The two repeat encounters were in Chapter 2 when Grind was alone in the rematch pool. Production debuts across the six seeds were Grind at Cup 5, Manager at Cups 10–12, Kettleby at Cups 15–18 and Steepini at Cups 22–24. All primary campaigns reached Cup 100 with zero game overs. Each engine and mode bought 84/84 Shortages at 20 Tea Cash.

| Steepini first Arcade rematch | Rung 2 | Rung 3 |
| --- | ---: | ---: |
| 35/60, original six seeds | 0/6 | 6/6 |
| 45/70, original six seeds | 1/6 | 5/6 |
| 35/60, 30 matched seeds | 0/30 | 30/30 |
| 45/70, 30 matched seeds | 3/30 | 27/30 |

The 30-seed production sensitivity test used seeds 1001–1030 through Cup 100 under each pair of floors. Its first rematches occurred at Cups 43–53. In Chill, all six first rematches were Rung 2. The Arcade data puts a limit on what the threshold change achieves. Sequential rung progression requires a separate owner decision.

Escaping Kettleby at Cup 15 or Steepini at Cup 22 pays zero. In the scripted retries, each returns at Rung 1 and pays 15 only on the first win. The late released Cup 65 save introduces Kettleby at Cup 66 and Steepini at Cup 69. Their first late rematches are Rung 3, with the jump cap protecting them from a first rematch at Rung 4.

[Full study results](../boss-r2-evidence-20261205/study-final.json) · [Reproduction script](tests/qualification/boss-r2-study.mjs) · [Released save fixtures](tests/fixtures/pot-0.27.1.json)

## Saves and interruption boundaries

- Schema 8 adds exactly three pot state fields. `bossBook` stores wins, escapes, appearances and last-seen cup for each boss plus the last encounter cup. `bossDue` stores the pending boss, rung and debut status. `boss` is empty at a valid reading checkpoint. `random.bosses` is salted from the normal stream seed.
- Schema 7 migration copies all existing pot state, all six RNGs and pinned tea. It infers completed chapter milestones and Manager appearances from progress and history. Historical rematch outcomes absent from Schema 7 remain unknown. Existing pending rematches are converted to the appropriate rung. Existing pending milestones keep their schedule. Kettleby and Steepini start unmet.
- The genuine Schema 7 release fixtures cover Cup 3 Arcade, Cup 8 Chill, the pending Grind rematch at Cup 41 Arcade, and late Cup 65 Arcade. The study also migrates 12 emitted source snapshots across both modes. Old unit and browser fixtures exercise Schemas 1–6. Comparison of the full saved state covers scores, stats, secrets and discoveries, upgrades, supplies, tea, mode and chapter. Browser controls and mode records retain their existing independent storage formats.
- Tests reject unsupported schemas, active encounter objects, unknown bosses or incompatible schedules, corrupt ledgers, disallowed rungs and repeat debut rewards. Checkpoint and bundle tests cover both pending and settled states. The genuine Cup 41 rematch pays exactly 10, restores the original chapter state, and never pays the completed milestone again.
- As in the release, a save represents the last normal-cup reading. Leaving during an encounter or its outro and reloading returns to the saved reading. Temporary rewards from that abandoned timeline are rolled back. When the next normal-cup checkpoint lands, it stores the updated ledger, supplies and payout together. A reload from that checkpoint cannot award the same encounter again.
- Opening an old save migrates it in memory. The next successful checkpoint writes Schema 8 under the same local key. v0.27.1 cannot reopen that replaced pot. A copied original Schema 7 save remains usable in v0.27.1.

## Performance and build

| Main JavaScript | Raw | Gzip |
| --- | ---: | ---: |
| Exact released v0.27.1 build | 378,953 B | 134,655 B |
| BOSS-R2 | 460,629 B | 162,546 B |
| Increase | 81,676 B (+21.6%) | 27,891 B (+20.7%) |

Both builds use the same 59,071 B CSS asset and the same CSS hash. The tracker chunk increased by 7 B raw. The candidate has no scanned research-loader or lab-control markers in its JavaScript or CSS. Identical SHA-256 hashes cover all six files from standalone build and Playwright preview.

The first local commit dropped a generated arena-radius property read when it removed an inherited export. Restoring that export reproduced the byte-for-byte browser-qualified build. The alternate build and the matching final manifests remain in evidence.

The Node benchmark times only fixed-step simulation updates with the pilot and logging outside each timing interval. Boss-cell medians spanned 0.0004–0.0012 ms for the release, 0.0003–0.0018 ms for accepted research and 0.0004–0.0027 ms for production. The highest within-cell 95th percentile rose from 0.0051 ms in released encounters and 0.0068 ms in research to 0.0086 ms in production. Ordinary-cup update p95 ranges were 0.0010–0.0021 ms released and 0.0012–0.0022 ms production. These figures describe one Node session and exclude canvas rendering, audio and mobile hardware.

The headless Chromium comparison used fresh 1280×720 contexts, held Steam, and sampled 180 animation-frame intervals after 45 warm-up frames. Ordinary cups and the two legacy bosses ran in released/candidate/candidate/released order. Kettleby and Steepini ran twice each at Rung 4. The median interval was 16.7 ms in every run. Grind p95 was 33.3–33.4 ms in the release and 33.4 ms in the candidate, with 24–29 vs. 25–28 intervals over 25 ms per run. All other p95s were 16.7–16.8 ms. These are whole-frame timings from one desktop environment, including canvas and UI work. [Chromium measurements and context](../boss-r2-evidence-20261205/browser-performance.json)

## Launch and human acceptance

```powershell
Set-Location 'D:\Projects\Steeped-in-Trouble\tmp\v0.28.0-boss-r2'
$env:PATH = "D:\Projects\_tools\node-v24.22.1-win-x64;$env:PATH"
git rev-parse HEAD
npm.cmd run build
npm.cmd run preview -- --host 127.0.0.1 --port 4466 --strictPort
```

Open the built candidate in a disposable browser profile. The title should show version 0.28.0. Add `?seed=1001` for a natural replay. [Local production preview](http://127.0.0.1:4466/Steeped-in-Trouble/)

For a targeted acceptance encounter, the evidence directory includes `acceptance-saves.json`. Recreate it with `node tests/qualification/boss-r2-study.mjs --acceptance-saves`. From the worktree, the example below copies a checkpoint-loading statement for Arcade Manager Rung 3. Paste the generated statement in DevTools **on the disposable preview origin**, then select Continue Your Pot. Change the mode and encounter key to compare cases.

```powershell
$saves = Get-Content '../boss-r2-evidence-20261205/acceptance-saves.json' -Raw | ConvertFrom-Json
$checkpoint = $saves.arcade.'manager-r3'
$raw = ConvertTo-Json -InputObject $checkpoint -Depth 60 -Compress
$argument = ConvertTo-Json -InputObject $raw -Compress
Set-Clipboard ("localStorage.setItem('steeped-in-trouble:pot-save', " + $argument + "); location.reload();")
```

- Continue the genuine Schema 7 Cup 41 save. Check the reading and Rung 2 Grind rematch, cash, supplies and existing progress. Resume again after the next checkpoint.
- In Arcade, return a gold bean, cancel Kettleby's whistle with Cork, and return Steepini's marked card before a cup guess. Check the wind-up, counter and reward cues with sound enabled.
- In Manager Rung 3, return Reply All and watch Wave 2 continue in Arcade and cancel in Chill. Check Circular and safe-lane readability. At Rung 4, check branch-office claims.
- Try an escape and a victory. Verify the cup continues after each, the victory payout appears once, and pause/resume holds the clock. On touch and with reduced motion, confirm Steam, Tea Break, warning readability and contrast.
- Decide whether the measured 3/30 first Arcade Rung 2 appearances are acceptable under 45/70.

## Limits

Scripted play measures mechanical behavior, reward and progression. Human difficulty, audible mix, and physical-device accessibility remain at the acceptance gate. This is a local Windows candidate qualification. Hosted Windows and Ubuntu runs, Safari and physical mobile testing remain outside this checkpoint. The known historical Windows preview issue #54 remains mitigated with residual risk, with preview diagnostics retained.
