# BOSS-R4 publication handoff

2026-12-06. The owner authorized publication of **v0.28.0 — Trouble Brewing**
through live verification and GitHub Release. Work from
`tmp/v0.28.0-boss-r3` on `feature/v0.28.0-boss-r3` and use PR #59.
The original qualified head is `2541cd692fab20b14bfae203ea23fd00f9a95cb7`.
Before publication, main was `12ba28e598cafcc0fa817a05172ca9d6cd80b22a`,
v0.27.1 was Latest, and Pages deployment 8276831704 served v0.27.1.
The v0.28.0 tag was absent. [PR #59](https://github.com/libertaine/Steeped-in-Trouble/pull/59) · [BOSS-R3 hosted qualification](https://github.com/libertaine/Steeped-in-Trouble/actions/runs/47600946719)

BOSS-R0, R1 and R2 human acceptance carries forward, including the Arcade
45/70 thresholds and the accepted Steepini rematch distribution. Gameplay is
frozen. Schema 8 migrates supported existing saves. v0.27.1 cannot resume
Schema 8 checkpoints. Issue #54 stays open as mitigated with residual risk.

The local progress journal and new logs are in
`../boss-r4-evidence-20261206/`. Read `progress.md` there before resuming.
Keep the prior BOSS-R2 and BOSS-R3 evidence and documentation images.
The release gates require 1,272 unit tests in 59 files and 749 browser cases
(279 Chromium, 279 Firefox, 191 mobile Chromium) on each required Windows
and Ubuntu run, with attempt-one success, zero retries, flakes or unexpected
skips. After exact-head local and hosted qualification, verify the locked
standard merge, qualify the merged SHA, and verify Pages still serves
v0.27.1. After tag-triggered qualification and deployment, verify all six
live assets and the isolated production smoke before publishing Latest.
Stop at any failed release gate and preserve the evidence.

## BOSS-R3 handoff

2026-12-05. Independent qualification of the owner-accepted v0.28.0 production integration (`1c75ddcdba642c285d2dc62bb0f84c79849862ef`) in isolated worktree `D:\Projects\Steeped-in-Trouble\tmp\v0.28.0-boss-r3` on branch `feature/v0.28.0-boss-r3`. The accepted BOSS-R2 worktree (`D:\Projects\Steeped-in-Trouble\tmp\v0.28.0-boss-r2`) was not modified.

- Released baseline: `12ba28e598cafcc0fa817a05172ca9d6cd80b22a`
- Accepted research: BOSS-R0 `098ccc393a556d2bba2c1cb5cf533d48f2ae208a`, BOSS-R1 `8eac59415592a503d2cfedd1205bad8e9b44a764`
- Accepted production integration: `1c75ddcdba642c285d2dc62bb0f84c79849862ef`
- Evidence directory: `../boss-r3-evidence-20261205/`

## Progress (local qualification complete — proceeding to hosted qualification)

- Audited Schema 8 persistence/migration (`src/core/checkpoint.js`, `src/gameplay/bosses.js`), reward settlement (`src/core/game.js`, `src/gameplay/grind.js`, `src/gameplay/mycelium.js`, `src/gameplay/bosses.js`), scheduling/difficulty, ordinary tabletop protection, HUD/telegraphs for direct R1 -> R3 progression, and every modified unit/browser test against `12ba28e598cafcc0fa817a05172ca9d6cd80b22a`.
- Confirmed zero Critical, High, or Medium production defects. Confirmed `GRIND_RIM` restoration in `1c75ddc` and verified all 6/6 built and served production assets match the accepted BOSS-R2 SHA-256 hashes byte-for-byte (`build-1-sha256.txt`, `build-final-sha256.txt`, `served-dist-sha256.txt`).
- Independently reproduced:
  - 16/16 accepted BOSS-R1 research checks (`boss-r1-checks.log`).
  - 64/64 research-to-production combat traces, 64/64 deterministic repeats, 6/6 ordinary-cup traces vs v0.27.1, 12/12 same-floor 35/60 campaigns vs BOSS-R1, 12 legacy Schema 7 migrations, and 30-seed 45/70 Steepini sensitivity (3/30 R2, 27/30 R3) (`study-1.json`).
  - 9/9 independent qualification checks (`independent-checks.mjs`, `independent-checks.log`): real v0.27.1 escaped Grind milestone migration & retry, downgrade fail-closed check against v0.27.1, 23 invalid/incomplete Schema 8 rejection cases, real-combat victory/perfect/non-perfect/idempotent settlement across all 4 bosses x 4 rungs, timeout & 3-scald escape zero-reward checks, mid-boss/post-settlement checkpoint round trips, Shortage -> Boss -> Day ordering with Tea Tray preservation, R1 -> R3 HUD checks, and M4 probability ramp.
- Closed test-only permanent unit coverage gaps (R3-01) in `tests/unit/bossExpansion.test.js` (Grind R3 ricochet bounce, Manager R3 circular 3-memo burst, real-combat Kettleby/Steepini kills + Perfect Brew cup restoration + non-perfect victory + 3-scald escape + repeated `primaryAction()` idempotency, Shortage -> Boss -> Day ordering, and additional invalid Schema 8 rejections). Zero production code changes.
- Local qualification passed completely on first attempt:
  - ESLint (`lint-final.log`): 0 errors/warnings.
  - Release unit gate (`unit-final.log`, `unit-final.json`): **1,272/1,272** passed in 59 files, zero skips or todos.
  - Production build (`build-final-sha256.txt`, `served-dist-sha256.txt`): 88 modules, 6/6 SHA-256 exact match with `1c75ddc`.
  - Full local release browser regression (`full-1.log`, `full-1-html/`, `PLAYWRIGHT_PORT=4467`): **749/749** first-attempt passes in 44.5 minutes (279 Chromium, 279 Firefox, 191 mobile-chromium), zero retries/flakes/skips.
  - Preview diagnostics (`full-1-preview.jsonl`): 86 entries (85 samples), 0 diagnostic errors, 0 Event 4231 observations on `127.0.0.1:4467`.
  - Documentation images (`post-full-doc-images-sha256.txt`): 30 generated copies archived to `generated-doc-images/`, restored, 300/300 SHA-256 verified unchanged.
- Authored `BOSS_R3_REPORT.md` and committed the exact final candidate on `feature/v0.28.0-boss-r3`.

## Hosted qualification

- Both operating systems qualified `2541cd692fab20b14bfae203ea23fd00f9a95cb7` on attempt one. Local copies of the run metadata and logs remain in `../boss-r3-evidence-20261205/`. [Required PR CI](https://github.com/libertaine/Steeped-in-Trouble/actions/runs/47600946521) · [Full hosted regression](https://github.com/libertaine/Steeped-in-Trouble/actions/runs/47600946719)

## Commands used

```powershell
Set-Location 'D:\Projects\Steeped-in-Trouble\tmp\v0.28.0-boss-r3'
$env:PATH = "D:\Projects\_tools\node-v24.22.1-win-x64;$env:PATH"
npm.cmd run lint
npm.cmd run test:unit:release
npm.cmd run build -- --outDir D:\Projects\Steeped-in-Trouble\tmp\boss-r3-evidence-20261205\build-final
node D:\Projects\Steeped-in-Trouble\tmp\boss-r3-evidence-20261205\independent-checks.mjs
$env:BOSS_R2_RELEASE = 'D:\Projects\Steeped-in-Trouble'
$env:BOSS_R2_RESEARCH = 'D:\Projects\Steeped-in-Trouble\tmp\v0.28.0-boss-r1'
$env:BOSS_R2_RELEASE_DIST = 'D:\Projects\Steeped-in-Trouble\tmp\boss-r3-evidence-20261205\release-build'
$env:BOSS_R2_CANDIDATE_DIST = 'D:\Projects\Steeped-in-Trouble\tmp\boss-r3-evidence-20261205\build-1'
node tests/qualification/boss-r2-study.mjs
$env:PLAYWRIGHT_PORT = '4467'
npm.cmd run test:browser:release -- --output=D:\Projects\Steeped-in-Trouble\tmp\boss-r3-evidence-20261205\full-1-artifacts
```

---

# BOSS-R2 handoff

2026-12-05. Resumed the existing feature/v0.28.0-boss-r2 worktree at released baseline 12ba28e598cafcc0fa817a05172ca9d6cd80b22a with the inherited implementation unstaged. Accepted research is 8eac59415592a503d2cfedd1205bad8e9b44a764.

Inherited Playwright output recorded eight failed cases across Chromium and Firefox. Preserved the complete test-results directory in ../boss-r2-evidence-20261205/inherited-browser before launching any new browser checks. No inherited unit JSON was present. Process inventory was read using Get-Process after CIM access was denied. No processes were stopped.

Evidence for this continuation is under `../boss-r2-evidence-20261205/`. Final gate is human integration acceptance.

## Continuation record

- The resumed tree passed 1,263 unit cases. Its ESLint run found six errors in the inherited study. The historical assertion audit reproduced seven failures after reinstating raw comparisons everywhere. The revised checks retain recorded ordinary-cup data and limit allowances to the change in rematch scheduling and settlement.
- The inherited Playwright traces identified two uses of a browser snapshot missing Tea Cash, the wrong localStorage key, and a shared browser save that reopened Arcade in the Chill Agenda check. Repaired those fixtures. A second pass exposed a Kettleby note-frame race and a Firefox crash before navigation in the workspace sandbox. Preserved both attempts. A blank Firefox page reproduced the sandbox failure and opened successfully with normal local browser permissions. An intervening focused invocation stopped at a missing JSON import attribute. The corrected focused run passed all 18 cases with zero retries. Evidence in `focused-3.log` and `focused-3-preview.jsonl`.
- Added real Schema 7 fixtures from v0.27.1, using seed 1001. Reading saves cover Arcade Cups 3, 41 and 65 and Chill Cup 8. The Cup 41 save carries a pending Grind rematch. Current regression coverage checks the old key layout, all inherited state and RNG streams, storage continuity, malformed boss ledgers, and the settled checkpoint boundary.
- `unit-3.log` and `unit-3.json` record 1,267 cases. The development Manager practice shortcut subsequently gained a rung regression test. The Cup 19 regression now checks Kettleby's exact rotation history, and the same test checks the natural pending Cup 29 Manager rematch as an extra case. Production browser bundle hashing confirmed the development shortcut and unused helper cleanup have no effect on the artifact served to the full matrix.
- The 16 accepted BOSS-R1 research checks passed again. `study-4.json` records 64/64 encounter trace comparisons, 64/64 deterministic repeats, and 6/6 ordinary-cup comparisons. The initial Manager trace mismatch came from using the research pilot before its Auto Steam targeting overlay was applied on the production side. Both engines now use the same overlaid pilot. All 12 same-floor campaigns match the accepted research output.
- The main six-seed Arcade result has one Steepini first rematch at Rung 2 with 45/70, compared with none at 35/60. The 30-seed production sensitivity result in `study-final.json` is 0/30 at 35/60 and 3/30 at 45/70. The same run records the final simulation and bundle comparison and exits 0. Authentic production reading checkpoints for human acceptance are in `acceptance-saves.json`.
- The full local matrix passed 749/749 first-attempt cases in 40.8 minutes on port 4465 with the release configuration, two workers, zero retries, the exact-count reporter and preview diagnostics. All 279 Chromium, 279 Firefox and 191 emulated-touch Chromium cases passed. The 300 documentation images were copied to `pre-full-doc-images/` before the run.
- Final ESLint passes in `lint-final-4.log`. The final strict unit pass was 1,269 cases in 59 files, with zero skips or todos. Evidence in `unit-final-2.log` and `unit-final-2.json`. The final build and served release browser output have identical hashes for all six files.
- The full runner changed 30 documentation images. Archived the generated copies and restored the pre-run versions. The preservation log verifies all 300 original documentation images by SHA-256. The full preview log contains 79 samples with no collector errors or event 4231 observations.
- The supplemental Chromium measurement passed. Its 16 samples of 180 frames have a 16.7 ms median in every case. Grind's p95 is about 33.4 ms in both builds. Evidence includes `browser-performance.json`, the runner and captured images.
- The post-commit rebuild of `1a3e905` exposed one bundle difference after cleanup removed the inherited `GRIND_RIM` export. The compiled diff was the otherwise unused arena-radius property read and its adjacent declaration separator. Restored the export to reproduce the exact browser-qualified asset bytes and retained the discrepant build for the audit.

## Commands used

```powershell
$env:PATH = "D:\Projects\_tools\node-v24.22.1-win-x64;$env:PATH"
npm.cmd run lint
npm.cmd run test:unit:release
npm.cmd run build -- --outDir ../boss-r2-evidence-20261205/final-build
$env:PLAYWRIGHT_PORT = '4464'
node node_modules/@playwright/test/cli.js test --config playwright.release.config.js --retries=0 --fail-on-flaky-tests --reporter=list --output=../boss-r2-evidence-20261205/focused-3-artifacts tests/browser/bosses.spec.js tests/browser/mobile-bosses.spec.js
$env:PLAYWRIGHT_PORT = '4465'
npm.cmd run test:browser:release -- --output=../boss-r2-evidence-20261205/full-1-artifacts
$env:BOSS_R2_RELEASE_DIST = (Resolve-Path '../game-r4b-evidence/merged-source/dist').Path
$env:BOSS_R2_CANDIDATE_DIST = (Resolve-Path '../boss-r2-evidence-20261205/final-build').Path
node tests/qualification/boss-r2-study.mjs
```

Run R1 acceptance checks from the R1 worktree with `node --import ./research/boss-r1/loader.mjs --test research/boss-r1/checks.test.mjs`.

The human integration checkpoint is acceptance of the existing production candidate, with an owner decision on the measured Steepini first-rematch distribution. The report contains launch steps and the checklist.
