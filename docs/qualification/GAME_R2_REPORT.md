# GAME-R2 production integration

GAME-R2 integrates the owner-accepted GAME-R1 configuration D into ordinary
Arcade and Chill cups. Released v0.26.1 is
`37ccc7549d59a506b4d8a9938c2241c097924d86`. The accepted production candidate is
`4f4ed7d64a7090f05bd896fffd85d67761857bb6` on `feature/v0.27.0-game-r2`. The
[GAME-R1 acceptance record](../ACCEPTANCE-GAME-R1.md) captures all nine KEEP
decisions and the 5/5 rating for combined play.

## Local production preview

With the accepted candidate checked out and Node and dependencies installed,
start the preview and open `http://127.0.0.1:4398/Steeped-in-Trouble/`.
Browser saves are scoped to this local origin.

```sh
npm run build
npm run preview -- --host 127.0.0.1 --port 4398 --strictPort
```

Turn on sound. Steer with the arrow keys or A/D and aim with Space, or use the
on-screen controls. Hold Steam whenever you like. Use manual Steam in Chill
to try Precision. From Cup 2 onward there are enough leaves to hear Cadence
before the final hit ends the cup.

## Changes and lifecycle

| Area | Integration |
| --- | --- |
| Simulation | `src/gameplay/tabletop.js`, `src/gameplay/precision.js`, and the existing round, spawn, volley and collision paths in `src/core/game.js` and `src/gameplay/weapons.js`. |
| Carom behavior | Pair ordinary arrivals using the normal spawner and RNG. The shortened 0.22 s interval is repaid at the second arrival. The lead is three lanes from its partner. The 3.2 s lifetime, 8 s spacing between attempts and cap of three successful caroms per cup follow GAME-R1. |
| Scoring | The direct hit uses the standard Steam path. One volley earns at most one streak step. The secondary clear goes through the ordinary leaf-clear routine with Milk eligibility and no volley ID. It earns points and cup progress with zero incremental Tea Cash, supplies, Steam kills or streak steps. The normal end-of-cup rewards still apply. |
| Interactions | Special-object-only volleys are neutral. A whole miss breaks the streak. Cream carry and Twin Steam can still clear multiple direct targets. Sugar, Steam Nova, a wake and Double Gilt splash cannot initiate caroms or advance Precision. A partner already cleared in the same frame never clears twice. |
| Audio | The H1 voicings and one rebound play through the existing effects bus. Gain is 0.018 per chord, ordinary spacing 0.16 s, and arrival tail 0.20 s. The warning event cuts queued and sounding notes and prevents chord scheduling for 0.25 s, including Cadence arrivals. The rebound follows the accepted single-note treatment and replaces the partner pop. Mute, pause, Tea Break, reading, cup start, rewind, visibility loss and teardown cut the new voices. |
| Presentation | Canvas badge with pips, progress line, tier pulse, mobile scale and break fade. Rim marker and expiring link follow R1. Reduced motion uses a fixed badge border, instant badge removal on a break, and a dotted link near expiry. |
| Modes and sessions | Pause and Tea Break suspend the live table. Reading and game over discard pending volleys and pair data. Lead direction alternates across cups in the active pot and starts fresh on restart, New Pot or restore. Chill Auto Steam can carom and is neutral for Precision. |
| Training and encounters | Training Cup retains its existing isolated controls exercises. Its final drill is about putting those controls together. Pair formation and chasing streaks can be learned in normal cups with the short Tea Break reference. Both mechanics are inactive in Training, boss fights and Hot Chocolate Havoc. |
| Saves and analytics | Schema 7 and all progress, preferences and record formats are intact. The live feedback uses weak storage keyed to the simulation state. The new events add no analytics fields or tracking events. Keyboard and touch use the existing Steam, Milk and Sugar entry points. |
| Docs | [README](../../README.md), [gameplay design](../GAME_DESIGN.md), the in-game Tea Break reference and the [roadmap](../ROADMAP.md). The roadmap includes the next boss research and deferred Windows/workflow maintenance. |

## Equivalence and evidence protection

The accepted laboratory is `4a43deb1fd5e02454b27e907557939325391a8d7`.
GAME-R0 is `5b6f76ad0974fd42579925af09a538eea66c8d17`. Both worktrees
retain their code, evidence, acceptance material, simulation results and
failure logs. Return to Sender still lives in GAME-R0. The GAME-R1 branch
retains `research/game-r1/BOSS-EXPANSION-v0.28.0.md`. The external H1
research remains available in the local v0.24 research directory.
The GAME-R1 report discloses the accidentally deleted `simulate-1` log.
That evidence remains missing.

In production a new link is suppressed if a leaf crosses the urgent band
or starts warning while the two arrivals are being paired. GAME-R1 checked
only at the earlier scheduling frame. Production repays the spawn interval
even when the link is suppressed. An unmodified GAME-R1 comparison and a
second, test-only reference with the formation-time guard isolate any
resulting differences. Pair direction follows the interactive lab's
per-pot parity. The old extended lab script reset its link counter at each
cup and also used that counter to steer the next lead's lane.

The replay uses four matched seeds, both modes, Cup 1/10/30/50/80 starts,
eight consecutive cups from each start, and the accepted hold, aim,
human-like and carom-seeking pilots. It also covers Chill Auto Steam,
undefended cups, repeat and milestone bosses, and forced Milk and Sugar.
It compares event sequences, RNG/state and checkpoint digests, individual
cup stats, the 20 Tea Cash shortage purchase, and boss outcomes. These
scripted results measure mechanics and consistency. Sound comfort,
attention and enjoyment come from the owner's GAME-R1 acceptance.

## GAME-R1 test inventory

| GAME-R1 checks in source order | Production coverage |
| --- | --- |
| 1. R0 ladder parity | Preserved in the original 26-check run. Production transfers the accepted R1 H1 ladder only. |
| 2–5. R1 voicings, D minor, tiers/progress/arrivals, rebound pitch | `precision.test.js` plus direct replay comparison for all streak values from 0–120. |
| 6–10. Rate limit, warning window, gain, tuned rebound and cancellation | `precision.test.js` and the focused real-browser audio probes. R0-specific behavior stays covered by the preserved research suite. |
| 11–14. Volley order, special/miss/close, carry, single-step combined rewards and tier boundaries | `tabletop.test.js` tests the ledger, duplicate events, live clears and exact rewards. The rejected each-leaf configuration remains in the research suite. |
| 15–19. Sugar/Nova/Milk/Twin, partner Milk credit, last leaf, Chill manual/auto, guard | `tabletop.test.js` and matched gameplay, with additional cases for warning onset after scheduling and a partner cleared directly in the same frame. |
| 20–21. Badge visibility, scaling, fade and reduced motion | Canvas checks in `tabletop.test.js` and Chromium, Firefox and mobile emulation. |
| 22–25. Determinism, checkpoint boundary, bosses and holding Steam | Existing deterministic and compatibility suites, `tabletop.test.js`, and matched replay against D and the release for the direct boss scenarios. |
| 26. Research parameter fallbacks | Preserved lab-only test, plus production build and direct launch checks of the lab-free runtime. |

Two historical undefended tests in the complete existing unit suite now
isolate Saucer Carom in the test fixture because the old exact trajectories
predate paired arrivals. Both historical inputs and exact equality
assertions are retained. The new unmodified production path is compared to
GAME-R1 D using separate undefended replays.

## Exact candidate qualification

The original report is preserved in the accepted candidate's history.
The local GAME-R2 archive at `tmp/game-r2-evidence/final/` in the GAME-R2
worktree contains `RESULTS.md`, the exact candidate manifest, suite and
replay results, bundle and performance measurements, raw logs and browser
artifacts. Earlier diagnostics are in that worktree's
`tmp/game-r2-evidence/development/`. These archives and the external H1
research require access to the local evidence storage.

GAME-R2 ran on Windows PowerShell with Node 24.22.1. Full regression used the
release config, two workers and zero retries. Screenshot-writing tests ran
in an archive of the exact candidate. GAME-R4 moved the focused browser
coverage into the [permanent browser suite](../../tests/browser/tabletop.spec.js).
The [GAME-R2 replay](../../tests/qualification/tabletop-replay.js) expects
the preserved release and GAME-R1 sources or paths supplied through
`GAME_R2_RELEASE` and `GAME_R2_RESEARCH`.

## Integration acceptance checklist

- In ordinary play with sound on, land two consecutive hits, check the badge
  and listen for harmony. Reach Duet and try Cadence from Cup 2 onward.
- Use a rim link to clear two leaves. Check the single rebound and continue
  playing while sometimes letting an opportunity pass. Hold Steam for part of
  the cup.
- Pause and resume through Tea Break, try the same actions with reduced
  motion, and check that a reading and Continue Pot start a fresh streak.
- In Chill, try both manual and Auto Steam. Check that Auto Steam still
  takes caroms and that the Precision badge rests.

The owner passed all six GAME-R2 production integration criteria, carrying
forward the GAME-R1 acceptance of both mechanics. GAME-R3 subsequently
qualified the candidate independently with documented limitations.
Physical touch hardware and listening on other devices remain outside the
automated evidence.
