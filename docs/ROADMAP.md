# Roadmap

**More variety within the game, rather than more games within the game.**

## v0.26.0 — Back to the Table

The owner accepted the tabletop-only direction and the resulting CORE-R1 build, including the 20 Tea Cash shortage price. All four standalone jobs retire in v0.26.0. DELIVERY-R0 concluded with Goose Lane and Last Orders remaining research. Hot Chocolate Havoc, Training Cup, readings, shortages, bosses and ambient visitors remain part of the game. [Release notes](releases/v0.26.0.md) · [Retirement and recovery](RETIRED_JOBS.md)

## v0.27.0 — Tabletop gameplay candidate

The owner accepted the combined Precision Streaks and Saucer Carom mechanics
in GAME-R1. The GAME-R2 candidate brings both into ordinary Arcade and Chill
cups. The preserved H1 implementation and evidence remain in
`Steeped-in-Trouble-v0.24-r0-research/r1a-harmony/` and the GAME-R0 and GAME-R1
worktrees.

## v0.28.0 — Boss research candidates

- Prototype at least two additional mechanically distinct bosses and more
  challenging later encounters with readable counterattack opportunities.
- Explore rematch-specific attacks and mechanics, including Return to Sender
  as a candidate for a Daily Grind rematch.
- Compare meaningful Arcade and Chill difficulty differences. Preserve the
  carom-based and rhythm-based concepts in `BOSS-EXPANSION-v0.28.0.md` on
  `research/v0.27.0-game-r1` for the same research pass.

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
- Investigate intermittent Windows preview-server connection refusals during browser qualification. [Issue #54](https://github.com/libertaine/Steeped-in-Trouble/issues/54)
- Review historical GitHub Actions replay protection separately from gameplay work.
- Investigate Vitest startup failures from npm in Git Bash with a lowercase Windows drive path. The GAME-R1 logs preserve the reproduction and PowerShell works around it.
