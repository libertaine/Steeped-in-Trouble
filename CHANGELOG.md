# Changelog

All notable changes to this project are documented here. The project uses
[semantic versioning](https://semver.org/).

## [0.29.0] — Unreleased

- **Offline Steam Deck and Linux edition** (x86-64). A standalone package runs
  natively on SteamOS without Proton, root access or an internet connection.
  Install it in Desktop Mode, add it to Steam as a non-Steam game, and play with
  the controller. See [Steam Deck and Linux](docs/STEAM_DECK.md).
- **Safe upgrades.** The installer verifies the package, keeps the previous
  installation until the new one is complete, and recovers from an interruption
  (for example a flat battery) the next time it runs. Saves are never touched.
- **Save backups.** `--export-saves` and `--import-saves` copy progress, records,
  the current pot and settings to and from a file. An import is checked in full
  first, backs up the current saves, and is finished or rolled back if it is
  interrupted.
- **Controllers and handheld screens.** Play and navigate every menu with a
  gamepad, with controller button prompts. On Steam Deck-sized 16:10 screens an
  immersive tabletop presentation enlarges the cup.
- Gameplay, balance and existing saves carry forward from 0.28.0. The browser
  edition's analytics are unchanged; the offline edition has none.

## [0.28.0] — Trouble Brewing

- **Save compatibility.** Existing supported pots migrate on resume.
  v0.27.1 cannot resume checkpoints written in Schema 8.
- Maestro Kettleby and The Great Steepini join the Chapter 3 rotation.
  The Daily Grind and The Mycelium Manager gain new attacks and counters
  across their expanded rematches.
- Each boss has four difficulty tiers. The M4 Restless Cup scheduler rotates
  bosses as the gap between encounters grows. Arcade rematch difficulty uses
  the Cup 45 and Cup 70 thresholds. Chill advances through wins and caps
  at Rung 3.
- Debut and milestone wins pay 15 Tea Cash. Rematches pay 10, 12 and 15
  Tea Cash at Rungs 2, 3 and 4. Tea Shortages still cost 20 Tea Cash.
- Precision Streaks and Saucer Carom carry forward in ordinary cups.

See the [release notes](docs/releases/v0.28.0.md).

## [0.27.1] — A Spoonful of Skill

- First public release candidate for Precision Streaks and Saucer Carom.
  Manual Steam builds H1 harmony through a four-note Cadence and advances
  the visual tier badge. A marked carom lane can clear two linked leaves.
- Existing pots, continuous Steam, Arcade and Chill carry forward.
- Browser qualification uses a single explicit IPv4 loopback address and
  records preview network diagnostics. v0.27.0 publication was withheld
  after a Windows runner refused a preview asset request.

See the [release notes](docs/releases/v0.27.1.md).

## [0.27.0] - 2026-12-03 — A Spoonful of Skill

Publication was withheld after tagged Windows browser qualification failed.

- Precision Streaks build from a single melody to a four-note Cadence as
  consecutive manual Steam shots land. A badge shows your tier and pulses
  when you advance.
- Follow Saucer Carom's rim marker and aim at the linked leaf to clear its
  partner too. Both mechanics can come into play in the same ordinary cup.
- Holding Steam remains effective. Arcade, Chill and existing saves carry
  forward, including the 20 Tea Cash purchase at a Tea Shortage.

See the [release notes](docs/releases/v0.27.0.md).

## [0.26.1] - 2026-12-01 — Back to the Table

- Corrected browser checks that treated two representations of the same spoon
  orientation as different. This resolves the v0.26.0 qualification hold for
  the tabletop consolidation already available on GitHub Pages.
- Release qualification requires every browser case to pass on its first attempt
  on Windows and Ubuntu. Pages deploys from a newly pushed qualified release tag.
- Gameplay and saves carry forward from v0.26.0, including the 20 Tea Cash
  Tea Shortage purchase.

See the [release notes](docs/releases/v0.26.1.md).

## [0.26.0] - 2026-12-01 — Back to the Table

- Keep the pot moving through consecutive tabletop cups, readings and upgrades.
  Tea Run, The Daily Pour, Biscuit Breakout and Crossing the Street retire
  from scheduled play, practice and menus.
- Keep Arcade and Chill progression, the Training Cup, Hot Chocolate Havoc,
  bosses and other tabletop encounters. At a Tea Shortage, buy one Sugar for
  the next normal cup for 20 Tea Cash or skip for free.
- Continue saved pots with their settled readings, earned rewards and mode
  records. Save schema 7 retires pending standalone jobs.
  [Save compatibility and recovery](docs/RETIRED_JOBS.md)
- The main production JavaScript is 21.4% smaller than in v0.25.0.

See the [release notes](docs/releases/v0.26.0.md) and [roadmap](docs/ROADMAP.md).

## [0.25.0] - 2026-11-28 — The Heirloom Parlor

- Redrew the game's presentation as an heirloom parlor tabletop. The title
  screen has new medallion artwork and refined tea-tin lettering. The cup and
  saucer are bone china, with a glaze for each mode, Hot Chocolate Havoc and
  each boss; cracks, seams, chips, the Golden Leaf and the shatter match it.
- Restyled the tea leaves, which gain a warm ring as they near the rim, the
  teaspoon and its crimson ribbon, steam shots, particles and popups. The
  tea has a soft highlight, and discovery, chapter, tea and fortune cards are
  parchment. A revealed reading links its leaves with faint threads in the
  fortune's colour. On High graphics without reduced motion, faint steam rises
  above the cup. Ants cast a small shadow except on Low graphics.
- Restyled The Daily Grind and The Mycelium Manager. The Grind's warning
  wedges keep their existing size and timing.
- The HUD, upgrade and restock choices, reading panel, Tea Break, controls and
  The Spoon's Other Jobs use parchment and brass. The HUD cup icon shows the
  cup's condition, the four Other Jobs have illustrated postcards, and the side
  quests share the palette.
- Side-quest canvases keep square corners: rounded ones made Firefox without
  hardware acceleration clip every frame and run the side quests slowly.
- The new styling keeps 0.23.0's layout room: on phones, a reading with an
  upgrade offer still shows the next fortune and its effect, and between-cup
  ants have the same room to appear. The Easy Touch hint uses the main ink.
- Gameplay, balance, controls, saves (schema 6), records and analytics are
  unchanged from 0.23.0. Saved pots and records continue in both directions.
- Four browser tests were corrected: the Tea Break header test checks its
  one-row layout instead of a fixed height, a Crossing the Street test waits
  until the result accepts Enter, a Training Cup test installs its test clock
  before opening training from the Tea Break, and a held-input Other Jobs test
  lets the cup run one frame before pausing.
- 0.24.0 was intentionally skipped after a roadmap change. There is no 0.24.0
  release or tag.

See [release notes](docs/releases/v0.25.0.md). The historical decorative
crumb-timing issue remains open in [#51](https://github.com/libertaine/Steeped-in-Trouble/issues/51).

## [0.23.0] - 2026-11-15 — Chill, Arcade and Tea Cash

- Added Chill and Arcade selection before a new pot, with mode locked during
  play and separate best scores, best rounds, completed cups and finished plays.
- Arcade automatically takes Keep the Kettle On at every Day boundary after
  pending encounters. Heat carries forward; Fresh Brew is rejected by the engine.
  Chill retains both Day choices and its existing gentler limits.
- Auto Steam is available in Chill and disabled in Arcade, including Easy Touch;
  Easy Touch shows a manual STEAM button in Arcade.
- Sugar fires across seven lanes. Milk and Sugar carry between cups instead of
  receiving full per-round refills. Both modes start with 2 Milk and 1 Sugar;
  Chill restores 1 Milk per normal cup, Arcade 1 per 2 normal cups. Sugar has no
  passive refill. Every Milk and Sugar award is capped at capacity; next-cup
  awards are clamped when that cup starts.
- Bosses keep the carried inventory instead of refilling it. A milestone victory
  pays 15 Tea Cash, +1 Sugar and +1 Milk; a rematch victory now pays 10 Tea Cash
  and +1 Sugar.
- Sugar Rush regrows a burst every 9 seconds, at most 2 per cup. Sugar Scoop adds
  1 Sugar capacity per level and 1 Sugar at once. A Golden Cube's Sugar reward
  pays bonus points instead when Sugar is full; its jackpot fills to capacity.
- Against The Mycelium Manager each sugar dart is spent on the first memo, root
  or Manager it meets, and Synergy drops at most two memos per sugar burst.
- At a ready reading, buy +1 Milk for 10 Tea Cash or +1 Sugar for 25 with B / N
  or the supply bar, within capacity. Nothing can be bought before the bar
  appears or outside readings; Q / E remain Milk and Sugar only. Purchases at a
  saved reading persist without counting another completed cup.
- Hot Chocolate Havoc's good and great grades both still earn the extra Sugar,
  as in 0.22.0 (subject to capacity).
- Ant activity continues around reading upgrade and restock decisions where
  measured safe space permits; reduced motion, Low graphics and modal rules remain.
- Schema 6 saves include mode. Earlier schemas migrate in memory; Auto Steam
  pots become Chill and manual-steam pots Arcade. The original stored checkpoint
  remains until a subsequent successful save. Other Jobs records remain separate.
  Authentic 0.22.0 schema 5 fixtures (Auto Steam on and off) cover migration.
- Development-injected Day, Cup, boss, fortune and adventure scenarios cannot
  write legitimate records, checkpoints or saved-pot deletion. Plain `?debug`
  play remains eligible; the legacy migration preview uses disposable storage.
- Resolved the between-cup ant report's Milk HUD discrepancy as a stale test
  expectation: jackpot full Milk is the current capacity, 3/3.

See [release notes](docs/releases/v0.23.0.md). The historical decorative
crumb-timing issue remains open in [#51](https://github.com/libertaine/Steeped-in-Trouble/issues/51).

## [0.22.0] - 2026-11-08 — The Training Cup

- Added the Training Cup, an optional, replayable five-stage tutorial offered
  from the title screen, Field Guide and Tea Break. It teaches movement, steam,
  milk, sugar and a short practice wave using the game's real movement, weapons
  and collisions. Training stays separate from saved pots, records, normal
  progression and analytics events. See [docs/TRAINING_CUP.md](docs/TRAINING_CUP.md).
- Made the existing Compact layout the single presentation on desktop, tablet,
  and phone. Removed the Full/Compact switches and retired the saved view
  preference; old view URLs still load normally. Touch and keyboard controls,
  responsive adaptations, instructions, and readings retain their behavior.
- Kept Day and Tea Shortage choices readable and clickable in narrow and short
  windows: required choices scroll within their own space, narrow Day cards
  stack, and the action dock no longer covers choice text or buttons.
- Fixed a one-frame blank canvas when a responsive layout change resized it,
  including on pause and resume. The current scene now repaints immediately
  after the resize; gameplay is unchanged.
- Made the analytics module an optional, nonblocking load, so a privacy
  extension that blocks it can no longer prevent the game from starting. Event
  contracts and privacy controls are unchanged. See
  [docs/ANALYTICS.md](docs/ANALYTICS.md).

## [0.21.0] - 2026-11-05 — Keeping Count

- Restored numbered keyboard hints on upgrade and Tea Shortage choices in
  Compact View and narrow windows.
- Aligned the instructions overlay with the vintage title screen's parchment,
  tea-green lettering, gold borders and rectangular buttons. Its spacing now
  follows the window's height, so it fits without Georgia installed.
- Added privacy-friendly usage analytics to the published game: Umami's anonymous
  pageviews, plus `game_start`, `round_milestone` and `engaged_*` events. The
  tracker never loads locally, in tests or debug scenarios, with Do Not Track, or
  with `?analytics=off`. Scores, inputs, seeds and saves are not sent, and the game
  plays the same if the tracker is blocked. See
  [docs/ANALYTICS.md](docs/ANALYTICS.md).

## [0.20.0] - 2026-11-04 — Tiny Heroes, Big Tea Problems

*Now with More Bugs! The ants are intentional.*

- **Vintage tea-adventure title screen:** original SVG artwork stars a caped
  spoon, ants and a very demanding teacup, with responsive tea-label styling,
  keyboard navigation and motion-aware steam.
- **Inter-round text mischief:** occasional ants borrow a decorative caption;
  functional reading information and controls remain available.
- **A small ant colony:** now and then a few ants wander the
  empty space beside the cup and leave again, from one on a small screen to
  six on a large one (two in Low graphics, none on a phone held upright).
  Occasionally one follows another, two stop to greet each other, or a few
  head the same way for a while, and now and then one finds a crumb, looks
  it over and carries it home. Rarely, a sugar cube far too big for any one
  of them turns up, and three or four gather round and haul it away
  together, not always quite in step. They stay out of the game and its
  controls, hide when there is no room (and in any narrow upright window),
  stay put while the game is paused, and are absent when reduced motion is
  requested. Decorative only; gameplay is unchanged.
- **Quick sound switch:** a speaker button on the title screen, at the top of
  the game and in the Tea Break mutes and unmutes all sound, music and
  effects together, and **M** does the same from anywhere (holding it, or
  pressing it with Ctrl, Alt, Meta or Shift, does nothing). The choice is
  remembered in this browser; a remembered "on" waits for the first key
  press, click or tap, as browsers require. Unmuting no longer plays a chirp.
  **M no longer pours milk**: use Q or ↑.
- **A different shade for each Day:** the page around the cup takes on a
  slightly different tint for each in-game Day (Warm Parchment, Sage Cream,
  Lavender Mist, Honey Cream, Rose Beige, Blue Porcelain and Sunday Biscuit),
  repeating every seven Days. The new shade fades in over a moment when you
  choose how tomorrow brews, or appears at once with reduced motion or Low
  graphics. A continued pot comes back in its own Day's shade. The cup, the
  game area, the HUD, readings, buttons and the title screen keep their
  colours, and the HUD's Day count is unchanged. Decorative only; gameplay
  and saves are unchanged.

## [0.19.0] - 2026-11-03 — The Cup Has Gone Fungal

*There is something growing in the tea. It has a manager.*

- **Mushroom Tea:** puffballs release spore clouds, and sprouts make the
  familiar cup behave a little less familiarly. Beat the Mycelium Manager
  to open Chapter 3; its first cup introduces Mushroom Tea before it joins
  the rotation.
- **Strange Happenings:** Time Rewind, Breathing Cup and Impostor Spoon
  interrupt Mushroom Tea with theatrical surprises. Their schedule follows
  Mushroom Tea cups and continues across saved pots.
- **The Mycelium Manager:** cut back roots, pop memos and dodge all-hands
  meetings. Rematches escalate with The Reorg, Back-to-Back Meetings,
  Synergy and combinations of those twists.
- **Chapter 3 and Rush Hour:** a faster late-game pace, with occasional
  spread-out arrivals in eligible teas. Days still control Heat; Chapters
  control content. Rush Hour remains an initial version for tester feedback.
- **Tea Tray:** temporary rewards keep late-game offers useful after
  permanent spoon upgrades are exhausted.
- **Fortune distribution:** readings use the last 16 settled leaves and a
  revised Spiral threshold, so busy cups no longer overwhelmingly favor
  the Spiral pattern. Milk and concentrated play retain their identities.
- **Saved-pot compatibility:** additive checkpoint migrations preserve
  earlier saved pots, including 0.16.0 and 0.18.0 fixtures; the current
  checkpoint schema is 5.

Desktop keyboard play remains the primary experience. Mobile testing has
primarily used browser emulation. Additional human gameplay testing was
waived for publication; Manager difficulty, phone readability and Rush Hour
feel remain open to public tester feedback. The Manager currently shares
The Daily Grind's musical arrangement.

## [0.18.0] - 2026-11-02 — Room for Tea

*The cup has finally found some room to breathe.*

### The Cup Takes Center Stage

- Full View fits the whole cup inside the browser window, with the HUD,
  controls and Pause / Menu still visible. Previously the bottom of the cup
  could be cut off on common laptop screens (at 1366×768 under four-fifths
  of it was visible).
- Large desktop windows use their extra space: at 1920×1080 the cup grows
  back to nearly its original size. Full View buttons have a 44px minimum
  height; Compact View keeps its existing layout.
- No horizontal scrolling or overlapping controls at any of the measured
  desktop and phone sizes.

### A More Useful HUD

- An illustrated strip above the cup shows the porcelain's spill margin,
  the milk jug, sugar cubes, leaf catches and the current objective, with
  exact counts for bonus resources.
- Special modes (The Daily Grind, Havoc and all four adventures, Tea
  Shortages and Days) show their own resources and status instead of
  suspended pot resources, and hide the irrelevant pot score.
- Resource use and catches are announced politely to screen readers;
  decorative icons are hidden from them, and reduced motion is respected.

### The Reading Ceremony

- The animated leaf reading takes the stage first, then one explanation of
  how the completed cup influenced the next fortune, with the cup still in
  view.
- The current fortune and the pending one are labelled separately.
- The Leaves Lie keeps its reveal and retraction; Continue (and Enter) wait
  for the ceremony to finish. Picking an upgrade still continues at once.
- Both upgrade choices stay reachable, with a brief acknowledgement.
- Tea Break has four sections: Current Pot, Tea & Fortunes, The Spoon
  (owned upgrades and their effects), and Controls & Settings.

### Controls That Know When to Leave

- New **On-screen controls: Auto / Show / Hide** setting in Tea Break →
  Controls & Settings, remembered between visits.
- Auto follows your primary pointer: desktop keyboards and mice no longer
  get touch buttons, while phones and tablets keep them. A secondary
  touchscreen or a narrow desktop window doesn't switch them on.
- Hiding the buttons removes the 190px control rail and gives the cup the
  recovered width. Keyboard shortcuts and Easy Touch cup gestures keep
  working.
- The instructions and Tea Break describe the controls actually in effect;
  hidden buttons can't be reached with Tab.

Gameplay balance, fortune probabilities and saved-game formats were not
intentionally changed; saved 0.17.x pots continue. Mobile behavior was
checked in browser emulation; this release makes no physical-device or
screen-reader certification.

## [0.17.1] - 2026-11-01 — Arcade Welcome

- Interactive 80s arcade title screen: an explicit click, tap, or fresh Enter
  opens the instruction overlay introduced after v0.17.0, before gameplay.
- Improved keyboard input isolation across the title, instructions and dialogs;
  held inputs must be released before they can affect gameplay.
- Returning from Tea Break restores cup focus, so Space fires steam immediately
  without clicking the canvas; deliberate Tab navigation retains button activation.
- Consistent arcade button palettes on hover, with distinct keyboard focus and
  pressed states. Gameplay mechanics and saved-game schemas are unchanged.

## [0.17.0] - 2026-10-30 — The Cup Remembers

*The leaves remember what you did. The porcelain remembers what happened.*

### Added

- **What the cup remembers:** each reading opens with up to two truthful
  observations about the round (its leaf pattern, spills, heavy milk or
  sugar, narrow escapes, a clean cup) and the fortune each favored, or one
  neutral line when nothing stood out. The fortune card then names the
  actual next cup, its effect in one line, and whether the leaves took the
  hint. Secrets join the panel in their own words. Compact View shows the
  reasons and effect as text under the cup.
- **The cup's condition** replaces the heart counter: REINFORCED, CUP STABLE,
  PORCELAIN CRACKED, STRUCTURAL FAILURE IMMINENT, SHATTERED, with a polite
  screen-reader status. Adventures keep their own counters.
- **Cracks** at the exact place each damaging spill went over the rim,
  deterministic and cumulative, kept to the porcelain and a sliver of tea.
  Losing a bonus fourth cup leaves only a chip in the glaze.
- **Critical warning** at one cup left: an amber label, a slow amber rim
  pulse (steady with reduced motion), amber-edged branching cracks, and a
  ceramic creak.
- **Golden Leaf:** a rare bonus target (15% of normal cups that start
  cracked, provisional) that restores one cup, never a fourth, and fills a
  crack with **kintsugi gold** that stays for the rest of the pot. It scores
  nothing and is never a tea leaf. Golden cube and Perfect Brew restorations
  gild a crack too, with their odds unchanged.
- **The final break:** the cup parts into pieces and spills its tea before
  *THE CUP HAS HAD ENOUGH.* Skippable at once; static with reduced motion.
- Development-only `?debug&cup=` scenarios: healthy, cracked, critical,
  leaf, repair, seams, shatter and migrated.

### Changed

- Continue Your Pot checkpoints are schema 2 (a ninth, Golden Leaf, stream
  and the porcelain's history). Saved 0.16.0 pots are migrated with every
  original random cursor, pending reading, upgrade, Day choice and encounter
  intact; their cracks are drawn at fixed places because 0.16.0 never
  recorded where its leaves spilled. An old save is kept until the continued
  pot saves over it.
- Fortune selection, every weight and every other gameplay rule are
  unchanged; authentic 0.16.0 readings, leaf paths and continuations are
  replayed in the tests.
- Desktop keyboard gameplay is the primary supported experience; tablet
  and phone compatibility remain best effort. Existing automated mobile
  checks and touch accommodations are retained.

## [0.16.0] - 2026-10-30 — The Arcade Collection

- **THE SPOON'S OTHER JOBS:** play The Tea Run, The Daily Pour, Biscuit
  Breakout and Crossing the Street immediately from the start, game over,
  or Tea Break. All four use the existing mechanics and controls. Your
  active teacup waits in memory while the spoon takes another job.
- Play Again draws a new layout; Retry This One keeps the seed. Completed
  practice attempts, best points, wins and existing perfect results are
  saved in this browser. Practice rewards never reach the main pot.
- **Continue Your Pot:** one automatic checkpoint after each completed
  normal round, including settled rewards, the next fortune, pending
  choices and all eight gameplay RNG cursors. Closing mid-round returns to
  that reading, not the moment the browser closed. New Pot and Clear Saved
  Pot require confirmation; neither removes arcade records.
- Versioned, validated local data with graceful corruption and storage
  failure handling, input quarantine, original Canvas menu illustrations,
  keyboard/touch navigation, and a dedicated playtesting guide.

Released following project-owner approval after initial human playtesting,
with no errors observed. Approved gameplay, timing, scoring and save behavior
were frozen for publication.

## [0.15.0] - 2026-10-30 — Crossing the Street

WHY DID THE SPOON CROSS THE ROAD? *"Nobody knows. But apparently, it's our
problem now."*

### Added

- **Crossing the Street:** a third optional Arcade Interlude, offered after
  round 27 in Chapter 2 and then every 14 normal rounds. CROSS THE ROAD
  starts it; STAY RIGHT HERE costs nothing. Behind the offer, the street is
  already busy.
- A top-down street crossing: hop the silver spoon one square at a time
  (arrow keys or WASD, or a four-way touch pad; hold to repeat every
  0.15 s) across three lanes, a safe median and two more lanes to the tea
  shop. Small cars, delivery vans and a milk truck run in alternating
  directions at each lane's own speed and spacing, in seeded, learnable
  patterns.
- Three attempts and 40 seconds. A bump knocks the spoon aside, dazed, then
  back to the curb, costing one attempt, never a cup; the traffic pattern
  carries on unchanged.
- Scoring: 10 points for the first landing in each lane, +50 and 5 Tea Cash
  for reaching the shop, +40 for doing it without a bump. Results: NOT A
  SCRATCH ON THE SILVER!, THE SPOON MADE IT!, or THE TRAFFIC HAS SPOKEN.
  Rewards settle once.
- Original procedural street art and humor: a roadside sign with views on
  cutlery, a pedestrian signal that counts down the clock, a SUSPICIOUSLY
  FRESH milk truck, and a short doorstep exchange with the shopkeeper.
- Synthesized hop, lane, whoosh, clank, success and failure sounds and a
  hurried variation of the soundtrack.
- Fixed 120 Hz steps with closed-form traffic positions, swept-box
  collisions (no tunnelling at any speed), an independently salted road
  generator, and a fairness check: every road must admit a cautious
  crossing from the curb at every sampled moment, or it is redrawn.
- Development-only practice shortcuts and deterministic replay; see the
  [testing guide](docs/CROSSING_STREET_TESTING.md).

### Changed

- The Arcade Interlude schedule now holds three adventures. When more than
  one is due, the one that has waited longest is offered first; shortages,
  bosses and bonuses keep their priority.
- A crossing due after a Day-ending round resolves (played, failed or
  skipped) before the Day choice, which then appears and applies once.
- Input stays with the street: every first hop needs a fresh press after
  the introduction, a bump or a pause, and leaving the crossing, any key
  still held (not only Space) is ignored in the next cup until released.
  The other adventures keep their existing behaviour. Pause, the Tea Break,
  backgrounding, sound-off and reduced motion are respected.

Teacup combat, continuous steam, Auto Steam, shot statistics and secrets,
the Day system and Heat, and the other adventures are unchanged.

Released following project-owner playtesting approval. Gameplay, timing and
scoring were frozen for publication.

## [0.14.0] - 2026-10-29 — Another Day, Another Brew

### Added

- **0.14.0 — Another Day, Another Brew:** Days of ten completed normal tea
  rounds. After readings, upgrades and scheduled adventures, choose **FRESH
  BREW** (reset additional combat Heat) or **KEEP THE KETTLE ON** (carry Heat
  forward to a bounded maximum). Both preserve chapters, unlocked teas,
  fortunes, spoon upgrades, score, Tea Cash and scheduled arcade encounters.
- Day/cup/Heat HUD text, keyboard 1 / 2 and large touch/mouse choices, short
  Canvas acknowledgements, and optional synthesized kettle sounds.
- Deterministic sixty-round tests and development-only `?debug&day=...`
  practice scenarios; see [Day testing](docs/DAYS_TESTING.md).

### Changed

- Normal-cup targets use Heat instead of global round. Cups 1–10 retain
  their existing curve; continued Heat adds up to 20% speed and 15% shorter
  spawn intervals, with overall safety limits. Chapters still control content.
- README introduction puts the overworked silver spoon and its adventures first.
- Bonus and boss return paths now pass through the shared between-round
  handler so pending Day choices and encounters are preserved.

Released following project-owner playtesting approval of both Day choices.
Maximum Heat was challenging but manageable; no further tuning was requested.

## [0.13.0] - 2026-10-29 — Biscuit Breakout & Karma

The biscuits have formed a wall. Negotiations have failed.

### Added

- **Biscuit Breakout:** a second optional Arcade Interlude, offered after
  round 19 in Chapter 2 and then every 14 normal rounds (THE BISCUITS ARE
  REVOLTING!). BREAK THE BISCUITS starts it; LEAVE THEM ALONE costs nothing.
- A 45-second brick-breaker: move the silver-spoon paddle (← / → or A / D;
  hold ◀ / ▶ on touch) and launch a sugar cube (Space, or LAUNCH) into a
  4 × 6 wall of biscuits. Three cubes. Where the cube meets the spoon sets
  its angle; it never goes flat. Fixed 120 Hz steps, an independently seeded
  wall, and axis-by-axis collision with push-out: no tunneling or sticking.
- Scoring: 10 points per biscuit (always kept), 5 Tea Cash for breaking at
  least 70% (17 of 24), and 50 bonus points for a clear. Results: NOTHING
  LEFT BUT CRUMBS!, A CRUMBLING SUCCESS., or THE BISCUITS HAVE WON THIS ROUND.
- One biscuit per wall has a face. Breaking it earns no extra points but
  prompts: "THAT'S A CRUMBY WAY TO TREAT SOMEONE!"
- **Karma**, a rare fortune (about 3–4% of readings): *What Goes Around…*
  For one normal cup, a leaf reaching the rim bounces back once (INSTANT
  KARMA!); if it returns, it vanishes in a puff of steam. No cup is lost and
  the strainer is untouched. A vanished leaf counts towards finishing the
  cup but is not a kill: no points, no residue, no shot or secret credit.
  Karma has its own colour, return-arrow glyph, `rim rebounds` HUD tag,
  sounds, and fortune-panel explanation.
- Arcade Interludes now support several adventures. When more than one is
  due, the one waiting longest is offered first; at most one per reading.
  The offer card is shared and reworded per adventure.
- Development-only helpers: `?debug&arcade=biscuitBreakout&seed=42` and
  `?debug&fortune=karma` (see `docs/BISCUIT_BREAKOUT_TESTING.md`).

### Changed

- A Space still held when a Daily Pour or Biscuit Breakout ends is ignored
  in the next cup until it is released and pressed again.
- Adding Karma to the weighted draw changes which fortune a given seed
  produces. Seeded tests that depended on the old sequence now set their
  preconditions explicitly.

The Daily Pour, Tea Shortage schedule, boss and bonus priorities, Auto Steam
and teacup combat outside Karma are unchanged. Released following
project-owner playtesting of Biscuit Breakout and a complete idle Karma cup.

## [0.12.0] - 2026-10-29 — The Daily Pour

The spoon has a paper route. Nobody knows why.

### Added

- **The Daily Pour:** an optional arcade adventure offered after round 12
  in Chapter 2, then every 14 normal rounds after an offer. Skipping costs
  nothing; cups, score, upgrades, Tea Cash and the waiting fortune carry on.
- A 30-second, independently seeded neighborhood route ridden by a silver
  spoon on a bicycle. Aim for mailboxes (↓) or porches (↑) and throw (Space,
  or AIM / THROW on touch); papers fly to fixed landing points.
- Delivery scoring and modest rewards: 25 points per delivery, 5 Tea Cash
  for five or more of seven, and a 50-point bonus for a perfect route.
- Neighborhood humor: a dog with an appetite for journalism, an extremely
  unwilling non-subscriber, a watchful garden gnome, and one pedestrian with
  questions about spoon anatomy. All are scenery, not obstacles or targets.
- Lightweight Arcade Interlude scheduling that waits behind existing
  encounters and preserves readings, upgrades, Tea Shortages, bosses and
  bonus rounds without building a backlog.
- Original Canvas vector art, synthesized sounds and soundtrack variation,
  keyboard and touch controls, and a development-only direct launcher with
  deterministic course replay (see `docs/DAILY_POUR_TESTING.md`).

### Fixed

- Suspended Tea Run coffee cups now have finite physical collision boxes
  (height 78, clearance 40). The rope is decorative.
- Successful aerial jumps can genuinely clear the cups, while sliding
  remains valid. Aerial success remains 70%.

Teacup combat, Auto Steam and existing Tea Run encounters are unchanged.
Released following project-owner playtesting.

## [0.11.0] - 2026-10-28 — The Flying Spoon

### Added

- **0.11.0 Milestone 2 — The Flying Spoon:** optional Tea Shortages return
  after rounds 9, 16, 23, 30, 37 and every seven rounds thereafter. Delayed
  visits retain their opportunity and skip missed targets without a backlog.
- Unexpected detours in the existing Tea Run, with vector animation,
  synthesized sounds, reduced-motion support and discoveries remembered for
  the current pot. Spoiler details and practical playtest steps are in
  `docs/FLYING_SPOON_TESTING.md` and the design document.
- **The Pocket Teacup:** independent, remembered Compact
  / Full View. Touch capabilities choose the initial view, including wide
  tablets and mixed-input devices; a visible switch always overrides it.
- Compact HUD outside the canvas, viewport-fitted portrait and landscape
  layouts, safe-area spacing, reachable actions, and large steering/runner
  controls. Upgrade and Tea Shortage cards sit outside the playfield.
- **The Tea Break:** pause safely to read pot statistics, tea mechanics,
  fortunes, and controls or change settings. Required choices and the
  existing side-mission sequence retain their own flow.
- Focused capability, persistence, responsive, menu, and input regression
  checks, plus browser screenshots for human device testing.

### Fixed

- Scoped long-press callout and selection protection across the game surface
  in Easy and Classic Touch; pointer cancellation and phase changes release
  holds. Keyboard and assistive activation work on steering and runner pads.
- Menu keyboard input cannot leak into gameplay, and dismissing a backgrounded
  or previously paused menu does not resume the simulation.

Auto Steam and teacup combat rules are unchanged. Released following
project-owner playtesting.

## [0.10.0] - 2026-10-28 — The Tea Run

### Added

- **The Tea Shortage:** after round 9, once Chapter 2 is open, buy a tin
  with Tea Cash, run to the shop, or skip. The first milestone takes priority;
  upgrade choices, pending bonus encounters, and the next fortune are kept.
- **The Tea Run:** a seeded, automatically running sidewalk errand. Jump
  sugar cubes and puddles, slide under coffee cups, and reach the shop for
  the same one-sugar restock as buying, plus 5 Tea Cash. Three stumbles end
  the errand without costing a cup. Coins pay 5 points and tea packets 10,
  kept even on failure; failure and skipping grant no restock or cash.
- **Easy Touch and Auto Steam:** two steering pads, double-tap milk, and
  long-press sugar, with remembered preferences. Classic Touch remains
  available. Runner controls replace cup gestures during the errand.
- Returning from the runner clears held input before the next cup advances,
  preventing the Space used to go home from also firing a steam shot.
- Runner statistics use the DOM HUD, with a separate road progress bar.
  A 1.25× street zoom leaves collision coordinates and UI unchanged; phone
  instruction/result cards and HUD layout support both graphics modes.

## [0.9.0] - 2026-10-28 — Strange Brews

The tea has developed a personality. Several, actually.

### Added

- **Strange Brews:** the tea has developed a personality. Several, actually.
  The first cup is still the familiar House Blend; every cup brews a
  variety, announced as it pours, each changing how the round plays. A
  variety never comes twice in a row, and none stays away for long.
  - **Green Tea** — *A Little Too Refreshing.* Leaves rise a little faster,
    and some of them dart: a flickering crouch, then a sprint.
  - **Earl Grey** — *Trouble with a Touch of Class.* Some leaves change
    lanes, after a lavender curl shows which way.
  - **Chai** — *Spice Things Up.* Spice currents sweep every leaf one lane
    sideways on a steady clock, with arrows round the rim to warn which way.
  - **Black Tea** — *Properly Strong.* Leaves arrive more often, and every
    leaf scores 25% more.
  - **Herbal Tea** — *What Could Possibly Go Wrong?* A gentler cup: slower
    leaves, and milk lingers. The leaves may get ideas.
- **Chapters: a slow burn with milestones.** The pot now unfolds in
  chapters instead of speeding up every round. *Learning to Steep* keeps a
  steady, approachable pace with three teas: the House Blend, Herbal Tea,
  and Earl Grey. Beat The Daily Grind and *Things Heat Up*: the leaves get a
  little livelier (once, not every round), and the rest of the shelf opens
  up, one tea at a time, each served the round it arrives and marked as new.
  A new chapter is announced with a little ceremony: *The next brew awaits.*
- **The Daily Grind is now a milestone:** it always arrives after round 5.
  Lose, and it costs nothing; it simply comes back two cups later, no
  tougher than before, until you beat it. After that it still drops in now
  and then, just for fun. Hot Chocolate Havoc now comes after round 3 or 4
  and always makes way for the boss, turning up a cup later instead.
- **Milk's recovery pulse:** every pour in a tea round now ripples through
  the whole cup, nudging every leaf back a little and slowing the cup for a
  moment, on top of the familiar cloud in front of the spoon (the stronger
  of the two always wins; they never stack). Still two pours a cup.
- The new tricks are introduced gently. A tea's first rounds on tap bring
  fewer darting or wandering leaves, longer warnings, shorter dashes, and
  more calm between Chai's currents; each variety reaches full strength in
  its ninth round on tap, however late in the pot it arrived. A dash always
  covers a set distance, so it never grows with faster leaves.
- The tea and the fortune are separate layers, and they combine: Earl Grey
  under The Spiral, Black Tea with the Golden Spoon, Chai in Tempestuous
  Tea. Hot Chocolate Havoc and The Daily Grind keep their own liquids and
  rules.
- Each tea has its own colours and currents, easing in as the cup is poured,
  and its own touch on the soundtrack. Every warning has a sound as well as a
  sight, and each behaviour has its own shape, not just its own colour.
- <kbd>↑</kbd> pours milk and <kbd>↓</kbd> fires sugar, beside the turning
  arrows. <kbd>Q</kbd> / <kbd>M</kbd> and <kbd>E</kbd> / <kbd>S</kbd> still work.
- `?tea=<id>` (`green`, `earlGrey`, `chai`, `black`, `herbal`, or `house`)
  brews only that variety, for practice, without waiting for its chapter.

### Changed

- **More approachable pacing.** Leaves no longer speed up or arrive faster
  every round: each chapter holds its own steady pace, about where rounds 1
  and 2 used to be, and the second chapter is a single step up. Rounds need
  two more leaves each time instead of four, up to 32, so they stay brisk.
- Darting leaves' dashes are shorter (10, 14, and 18 units by stage), to
  match the calmer leaves: a dart still never reaches the rim noticeably
  sooner than an ordinary leaf would.
- The HUD names the tea: in the round's title, in a pill under the omen, and
  in a new row of the cup status panel. The boss's result card says what
  happens next.
- README: a "Support the Project" section.

## [0.8.0] - 2026-10-27 — The Daily Grind

### Added

- **The Daily Grind:** the game's first boss. Somewhere around round 7, and
  now and then after that, someone orders trouble, and a furious little
  espresso machine rises out of the cup. Steam its safety valve while it's
  open, dodge the lanes it warns about, and deal with the beans. Beat it for
  a big bonus and a Golden Spoon for the next cup. If it gets away, your
  cups, spoon, and next fortune are untouched; the pot carries on.

### Changed

- **Controls:** <kbd>Q</kbd> pours milk and <kbd>E</kbd> fires sugar, next to
  the turning keys. <kbd>M</kbd> and <kbd>S</kbd> still work.
- **Hot Chocolate Havoc:** marshmallows cool a little faster, so flames about
  0.3 s apart toast them perfectly (it was about 0.4 s). Holding fire still
  burns them.

## [0.7.0] - 2026-10-27 — Hot Chocolate Havoc

### Added

- **Hot Chocolate Havoc:** an occasional bonus round between cups. The tea
  turns to hot chocolate, marshmallows float up, and the spoon fires little
  flames. Toast them well for bonus points; burn them and the cup will
  notice. It costs no cups and keeps your spoon, upgrades, and next fortune.
  The first one always comes by round 6. There may be a surprise or two.

### Changed

- **Aiming:** the lane the spoon will fire down now glows, with a marker at
  the firing point and a flash when a shot goes (three lanes for sugar, all
  sixteen for a Steam Nova). The spoon still turns smoothly.

## [0.6.0] - 2026-10-27 — The Kettle Sings

### Added

- **Adaptive soundtrack:** with sound on, a procedural synth band follows the
  cup. Tempo drifts with the round and the fortune; layers build as leaves
  near the rim and relax when they're cleared. The Golden Spoon, Tempestuous
  Tea, and the Steam Nova each colour it.

### Changed

- Fortune descriptions no longer say "next cup" while that cup is being
  played.
- README: a new screenshot, a short "How to play", and the sound, graphics,
  and seed options gathered in one place.

## [0.5.0] - 2026-10-27 — Something's Brewing

### Added

- **The Prismatic Sugar Cube:** a rare, fleeting crystal (from round 2, any
  fortune) that sets off a **Steam Nova** down all 16 lanes when steamed. The
  nova is ordinary steam, so Double Trouble makes it 32 darts and the Golden
  Spoon gilds it.
- **Unexpected brews:** some combinations unlock new behaviours, announced
  the first time they happen. Three to find for now.
- The leaves now notice certain feats and reward them. They don't say which
  in advance.
- Milk occasionally does something nobody mentions.

## [0.4.0] - 2026-10-27 — A Spoonful of Trouble

### Added

- **Tea strainer:** catches the first escaping leaf each round (more with
  upgrades), with a metallic glint, leaf fragments, and a clink.
- **Grace period:** for a second after a spill, further escaping leaves are
  sloshed back into the cup instead of costing cups.
- **Milk backwash:** pouring milk pushes leaves in its wedge back towards the
  centre with a visible wave, as well as slowing them.
- **Spoon upgrades**, offered two at a time after rounds 1, 3, 5, …, kept for
  the whole pot: Polished Spoon, Quick Stir, Sugar Scoop, and Strainer
  Attachment, each with stacking limits and its own look on the spoon.
- **The Golden Spoon:** a rare golden-cube reward (and part of every jackpot)
  that fires faster golden steam for 9 seconds.
- A new Leaves Lie prank: a briefly enormous spoon.
- `STRAINER` pill and spoon summary in the HUD.

### Changed

- Near misses make Tempestuous Tea slightly more likely.
- Enter no longer skips a reading that is offering an upgrade.

## [0.3.0] - 2026-10-27 — The Leaves Have Opinions

### Added

- Five new fortunes, each lasting one round: **Sugar Rush** (sugar bursts
  regrow), **Double Trouble** (twin, veering steam darts), **Tempestuous Tea**
  (wilder currents, faster leaves), **Golden Opportunity** (a short-lived
  golden sugar cube with a random reward, occasionally an extra cup), and the
  rare **The Leaves Lie** (a confident prophecy, a change of mind, and a
  harmless prank during the next round).
- Fortune choice is now a weighted draw: the leaf pattern is a strong
  favourite, and sugar use, milk use, spills, and clean rounds nudge the odds.
- A more theatrical reading: leaves settle, light up along the glyph, and a
  card with a shimmer, the fortune's quip, and its own sound appears.
- An omen pill in the HUD showing the active fortune and any countdown, and
  short messages under the cup.

## [0.2.0] - 2026-10-27 — The Living Teacup

### Added

- A living tea surface: drifting currents, reflections, and ripples that react
  to the spoon, kills, spills, milk, and sugar, plus rare surprises. It settles
  while paused and tones down under reduced-motion settings. Gameplay is
  unchanged.
- A **Graphics** toggle (High by default, Low for older machines), remembered
  between visits and selectable with `?graphics=low|high`.

## [0.1.1] - 2026-10-27

Name-only maintenance release.

### Changed

- Renamed the game from *Storm in a Teacup* to *Steeped in Trouble*. The
  repository is now `libertaine/Steeped-in-Trouble` and the game is served at
  <https://libertaine.github.io/Steeped-in-Trouble/>. The old Pages address no
  longer serves the game. Gameplay is unchanged.

## [0.1.0] - 2026-10-27

The original single-file prototype, restructured into a maintainable project
with the same gameplay.

### Added

- Vite project with ES modules: separate simulation, rendering, input, audio,
  and HUD code, and central gameplay configuration.
- Seeded gameplay randomness (`?seed=` URL parameter) for reproducible
  matches.
- Unit tests (Vitest) and browser smoke tests (Playwright: Chromium, Firefox,
  mobile viewport).
- CI on Ubuntu and Windows, and automatic deployment to GitHub Pages.
- The original prototype, preserved in `docs/reference/` with its SHA-256
  checksum.

### Fixed (compared with the prototype)

- Pressing Enter on a focused main button no longer triggers it twice.
- Browser shortcuts with Ctrl, Alt, or Meta no longer trigger game actions.
- Held controls are released on pause, restart, and when the page is hidden,
  and the game also pauses when the tab is hidden.
- A failed pointer capture on the touch buttons no longer throws an error.

See [docs/reference/README.md](docs/reference/README.md) for the complete
list of differences.

[Unreleased]: https://github.com/libertaine/Steeped-in-Trouble/compare/v0.18.0...main
[0.18.0]: https://github.com/libertaine/Steeped-in-Trouble/compare/v0.17.1...v0.18.0
[0.17.1]: https://github.com/libertaine/Steeped-in-Trouble/compare/v0.17.0...v0.17.1
[0.17.0]: https://github.com/libertaine/Steeped-in-Trouble/compare/v0.16.0...v0.17.0
[0.16.0]: https://github.com/libertaine/Steeped-in-Trouble/compare/v0.15.0...v0.16.0
[0.15.0]: https://github.com/libertaine/Steeped-in-Trouble/compare/v0.14.0...v0.15.0
[0.14.0]: https://github.com/libertaine/Steeped-in-Trouble/compare/v0.13.0...v0.14.0
[0.13.0]: https://github.com/libertaine/Steeped-in-Trouble/compare/v0.12.0...v0.13.0
[0.12.0]: https://github.com/libertaine/Steeped-in-Trouble/compare/v0.11.0...v0.12.0
[0.11.0]: https://github.com/libertaine/Steeped-in-Trouble/compare/v0.10.0...v0.11.0
[0.10.0]: https://github.com/libertaine/Steeped-in-Trouble/compare/v0.9.0...v0.10.0
[0.9.0]: https://github.com/libertaine/Steeped-in-Trouble/compare/v0.8.0...v0.9.0
[0.8.0]: https://github.com/libertaine/Steeped-in-Trouble/compare/v0.7.0...v0.8.0
[0.7.0]: https://github.com/libertaine/Steeped-in-Trouble/compare/v0.6.0...v0.7.0
[0.6.0]: https://github.com/libertaine/Steeped-in-Trouble/compare/v0.5.0...v0.6.0
[0.5.0]: https://github.com/libertaine/Steeped-in-Trouble/compare/13b097c...v0.5.0
[0.4.0]: https://github.com/libertaine/Steeped-in-Trouble/compare/73e1fad...13b097c
[0.3.0]: https://github.com/libertaine/Steeped-in-Trouble/compare/f0357ee...73e1fad
[0.2.0]: https://github.com/libertaine/Steeped-in-Trouble/compare/v0.1.1...f0357ee
[0.1.1]: https://github.com/libertaine/Steeped-in-Trouble/releases/tag/v0.1.1
[0.1.0]: https://github.com/libertaine/Steeped-in-Trouble/releases/tag/v0.1.0
