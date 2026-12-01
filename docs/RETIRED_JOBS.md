# Standalone job retirement and recovery

The owner retired the four jobs from scheduled play and from The Spoon's Other Jobs in CORE-R1. The final production implementations, art, synthesized audio, tests and documentation are recoverable together at `v0.25.0` (`b570cf1fcf4dd88046769c12c6b1e6ac21b7b08c`).

| Feature | Original paths at v0.25.0 | First implementation and release | Reusable material |
| --- | --- | --- | --- |
| Tea Run and Flying Spoon | `src/gameplay/teaRun.js`, `src/rendering/teaRun.js`, `docs/FLYING_SPOON_TESTING.md`, `docs/images/flying-spoon/` | `979ee84`, `v0.10.0`; aerial additions `12e92ca`, `v0.11.0` | Animated spoon, sidewalk and shop, obstacles and pickups, bird, power-line and orbit sequences, runner cues |
| The Daily Pour | `src/gameplay/dailyPour.js`, `src/rendering/dailyPour.js`, `docs/DAILY_POUR_TESTING.md`, `docs/images/daily-pour/` | `3bc80e7`, `v0.12.0` | Bicycle spoon, houses and targets, newspaper flight, neighbors and their reactions, bell and route cues |
| Biscuit Breakout | `src/gameplay/biscuitBreakout.js`, `src/rendering/biscuitBreakout.js`, `docs/BISCUIT_BREAKOUT_TESTING.md`, `docs/images/biscuit-breakout/` | `4e876e1`, `v0.13.0` | Spoon paddle, cube bank angles, biscuit tray and talking biscuit, collision and result cues |
| Crossing the Street | `src/gameplay/crossingStreet.js`, `src/rendering/crossingStreet.js`, `docs/CROSSING_STREET_TESTING.md`, `docs/images/crossing-street/` | `3fc8bb3`, `v0.15.0` | Hopping spoon, traffic and safe median, route fairness planner, storefront dialogue and traffic cues |
| The Spoon's Other Jobs | `src/ui/collection.js`, `src/core/sessions.js`, `src/storage/localProgress.js`, `docs/ARCADE_COLLECTION_TESTING.md`, `docs/images/arcade-collection/` | `bd07d2f`, `v0.16.0` | Illustrated job cards, practice isolation, replay and record formats |

## Shared dependencies and licensing

- Each job draws its own Canvas art. The source of the original spoon poses, vehicles, props and scenery is the painter listed above. The shared title medallion is `public/title-hero.svg`. Historical PNGs record the accepted layouts and state changes.
- `src/audio/audio.js` holds the synthesized effects, envelopes and note sequences. `src/audio/music.js` selects scene-specific moods with the shared procedural score. There are no standalone audio files to recover.
- Recover the release's `src/config.js`, `core/game.js`, `core/state.js`, `core/random.js`, input bindings, HTML, CSS and HUD with the painters and mechanics. The three scheduled jobs use `gameplay/arcadeInterludes.js` for scheduling and one-time settlement. Tea Run uses `gameplay/shortage.js` for Tea Cash and Sugar. The common Tea Shortage, original tabletop spoon, game RNG and Karma remain in the tabletop game.
- The release uses the [MIT license](../LICENSE). Preserve its copyright and permission notice when copying or distributing substantial portions. The release describes original procedural art and sound, system fonts and no third-party game assets. For a separate project, review the name and branding and any dependencies or assets added to the recovered code.

## Recover and play

From the repository root, add a detached historical worktree. Use Node 22.12 or newer.

```powershell
git worktree add --detach tmp/jobs-v0.25.0 v0.25.0
Set-Location tmp/jobs-v0.25.0
npm ci
npm run dev -- --host 127.0.0.1 --port 44637 --strictPort
```

Open [the historical tabletop](http://127.0.0.1:44637/Steeped-in-Trouble/) and choose **The Spoon's Other Jobs** in the ready screen or Tea Break. This local origin has its own storage. To view original source without creating a checkout, use `git show v0.25.0:src/gameplay/teaRun.js`. To export the assets and their shared dependencies, use `git archive --format=zip --output=jobs-v0.25.0.zip v0.25.0`.

The tabletop-only report is at `783b27e:research/tabletop-only/README.md` on `research/tabletop-only`. The DELIVERY-R0 report, prototype source and captures are at `a430444:research/delivery-r0/` on `research/delivery-r0`. Both research branches reproduce independently of the retirement.

## Historical player data

Existing job records remain byte-for-byte under `steeped-in-trouble:arcade-records` on the original browser origin. CORE-R1 does not access that key. To recover them for historical use, copy that one entry from the browser's Storage inspector into the historical checkout's origin. Leave the source entry intact. Arcade and Chill bests stay on their existing key and include historical pot scores as earned. A new pot cannot earn the retired job points, so scores from the two rulesets are not directly comparable.

Schema 7 accepts and migrates legacy readings without replaying any pending adventure. Aerial discoveries were per-pot cosmetic flags; they retire with the job and were never a global achievement. Rewards already settled in the saved reading remain in the pot. The raw old checkpoint remains in storage until replaced by a new successful save or explicitly cleared. A v0.25.0 checkout cannot resume schema 7. Keep a copy of the old pot key if you want to use that exact pot in an older build.
