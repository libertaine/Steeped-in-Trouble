# Roadmap

**More variety within the game, rather than more games within the game.**

## v0.26.0 — Back to the Table

The owner accepted the tabletop-only direction and the resulting CORE-R1 build, including the 20 Tea Cash shortage price. All four standalone jobs retire in v0.26.0. DELIVERY-R0 concluded with Goose Lane and Last Orders remaining research. Hot Chocolate Havoc, Training Cup, readings, shortages, bosses and ambient visitors remain part of the game. [Release notes](releases/v0.26.0.md) · [Retirement and recovery](RETIRED_JOBS.md)

## v0.27.1 — A Spoonful of Skill

Precision Streaks and Saucer Carom bring two ways to aim in ordinary Arcade
and Chill cups. The owner accepted the combined treatment and its production
integration. The original H1 implementation and evidence remain in a local
research archive. [Release notes](releases/v0.27.1.md) · [Acceptance](ACCEPTANCE-GAME-R1.md)

## v0.28.0 — Trouble Brewing

The accepted boss expansion adds Maestro Kettleby and The Great Steepini,
extends The Daily Grind and The Mycelium Manager, and rotates all four through
M4 Restless Cup. Four difficulty tiers, distinct Arcade and Chill progression,
and higher rewards for advanced rematches carry forward the accepted research.
Schema 8 stores the new boss history. Existing supported saves migrate forward,
and v0.27.1 cannot resume Schema 8 checkpoints. [Release notes](releases/v0.28.0.md)

The original carom-based and rhythm-based concepts remain in
`BOSS-EXPANSION-v0.28.0.md` on the `research/v0.27.0-game-r1` archive.

## Research backlog

| Priority | Research | What to evaluate |
| --- | --- | --- |
| 1 | Power-up combinations and environmental interactions | Explore how Milk, Sugar and spoon upgrades can combine with visible targets and the tabletop. Keep the ordinary controls and make outcomes predictable. |
| 2 | Ant behavior, dynamic tabletop events and emergent humor | Let the player's actions set up occasional jokes and reactions. Protect choices, safe regions, reduced motion and the independence of the gameplay RNG. |
| 3 | Late-game gameplay variety | Compare longer Arcade and Chill pots. Look for new decisions as Heat and rematches repeat, and vary formations, timings and interactions. |

Saucer Service is an optional future tabletop experiment from the tabletop-only study. A simple Sugar purchase remains available now. A moving target needs to justify the attention it takes from protecting the rim.

A future independent spoon-character game remains an uncommitted concept. The recovery inventory identifies the assets and implementations the owner can revisit.

## Open maintenance

- Investigate intermittent Windows crumb-sampling timing. [Issue #51](https://github.com/libertaine/Steeped-in-Trouble/issues/51)
- Investigate intermittent Windows preview-server connection refusals. Qualification uses explicit IPv4 loopback and samples the listener and socket states. The original failure mechanism remains unconfirmed. [Issue #54](https://github.com/libertaine/Steeped-in-Trouble/issues/54)
- Review historical GitHub Actions replay protection separately from gameplay work.
- Investigate Vitest startup failures from npm in Git Bash with a lowercase Windows drive path. The GAME-R1 logs preserve the reproduction and PowerShell works around it.
- Evaluate persisting Saucer Carom's lead-direction parity. Restoring a save
  after an odd number of links may mirror the next lead's lane relative to its
  partner. Progress, rewards and settings carry forward.
